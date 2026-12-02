"""The FFBB Tracker integration."""

from __future__ import annotations

import logging
from typing import Any

import voluptuous as vol
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, ServiceCall, SupportsResponse
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.typing import ConfigType

from .api import FFBBClient, FFBBRateLimiter
from .const import CONF_ENGAGEMENT_ID, CONF_POULE_ID, DOMAIN
from .coordinator import (
    FFBBDataUpdateCoordinator,
    _async_load_not_found,
    delete_team_issues,
    drop_unused_poule_cache,
    forget_not_found,
    str_or_empty,
)

_LOGGER = logging.getLogger(__name__)

PLATFORMS: list[Platform] = [
    Platform.SENSOR,
    Platform.CALENDAR,
    Platform.BUTTON,
    Platform.BINARY_SENSOR,
    Platform.EVENT,
]

SERVICE_REFRESH = "refresh"
SERVICE_GET_NEXT_MATCHES = "get_next_matches"
SERVICE_GET_STANDINGS = "get_standings"

SERVICE_NEXT_MATCHES_SCHEMA = vol.Schema(
    {
        vol.Optional("entry_id"): cv.string,
        vol.Optional("limit", default=3): vol.All(
            vol.Coerce(int), vol.Range(min=1, max=20)
        ),
    }
)

SERVICE_STANDINGS_SCHEMA = vol.Schema(
    {
        vol.Optional("entry_id"): cv.string,
    }
)

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

