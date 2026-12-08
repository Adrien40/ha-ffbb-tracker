"""Data update coordinator for the FFBB Tracker integration."""

from __future__ import annotations

import asyncio
import logging
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any, Final
from zoneinfo import ZoneInfo

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.storage import Store
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed
from homeassistant.util import dt as dt_util

from .api import FFBBApiError, FFBBClient, FFBBConnectionError, FFBBNotFoundError
from .const import (
    CONF_COMPETITION_NAME,
    CONF_CUSTOM_TEAM_NAME,
    CONF_ENGAGEMENT_ID,
    CONF_LIVE_POLLING,
    CONF_LIVE_SCAN_INTERVAL,
    CONF_LIVE_WINDOW_AFTER_HOURS,
    CONF_PHASE_CHANGE_DAYS,
    CONF_POULE_ID,
    CONF_SCAN_INTERVAL,
    CONF_TEAM_NAME,
    DEFAULT_LIVE_POLLING,
    DEFAULT_LIVE_SCAN_INTERVAL,
    DEFAULT_LIVE_WINDOW_AFTER_HOURS,
    DEFAULT_PHASE_CHANGE_DAYS,
    DEFAULT_SCAN_INTERVAL,
    DOMAIN,
    FAILURE_BACKOFF_STEPS_MINUTES,
    LIVE_WINDOW_BEFORE_MINUTES,
    LOGO_ASSET_FORMAT,
    LOGO_ASSET_HEIGHT,
    NEXT_MATCH_GRACE_HOURS,
    STALE_RECHECK_EARLY_INTERVAL_MINUTES,
    STALE_RECHECK_EARLY_MIN_AGE_MINUTES,
    STALE_RECHECK_EARLY_WINDOW_HOURS,
    STALE_RECHECK_MIN_INTERVAL_MINUTES,
    STALE_RESULT_MAX_AGE_DAYS,
    STALE_RESULT_MIN_AGE_HOURS,
    TOKEN_REFRESH_FAILURE_THRESHOLD,
)

# Margin added when waking up at the start/end of the live window, and the
# shortest wake-up allowed (see FFBBDataUpdateCoordinator._compute_update_interval).
_LIVE_BOUNDARY_MARGIN = timedelta(seconds=5)
_MIN_BOUNDARY_WAKE_UP = timedelta(seconds=30)
_RECHECK_BUCKET_SECONDS: Final = STALE_RECHECK_EARLY_INTERVAL_MINUTES * 60
_FFBB_TIME_ZONE: Final = ZoneInfo("Europe/Paris")

_LOGGER = logging.getLogger(__name__)

# How long a fetched poule payload may be reused by another coordinator
# tracking a different team in the *same* poule, instead of triggering a
# second identical request to the FFBB API.
_POULE_CACHE_TTL: Final = timedelta(seconds=45)

# Where the start of each team's 404 streak is kept on disk, so that the
# season-rollover delay keeps counting across Home Assistant restarts.
_NOT_FOUND_STORE_VERSION: Final = 1
_NOT_FOUND_STORE_KEY: Final = f"{DOMAIN}.not_found_since"
_NOT_FOUND_SAVE_DELAY: Final = 1.0


def _safe_int(value: Any) -> int | None:
    """Safely convert a value to int or return None."""
    if value is None or value == "" or isinstance(value, bool):
        return None
    try:
        return int(value)
    # No parentheses needed: PEP 758 (Python 3.14+, see pyproject.toml's
    # requires-python) allows a bare comma-separated except list as long as
    # there's no `as` clause. Not a Python 2 leftover -- don't "fix" this
    # back to `except (ValueError, TypeError):`.
    except ValueError, TypeError, OverflowError:
        return None


def str_or_empty(value: Any) -> str:
    """Turn a JSON value into a string, mapping None to an empty string."""
    return "" if value is None else str(value)


def as_dict(value: Any) -> dict[str, Any]:
    """Return value when it is a dict, and an empty dict otherwise."""
    result: dict[str, Any] = value if isinstance(value, dict) else {}
    return result


def _opt_str(value: Any) -> str | None:
    """Turn a scalar JSON value into a non-empty string, or None."""
    if value is None or isinstance(value, (bool, dict, list)):
        return None
    text = str(value)
    return text if text else None


def _parse_ffbb_datetime(raw_date: Any) -> datetime | None:
    """Parse an ISO match datetime into UTC, assuming Europe/Paris when naive."""
    if not isinstance(raw_date, str) or not raw_date:
        return None
    parsed = dt_util.parse_datetime(raw_date)
    if parsed is None:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=_FFBB_TIME_ZONE)
    return parsed.astimezone(UTC)


def _engagement_id(raw: Any) -> str:
    """Return the id of a raw Directus relation (nested dict or scalar id)."""
    if isinstance(raw, dict):
        return str_or_empty(raw.get("id"))
    if isinstance(raw, (bool, list)):
        return ""
    return str_or_empty(raw)


def _logo_id(raw: Any) -> str | None:
    """Return the asset id of a raw Directus `logo` relation, or None.

    The relation comes back as a bare asset id, or as a nested object holding
    it under `id` (the shape the FFBB website itself receives).
    """
    if isinstance(raw, dict):
        raw = raw.get("id")
    if isinstance(raw, str) and raw:
        return raw
    return None


def _is_played(match: dict[str, Any]) -> bool:
    """Return True if a raw rencontre has a published result.

    The API is expected to set "joue" for completed matches, including 0-0
    walkovers/forfeits. As a safety net for payloads where that flag is
    missing but a non-zero final score is already present, a match with a
    score also counts as played.
    """
    if bool(match.get("joue", False)):
        return True
    score1 = _safe_int(match.get("resultatEquipe1"))
    score2 = _safe_int(match.get("resultatEquipe2"))
    return score1 is not None and score2 is not None and (score1 > 0 or score2 > 0)


def _count_results(data: dict[str, Any]) -> int:
    """Return how many rencontres of a poule payload have a published result."""
    return sum(
        1
        for match in data.get("rencontres") or []
        if isinstance(match, dict) and _is_played(match)
    )


def _build_logo_url(base_url: str | None, logo_id: Any) -> str | None:
    """Turn a Directus asset id into an absolute, pre-sized logo URL.

    Returns None if the club has no logo registered with the federation
    (a common case for smaller clubs), or if no base_url is available,
    rather than a broken URL.
    """
    if not base_url or not logo_id or not isinstance(logo_id, str):
        return None
    return (
        f"{base_url}/assets/{logo_id}"
        f"?height={LOGO_ASSET_HEIGHT}&fit=contain&format={LOGO_ASSET_FORMAT}"
    )