type FFBBConfigEntry = ConfigEntry[FFBBDataUpdateCoordinator]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Register the integration's actions once, independently of any team.

    Home Assistant's `action-setup` rule: actions belong in `async_setup`,
    not `async_setup_entry`. Registered here they exist from startup on and
    are never removed, so an automation calling one validates even while no
    team is loaded, and a reload (every options change) never opens a
    window where the action is missing. Handlers resolve their target
    entries at call time (see `_resolve_target_entries`).
    """
    async_setup_services(hass)
    return True


def get_rate_limiter(hass: HomeAssistant) -> FFBBRateLimiter:
    """Return the shared rate limiter instance for the integration domain.

    Public (no leading underscore) because it is also used by config_flow.py
    to throttle club/engagement searches during setup and reconfiguration,
    so that every FFBBClient instance created anywhere in the integration
    shares the same request pacing, instead of only the coordinators.
    """
    domain_data: dict[str, Any] = hass.data.setdefault(DOMAIN, {})
    if "_rate_limiter" not in domain_data:
        domain_data["_rate_limiter"] = FFBBRateLimiter()
    rate_limiter: FFBBRateLimiter = domain_data["_rate_limiter"]
    return rate_limiter


async def async_setup_entry(hass: HomeAssistant, entry: FFBBConfigEntry) -> bool:
    """Set up FFBB Tracker from a config entry."""
    session = async_get_clientsession(hass)
    rate_limiter = get_rate_limiter(hass)
    client = FFBBClient(session, rate_limiter=rate_limiter)

    coordinator = FFBBDataUpdateCoordinator(hass, client, entry)
    await coordinator.async_config_entry_first_refresh()

    entry.runtime_data = coordinator

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    return True


async def async_unload_entry(hass: HomeAssistant, entry: FFBBConfigEntry) -> bool:
    """Unload a config entry.

    The actions stay registered (see `async_setup`) and the shared rate
    limiter in `hass.data` is kept, so request pacing survives a reload.
    Only this team's cached poule payload is dropped, and only if no other
    loaded team still tracks the same poule.
    """
    if unload_ok := await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        drop_unused_poule_cache(
            hass,
            str_or_empty(entry.data.get(CONF_POULE_ID)),
            exclude_entry_id=entry.entry_id,
        )

    return unload_ok


async def async_remove_entry(hass: HomeAssistant, entry: FFBBConfigEntry) -> None:
    """Forget the saved 404 streak and repair alerts of a removed team."""
    engagement_id = str_or_empty(entry.data.get(CONF_ENGAGEMENT_ID))
    poule_id = str_or_empty(entry.data.get(CONF_POULE_ID))
    await _async_load_not_found(hass)
    forget_not_found(hass, engagement_id, poule_id)
    delete_team_issues(hass, engagement_id)


def _resolve_target_entries(
    hass: HomeAssistant, target_entry_id: str | None
) -> list[FFBBConfigEntry]:
    """Return the config entries a service call should act on.

    With no `entry_id`, every tracked team is targeted; handlers skip those
    that are not loaded. With an `entry_id` that matches nothing -- typo,
    stale reference from an old automation, entry since removed -- or whose
    team is not loaded (setup failed or in progress, or mid-reload), raise
    instead of silently returning an empty/no-op result, so the mistake is
    visible where it was made (the automation/script call) rather than
    showing up as "nothing happened".
    """
    entries: list[FFBBConfigEntry] = hass.config_entries.async_entries(DOMAIN)
    if target_entry_id is None:
        return entries

    matched = [entry for entry in entries if entry.entry_id == target_entry_id]
    if not matched:
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="entry_not_found",
            translation_placeholders={"entry_id": target_entry_id},
        )
    # HA removes `runtime_data` when an entry is unloaded and only sets it
    # once setup succeeded, so its absence means "not loaded".
    if getattr(matched[0], "runtime_data", None) is None:
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="entry_not_loaded",
            translation_placeholders={"entry_id": target_entry_id},
        )
    return matched


def async_setup_services(hass: HomeAssistant) -> None:
    """Register FFBB Tracker integration actions."""
    if hass.services.has_service(DOMAIN, SERVICE_REFRESH):
        return

    async def handle_refresh(call: ServiceCall) -> None:
        """Handle manual coordinator data refresh."""
        target_entry_id = call.data.get("entry_id")
        entries = _resolve_target_entries(hass, target_entry_id)

        refreshed_poules: set[str] = set()
        for entry in entries:
            coordinator = getattr(entry, "runtime_data", None)
            if coordinator:
                if coordinator.poule_id in refreshed_poules:
                    # A sibling team in the same pool just bypassed the cache:
                    # reuse its fresh payload instead of duplicating API calls.
                    await coordinator.async_request_refresh()
                else:
                    refreshed_poules.add(coordinator.poule_id)
                    await coordinator.async_refresh_now()

    async def handle_get_next_matches(call: ServiceCall) -> dict[str, Any]:
        """Handle returning upcoming matches as action response."""
        target_entry_id = call.data.get("entry_id")
        limit = call.data.get("limit", 3)
        entries = _resolve_target_entries(hass, target_entry_id)

        results: list[dict[str, Any]] = []
        for entry in entries:
            coordinator = getattr(entry, "runtime_data", None)
            if not coordinator or not coordinator.data:
                continue

            upcoming = [
                {
                    "date": match.match_date.isoformat() if match.match_date else None,
                    "team": match.team_name,
                    "opponent": match.opponent_name,
                    "is_home": match.is_home,
                    "gym": match.gym_name,
                    "address": match.gym_address,
                    "postal_code": match.gym_postal_code,
                    "city": match.gym_city,
                    "formatted_address": match.formatted_address,
                }
                for match in coordinator.upcoming_matches(coordinator.data)[:limit]
            ]

            results.append(
                {
                    "team_name": coordinator.data.team_name,
                    "competition": coordinator.data.competition_name,
                    "matches": upcoming,
                }
            )

        return {"teams": results}

    async def handle_get_standings(call: ServiceCall) -> dict[str, Any]:
        """Handle returning pool standings as action response."""
        target_entry_id = call.data.get("entry_id")
        entries = _resolve_target_entries(hass, target_entry_id)

        results: list[dict[str, Any]] = []
        for entry in entries:
            coordinator = getattr(entry, "runtime_data", None)
            if not coordinator or not coordinator.data:
                continue

            results.append(
                {
                    "team_name": coordinator.data.team_name,
                    "competition": coordinator.data.competition_name,
                    "poule": coordinator.data.poule_name,
                    "standings": coordinator.data.standings,
                }
            )

        return {"standings": results}

    hass.services.async_register(
        DOMAIN,
        SERVICE_REFRESH,
        handle_refresh,
        schema=vol.Schema({vol.Optional("entry_id"): cv.string}),
    )

    hass.services.async_register(
        DOMAIN,
        SERVICE_GET_NEXT_MATCHES,
        handle_get_next_matches,
        schema=SERVICE_NEXT_MATCHES_SCHEMA,
        supports_response=SupportsResponse.ONLY,
    )

    hass.services.async_register(
        DOMAIN,
        SERVICE_GET_STANDINGS,
        handle_get_standings,
        schema=SERVICE_STANDINGS_SCHEMA,
        supports_response=SupportsResponse.ONLY,
    )