def _build_team_url(club_code: Any, engagement_id: Any) -> str | None:
    """Build the official FFBB team URL from club code and engagement ID.

    The official website structure requires:
    https://competitions.ffbb.com/ligues/<ligue>/comites/<comite>/clubs/<club_code>/equipes/<engagement_id>
    where the first 3 characters of the club code represent the league, and characters 3 to 7
    represent the committee code.
    """
    if not club_code or not engagement_id:
        return None
    code_str = str(club_code).strip().lower()
    eng_str = str(engagement_id).strip()
    if len(code_str) < 7 or not eng_str:
        return None
    ligue = code_str[:3]
    comite = code_str[3:7]
    return (
        f"https://competitions.ffbb.com/ligues/{ligue}/comites/{comite}/"
        f"clubs/{code_str}/equipes/{eng_str}"
    )


class _PouleCacheEntry:
    """Holds the most recent poule payload fetched by any coordinator.

    Several tracked teams can belong to the same poule; without this,
    each of their coordinators would independently fetch the exact same
    ~1000-fixture payload from the FFBB API on every refresh cycle.
    """

    __slots__ = (
        "data",
        "failure_message",
        "failure_seq",
        "failure_type",
        "fetched_at",
        "last_recheck_at",
        "lock",
    )

    def __init__(self) -> None:
        self.data: dict[str, Any] | None = None
        self.fetched_at: datetime | None = None
        self.last_recheck_at: datetime | None = None
        self.lock = asyncio.Lock()
        # The last failed fetch. `failure_seq` counts failures so that a team
        # that was queued behind a fetch that then failed can share that
        # failure instead of repeating the same request and waiting for the
        # same timeout (see _async_fetch_fresh_poule).
        self.failure_seq = 0
        self.failure_type: type[FFBBApiError] | None = None
        self.failure_message = ""


def _get_poule_cache(hass: HomeAssistant, poule_id: str) -> _PouleCacheEntry:
    """Return the shared cache entry for a poule, creating it if needed."""
    domain_data: dict[str, Any] = hass.data.setdefault(DOMAIN, {})
    poule_caches: dict[str, _PouleCacheEntry] = domain_data.setdefault(
        "_poule_cache", {}
    )
    return poule_caches.setdefault(poule_id, _PouleCacheEntry())


def _not_found_store(hass: HomeAssistant) -> Store[dict[str, str]]:
    """Return the on-disk store of 404 streaks, creating it if needed."""
    domain_data: dict[str, Any] = hass.data.setdefault(DOMAIN, {})
    if "_not_found_store" not in domain_data:
        domain_data["_not_found_store"] = Store(
            hass, _NOT_FOUND_STORE_VERSION, _NOT_FOUND_STORE_KEY
        )
    store: Store[dict[str, str]] = domain_data["_not_found_store"]
    return store


def _dict_items(value: Any) -> list[dict[str, Any]]:
    """Return the dict items of a list, and nothing for any other shape."""
    if not isinstance(value, list):
        return []
    return [item for item in value if isinstance(item, dict)]


def _serialize_not_found(streaks: dict[str, datetime]) -> dict[str, str]:
    """Turn the in-memory 404 streaks into something JSON can hold."""
    return {key: since.isoformat() for key, since in streaks.items()}


async def _async_load_not_found(hass: HomeAssistant) -> None:
    """Read the saved 404 streaks into hass.data, once per run.

    A streak already recorded in memory wins over the saved one. Entries that
    cannot be read back (edited or corrupted file) are dropped: the worst
    outcome is that the delay starts over.
    """
    domain_data: dict[str, Any] = hass.data.setdefault(DOMAIN, {})
    lock: asyncio.Lock = domain_data.setdefault("_not_found_lock", asyncio.Lock())
    async with lock:
        if domain_data.get("_not_found_loaded"):
            return
        saved = await _not_found_store(hass).async_load()
        domain_data["_not_found_loaded"] = True
        streaks: dict[str, datetime] = domain_data.setdefault("_not_found_since", {})
        if not isinstance(saved, dict):
            return
        for key, raw in saved.items():
            since = dt_util.parse_datetime(raw) if isinstance(raw, str) else None
            if since is not None:
                streaks.setdefault(key, since)


def forget_not_found(hass: HomeAssistant, engagement_id: str, poule_id: str) -> None:
    """Drop the saved 404 streak of a team whose entry was removed."""
    streaks: dict[str, datetime] = hass.data.get(DOMAIN, {}).get("_not_found_since", {})
    if streaks.pop(f"{engagement_id}:{poule_id}", None) is None:
        return
    _not_found_store(hass).async_delay_save(
        lambda: _serialize_not_found(streaks), _NOT_FOUND_SAVE_DELAY
    )


def delete_team_issues(hass: HomeAssistant, engagement_id: str) -> None:
    """Remove every repair issue raised for an engagement ID."""
    for prefix in ("season_rollover", "phase_change", "token_refresh_failing"):
        ir.async_delete_issue(hass, DOMAIN, f"{prefix}_{engagement_id}")


def drop_unused_poule_cache(
    hass: HomeAssistant, poule_id: str, *, exclude_entry_id: str
) -> None:
    """Forget the cached poule payload once no loaded team needs it."""
    still_used = any(
        str_or_empty(other.data.get(CONF_POULE_ID)) == poule_id
        for other in hass.config_entries.async_loaded_entries(DOMAIN)
        if other.entry_id != exclude_entry_id
    )
    if still_used:
        return

    poule_caches = hass.data.get(DOMAIN, {}).get("_poule_cache")
    if isinstance(poule_caches, dict):
        poule_caches.pop(poule_id, None)


@dataclass
class MatchDetails:
    """Class representing processed match information."""

    match_id: str
    match_number: str
    round_number: str
    match_date: datetime | None
    is_home: bool
    team_name: str
    opponent_name: str
    opponent_club_id: str | None
    is_played: bool
    team_score: int | None
    opponent_score: int | None
    result: str | None
    gym_name: str | None
    gym_address: str | None
    gym_postal_code: str | None
    gym_city: str | None
    team_logo_url: str | None
    opponent_logo_url: str | None
    raw: dict[str, Any]
    team_url: str | None = None
    opponent_url: str | None = None
    opponent_engagement_id: str = ""
    is_stale: bool = False
    is_exempt: bool = False

    @property
    def formatted_address(self) -> str | None:
        """Return the gym's full address as a single formatted string, or None."""
        parts = [
            text
            for part in (
                self.gym_name,
                self.gym_address,
                self.gym_postal_code,
                self.gym_city,
            )
            if (text := _opt_str(part))
        ]
        return ", ".join(parts) if parts else None


def _fixture_sort_key(item: MatchDetails) -> tuple[datetime, int]:
    """Order fixtures chronologically without letting undated forfeits stick last."""
    round_num = _safe_int(item.round_number) or 0
    if item.match_date is not None:
        return (item.match_date, round_num)
    fallback = (
        datetime.min.replace(tzinfo=UTC)
        if item.is_played
        else datetime.max.replace(tzinfo=UTC)
    )
    return (fallback, round_num)


@dataclass
class TeamStanding:
    """Class representing team position in pool standings."""

    position: int | None
    points: int | None
    played: int | None
    won: int | None
    lost: int | None
    raw: dict[str, Any]


@dataclass
class FFBBTeamData:
    """Class holding all processed coordinator data for a team."""

    engagement_id: str
    poule_id: str
    team_name: str
    competition_name: str
    poule_name: str
    next_match: MatchDetails | None
    last_match: MatchDetails | None
    team_standing: TeamStanding | None
    standings: list[dict[str, Any]]
    fixtures: list[MatchDetails]


class FFBBDataUpdateCoordinator(DataUpdateCoordinator[FFBBTeamData]):
    """Coordinator to fetch and process FFBB team data at regular intervals."""

    config_entry: ConfigEntry

    def __init__(
        self,
        hass: HomeAssistant,
        client: FFBBClient,
        entry: ConfigEntry,
    ) -> None:
        """Initialize the coordinator."""
        self.client = client
        self.engagement_id = str(entry.data[CONF_ENGAGEMENT_ID])
        self.poule_id = str(entry.data[CONF_POULE_ID])
        self.official_team_name = str(entry.data[CONF_TEAM_NAME])
        self.custom_team_name = str(
            entry.options.get(CONF_CUSTOM_TEAM_NAME, "") or ""
        ).strip()
        self.team_name = self.custom_team_name or self.official_team_name
        self.competition_name = str(entry.data[CONF_COMPETITION_NAME])

        self._base_interval_minutes = entry.options.get(
            CONF_SCAN_INTERVAL, DEFAULT_SCAN_INTERVAL
        )
        self._live_polling_enabled = entry.options.get(
            CONF_LIVE_POLLING, DEFAULT_LIVE_POLLING
        )
        self._live_scan_interval = entry.options.get(
            CONF_LIVE_SCAN_INTERVAL, DEFAULT_LIVE_SCAN_INTERVAL
        )
        self._live_window_after_hours = entry.options.get(
            CONF_LIVE_WINDOW_AFTER_HOURS, DEFAULT_LIVE_WINDOW_AFTER_HOURS
        )

        # How long a 404, or an empty calendar, must last before the team is
        # considered to have moved on (user option, see the options flow).
        self._phase_change_after = timedelta(
            days=entry.options.get(CONF_PHASE_CHANGE_DAYS, DEFAULT_PHASE_CHANGE_DAYS)
        )

        # Refreshes that failed in a row, reset by the first success. Drives the
        # retry ladder (see _failure_retry_interval).
        self._consecutive_failures = 0

        # Set by async_refresh_now(): the next fetch skips the shared cache.
        self._bypass_cache = False
        # See _handle_not_found(): tracks how long the tracked poule has
        # been returning 404, to distinguish a season rollover from a
        # transient blip. Stored in hass.data (see the `_not_found_since`
        # property), not on this object: a first refresh that fails makes
        # Home Assistant retry the setup with a brand-new coordinator, which
        # would otherwise restart the clock at every attempt.

        # State of the outdated-response safety net, exposed in the
        # diagnostics (see _async_recheck_missing_results).
        self.last_api_fetch_at: datetime | None = None
        self.pending_results: list[dict[str, Any]] = []
        self.stale_recheck_attempts = 0
        self.stale_responses_detected = 0
        self.last_recheck_at: datetime | None = None
        self.last_recheck_outcome: str | None = None

        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name=f"{DOMAIN}_{self.engagement_id}",
            update_interval=timedelta(minutes=self._base_interval_minutes),
        )

    async def _async_setup(self) -> None:
        """Load the saved 404 streaks before the first refresh."""
        await _async_load_not_found(self.hass)

    @property
    def _not_found_since(self) -> datetime | None:
        """When the tracked poule started returning 404 (None if it does not)."""
        stored: dict[str, datetime] = self.hass.data.get(DOMAIN, {}).get(
            "_not_found_since", {}
        )
        return stored.get(self._not_found_key)

    @_not_found_since.setter
    def _not_found_since(self, value: datetime | None) -> None:
        domain_data: dict[str, Any] = self.hass.data.setdefault(DOMAIN, {})
        stored: dict[str, datetime] = domain_data.setdefault("_not_found_since", {})
        if value is None:
            stored.pop(self._not_found_key, None)
        else:
            stored[self._not_found_key] = value
        _not_found_store(self.hass).async_delay_save(
            lambda: _serialize_not_found(stored), _NOT_FOUND_SAVE_DELAY
        )

    @property
    def _not_found_key(self) -> str:
        """Key identifying this team in the shared 404 tracker."""
        return f"{self.engagement_id}:{self.poule_id}"

    async def _async_update_data(self) -> FFBBTeamData:
        """Fetch fixtures and standings from the FFBB API."""
        try:
            poule_data = await self._async_fetch_poule_data()
        except FFBBApiError as err:
            self._check_token_refresh_health()
            self._consecutive_failures += 1
            if isinstance(err, FFBBNotFoundError):
                # Retrying quickly cannot help when the poule is gone.
                self.update_interval = timedelta(minutes=self._base_interval_minutes)
                self._handle_not_found()
                raise UpdateFailed(
                    f"Pool or team not found on the FFBB API: {err}"
                ) from err
            self.update_interval = self._failure_retry_interval()
            _LOGGER.debug(
                "FFBB refresh failed (%d in a row), retrying in %s",
                self._consecutive_failures,
                self.update_interval,
            )
            if isinstance(err, FFBBConnectionError):
                raise UpdateFailed(
                    f"Network error connecting to FFBB API: {err}"
                ) from err
            raise UpdateFailed(f"Error communicating with FFBB API: {err}") from err

        self._consecutive_failures = 0
        self._clear_not_found_issue()
        self._check_token_refresh_health()
        processed = self._process_poule_data(poule_data)
        self._check_phase_change(processed)
        self.update_interval = self._compute_update_interval(processed)
        return processed

    def _phase_change_suspected(self, data: FFBBTeamData | None) -> bool:
        """Whether the team has nothing left to play and has for a while.

        True when the poule loads fine but the team has no upcoming match (a
        bye round doesn't count, nor does a stale one: an unplayed match left
        far in the past, e.g. postponed and never rescheduled, is only kept as
        next_match so the sensor isn't empty) and its last scheduled match is
        at least the configured number of days old. That is what the end of a phase looks
        like: the old poule stays online with all its matches played, while
        the team continues under a new pool (and sometimes a new ID) that
        this entry doesn't know about.

        Measured from the date of the last match rather than from the moment
        it was first noticed, so that a Home Assistant restart doesn't reset
        the wait. An empty calendar proves nothing (the next one may simply
        not be published yet), so it never counts.
        """
        if data is None:
            return False
        if data.next_match is not None and not data.next_match.is_stale:
            return False
        dates = [m.match_date for m in data.fixtures if m.match_date is not None]
        if not dates:
            return False
        return dt_util.utcnow() - max(dates) >= self._phase_change_after

    @property
    def phase_change_suspected(self) -> bool:
        """Exposed for the "phase change suspected" binary sensor."""
        return self._phase_change_suspected(self.data)

    def _check_phase_change(self, data: FFBBTeamData) -> None:
        """Raise or clear the repair issue that offers to follow the team.

        The issue is fixable: its dialog looks for the team's new entry among
        the club's teams (see repairs.PhaseChangeRepairFlow). Raising it again
        on every refresh just refreshes it in place, and it goes away by
        itself as soon as a match is scheduled again.
        """
        issue_id = f"phase_change_{self.engagement_id}"
        if self._phase_change_suspected(data):
            ir.async_create_issue(
                self.hass,
                DOMAIN,
                issue_id,
                is_fixable=True,
                severity=ir.IssueSeverity.WARNING,
                translation_key="phase_change",
                translation_placeholders={"team_name": self.team_name},
                data={"entry_id": self.config_entry.entry_id},
            )
        else:
            ir.async_delete_issue(self.hass, DOMAIN, issue_id)

    def _check_token_refresh_health(self) -> None:
        """Raise or clear a repair issue for a persistently failing token refresh.

        When the current token is rejected (HTTP 401/403) and the dynamic
        `/items/configuration` refresh fails repeatedly, raising a repair
        issue surfaces the breakage in the UI instead of leaving only a
        `_LOGGER.warning` and `UpdateFailed`. Clears automatically once an
        authenticated request or token refresh succeeds.
        """
        issue_id = f"token_refresh_failing_{self.engagement_id}"
        # In tests, `self.client` is commonly swapped for a bare AsyncMock()
        # without this attribute set, which would return a Mock rather
        # than an int here -- guard against that instead of assuming a
        # real FFBBClient.
        failures = getattr(self.client, "token_refresh_failures", 0)
        if not isinstance(failures, int):
            failures = 0
        if failures >= TOKEN_REFRESH_FAILURE_THRESHOLD:
            ir.async_create_issue(
                self.hass,
                DOMAIN,
                issue_id,
                is_fixable=False,
                severity=ir.IssueSeverity.WARNING,
                translation_key="token_refresh_failing",
                translation_placeholders={"team_name": self.team_name},
            )
        else:
            ir.async_delete_issue(self.hass, DOMAIN, issue_id)

    def _handle_not_found(self) -> None:
        """Track a 404 from the FFBB API and raise a repair issue once it
        has persisted for the configured number of days (3 by default).

        Scoped to FFBBNotFoundError specifically -- not FFBBConnectionError
        or the generic FFBBApiError -- because a 404 on the tracked
        poule/engagement is the concrete signal that the FFBB has
        reassigned IDs for a new season. A network error or a 500 from the
        API says nothing about whether the team still exists, so those
        must not count towards this threshold.
        """
        now = dt_util.utcnow()
        if self._not_found_since is None:
            self._not_found_since = now
            return

        if now - self._not_found_since >= self._phase_change_after:
            # async_create_issue is idempotent: re-raising the same
            # issue_id on every subsequent failed refresh just refreshes
            # it in place rather than duplicating it.
            ir.async_create_issue(
                self.hass,
                DOMAIN,
                f"season_rollover_{self.engagement_id}",
                is_fixable=True,
                severity=ir.IssueSeverity.WARNING,
                translation_key="season_rollover",
                translation_placeholders={"team_name": self.team_name},
                data={"entry_id": self.config_entry.entry_id},
            )

    def _clear_not_found_issue(self) -> None:
        """Reset the not-found tracker and remove the repair issue, if any.

        Called on every successful refresh, so a team that comes back
        (the 404 was transient, or the user reconfigured to new IDs)
        automatically clears the issue without any manual step. Always
        deletes the issue even if the persisted 404 timestamp is missing.
        """
        if self._not_found_since is not None:
            self._not_found_since = None
        ir.async_delete_issue(
            self.hass, DOMAIN, f"season_rollover_{self.engagement_id}"
        )

    async def async_refresh_now(self) -> None:
        """Refresh on the user's request, ignoring the 45 s shared cache.

        Used by the Refresh button and action. Without this, pressing it right
        after a poll got the very same cached answer back and appeared to do
        nothing. It still goes through the debouncer, so pressing it
        repeatedly cannot flood the API.
        """
        self._bypass_cache = True
        await self.async_request_refresh()

    async def _async_fetch_poule_data(self) -> dict[str, Any]:
        """Fetch poule data, reusing a very recent fetch from a sibling team.

        Several config entries can point at the same poule_id (e.g. two age
        groups of the same club engaged in the same pool). This avoids
        firing near-duplicate requests at the FFBB API within the same
        refresh window.
        """
        cache = _get_poule_cache(self.hass, self.poule_id)
        failures_before = cache.failure_seq
        bypass_cache, self._bypass_cache = self._bypass_cache, False
        async with cache.lock:
            now = dt_util.utcnow()
            data = cache.data
            if (
                bypass_cache
                or data is None
                or cache.fetched_at is None
                or (now - cache.fetched_at) > _POULE_CACHE_TTL
            ):
                data = await self._async_fetch_fresh_poule(cache, now, failures_before)

            data = await self._async_recheck_missing_results(data, cache)
            cache.data = data
            self.pending_results = [
                self._summarize_pending(match, age)
                for match, age in self._find_pending_results(data)
            ]
            return data

    async def _async_fetch_fresh_poule(
        self, cache: _PouleCacheEntry, now: datetime, failures_before: int
    ) -> dict[str, Any]:
        """Query the API for the poule and store the answer in the shared cache.

        Called with the cache lock held. `failures_before` is the cache's
        failure count when this refresh started waiting for the lock: if it
        changed, a fetch that this refresh was queued behind has failed, and
        the same request would only wait for the same timeout again, so that
        failure is raised straight away. A refresh that starts after the
        failure always queries the API itself, so retrying (the Refresh
        button, the next poll) is never blocked.
        """
        if cache.failure_seq != failures_before and cache.failure_type is not None:
            raise cache.failure_type(cache.failure_message)

        try:
            data = await self.client.get_poule_data(self.poule_id)
        except FFBBApiError as err:
            cache.failure_seq += 1
            cache.failure_type = type(err)
            cache.failure_message = str(err)
            raise

        cache.failure_type = None
        self.last_api_fetch_at = now
        cache.data = data
        cache.fetched_at = now
        return data

    def _find_pending_results(
        self, data: dict[str, Any], min_age: timedelta | None = None
    ) -> list[tuple[dict[str, Any], timedelta]]:
        """Return the tracked team's matches that should have a result by now.

        A match counts when it has no published result and started between
        `min_age` (STALE_RESULT_MIN_AGE_HOURS by default) and
        STALE_RESULT_MAX_AGE_DAYS ago. Younger matches are simply still
        waiting for the club to enter the score; older ones are most likely
        cancelled or forfeited, and would trigger the safety net needlessly
        for weeks.
        """
        now = dt_util.utcnow()
        if min_age is None:
            min_age = timedelta(hours=STALE_RESULT_MIN_AGE_HOURS)
        max_age = timedelta(days=STALE_RESULT_MAX_AGE_DAYS)
        pending: list[tuple[dict[str, Any], timedelta]] = []
        for match in data.get("rencontres") or []:
            if not isinstance(match, dict) or _is_played(match):
                continue
            eq1_id = _engagement_id(match.get("idEngagementEquipe1"))
            eq2_id = _engagement_id(match.get("idEngagementEquipe2"))
            if self.engagement_id not in (eq1_id, eq2_id):
                continue
            # A bye round has no opposing team: there is no result to wait for.
            if eq1_id == self.engagement_id:
                opponent_id, opponent_name = eq2_id, _opt_str(match.get("nomEquipe2"))
            else:
                opponent_id, opponent_name = eq1_id, _opt_str(match.get("nomEquipe1"))
            if not opponent_id and not opponent_name:
                continue
            match_dt = _parse_ffbb_datetime(match.get("date_rencontre"))
            if match_dt is None:
                continue
            age = now - match_dt
            if min_age <= age <= max_age:
                pending.append((match, age))
        return pending

    @staticmethod
    def _summarize_pending(match: dict[str, Any], age: timedelta) -> dict[str, Any]:
        """Describe a match still lacking a result, for the diagnostics."""
        return {
            "match_number": str_or_empty(match.get("numero")),
            "round": str_or_empty(match.get("numeroJournee")),
            "date": match.get("date_rencontre"),
            "age_hours": round(age.total_seconds() / 3600, 1),
            "joue": match.get("joue"),
            "resultatEquipe1": match.get("resultatEquipe1"),
            "resultatEquipe2": match.get("resultatEquipe2"),
        }

    async def _async_recheck_missing_results(
        self, data: dict[str, Any], cache: _PouleCacheEntry | None = None
    ) -> dict[str, Any]:
        """Check, with a differently formulated request, that results are not missing.

        Safety net against an outdated answer: the FFBB API once kept serving,
        for one request shape, a poule snapshot that predated the published
        scores (and a schedule change) while answering correctly for another.
        If a match of the tracked team should have a result by now (see
        _find_pending_results), ask again with FFBBClient.get_poule_data's
        `refresh` variant and keep that answer if it holds more results.

        Runs at most once per STALE_RECHECK_EARLY_INTERVAL_MINUTES while a
        match is under STALE_RECHECK_EARLY_WINDOW_HOURS old, and once per
        STALE_RECHECK_MIN_INTERVAL_MINUTES after that. Never raises: on any
        API error the original answer is kept.
        """
        # A match that has just finished is checked early and often (see
        # STALE_RECHECK_EARLY_* in const.py); an older one, hourly.
        early_min_age = timedelta(minutes=STALE_RECHECK_EARLY_MIN_AGE_MINUTES)
        pending = self._find_pending_results(data, min_age=early_min_age)
        if not pending:
            return data

        early_window = timedelta(hours=STALE_RECHECK_EARLY_WINDOW_HOURS)
        interval = (
            timedelta(minutes=STALE_RECHECK_EARLY_INTERVAL_MINUTES)
            if any(age < early_window for _, age in pending)
            else timedelta(minutes=STALE_RECHECK_MIN_INTERVAL_MINUTES)
        )

        now = dt_util.utcnow()
        poule_cache = cache or _get_poule_cache(self.hass, self.poule_id)
        last_recheck = max(
            (
                ts
                for ts in (self.last_recheck_at, poule_cache.last_recheck_at)
                if ts is not None
            ),
            default=None,
        )
        if last_recheck is not None and now - last_recheck < interval:
            return data

        self.last_recheck_at = now
        poule_cache.last_recheck_at = now
        self.stale_recheck_attempts += 1
        try:
            fresher = await self.client.get_poule_data(
                self.poule_id,
                refresh=max(1, int(now.timestamp() // _RECHECK_BUCKET_SECONDS)),
            )
        except FFBBApiError as err:
            self.last_recheck_outcome = "failed"
            _LOGGER.debug(
                "Recheck of pool %s after a missing result failed: %s",
                self.poule_id,
                err,
            )
            return data

        gained = _count_results(fresher) - _count_results(data)
        resolved_pending = len(pending) - len(
            self._find_pending_results(fresher, min_age=early_min_age)
        )
        if gained > 0 or resolved_pending > 0:
            self.stale_responses_detected += 1
            detail = (
                f"+{gained} result(s)"
                if gained > 0
                else f"{resolved_pending} rescheduled/cleared"
            )
            self.last_recheck_outcome = f"fresher_response_used ({detail})"
            _LOGGER.info(
                "The FFBB API returned an outdated response for pool %s (%s); "
                "a differently formulated request returned the up-to-date data "
                "and is used instead",
                self.poule_id,
                detail,
            )
            return fresher

        self.last_recheck_outcome = "no_difference"
        return data

    def _is_match_live(self, data: FFBBTeamData) -> bool:
        """Return True while the next match is starting soon or awaiting its result.

        This is the *polling* window: it opens LIVE_WINDOW_BEFORE_MINUTES before
        kick-off so the schedule and the result are fetched often. It is not
        what the "match in progress" sensor shows, see _is_match_in_progress.
        """
        candidate = data.next_match
        if not candidate or not candidate.match_date:
            return False

        now = dt_util.utcnow()
        time_until = candidate.match_date - now

        starting_soon = (
            timedelta(0) <= time_until <= timedelta(minutes=LIVE_WINDOW_BEFORE_MINUTES)
        )
        return starting_soon or self._is_match_in_progress(data)

    def _is_match_in_progress(self, data: FFBBTeamData) -> bool:
        """Return True from kick-off until the result is published.

        Capped at the configured after-match window when the result never
        comes. Never True before the match has started.
        """
        candidate = data.next_match
        if not candidate or not candidate.match_date or candidate.is_played:
            return False

        time_since = dt_util.utcnow() - candidate.match_date
        return (
            timedelta(0) <= time_since <= timedelta(hours=self._live_window_after_hours)
        )

    def _next_live_boundary(self, data: FFBBTeamData) -> timedelta | None:
        """Time left until the next moment a live state of the next match changes.

        Those moments are the opening of the polling window
        (LIVE_WINDOW_BEFORE_MINUTES before kick-off), the kick-off itself (the
        "match in progress" sensor turns on) and the end of the after-match
        window. None when all of them are already past (or there is no dated
        match).
        """
        candidate = data.next_match
        if not candidate or not candidate.match_date:
            return None

        now = dt_util.utcnow()
        moments = (
            candidate.match_date - timedelta(minutes=LIVE_WINDOW_BEFORE_MINUTES),
            candidate.match_date,
            candidate.match_date + timedelta(hours=self._live_window_after_hours),
        )
        upcoming = [moment - now for moment in moments if moment > now]
        return min(upcoming) if upcoming else None

    def _compute_update_interval(self, data: FFBBTeamData) -> timedelta:
        """Shorten the polling interval automatically around match time.

        The user-configured interval (default 60 min) is fine most of the
        time. When live polling is enabled and next_match is approaching,
        or when it has already started and remains unplayed (awaiting published
        results within the configured window), switch to live scan interval.

        Whatever the interval, the next refresh is also pulled forward to the
        next change of state (see _next_live_boundary). The "match in progress"
        sensor is only recomputed when the coordinator refreshes, so with a
        60 min interval it could change up to an hour late.
        """
        interval = timedelta(minutes=self._base_interval_minutes)
        if self._live_polling_enabled and self._is_match_live(data):
            interval = timedelta(minutes=self._live_scan_interval)

        boundary = self._next_live_boundary(data)
        if boundary is not None:
            # A few seconds past the boundary so the check at wake-up is
            # already on the right side of it; never wake up in a tight loop.
            wake_up = max(boundary + _LIVE_BOUNDARY_MARGIN, _MIN_BOUNDARY_WAKE_UP)
            interval = min(interval, wake_up)
        return interval

    def _failure_retry_interval(self) -> timedelta:
        """Delay before the next attempt after a failed refresh.

        Outside the live window (or before any data was loaded) there is
        nothing to gain from retrying early: use the base interval. Inside it,
        retry on a ladder -- the live interval, then FAILURE_BACKOFF_STEPS_MINUTES
        -- and go back to the base interval once the ladder is exhausted, so a
        real outage is not hammered. The result is never later than the next
        change of live state, and never longer than the base interval.
        """
        base = timedelta(minutes=self._base_interval_minutes)
        if self.data is None:
            return base
        fast = self._compute_update_interval(self.data)
        if fast >= base:
            return base
        steps = (fast, *(timedelta(minutes=m) for m in FAILURE_BACKOFF_STEPS_MINUTES))
        if self._consecutive_failures > len(steps):
            return base
        interval = min(max(fast, steps[self._consecutive_failures - 1]), base)
        boundary = self._next_live_boundary(self.data)
        if boundary is not None:
            interval = min(
                interval, max(boundary + _LIVE_BOUNDARY_MARGIN, _MIN_BOUNDARY_WAKE_UP)
            )
        return interval

    @property
    def is_match_in_progress(self) -> bool:
        """Whether the tracked team's next match has started and has no result yet.

        Exposed for the "match in progress" binary sensor. Independent of
        whether live_polling is enabled in options, since it's a factual
        statement about the match, not a polling-speed decision.
        """
        if not self.data:
            return False
        return self._is_match_in_progress(self.data)

    @property
    def is_game_day(self) -> bool:
        """Whether the tracked team has a match scheduled today (local time).

        Exposed for the "game day" binary sensor. Deliberately date-only (no
        time window) so it flips on at local midnight, unlike
        is_match_in_progress which starts at kick-off.

        Looks at every dated fixture of the team rather than at next_match:
        next_match moves on to the following match as soon as the result is
        published, or once the grace period after kick-off has elapsed, which
        would switch the sensor off in the middle of the match day. A bye
        round has no opponent and is not a match day.
        """
        if not self.data:
            return False
        today = dt_util.now().date()
        return any(
            match.match_date is not None
            and not match.is_exempt
            and dt_util.as_local(match.match_date).date() == today
            for match in self.data.fixtures
        )

    @property
    def result_grace_hours(self) -> float:
        """Hours after its start during which an unplayed match is still "next".

        Never shorter than NEXT_MATCH_GRACE_HOURS, and as long as the live
        window after the match. Published on the next match date sensor so the
        Lovelace card applies the very same period.
        """
        hours: float = max(NEXT_MATCH_GRACE_HOURS, self._live_window_after_hours)
        return hours

    def _next_match_cutoff(self, now: datetime) -> datetime:
        """Oldest start time an unplayed match may have and still be upcoming."""
        return now - timedelta(hours=self.result_grace_hours)

    def upcoming_matches(self, data: FFBBTeamData) -> list[MatchDetails]:
        """Return the fixtures that are still to come, in calendar order.

        Same rule as `next_match`: unplayed, not a bye round, and not left
        behind past the grace window (a postponed match never rescheduled).
        A match with no date yet is kept, as it is still to be played.
        """
        cutoff = self._next_match_cutoff(dt_util.utcnow())
        return [
            match
            for match in data.fixtures
            if not match.is_played
            and not match.is_exempt
            and (match.match_date is None or match.match_date >= cutoff)
        ]

    def _process_poule_data(self, data: dict[str, Any]) -> FFBBTeamData:
        """Parse matches and standings for the tracked team."""
        poule_name = _opt_str(data.get("nom")) or ""
        # Anything that is not a list of objects is dropped rather than left to
        # crash the whole refresh on a single malformed entry.
        raw_matches = _dict_items(data.get("rencontres"))
        raw_standings = _dict_items(data.get("classements"))
        base_url = self.client.base_url if self.client else None

        engagement_to_code: dict[str, str] = {}
        # Same fallback as engagement_to_code below: a classement row's own
        # idEngagement.idOrganisme sometimes lacks (or flattens away) the
        # nested org dict a logo id lives in, so this is built from the
        # rencontres' org objects -- which always carry it when the club
        # has one registered -- and consulted only when the row itself
        # doesn't have it.
        engagement_to_logo: dict[str, str] = {}
        # The logo of the *team* (the engagement) is the one the FFBB website
        # shows, and the one preferred here; the logo of the club (the
        # organisme) only fills in when a team has none of its own. A club
        # can have no logo registered while its team does.
        engagement_to_team_logo: dict[str, str] = {}
        for match in raw_matches:
            for side in ("1", "2"):
                raw_eng = match.get(f"idEngagementEquipe{side}")
                eng_id = _engagement_id(raw_eng)
                team_logo = _logo_id(as_dict(raw_eng).get("logo"))
                if eng_id and team_logo:
                    engagement_to_team_logo[eng_id] = team_logo
            raw_org1 = match.get("idOrganismeEquipe1")
            if isinstance(raw_org1, dict):
                eng1_id = _engagement_id(match.get("idEngagementEquipe1"))
                if eng1_id and raw_org1.get("code"):
                    engagement_to_code[eng1_id] = str(raw_org1["code"])
                org1_logo = _logo_id(raw_org1.get("logo"))
                if eng1_id and org1_logo:
                    engagement_to_logo[eng1_id] = org1_logo

            raw_org2 = match.get("idOrganismeEquipe2")
            if isinstance(raw_org2, dict):
                eng2_id = _engagement_id(match.get("idEngagementEquipe2"))
                if eng2_id and raw_org2.get("code"):
                    engagement_to_code[eng2_id] = str(raw_org2["code"])
                org2_logo = _logo_id(raw_org2.get("logo"))
                if eng2_id and org2_logo:
                    engagement_to_logo[eng2_id] = org2_logo

        team_matches: list[MatchDetails] = []
        for match in raw_matches:
            eq1_id = _engagement_id(match.get("idEngagementEquipe1"))
            eq2_id = _engagement_id(match.get("idEngagementEquipe2"))

            if self.engagement_id not in (eq1_id, eq2_id):
                continue

            parsed_match = self._parse_match(
                match, eq1_id == self.engagement_id, engagement_to_code
            )
            team_matches.append(parsed_match)

        team_matches.sort(key=_fixture_sort_key)

        now = dt_util.utcnow()
        last_match: MatchDetails | None = None
        next_match: MatchDetails | None = None

        # How long after its scheduled start an unplayed match remains the
        # "next match". It must be at least as long as the live window the
        # user configured: _is_match_live() only looks at next_match, so a
        # shorter grace period would drop the match (and fast polling) before
        # the window the user asked for has elapsed. The grace period is also
        # never shorter than NEXT_MATCH_GRACE_HOURS, so a short live window
        # (1-2 h) doesn't make the match vanish from the sensors early.
        next_match_cutoff = self._next_match_cutoff(now)

        for fixture in team_matches:
            if fixture.is_exempt:
                # A bye round has no opponent: it must not take the place of the
                # last match (even if the API flags it as played) nor of the next
                # real match, nor linger as one.
                continue
            if fixture.is_played:
                last_match = fixture
            elif next_match is None and (
                fixture.match_date is None or fixture.match_date >= next_match_cutoff
            ):
                next_match = fixture

        # Architectural choice: if no unplayed match falls within the normal
        # grace window (see next_match_cutoff above) (e.g. a postponed/cancelled match left unplayed
        # far in the past, with no newer fixture yet scheduled), fall back to
        # the earliest unplayed match regardless of date. Showing a possibly
        # stale next_match is preferable to leaving the sensor at None, which
        # users read as a broken entity rather than an awaiting-reschedule state.
        if next_match is None:
            next_match = next(
                (
                    match
                    for match in team_matches
                    if not match.is_played and not match.is_exempt
                ),
                None,
            )
            if next_match is not None:
                next_match.is_stale = True

        team_standing: TeamStanding | None = None
        parsed_standings: list[dict[str, Any]] = []

        for row in raw_standings:
            raw_engagement = row.get("idEngagement")
            club_code: str | None = None
            club_logo_id: str | None = None
            team_logo_id: str | None = None
            if isinstance(raw_engagement, dict):
                row_engagement_id = str_or_empty(raw_engagement.get("id"))
                team_label = (
                    _opt_str(raw_engagement.get("nom"))
                    or _opt_str(row.get("nomEquipe"))
                    or "N/A"
                )
                team_logo_id = _logo_id(raw_engagement.get("logo"))
                raw_org = raw_engagement.get("idOrganisme")
                if isinstance(raw_org, dict) and raw_org.get("code"):
                    club_code = str(raw_org["code"])
                if isinstance(raw_org, dict):
                    club_logo_id = _logo_id(raw_org.get("logo"))
            elif raw_engagement is not None:
                row_engagement_id = _engagement_id(raw_engagement)
                team_label = _opt_str(row.get("nomEquipe")) or "N/A"
            else:
                # No engagement at all: this is the bye line ("EXEMPT") of a
                # pool with an odd number of teams, named like the bye
                # rounds of the calendar rather than "N/A".
                row_engagement_id = ""
                team_label = _opt_str(row.get("nomEquipe")) or "Exempt"

            if not club_code and row_engagement_id:
                club_code = engagement_to_code.get(row_engagement_id)
            if not club_logo_id and row_engagement_id:
                club_logo_id = engagement_to_logo.get(row_engagement_id)
            if not team_logo_id and row_engagement_id:
                team_logo_id = engagement_to_team_logo.get(row_engagement_id)

            # Architectural choice: sanitize Directus string numbers into native integers
            # to guarantee compatibility with Home Assistant sensor state classes (measurement)
            # and avoid operand TypeError during math operations.
            pos = _safe_int(row.get("position"))
            pts = _safe_int(row.get("points"))
            played = _safe_int(row.get("matchJoues"))
            won = _safe_int(row.get("gagnes"))
            lost = _safe_int(row.get("perdus"))
            # Confirmed readable by the public Directus role by directly
            # querying the API (fields=classements.*, same token used
            # elsewhere in this file): it's real data, not derived.
            draws = _safe_int(row.get("nuls"))
            initial_points = _safe_int(row.get("pointsInitiaux"))
            forfeits = _safe_int(row.get("nombreForfaits"))
            defaults = _safe_int(row.get("nombreDefauts"))
            referee_penalties = _safe_int(row.get("penalitesArbitrage"))
            coach_penalties = _safe_int(row.get("penalitesEntraineur"))
            total_penalties = _safe_int(row.get("penalites"))
            points_for = _safe_int(row.get("paniersMarques"))
            points_against = _safe_int(row.get("paniersEncaisses"))
            points_diff = _safe_int(row.get("difference"))
            quotient = row.get("quotient")

            standing_url = _build_team_url(club_code, row_engagement_id)
            standing_logo_url = _build_logo_url(base_url, team_logo_id or club_logo_id)

            if row_engagement_id == self.engagement_id and self.custom_team_name:
                team_label = self.custom_team_name

            standing_entry = {
                "position": pos,
                "engagement_id": row_engagement_id or None,
                "team_name": team_label,
                "points": pts,
                "played": played,
                "won": won,
                "lost": lost,
                "draws": draws,
                "initial_points": initial_points,
                "irregularities": initial_points,
                "forfeits": forfeits,
                "defaults": defaults,
                "referee_penalties": referee_penalties,
                "coach_penalties": coach_penalties,
                "total_penalties": total_penalties,
                "points_for": points_for,
                "points_against": points_against,
                "points_diff": points_diff,
                "quotient": quotient,
                "url": standing_url,
                "team_url": standing_url,
                "logo_url": standing_logo_url,
            }
            parsed_standings.append(standing_entry)

            if row_engagement_id == self.engagement_id:
                team_standing = TeamStanding(
                    position=pos,
                    points=pts,
                    played=played,
                    won=won,
                    lost=lost,
                    raw=row,
                )

        return FFBBTeamData(
            engagement_id=self.engagement_id,
            poule_id=self.poule_id,
            team_name=self.team_name,
            competition_name=self.competition_name,
            poule_name=poule_name,
            next_match=next_match,
            last_match=last_match,
            team_standing=team_standing,
            standings=parsed_standings,
            fixtures=team_matches,
        )

    def _parse_match(
        self,
        match: dict[str, Any],
        is_home: bool,
        engagement_to_code: dict[str, str] | None = None,
    ) -> MatchDetails:
        """Parse raw match dictionary into a MatchDetails structure."""
        match_id = str_or_empty(match.get("id"))
        match_number = str_or_empty(match.get("numero"))
        round_number = str_or_empty(match.get("numeroJournee"))
        match_date = _parse_ffbb_datetime(match.get("date_rencontre"))

        score1 = _safe_int(match.get("resultatEquipe1"))
        score2 = _safe_int(match.get("resultatEquipe2"))
        is_played = _is_played(match)

        eq1_id = _engagement_id(match.get("idEngagementEquipe1"))
        eq2_id = _engagement_id(match.get("idEngagementEquipe2"))

        org_eq1 = as_dict(match.get("idOrganismeEquipe1"))
        org_eq2 = as_dict(match.get("idOrganismeEquipe2"))

        code_map = engagement_to_code or {}

        if is_home:
            team_name = (
                self.custom_team_name
                or _opt_str(match.get("nomEquipe1"))
                or self.official_team_name
            )
            raw_opponent_name = _opt_str(match.get("nomEquipe2"))
            opponent_name = raw_opponent_name or "Adversaire"
            opponent_org = org_eq2
            team_org = org_eq1
            team_logo_id = _logo_id(
                as_dict(match.get("idEngagementEquipe1")).get("logo")
            )
            opponent_logo_id = _logo_id(
                as_dict(match.get("idEngagementEquipe2")).get("logo")
            )
            team_score = score1
            opponent_score = score2
            opponent_engagement_id = eq2_id
        else:
            team_name = (
                self.custom_team_name
                or _opt_str(match.get("nomEquipe2"))
                or self.official_team_name
            )
            raw_opponent_name = _opt_str(match.get("nomEquipe1"))
            opponent_name = raw_opponent_name or "Adversaire"
            opponent_org = org_eq1
            team_org = org_eq2
            team_logo_id = _logo_id(
                as_dict(match.get("idEngagementEquipe2")).get("logo")
            )
            opponent_logo_id = _logo_id(
                as_dict(match.get("idEngagementEquipe1")).get("logo")
            )
            team_score = score2
            opponent_score = score1
            opponent_engagement_id = eq1_id

        # A bye round ("EXEMPT" on the FFBB site) has no opposing team at all:
        # no engagement and no team name. It is still a scheduled fixture, so it
        # is kept everywhere a match is; it is only flagged and named "Exempt".
        is_exempt = not opponent_engagement_id and not raw_opponent_name
        if is_exempt:
            opponent_name = "Exempt"

        base_url = self.client.base_url if self.client else None
        # The team's own logo first (what the FFBB website shows), the club's
        # logo only when the team has none.
        team_logo_url = _build_logo_url(
            base_url, team_logo_id or _logo_id(team_org.get("logo"))
        )
        opponent_logo_url = _build_logo_url(
            base_url, opponent_logo_id or _logo_id(opponent_org.get("logo"))
        )

        team_code = team_org.get("code") or code_map.get(self.engagement_id)
        opponent_code = opponent_org.get("code") or code_map.get(opponent_engagement_id)

        team_url = _build_team_url(team_code, self.engagement_id)
        opponent_url = _build_team_url(opponent_code, opponent_engagement_id)

        result: str | None = None
        if is_played and team_score is not None and opponent_score is not None:
            if team_score > opponent_score:
                result = "win"
            elif team_score < opponent_score:
                result = "loss"
            else:
                result = "draw"

        salle = as_dict(match.get("salle"))
        commune = as_dict(salle.get("commune"))

        return MatchDetails(
            match_id=match_id,
            match_number=match_number,
            round_number=round_number,
            match_date=match_date,
            is_home=is_home,
            team_name=team_name,
            opponent_name=opponent_name,
            opponent_club_id=_opt_str(opponent_org.get("id")),
            is_played=is_played,
            team_score=team_score,
            opponent_score=opponent_score,
            result=result,
            gym_name=_opt_str(salle.get("libelle") or salle.get("nom")),
            gym_address=_opt_str(salle.get("adresse")),
            gym_postal_code=_opt_str(commune.get("codePostal")),
            gym_city=_opt_str(commune.get("libelle")),
            team_logo_url=team_logo_url,
            opponent_logo_url=opponent_logo_url,
            raw=match,
            team_url=team_url,
            opponent_url=opponent_url,
            opponent_engagement_id=opponent_engagement_id,
            is_exempt=is_exempt,
        )
