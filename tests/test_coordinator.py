"""Tests for the FFBB Tracker DataUpdateCoordinator.

These tests target the pure parsing logic (_process_poule_data,
_parse_match), the live-polling speedup logic, and the poule cache shared
across coordinators tracking the same pool. They exist primarily to catch
silent breakage: if the Directus API response schema changes (field
renamed, nesting changed), matches would simply stop matching the tracked
engagement_id and every sensor would silently show `unknown` with no error
raised anywhere. This suite pins down the exact field names the parser
depends on so such a regression fails loudly in CI instead of in a user's
log.
"""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, call

import pytest
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.update_coordinator import UpdateFailed
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_time_changed,
)

from custom_components.ffbb_tracker.api import (
    FFBBApiError,
    FFBBConnectionError,
    FFBBNotFoundError,
)
from custom_components.ffbb_tracker.const import (
    CONF_COMPETITION_NAME,
    CONF_CUSTOM_TEAM_NAME,
    CONF_ENGAGEMENT_ID,
    CONF_ORGANISME_ID,
    CONF_PHASE_CHANGE_DAYS,
    CONF_POULE_ID,
    CONF_TEAM_NAME,
    DEFAULT_PHASE_CHANGE_DAYS,
    DEFAULT_SCAN_INTERVAL,
    DOMAIN,
    FAILURE_BACKOFF_STEPS_MINUTES,
    LIVE_SCAN_INTERVAL,
    SEASON_ROLLOVER_THRESHOLD_DAYS,
)
from custom_components.ffbb_tracker.coordinator import (
    _POULE_CACHE_TTL,
    _RECHECK_BUCKET_SECONDS,
    FFBBDataUpdateCoordinator,
    _count_results,
    _engagement_id,
    _get_poule_cache,
    _is_played,
    forget_not_found,
)


def _make_coordinator(hass) -> FFBBDataUpdateCoordinator:
    """Build a coordinator wired to engagement-123 / Basket Landes."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_ENGAGEMENT_ID: "engagement-123",
            CONF_POULE_ID: "poule-1",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_ORGANISME_ID: "org-1",
        },
    )
    entry.add_to_hass(hass)
    return FFBBDataUpdateCoordinator(hass, client=None, entry=entry)


class _StubClient:
    """Minimal stand-in for FFBBClient exposing only what logo-URL
    construction needs, without spinning up a real aiohttp session."""

    def __init__(self, base_url: str) -> None:
        self.base_url = base_url


def _make_coordinator_with_client(hass, base_url: str) -> FFBBDataUpdateCoordinator:
    """Same as _make_coordinator, but wired to a stub client with a real
    base_url -- needed to exercise logo URL construction, which is a no-op
    when client is None (see _build_logo_url)."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_ENGAGEMENT_ID: "engagement-123",
            CONF_POULE_ID: "poule-1",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_ORGANISME_ID: "org-1",
        },
    )
    entry.add_to_hass(hass)
    return FFBBDataUpdateCoordinator(hass, client=_StubClient(base_url), entry=entry)


def test_filters_out_matches_from_other_engagements(hass, sample_poule_data):
    """Only rencontres involving the tracked engagement_id are kept."""
    coordinator = _make_coordinator(hass)

    result = coordinator._process_poule_data(sample_poule_data)

    match_ids = {m.match_id for m in result.fixtures}
    assert match_ids == {"match-1", "match-2"}
    assert "match-3" not in match_ids


def test_identifies_next_and_last_match(hass, sample_poule_data):
    """The played match becomes last_match, the unplayed one next_match."""
    coordinator = _make_coordinator(hass)

    result = coordinator._process_poule_data(sample_poule_data)

    assert result.last_match is not None
    assert result.last_match.match_id == "match-1"
    assert result.last_match.is_played is True

    assert result.next_match is not None
    assert result.next_match.match_id == "match-2"
    assert result.next_match.is_played is False


def test_home_away_and_score_orientation(hass, sample_poule_data):
    """team_score/opponent_score must be oriented from the tracked team's side.

    engagement-123 is équipe1 in match-1 (home) and équipe2 in match-2
    (away) — the parser must flip score1/score2 accordingly.
    """
    coordinator = _make_coordinator(hass)
    result = coordinator._process_poule_data(sample_poule_data)

    last = result.last_match
    assert last.is_home is True
    assert last.team_score == 68
    assert last.opponent_score == 54
    assert last.result == "win"
    assert last.opponent_name == "US Mont-de-Marsan"

    nxt = result.next_match
    assert nxt.is_home is False
    assert nxt.opponent_name == "Stade Montois"


def test_match_date_parsed_and_converted_to_utc(hass, sample_poule_data):
    """date_rencontre (ISO 8601, local offset) is parsed and stored as UTC."""
    coordinator = _make_coordinator(hass)
    result = coordinator._process_poule_data(sample_poule_data)

    match_date = result.last_match.match_date
    assert isinstance(match_date, datetime)
    assert match_date.tzinfo is not None
    # 2026-01-10T20:00:00+01:00 -> 19:00 UTC
    assert match_date.astimezone(UTC).hour == 19


def test_gym_fields_extracted_from_nested_salle(hass, sample_poule_data):
    """salle.libelle/adresse/codePostal/commune.libelle map to gym_* fields."""
    coordinator = _make_coordinator(hass)
    result = coordinator._process_poule_data(sample_poule_data)

    last = result.last_match
    assert last.gym_name == "Gymnase Andre Chavanne"
    assert last.gym_address == "1 rue du Stade"
    assert last.gym_postal_code == "40000"
    assert last.gym_city == "Mont-de-Marsan"

    assert last.formatted_address == (
        "Gymnase Andre Chavanne, 1 rue du Stade, 40000, Mont-de-Marsan"
    )


def test_gym_missing_returns_none_formatted_address(hass):
    """A match with no salle data must not crash and formatted_address is None."""
    coordinator = _make_coordinator(hass)
    parsed = coordinator._parse_match(
        {
            "id": "match-x",
            "numero": "1",
            "numeroJournee": "1",
            "resultatEquipe1": None,
            "resultatEquipe2": None,
            "joue": False,
            "nomEquipe1": "Basket Landes",
            "nomEquipe2": "Adversaire Inconnu",
            "date_rencontre": None,
            "idOrganismeEquipe2": None,
            "salle": None,
        },
        is_home=True,
    )
    assert parsed.gym_name is None
    assert parsed.formatted_address is None
    assert parsed.match_date is None


def test_logo_urls_built_from_client_base_url(hass, sample_poule_data):
    """team_logo_url/opponent_logo_url are built from FFBBClient.base_url,
    oriented to the correct side of the fixture (home vs away)."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    result = coordinator._process_poule_data(sample_poule_data)

    # match-1: engagement-123 is équipe1 (home) -> team=org-1, opponent=org-2
    last = result.last_match
    assert last.team_logo_url == (
        "https://api.ffbb.app/assets/team-logo-uuid?height=220&fit=contain&format=avif"
    )
    assert last.opponent_logo_url == (
        "https://api.ffbb.app/assets/opponent-logo-uuid"
        "?height=220&fit=contain&format=avif"
    )

    # match-2: engagement-123 is équipe2 (away) -> team is still org-1,
    # regardless of which side of the fixture it's listed on.
    nxt = result.next_match
    assert nxt.team_logo_url == (
        "https://api.ffbb.app/assets/team-logo-uuid?height=220&fit=contain&format=avif"
    )


def test_logo_url_none_when_club_has_no_logo_registered(hass, sample_poule_data):
    """A club with no `logo` field in the API response (common for smaller
    clubs) must resolve to None, not a broken URL."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    result = coordinator._process_poule_data(sample_poule_data)

    # match-2's opponent (org-3, Stade Montois) has no "logo" key at all.
    assert result.next_match.opponent_logo_url is None


def test_logo_url_none_when_client_is_none(hass):
    """Coordinators built without a real client (as in most of this test
    module, to exercise pure parsing logic) must not crash and simply
    resolve no logos, rather than raising on self.client.base_url."""
    coordinator = _make_coordinator(hass)
    parsed = coordinator._parse_match(
        {
            "id": "match-x",
            "numero": "1",
            "numeroJournee": "1",
            "resultatEquipe1": None,
            "resultatEquipe2": None,
            "joue": False,
            "nomEquipe1": "Basket Landes",
            "nomEquipe2": "Adversaire",
            "date_rencontre": None,
            "idOrganismeEquipe1": {"id": "org-1", "logo": "some-uuid"},
            "idOrganismeEquipe2": None,
            "salle": None,
        },
        is_home=True,
    )
    assert parsed.team_logo_url is None
    assert parsed.opponent_logo_url is None


@pytest.mark.parametrize(
    ("club_code", "engagement_id", "expected"),
    [
        (
            "NAQ0040141",
            "200000005334722",
            "https://competitions.ffbb.com/ligues/naq/comites/0040/clubs/naq0040141/equipes/200000005334722",
        ),
        (
            "idf0075001",
            "12345",
            "https://competitions.ffbb.com/ligues/idf/comites/0075/clubs/idf0075001/equipes/12345",
        ),
        ("", "12345", None),
        (None, "12345", None),
        ("NAQ0040141", "", None),
        ("NAQ0040141", None, None),
        ("SHORT", "12345", None),
    ],
)
def test_build_team_url(club_code, engagement_id, expected):
    """_build_team_url builds the full official hierarchy or returns None."""
    from custom_components.ffbb_tracker.coordinator import _build_team_url

    assert _build_team_url(club_code, engagement_id) == expected


def test_team_and_opponent_urls_built_for_matches(hass):
    """team_url and opponent_url are built from official FFBB website hierarchy."""
    coordinator = _make_coordinator(hass)
    parsed = coordinator._parse_match(
        {
            "id": "match-urls",
            "numero": "1",
            "numeroJournee": "1",
            "resultatEquipe1": None,
            "resultatEquipe2": None,
            "joue": False,
            "nomEquipe1": "Basket Landes",
            "nomEquipe2": "Stade Montois",
            "idEngagementEquipe1": {"id": "engagement-123"},
            "idEngagementEquipe2": {"id": "engagement-456"},
            "idOrganismeEquipe1": {"id": "org-1", "code": "NAQ0040141"},
            "idOrganismeEquipe2": {"id": "org-2", "code": "NAQ0040002"},
            "salle": None,
        },
        is_home=True,
    )
    assert parsed.team_url == (
        "https://competitions.ffbb.com/ligues/naq/comites/0040/clubs/naq0040141/equipes/engagement-123"
    )
    assert parsed.opponent_url == (
        "https://competitions.ffbb.com/ligues/naq/comites/0040/clubs/naq0040002/equipes/engagement-456"
    )


def test_opponent_url_none_when_engagement_or_code_missing(hass):
    """When a fixture lacks opponent engagement id or club code, opponent_url is None."""
    coordinator = _make_coordinator(hass)
    parsed = coordinator._parse_match(
        {
            "id": "match-no-opp",
            "numero": "1",
            "numeroJournee": "1",
            "resultatEquipe1": None,
            "resultatEquipe2": None,
            "joue": False,
            "nomEquipe1": "Basket Landes",
            "nomEquipe2": "Adversaire",
            "idEngagementEquipe1": {"id": "engagement-123"},
            "idEngagementEquipe2": None,
            "idOrganismeEquipe1": {"id": "org-1", "code": "NAQ0040141"},
            "idOrganismeEquipe2": None,
            "salle": None,
        },
        is_home=True,
    )
    assert parsed.team_url == (
        "https://competitions.ffbb.com/ligues/naq/comites/0040/clubs/naq0040141/equipes/engagement-123"
    )
    assert parsed.opponent_url is None


def test_standings_builds_team_url_when_code_available(hass):
    """Standings rows construct full team URLs when organism code is available."""
    coordinator = _make_coordinator(hass)
    data = {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [
            {
                "id": "match-1",
                "idEngagementEquipe1": {"id": "engagement-flat"},
                "idOrganismeEquipe1": {"id": "org-flat", "code": "NAQ0040141"},
                "idEngagementEquipe2": {"id": "engagement-123"},
                "idOrganismeEquipe2": {"id": "org-1", "code": "NAQ0040001"},
            }
        ],
        "classements": [
            {
                "id": "rank-flat",
                "idEngagement": "engagement-flat",
                "nomEquipe": "Flat Team",
                "matchJoues": 1,
                "points": 2,
                "position": 1,
                "gagnes": 1,
                "perdus": 0,
            }
        ],
    }
    result = coordinator._process_poule_data(data)
    flat_row = result.standings[0]
    assert flat_row["url"] == (
        "https://competitions.ffbb.com/ligues/naq/comites/0040/clubs/naq0040141/equipes/engagement-flat"
    )
    assert flat_row["team_url"] == (
        "https://competitions.ffbb.com/ligues/naq/comites/0040/clubs/naq0040141/equipes/engagement-flat"
    )


def test_standings_reads_club_code_from_nested_idorganisme(hass):
    """When a classement row's idEngagement is a dict that itself embeds
    idOrganisme.code, that nested code must be used directly for the
    standing's team_url -- without needing the rencontres-derived
    engagement_to_code fallback map at all.
    """
    coordinator = _make_coordinator(hass)
    data = {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [],
        "classements": [
            {
                "id": "rank-1",
                "idEngagement": {
                    "id": "engagement-nested",
                    "nom": "Nested Org Team",
                    "idOrganisme": {"id": "org-nested", "code": "NAQ0040999"},
                },
                "nomEquipe": "Nested Org Team",
                "matchJoues": 2,
                "points": 4,
                "position": 1,
                "gagnes": 2,
                "perdus": 0,
            }
        ],
    }

    result = coordinator._process_poule_data(data)

    row = result.standings[0]
    assert row["team_name"] == "Nested Org Team"
    assert row["url"] == (
        "https://competitions.ffbb.com/ligues/naq/comites/0040/"
        "clubs/naq0040999/equipes/engagement-nested"
    )
    assert row["team_url"] == row["url"]


def test_standings_handles_non_dict_idengagement_shapes(hass):
    """Directus sometimes returns idEngagement as a nested dict, but can
    also flatten it to a plain id string, or omit it entirely. Only the
    dict shape was exercised by existing tests (via sample_poule_data);
    this pins down the other two so a future schema change doesn't
    silently break standings parsing without a test catching it.
    """
    coordinator = _make_coordinator(hass)
    data = {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [],
        "classements": [
            {
                "id": "rank-flat",
                "idEngagement": "engagement-flat",
                "nomEquipe": "Flat Team",
                "matchJoues": 1,
                "points": 2,
                "position": 3,
                "gagnes": 1,
                "perdus": 0,
            },
            {
                "id": "rank-missing",
                "idEngagement": None,
                "nomEquipe": "No Engagement Team",
                "matchJoues": 1,
                "points": 0,
                "position": 4,
                "gagnes": 0,
                "perdus": 1,
            },
        ],
    }

    result = coordinator._process_poule_data(data)

    flat_row = next(s for s in result.standings if s["team_name"] == "Flat Team")
    assert flat_row["position"] == 3
    assert flat_row["url"] is None
    assert flat_row["team_url"] is None

    missing_row = next(
        s for s in result.standings if s["team_name"] == "No Engagement Team"
    )
    assert missing_row["position"] == 4
    assert missing_row["url"] is None
    assert missing_row["team_url"] is None


def test_standings_bye_line_is_named_exempt_only_without_engagement(hass):
    """The bye line of an odd-sized pool ("EXEMPT" on the FFBB site) has no
    engagement and no name: it is named "Exempt", like the bye rounds of the
    calendar. A row that does have an engagement keeps its own name, and is
    never renamed "Exempt" just because its name is missing.
    """
    coordinator = _make_coordinator(hass)
    data = {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [],
        "classements": [
            {"id": "rank-bye", "idEngagement": None, "position": 5},
            {
                "id": "rank-named",
                "idEngagement": {"id": "engagement-named", "nom": "Named Team"},
                "position": 1,
            },
            {
                "id": "rank-nameless",
                "idEngagement": {"id": "engagement-nameless"},
                "position": 2,
            },
        ],
    }

    result = coordinator._process_poule_data(data)

    names = {s["position"]: s["team_name"] for s in result.standings}
    assert names[5] == "Exempt"
    assert names[1] == "Named Team"
    assert names[2] == "N/A"


def test_standings_matches_tracked_engagement(hass, sample_poule_data):
    """team_standing is populated only for the row matching engagement_id."""
    coordinator = _make_coordinator(hass)
    result = coordinator._process_poule_data(sample_poule_data)

    assert result.team_standing is not None
    assert result.team_standing.position == 1
    assert result.team_standing.points == 6
    assert result.team_standing.won == 3
    assert result.team_standing.lost == 0

    assert len(result.standings) == 2


def test_standings_builds_logo_url_from_nested_idorganisme(hass):
    """A classement row whose idEngagement.idOrganisme carries its own
    "logo" id builds logo_url directly from it, the same way team_url is
    built from that row's own code (test_standings_reads_club_code_from_
    nested_idorganisme) -- no rencontres fallback needed."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    data = {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [],
        "classements": [
            {
                "id": "rank-1",
                "idEngagement": {
                    "id": "engagement-nested",
                    "nom": "Nested Org Team",
                    "idOrganisme": {
                        "id": "org-nested",
                        "code": "NAQ0040999",
                        "logo": "club-logo-uuid",
                    },
                },
                "nomEquipe": "Nested Org Team",
                "matchJoues": 2,
                "points": 4,
                "position": 1,
                "gagnes": 2,
                "perdus": 0,
            }
        ],
    }

    result = coordinator._process_poule_data(data)

    row = result.standings[0]
    assert row["logo_url"] == (
        "https://api.ffbb.app/assets/club-logo-uuid?height=220&fit=contain&format=avif"
    )


def test_standings_falls_back_to_rencontres_logo_when_row_lacks_one(hass):
    """When a classement row's own idOrganisme has no "logo" (a common
    Directus shape -- see test_standings_builds_team_url_when_code_
    available for the same pattern with club_code), logo_url falls back
    to the org objects on this team's own matches, keyed by engagement id."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    data = {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [
            {
                "id": "match-1",
                "idEngagementEquipe1": {"id": "engagement-flat"},
                "idOrganismeEquipe1": {
                    "id": "org-flat",
                    "code": "NAQ0040141",
                    "logo": "flat-team-logo-uuid",
                },
                "idEngagementEquipe2": {"id": "engagement-123"},
                "idOrganismeEquipe2": {"id": "org-1", "code": "NAQ0040001"},
            }
        ],
        "classements": [
            {
                "id": "rank-flat",
                "idEngagement": "engagement-flat",  # flat id, no nested org at all
                "nomEquipe": "Flat Team",
                "matchJoues": 1,
                "points": 2,
                "position": 1,
                "gagnes": 1,
                "perdus": 0,
            }
        ],
    }

    result = coordinator._process_poule_data(data)

    flat_row = result.standings[0]
    assert flat_row["logo_url"] == (
        "https://api.ffbb.app/assets/flat-team-logo-uuid"
        "?height=220&fit=contain&format=avif"
    )


def test_standings_logo_url_none_when_club_has_no_logo_registered(hass):
    """A club with a code but no "logo" field (common for smaller clubs,
    same case as the match-level test_logo_url_none_when_club_has_no_
    logo_registered) resolves to None, not a broken URL."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    data = {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [],
        "classements": [
            {
                "id": "rank-1",
                "idEngagement": {
                    "id": "engagement-nested",
                    "idOrganisme": {"id": "org-nested", "code": "NAQ0040999"},
                },
                "nomEquipe": "No Logo Team",
                "matchJoues": 1,
                "points": 2,
                "position": 1,
            }
        ],
    }

    result = coordinator._process_poule_data(data)

    assert result.standings[0]["logo_url"] is None


def test_standings_logo_url_none_when_client_is_none(hass):
    """Coordinators built without a real client (base_url unavailable)
    resolve no standings logos either, mirroring the match-level
    test_logo_url_none_when_client_is_none, rather than raising."""
    coordinator = _make_coordinator(hass)
    data = {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [],
        "classements": [
            {
                "id": "rank-1",
                "idEngagement": {
                    "id": "engagement-nested",
                    "idOrganisme": {
                        "id": "org-nested",
                        "code": "NAQ0040999",
                        "logo": "some-uuid",
                    },
                },
                "nomEquipe": "Some Team",
                "matchJoues": 1,
                "points": 2,
                "position": 1,
            }
        ],
    }

    result = coordinator._process_poule_data(data)

    assert result.standings[0]["logo_url"] is None


def test_draw_result_when_scores_equal(hass):
    """A tied, played match is classified as 'draw', not left as None."""
    coordinator = _make_coordinator(hass)
    parsed = coordinator._parse_match(
        {
            "id": "match-draw",
            "numero": "5",
            "numeroJournee": "5",
            "resultatEquipe1": 70,
            "resultatEquipe2": 70,
            "joue": True,
            "nomEquipe1": "Basket Landes",
            "nomEquipe2": "Adversaire",
            "date_rencontre": "2026-02-01T20:00:00+01:00",
            "idOrganismeEquipe2": {"id": "org-x", "nom": "Adversaire"},
            "salle": None,
        },
        is_home=True,
    )
    assert parsed.result == "draw"
    assert parsed.is_played is True


def test_loss_result_when_score_lower(hass):
    """A played match with a lower score for the tracked team must resolve
    to 'loss' via the real _parse_match() scoring logic.

    Every other existing test covering the 'loss' outcome (e.g. in
    test_sensor.py) builds a MatchDetails by hand with result='loss'
    already set, bypassing this comparison entirely -- so a swapped
    </ > operator here would previously have gone undetected.
    """
    coordinator = _make_coordinator(hass)
    parsed = coordinator._parse_match(
        {
            "id": "match-loss",
            "numero": "6",
            "numeroJournee": "6",
            "resultatEquipe1": 55,
            "resultatEquipe2": 70,
            "joue": True,
            "nomEquipe1": "Basket Landes",
            "nomEquipe2": "Adversaire",
            "date_rencontre": "2026-02-08T20:00:00+01:00",
            "idOrganismeEquipe2": {"id": "org-x", "nom": "Adversaire"},
            "salle": None,
        },
        is_home=True,
    )
    assert parsed.result == "loss"
    assert parsed.is_played is True


def test_is_played_safety_net_when_joue_false_but_score_present(hass):
    """`joue: False` with a real, non-zero score already posted (e.g. a
    forfeit/walkover the FFBB forgot to flag as played) must still be
    treated as played, so the match doesn't get stuck forever as
    `next_match` instead of moving to `last_match`.
    """
    coordinator = _make_coordinator(hass)
    parsed = coordinator._parse_match(
        {
            "id": "match-forfeit",
            "numero": "3",
            "numeroJournee": "3",
            "resultatEquipe1": 20,
            "resultatEquipe2": 0,
            "joue": False,
            "nomEquipe1": "Basket Landes",
            "nomEquipe2": "Adversaire",
            "date_rencontre": "2026-01-15T20:00:00+01:00",
            "idOrganismeEquipe2": {"id": "org-x", "nom": "Adversaire"},
            "salle": None,
        },
        is_home=True,
    )
    assert parsed.is_played is True
    assert parsed.result == "win"


def test_is_played_stays_false_when_joue_false_and_no_score(hass):
    """The safety net must only fire when a real score is present -- it must
    NOT blanket-override `joue: False` for matches that simply haven't been
    played yet (no score at all).
    """
    coordinator = _make_coordinator(hass)
    parsed = coordinator._parse_match(
        {
            "id": "match-upcoming",
            "numero": "4",
            "numeroJournee": "4",
            "resultatEquipe1": None,
            "resultatEquipe2": None,
            "joue": False,
            "nomEquipe1": "Basket Landes",
            "nomEquipe2": "Adversaire",
            "date_rencontre": "2026-03-01T20:00:00+01:00",
            "idOrganismeEquipe2": {"id": "org-x", "nom": "Adversaire"},
            "salle": None,
        },
        is_home=True,
    )
    assert parsed.is_played is False
    assert parsed.result is None


@pytest.mark.parametrize(
    ("raw_value", "expected"),
    [
        (None, None),
        ("", None),
        ("42", 42),
        (42, 42),
        ("not-a-number", None),
        (True, None),
        (False, None),
        (float("inf"), None),
    ],
)
def test_safe_int_handles_malformed_scores(raw_value, expected):
    """_safe_int must never raise on unexpected API payload values."""
    from custom_components.ffbb_tracker.coordinator import _safe_int

    assert _safe_int(raw_value) == expected


def _minimal_poule(rencontre: dict) -> dict:
    """Wrap a single rencontre dict into a full poule payload."""
    return {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [rencontre],
        "classements": [],
    }


def test_next_match_fallback_when_result_not_yet_published(hass):
    """A match whose scheduled time is long past but is still marked
    `joue: False` (FFBB hasn't published the result yet) must surface as
    next_match instead of vanishing from both next_match and last_match.
    """
    coordinator = _make_coordinator(hass)
    stale_match = {
        "id": "match-old",
        "numero": "1",
        "numeroJournee": "1",
        "resultatEquipe1": None,
        "resultatEquipe2": None,
        "joue": False,
        "nomEquipe1": "Basket Landes",
        "nomEquipe2": "Adversaire",
        "date_rencontre": "2020-01-01T20:00:00+01:00",
        "idEngagementEquipe1": {"id": "engagement-123"},
        "idEngagementEquipe2": {"id": "engagement-456"},
        "idOrganismeEquipe2": {"id": "org-2", "nom": "Adversaire"},
        "salle": None,
    }

    result = coordinator._process_poule_data(_minimal_poule(stale_match))

    assert result.last_match is None
    assert result.next_match is not None
    assert result.next_match.match_id == "match-old"


def test_compute_update_interval_speeds_up_near_match_time(hass):
    """A match starting within the live window triggers fast polling."""
    coordinator = _make_coordinator(hass)
    soon = datetime.now(UTC) + timedelta(minutes=30)
    upcoming_match = {
        "id": "match-soon",
        "numero": "1",
        "numeroJournee": "1",
        "resultatEquipe1": None,
        "resultatEquipe2": None,
        "joue": False,
        "nomEquipe1": "Basket Landes",
        "nomEquipe2": "Adversaire",
        "date_rencontre": soon.isoformat(),
        "idEngagementEquipe1": {"id": "engagement-123"},
        "idEngagementEquipe2": {"id": "engagement-456"},
        "idOrganismeEquipe2": {"id": "org-2", "nom": "Adversaire"},
        "salle": None,
    }

    data = coordinator._process_poule_data(_minimal_poule(upcoming_match))

    assert coordinator._compute_update_interval(data) == timedelta(
        minutes=LIVE_SCAN_INTERVAL
    )


def test_refresh_is_planned_for_the_moment_polling_speeds_up(hass):
    """A 15:00 match at 13:45 is 75 min away, outside the 60 min polling
    window. With the 60 min base interval the next refresh would only come at
    14:45: it must wake up at 14:00."""
    coordinator = _make_coordinator(hass)
    start = datetime.now(UTC) + timedelta(minutes=75)

    data = coordinator._process_poule_data(
        _minimal_poule(_unplayed_rencontre("match-later", start))
    )

    assert coordinator._is_match_live(data) is False
    interval = coordinator._compute_update_interval(data)
    assert timedelta(minutes=14) < interval < timedelta(minutes=16)


def test_refresh_is_planned_for_the_kickoff_even_without_live_polling(hass):
    """The "match in progress" sensor turns on at kick-off, not before: with
    live polling off and a match in 20 min, the refresh comes at kick-off
    instead of at the end of the 60 min interval."""
    coordinator = _make_coordinator(hass)
    coordinator._live_polling_enabled = False
    start = datetime.now(UTC) + timedelta(minutes=20)

    data = coordinator._process_poule_data(
        _minimal_poule(_unplayed_rencontre("match-soon", start))
    )

    assert coordinator._is_match_in_progress(data) is False
    interval = coordinator._compute_update_interval(data)
    assert timedelta(minutes=19) < interval < timedelta(minutes=21)


def test_match_is_in_progress_from_kickoff_only(hass):
    coordinator = _make_coordinator(hass)
    before = coordinator._process_poule_data(
        _minimal_poule(
            _unplayed_rencontre("m", datetime.now(UTC) + timedelta(minutes=10))
        )
    )
    started = coordinator._process_poule_data(
        _minimal_poule(
            _unplayed_rencontre("m", datetime.now(UTC) - timedelta(minutes=10))
        )
    )

    assert coordinator._is_match_in_progress(before) is False
    assert coordinator._is_match_in_progress(started) is True
    # The polling window itself still opens before kick-off.
    assert coordinator._is_match_live(before) is True


def test_refresh_is_planned_for_the_window_closing_without_live_polling(hass):
    """Without live polling the window still ends on time: 3 h after kick-off
    an unplayed match stops being live, 10 min from now here."""
    coordinator = _make_coordinator(hass)
    coordinator._live_polling_enabled = False
    started = datetime.now(UTC) - timedelta(hours=2, minutes=50)

    data = coordinator._process_poule_data(
        _minimal_poule(_unplayed_rencontre("match-ending", started))
    )

    assert coordinator._is_match_live(data) is True
    interval = coordinator._compute_update_interval(data)
    assert timedelta(minutes=9) < interval < timedelta(minutes=11)


def test_refresh_is_not_shortened_when_the_window_is_far_away(hass):
    coordinator = _make_coordinator(hass)
    start = datetime.now(UTC) + timedelta(days=3)

    data = coordinator._process_poule_data(
        _minimal_poule(_unplayed_rencontre("match-far", start))
    )

    assert coordinator._compute_update_interval(data) == timedelta(
        minutes=DEFAULT_SCAN_INTERVAL
    )


def test_compute_update_interval_awaiting_result_still_fast(hass):
    """A match that just ended and awaits a published result also polls fast."""
    coordinator = _make_coordinator(hass)
    just_ended = datetime.now(UTC) - timedelta(hours=1)
    recent_match = {
        "id": "match-recent",
        "numero": "1",
        "numeroJournee": "1",
        "resultatEquipe1": None,
        "resultatEquipe2": None,
        "joue": False,
        "nomEquipe1": "Basket Landes",
        "nomEquipe2": "Adversaire",
        "date_rencontre": just_ended.isoformat(),
        "idEngagementEquipe1": {"id": "engagement-123"},
        "idEngagementEquipe2": {"id": "engagement-456"},
        "idOrganismeEquipe2": {"id": "org-2", "nom": "Adversaire"},
        "salle": None,
    }

    data = coordinator._process_poule_data(_minimal_poule(recent_match))

    assert coordinator._compute_update_interval(data) == timedelta(
        minutes=LIVE_SCAN_INTERVAL
    )


def test_compute_update_interval_defaults_far_from_any_match(hass):
    """With no match nearby, the configured base interval is used untouched."""
    coordinator = _make_coordinator(hass)
    data = coordinator._process_poule_data(
        {"id": "poule-1", "nom": "Poule A", "rencontres": [], "classements": []}
    )

    assert coordinator._compute_update_interval(data) == timedelta(
        minutes=DEFAULT_SCAN_INTERVAL
    )


def test_compute_update_interval_ignores_live_window_when_disabled(hass):
    """With live polling turned off, the fast live interval must not be used
    even for a match starting within the live window -- the early return must
    fire before _is_match_live() is ever consulted. The only shortening left
    is the one-off wake-up at kick-off, for the "match in progress" sensor.
    """
    coordinator = _make_coordinator(hass)
    coordinator._live_polling_enabled = False
    soon = datetime.now(UTC) + timedelta(minutes=30)
    upcoming_match = {
        "id": "match-soon",
        "numero": "1",
        "numeroJournee": "1",
        "resultatEquipe1": None,
        "resultatEquipe2": None,
        "joue": False,
        "nomEquipe1": "Basket Landes",
        "nomEquipe2": "Adversaire",
        "date_rencontre": soon.isoformat(),
        "idEngagementEquipe1": {"id": "engagement-123"},
        "idEngagementEquipe2": {"id": "engagement-456"},
        "idOrganismeEquipe2": {"id": "org-2", "nom": "Adversaire"},
        "salle": None,
    }

    data = coordinator._process_poule_data(_minimal_poule(upcoming_match))

    interval = coordinator._compute_update_interval(data)
    assert interval > timedelta(minutes=LIVE_SCAN_INTERVAL)
    assert timedelta(minutes=29) < interval < timedelta(minutes=31)


# ---------------------------------------------------------------------------
# Shared poule cache
# ---------------------------------------------------------------------------


async def test_poule_cache_shared_across_coordinators_same_poule(hass):
    """Two coordinators tracking the same poule must reuse one fetch.

    Without the shared cache, each team's coordinator would independently
    request the exact same ~1000-fixture payload from the FFBB API.
    """
    coordinator_a = _make_coordinator(hass)

    entry_b = MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_ENGAGEMENT_ID: "engagement-456",
            CONF_POULE_ID: "poule-1",
            CONF_TEAM_NAME: "US Mont-de-Marsan",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_ORGANISME_ID: "org-2",
        },
    )
    entry_b.add_to_hass(hass)
    coordinator_b = FFBBDataUpdateCoordinator(hass, client=None, entry=entry_b)

    payload = {"id": "poule-1", "nom": "Poule A", "rencontres": [], "classements": []}
    coordinator_a.client = AsyncMock()
    coordinator_a.client.get_poule_data = AsyncMock(return_value=payload)
    coordinator_b.client = AsyncMock()
    coordinator_b.client.get_poule_data = AsyncMock(return_value=payload)

    data_a = await coordinator_a._async_fetch_poule_data()
    data_b = await coordinator_b._async_fetch_poule_data()

    assert data_a is data_b
    assert coordinator_a.client.get_poule_data.call_count == 1
    assert coordinator_b.client.get_poule_data.call_count == 0


async def test_poule_cache_independent_per_poule(hass):
    """Coordinators tracking *different* poules must never share a cache entry."""
    coordinator_a = _make_coordinator(hass)

    entry_b = MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_ENGAGEMENT_ID: "engagement-789",
            CONF_POULE_ID: "poule-2",
            CONF_TEAM_NAME: "Autre Équipe",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_ORGANISME_ID: "org-3",
        },
    )
    entry_b.add_to_hass(hass)
    coordinator_b = FFBBDataUpdateCoordinator(hass, client=None, entry=entry_b)

    coordinator_a.client = AsyncMock()
    coordinator_a.client.get_poule_data = AsyncMock(
        return_value={
            "id": "poule-1",
            "nom": "A",
            "rencontres": [],
            "classements": [],
        }
    )
    coordinator_b.client = AsyncMock()
    coordinator_b.client.get_poule_data = AsyncMock(
        return_value={
            "id": "poule-2",
            "nom": "B",
            "rencontres": [],
            "classements": [],
        }
    )

    data_a = await coordinator_a._async_fetch_poule_data()
    data_b = await coordinator_b._async_fetch_poule_data()

    assert data_a["nom"] == "A"
    assert data_b["nom"] == "B"
    assert coordinator_a.client.get_poule_data.call_count == 1
    assert coordinator_b.client.get_poule_data.call_count == 1


async def test_poule_cache_refetches_after_ttl_expires(hass):
    """A cache entry older than _POULE_CACHE_TTL must trigger a fresh fetch."""
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.get_poule_data = AsyncMock(
        side_effect=[
            {"id": "poule-1", "nom": "First", "rencontres": [], "classements": []},
            {"id": "poule-1", "nom": "Second", "rencontres": [], "classements": []},
        ]
    )

    first = await coordinator._async_fetch_poule_data()
    assert first["nom"] == "First"

    cache = _get_poule_cache(hass, coordinator.poule_id)
    cache.fetched_at = datetime.now(UTC) - _POULE_CACHE_TTL - timedelta(seconds=1)

    second = await coordinator._async_fetch_poule_data()
    assert second["nom"] == "Second"
    assert coordinator.client.get_poule_data.call_count == 2


async def test_a_plain_refresh_within_the_ttl_reuses_the_cached_poule(hass):
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.get_poule_data = AsyncMock(
        return_value={"id": "poule-1", "nom": "A", "rencontres": [], "classements": []}
    )

    await coordinator._async_fetch_poule_data()
    await coordinator._async_fetch_poule_data()

    assert coordinator.client.get_poule_data.call_count == 1


async def test_a_manual_refresh_skips_the_cache_once(hass):
    """The Refresh button used to get the 45 s cached answer back and appear
    to do nothing. It must hit the API, but only for that one fetch."""
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.get_poule_data = AsyncMock(
        side_effect=[
            {"id": "poule-1", "nom": "First", "rencontres": [], "classements": []},
            {"id": "poule-1", "nom": "Second", "rencontres": [], "classements": []},
        ]
    )
    await coordinator._async_fetch_poule_data()  # fills the cache

    coordinator.async_request_refresh = AsyncMock()
    await coordinator.async_refresh_now()
    coordinator.async_request_refresh.assert_awaited_once()

    fresh = await coordinator._async_fetch_poule_data()
    assert fresh["nom"] == "Second"
    assert coordinator.client.get_poule_data.call_count == 2

    # The bypass is spent: the next fetch within the TTL uses the cache again.
    again = await coordinator._async_fetch_poule_data()
    assert again["nom"] == "Second"
    assert coordinator.client.get_poule_data.call_count == 2


@pytest.mark.parametrize(
    ("live_window_after_hours", "expected"), [(1, 3), (3, 3), (5, 5), (6, 6)]
)
def test_result_grace_hours_follows_the_live_window(
    hass, live_window_after_hours, expected
):
    """Never below 3 h, otherwise as long as the live window after the match."""
    coordinator = _make_coordinator(hass)
    coordinator._live_window_after_hours = live_window_after_hours

    assert coordinator.result_grace_hours == expected


def test_malformed_entries_of_the_poule_are_skipped_not_fatal(hass, sample_poule_data):
    """One entry that is not an object must not crash the whole refresh."""
    coordinator = _make_coordinator(hass)
    data = {
        **sample_poule_data,
        "rencontres": [None, "junk", 3, *sample_poule_data["rencontres"]],
        "classements": ["junk", None, *sample_poule_data["classements"]],
    }

    result = coordinator._process_poule_data(data)

    assert {m.match_id for m in result.fixtures} == {"match-1", "match-2"}
    assert len(result.standings) == len(sample_poule_data["classements"])


@pytest.mark.parametrize("bad", [None, "junk", {"a": 1}, 42])
def test_a_poule_without_a_list_of_matches_or_standings_is_empty(
    hass, sample_poule_data, bad
):
    coordinator = _make_coordinator(hass)

    result = coordinator._process_poule_data(
        {**sample_poule_data, "rencontres": bad, "classements": bad}
    )

    assert result.fixtures == []
    assert result.standings == []


def test_a_null_poule_name_becomes_an_empty_string(hass, sample_poule_data):
    coordinator = _make_coordinator(hass)

    result = coordinator._process_poule_data({**sample_poule_data, "nom": None})

    assert result.poule_name == ""


async def test_poule_cache_lock_prevents_concurrent_duplicate_fetch(hass):
    """Two concurrent refreshes for the same poule must still hit the API once.

    This is the scenario the asyncio.Lock exists for: two coordinators (or
    two refresh cycles) racing to populate a cold cache at the same time.
    """
    coordinator = _make_coordinator(hass)
    call_count = 0

    async def _slow_fetch(poule_id):
        nonlocal call_count
        call_count += 1
        await asyncio.sleep(0.05)
        return {"id": poule_id, "nom": "Slow", "rencontres": [], "classements": []}

    coordinator.client = AsyncMock()
    coordinator.client.get_poule_data = _slow_fetch

    results = await asyncio.gather(
        coordinator._async_fetch_poule_data(),
        coordinator._async_fetch_poule_data(),
    )

    assert call_count == 1
    assert results[0] is results[1]


# ---------------------------------------------------------------------------
# Season-rollover repair issue
# ---------------------------------------------------------------------------
#
# The FFBB reassigns engagement/poule IDs at the start of every new season,
# so a 404 on the tracked poule isn't a bug -- it's an expected, if
# unannounced, event. These tests pin down that a single 404 doesn't yet
# alarm the user (a transient blip must not raise an issue), that a 404
# persisting past the threshold does, that a generic connection error is
# never counted towards that threshold, and that the issue clears itself
# automatically once the team is found again.


def _minimal_payload() -> dict:
    """A minimal valid get_poule_data() response, no matches or standings."""
    return {"id": "poule-1", "nom": "Poule A", "rencontres": [], "classements": []}


def _issue_id(coordinator: FFBBDataUpdateCoordinator) -> str:
    """Return the repair-issue id used for this coordinator's team."""
    return f"season_rollover_{coordinator.engagement_id}"


def _token_issue_id(coordinator: FFBBDataUpdateCoordinator) -> str:
    """Return the repair-issue id used for this coordinator's token health."""
    return f"token_refresh_failing_{coordinator.engagement_id}"


def test_check_token_refresh_health_raises_issue_past_threshold(hass):
    """Once the client reports token_refresh_failures at or above
    TOKEN_REFRESH_FAILURE_THRESHOLD, a token_refresh_failing repair issue
    must be raised with the team name available to the translated title.
    """
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.token_refresh_failures = 3

    coordinator._check_token_refresh_health()

    issue = ir.async_get(hass).async_get_issue(DOMAIN, _token_issue_id(coordinator))
    assert issue is not None
    assert issue.translation_key == "token_refresh_failing"
    assert issue.translation_placeholders == {"team_name": coordinator.team_name}


def test_check_token_refresh_health_clears_issue_below_threshold(hass):
    """A successful refresh (failures back below the threshold) must clear
    any previously-raised token_refresh_failing issue.
    """
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.token_refresh_failures = 3
    coordinator._check_token_refresh_health()
    assert (
        ir.async_get(hass).async_get_issue(DOMAIN, _token_issue_id(coordinator))
        is not None
    )

    coordinator.client.token_refresh_failures = 0
    coordinator._check_token_refresh_health()

    assert (
        ir.async_get(hass).async_get_issue(DOMAIN, _token_issue_id(coordinator)) is None
    )


async def test_single_not_found_does_not_raise_issue(hass):
    """One 404 must only start the tracker, not raise an issue yet -- a
    single failed refresh could just be a transient API hiccup.
    """
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.get_poule_data = AsyncMock(side_effect=FFBBNotFoundError("gone"))

    with pytest.raises(UpdateFailed):
        await coordinator._async_update_data()

    assert coordinator._not_found_since is not None
    assert ir.async_get(hass).async_get_issue(DOMAIN, _issue_id(coordinator)) is None


async def test_not_found_clock_survives_a_new_coordinator(hass):
    """A first refresh that fails makes Home Assistant retry the setup with a
    brand-new coordinator. The 404 clock must carry over, otherwise it
    restarts at every attempt and the season_rollover issue never appears.
    """
    first = _make_coordinator(hass)
    first.client = AsyncMock()
    first.client.get_poule_data = AsyncMock(side_effect=FFBBNotFoundError("gone"))
    with pytest.raises(UpdateFailed):
        await first._async_update_data()
    first_seen = first._not_found_since
    assert first_seen is not None

    # Setup retry: new coordinator, same team, three days and a bit later.
    first._not_found_since = first_seen - timedelta(
        days=SEASON_ROLLOVER_THRESHOLD_DAYS, seconds=1
    )
    second = _make_coordinator(hass)
    second.client = AsyncMock()
    second.client.get_poule_data = AsyncMock(side_effect=FFBBNotFoundError("gone"))
    assert second._not_found_since == first._not_found_since

    with pytest.raises(UpdateFailed):
        await second._async_update_data()

    assert ir.async_get(hass).async_get_issue(DOMAIN, _issue_id(second)) is not None


NOT_FOUND_STORAGE_KEY = "ffbb_tracker.not_found_since"
NOT_FOUND_TEAM_KEY = "engagement-123:poule-1"


def _saved_streaks(hass_storage, data) -> None:
    hass_storage[NOT_FOUND_STORAGE_KEY] = {
        "version": 1,
        "minor_version": 1,
        "key": NOT_FOUND_STORAGE_KEY,
        "data": data,
    }


async def test_not_found_clock_is_saved_to_disk(hass, hass_storage):
    coordinator = _make_coordinator(hass)
    since = dt_util.utcnow()

    coordinator._not_found_since = since
    async_fire_time_changed(hass, since + timedelta(seconds=5))
    await hass.async_block_till_done()

    saved = hass_storage[NOT_FOUND_STORAGE_KEY]["data"]
    assert saved == {NOT_FOUND_TEAM_KEY: since.isoformat()}

    coordinator._not_found_since = None
    async_fire_time_changed(hass, since + timedelta(seconds=10))
    await hass.async_block_till_done()

    assert hass_storage[NOT_FOUND_STORAGE_KEY]["data"] == {}


async def test_not_found_clock_is_read_back_after_a_restart(hass, hass_storage):
    """The streak saved before Home Assistant stopped is picked up again, so
    a restart never resets the delay before the repair issue."""
    since = dt_util.utcnow() - timedelta(days=2, hours=12)
    _saved_streaks(hass_storage, {NOT_FOUND_TEAM_KEY: since.isoformat()})
    coordinator = _make_coordinator(hass)

    await coordinator._async_setup()

    assert coordinator._not_found_since == since


async def test_not_found_clock_in_memory_wins_over_the_saved_one(hass, hass_storage):
    saved = dt_util.utcnow() - timedelta(days=2)
    _saved_streaks(hass_storage, {NOT_FOUND_TEAM_KEY: saved.isoformat()})
    coordinator = _make_coordinator(hass)
    fresh = dt_util.utcnow()
    coordinator._not_found_since = fresh

    await coordinator._async_setup()

    assert coordinator._not_found_since == fresh


async def test_not_found_clock_is_loaded_only_once_per_run(hass, hass_storage):
    since = dt_util.utcnow() - timedelta(days=1)
    _saved_streaks(hass_storage, {NOT_FOUND_TEAM_KEY: since.isoformat()})
    coordinator = _make_coordinator(hass)
    await coordinator._async_setup()
    coordinator._not_found_since = None

    await coordinator._async_setup()

    assert coordinator._not_found_since is None


@pytest.mark.parametrize(
    "saved",
    [
        None,
        ["not", "a", "dict"],
        {NOT_FOUND_TEAM_KEY: "not a date"},
        {NOT_FOUND_TEAM_KEY: 12345},
    ],
)
async def test_unreadable_saved_not_found_clock_is_ignored(hass, hass_storage, saved):
    if saved is not None:
        _saved_streaks(hass_storage, saved)
    coordinator = _make_coordinator(hass)

    await coordinator._async_setup()

    assert coordinator._not_found_since is None


async def test_forgetting_a_team_drops_its_saved_not_found_clock(hass, hass_storage):
    coordinator = _make_coordinator(hass)
    hass.data.setdefault(DOMAIN, {})["_not_found_since"] = {
        NOT_FOUND_TEAM_KEY: dt_util.utcnow()
    }

    forget_not_found(hass, "engagement-123", "poule-1")
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=5))
    await hass.async_block_till_done()

    assert coordinator._not_found_since is None
    assert hass_storage[NOT_FOUND_STORAGE_KEY]["data"] == {}


async def test_forgetting_a_team_without_a_clock_does_nothing(hass, hass_storage):
    _make_coordinator(hass)

    forget_not_found(hass, "engagement-123", "poule-1")
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=5))
    await hass.async_block_till_done()

    assert NOT_FOUND_STORAGE_KEY not in hass_storage


async def test_not_found_raises_issue_once_threshold_elapsed(hass):
    """A 404 that has persisted for SEASON_ROLLOVER_THRESHOLD_DAYS must
    raise a season_rollover repair issue, with the team name available to
    the translated title/description.
    """
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.get_poule_data = AsyncMock(side_effect=FFBBNotFoundError("gone"))

    with pytest.raises(UpdateFailed):
        await coordinator._async_update_data()

    # Backdate the first-seen timestamp past the threshold, same technique
    # as test_poule_cache_refetches_after_ttl_expires above.
    coordinator._not_found_since = dt_util.utcnow() - timedelta(
        days=SEASON_ROLLOVER_THRESHOLD_DAYS, seconds=1
    )

    with pytest.raises(UpdateFailed):
        await coordinator._async_update_data()

    issue = ir.async_get(hass).async_get_issue(DOMAIN, _issue_id(coordinator))
    assert issue is not None
    assert issue.translation_key == "season_rollover"
    assert issue.translation_placeholders == {"team_name": coordinator.team_name}


async def test_not_found_issue_cleared_on_next_successful_refresh(hass):
    """Once the team is found again (reconfigured, or the 404 was
    transient after all), the next successful refresh must remove the
    issue automatically -- no manual dismissal required.
    """
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.get_poule_data = AsyncMock(side_effect=FFBBNotFoundError("gone"))

    with pytest.raises(UpdateFailed):
        await coordinator._async_update_data()
    coordinator._not_found_since = dt_util.utcnow() - timedelta(
        days=SEASON_ROLLOVER_THRESHOLD_DAYS, seconds=1
    )
    with pytest.raises(UpdateFailed):
        await coordinator._async_update_data()

    assert (
        ir.async_get(hass).async_get_issue(DOMAIN, _issue_id(coordinator)) is not None
    )

    coordinator.client.get_poule_data = AsyncMock(return_value=_minimal_payload())
    await coordinator._async_update_data()

    assert coordinator._not_found_since is None
    assert ir.async_get(hass).async_get_issue(DOMAIN, _issue_id(coordinator)) is None


def test_clear_not_found_issue_deletes_issue_even_without_stored_timestamp(hass):
    """If the stored 404 clock was lost/corrupted, a successful refresh must
    still delete an existing season_rollover repair issue."""
    coordinator = _make_coordinator(hass)
    ir.async_create_issue(
        hass,
        DOMAIN,
        _issue_id(coordinator),
        is_fixable=True,
        severity=ir.IssueSeverity.WARNING,
        translation_key="season_rollover",
        translation_placeholders={"team_name": coordinator.team_name},
        data={"entry_id": coordinator.config_entry.entry_id},
    )
    assert coordinator._not_found_since is None

    coordinator._clear_not_found_issue()

    assert ir.async_get(hass).async_get_issue(DOMAIN, _issue_id(coordinator)) is None


async def test_connection_error_does_not_count_towards_season_rollover(hass):
    """A generic connection/network error must NOT be tracked towards the
    season-rollover threshold: only a 404 on the tracked resource signals
    that the team/poule ID no longer exists. A timeout says nothing about
    that and must not, even after many retries, raise this issue.
    """
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.get_poule_data = AsyncMock(
        side_effect=FFBBConnectionError("timeout")
    )

    for _ in range(3):
        with pytest.raises(UpdateFailed):
            await coordinator._async_update_data()

    assert coordinator._not_found_since is None
    assert ir.async_get(hass).async_get_issue(DOMAIN, _issue_id(coordinator)) is None


async def test_api_error_wrapped_as_update_failed(hass):
    """A generic FFBBApiError (e.g. malformed JSON from Directus) must be
    wrapped as UpdateFailed too, same as FFBBConnectionError, so the
    coordinator surfaces it as a normal 'unavailable' state instead of an
    unhandled exception -- and must not count towards season rollover
    either, for the same reason a connection error doesn't.
    """
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.get_poule_data = AsyncMock(
        side_effect=FFBBApiError("malformed response")
    )

    with pytest.raises(UpdateFailed):
        await coordinator._async_update_data()

    assert coordinator._not_found_since is None
    assert ir.async_get(hass).async_get_issue(DOMAIN, _issue_id(coordinator)) is None


def test_standings_rows_expose_draws_from_the_api(hass):
    """Every standings row's `draws` comes straight from the API's `nuls`
    field, so the dashboard card can fill its "N" column -- nothing derived
    or guessed, since the FFBB API communicates this directly."""
    coordinator = _make_coordinator(hass)
    data = {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [],
        "classements": [
            {
                "idEngagement": "engagement-123",
                "nomEquipe": "Basket Landes",
                "position": 1,
                "points": 5,
                "matchJoues": 3,
                "gagnes": 2,
                "perdus": 1,
                "nuls": "0",
            },
            {
                "idEngagement": "engagement-other",
                "nomEquipe": "No Counts Yet",
                "position": 2,
                "points": 0,
            },
        ],
    }
    result = coordinator._process_poule_data(data)

    # Second row has no "nuls" key at all: None, same as any other missing
    # Directus field -- no local guesswork substituted for it.
    assert [row["draws"] for row in result.standings] == [0, None]
    assert result.standings[0]["won"] == 2
    assert result.standings[0]["lost"] == 1
    assert result.standings[0]["played"] == 3


# --- gym postal code (lives on salle.commune, not salle) ---------------------


def test_gym_postal_code_is_read_from_the_commune(hass):
    """The postal code must come from `salle.commune.codePostal`.

    That is where the FFBB API puts it; `ffbbserver_salles` has no
    `codePostal` field of its own.
    """
    coordinator = _make_coordinator(hass)
    rencontre = {
        "id": "match-cp",
        "numero": "1",
        "numeroJournee": "1",
        "joue": False,
        "nomEquipe1": "Basket Landes",
        "nomEquipe2": "Adversaire",
        "date_rencontre": "2030-01-10T20:00:00+01:00",
        "idEngagementEquipe1": {"id": "engagement-123"},
        "idEngagementEquipe2": {"id": "engagement-456"},
        "salle": {
            "libelle": "Gymnase Test",
            "adresse": "2 avenue de la Gare",
            "commune": {"libelle": "Dax", "codePostal": "40100"},
        },
    }

    data = coordinator._process_poule_data(_minimal_poule(rencontre))

    assert data.next_match is not None
    assert data.next_match.gym_postal_code == "40100"
    assert data.next_match.formatted_address == (
        "Gymnase Test, 2 avenue de la Gare, 40100, Dax"
    )


# --- live window beyond the 3 h next_match grace period ----------------------


def _unplayed_rencontre(match_id: str, started: datetime) -> dict:
    """Return an unplayed rencontre for the tracked team, starting at `started`."""
    return {
        "id": match_id,
        "numero": "1",
        "numeroJournee": "1",
        "resultatEquipe1": None,
        "resultatEquipe2": None,
        "joue": False,
        "nomEquipe1": "Basket Landes",
        "nomEquipe2": "Adversaire",
        "date_rencontre": started.isoformat(),
        "idEngagementEquipe1": {"id": "engagement-123"},
        "idEngagementEquipe2": {"id": "engagement-456"},
        "idOrganismeEquipe2": {"id": "org-2", "nom": "Adversaire"},
        "salle": None,
    }


def test_live_window_beyond_three_hours_keeps_match_as_next_match(hass):
    """With a 5 h window, a match that started 4 h ago must still count.

    Previously next_match dropped any unplayed match older than a hardcoded
    3 h, so windows of 4-6 h (allowed by the options flow) silently did
    nothing: the match vanished from next_match, _is_match_live went False
    and polling fell back to the slow interval while the result was still
    awaited.
    """
    coordinator = _make_coordinator(hass)
    coordinator._live_window_after_hours = 5
    started = datetime.now(UTC) - timedelta(hours=4)

    data = coordinator._process_poule_data(
        _minimal_poule(_unplayed_rencontre("match-long", started))
    )

    assert data.next_match is not None
    assert data.next_match.match_id == "match-long"
    assert data.next_match.is_stale is False
    assert coordinator._is_match_live(data) is True
    assert coordinator._compute_update_interval(data) == timedelta(
        minutes=LIVE_SCAN_INTERVAL
    )


def test_default_window_still_drops_match_after_three_hours(hass):
    """With the default 3 h window nothing changes: after 3 h the unplayed
    match is no longer 'live' and only survives as a stale fallback."""
    coordinator = _make_coordinator(hass)
    started = datetime.now(UTC) - timedelta(hours=4)

    data = coordinator._process_poule_data(
        _minimal_poule(_unplayed_rencontre("match-old", started))
    )

    assert data.next_match is not None
    assert data.next_match.is_stale is True
    assert coordinator._is_match_live(data) is False
    assert coordinator._compute_update_interval(data) == timedelta(
        minutes=DEFAULT_SCAN_INTERVAL
    )


def test_short_live_window_does_not_shrink_next_match_grace(hass):
    """A 1 h live window must not make next_match drop the match after 1 h:
    the 3 h display grace is a floor, only longer windows extend it."""
    coordinator = _make_coordinator(hass)
    coordinator._live_window_after_hours = 1
    started = datetime.now(UTC) - timedelta(hours=2)

    data = coordinator._process_poule_data(
        _minimal_poule(_unplayed_rencontre("match-2h", started))
    )

    assert data.next_match is not None
    assert data.next_match.match_id == "match-2h"
    assert data.next_match.is_stale is False
    # ...but it is outside the 1 h live window, so polling stays slow.
    assert coordinator._is_match_live(data) is False


# --- results that should exist by now: detection ----------------------------


def _poule(*rencontres: dict) -> dict:
    return {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": list(rencontres),
        "classements": [],
    }


def _played_rencontre(match_id: str, started: datetime, s1: int = 68, s2: int = 54):
    rencontre = _unplayed_rencontre(match_id, started)
    rencontre.update(joue=True, resultatEquipe1=s1, resultatEquipe2=s2)
    return rencontre


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ({"joue": True}, True),
        ({"joue": True, "resultatEquipe1": None, "resultatEquipe2": None}, True),
        ({"joue": False, "resultatEquipe1": "68", "resultatEquipe2": "54"}, True),
        ({"joue": None, "resultatEquipe1": 3, "resultatEquipe2": 0}, True),
        ({"joue": False, "resultatEquipe1": 0, "resultatEquipe2": 0}, False),
        ({"joue": False, "resultatEquipe1": None, "resultatEquipe2": None}, False),
        ({"joue": False, "resultatEquipe1": 68, "resultatEquipe2": None}, False),
        ({}, False),
    ],
)
def test_is_played_follows_the_flag_then_the_scores(raw, expected):
    assert _is_played(raw) is expected


def test_count_results_counts_only_matches_with_a_result():
    now = dt_util.utcnow()
    data = _poule(
        _played_rencontre("a", now),
        _unplayed_rencontre("b", now),
        _played_rencontre("c", now),
    )

    assert _count_results(data) == 2
    assert _count_results({}) == 0
    assert _count_results({"rencontres": None}) == 0


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ({"id": 7}, "7"),
        ({"id": None}, ""),
        ({}, ""),
        ("8", "8"),
        (9, "9"),
        (None, ""),
        (True, ""),
        (["bad"], ""),
    ],
)
def test_engagement_id_accepts_a_nested_object_or_a_plain_id(raw, expected):
    assert _engagement_id(raw) == expected


@pytest.mark.parametrize(
    ("hours_ago", "pending"),
    [(2, False), (3.5, True), (24 * 6, True), (24 * 8, False)],
)
def test_a_match_is_pending_only_between_3_hours_and_7_days(hass, hours_ago, pending):
    coordinator = _make_coordinator(hass)
    started = dt_util.utcnow() - timedelta(hours=hours_ago)

    found = coordinator._find_pending_results(_poule(_unplayed_rencontre("m", started)))

    assert bool(found) is pending


def test_matches_with_a_result_are_never_pending(hass):
    coordinator = _make_coordinator(hass)
    started = dt_util.utcnow() - timedelta(hours=5)
    score_only = _unplayed_rencontre("m2", started)
    score_only.update(resultatEquipe1=60, resultatEquipe2=50)

    found = coordinator._find_pending_results(
        _poule(_played_rencontre("m1", started), score_only)
    )

    assert found == []


def test_other_teams_matches_are_never_pending(hass):
    coordinator = _make_coordinator(hass)
    rencontre = _unplayed_rencontre("m", dt_util.utcnow() - timedelta(hours=5))
    rencontre["idEngagementEquipe1"] = {"id": "other-1"}
    rencontre["idEngagementEquipe2"] = {"id": "other-2"}

    assert coordinator._find_pending_results(_poule(rencontre)) == []


@pytest.mark.parametrize("raw_date", [None, "", "not a date", 12345, ["bad"]])
def test_a_match_without_a_usable_date_is_never_pending(hass, raw_date):
    coordinator = _make_coordinator(hass)
    rencontre = _unplayed_rencontre("m", dt_util.utcnow())
    rencontre["date_rencontre"] = raw_date

    assert coordinator._find_pending_results(_poule(rencontre)) == []


def test_pending_matches_are_found_when_the_team_plays_away_too(hass):
    coordinator = _make_coordinator(hass)
    rencontre = _unplayed_rencontre("m", dt_util.utcnow() - timedelta(hours=5))
    rencontre["idEngagementEquipe1"], rencontre["idEngagementEquipe2"] = (
        rencontre["idEngagementEquipe2"],
        rencontre["idEngagementEquipe1"],
    )

    assert len(coordinator._find_pending_results(_poule(rencontre))) == 1


def test_a_bye_round_is_never_pending(hass):
    """No opponent, no result to wait for, whichever side the team is on."""
    coordinator = _make_coordinator(hass)
    started = dt_util.utcnow() - timedelta(hours=5)
    ours = {"id": "engagement-123"}

    bye_team_second = _bye_rencontre("bye-a", started)
    bye_team_first = _bye_rencontre("bye-b", started)
    bye_team_first["idEngagementEquipe1"] = ours
    bye_team_first["idEngagementEquipe2"] = None

    assert coordinator._find_pending_results(_poule(bye_team_second)) == []
    assert coordinator._find_pending_results(_poule(bye_team_first)) == []


# --- results that should exist by now: the safety net -----------------------


class _FakeClient:
    """Stand-in client answering get_poule_data from a scripted list."""

    base_url = "https://api.example"
    token_refresh_failures = 0

    def __init__(self, *answers) -> None:
        self.get_poule_data = AsyncMock(side_effect=list(answers))


def _outdated_and_fresh(now: datetime) -> tuple[dict, dict]:
    """An outdated poule answer (the 4 h old match has no result) and the
    up-to-date one (it does)."""
    earlier = now - timedelta(days=7)
    started = now - timedelta(hours=4)
    outdated = _poule(
        _played_rencontre("m1", earlier), _unplayed_rencontre("m2", started)
    )
    fresh = _poule(
        _played_rencontre("m1", earlier), _played_rencontre("m2", started, 27, 51)
    )
    return outdated, fresh


async def test_recheck_replaces_an_outdated_answer_with_the_fresher_one(hass, freezer):
    coordinator = _make_coordinator(hass)
    now = dt_util.utcnow()
    outdated, fresh = _outdated_and_fresh(now)
    coordinator.client = _FakeClient(outdated, fresh)

    result = await coordinator._async_fetch_poule_data()

    assert result is fresh
    # Same request first, then the differently formulated one, salted by 10-min bucket.
    assert coordinator.client.get_poule_data.await_args_list == [
        call("poule-1"),
        call(
            "poule-1", refresh=max(1, int(now.timestamp() // _RECHECK_BUCKET_SECONDS))
        ),
    ]
    assert coordinator.stale_recheck_attempts == 1
    assert coordinator.stale_responses_detected == 1
    assert coordinator.last_recheck_outcome == "fresher_response_used (+1 result(s))"
    assert coordinator.last_recheck_at == now
    assert coordinator.pending_results == []


async def test_recheck_keeps_the_original_answer_when_nothing_changes(hass, freezer):
    coordinator = _make_coordinator(hass)
    outdated, _ = _outdated_and_fresh(dt_util.utcnow())
    coordinator.client = _FakeClient(outdated, outdated)

    result = await coordinator._async_fetch_poule_data()

    assert result is outdated
    assert coordinator.stale_recheck_attempts == 1
    assert coordinator.stale_responses_detected == 0
    assert coordinator.last_recheck_outcome == "no_difference"
    assert [item["match_number"] for item in coordinator.pending_results] == ["1"]


@pytest.mark.parametrize(
    "error", [FFBBConnectionError("down"), FFBBNotFoundError("gone"), FFBBApiError("x")]
)
async def test_recheck_never_fails_the_update_when_the_extra_request_fails(
    hass, freezer, error
):
    coordinator = _make_coordinator(hass)
    outdated, _ = _outdated_and_fresh(dt_util.utcnow())
    coordinator.client = _FakeClient(outdated, error)

    result = await coordinator._async_fetch_poule_data()

    assert result is outdated
    assert coordinator.last_recheck_outcome == "failed"
    assert coordinator.stale_responses_detected == 0


async def test_no_extra_request_when_no_result_is_missing(hass, freezer):
    coordinator = _make_coordinator(hass)
    _, fresh = _outdated_and_fresh(dt_util.utcnow())
    coordinator.client = _FakeClient(fresh)

    result = await coordinator._async_fetch_poule_data()

    assert result is fresh
    coordinator.client.get_poule_data.assert_awaited_once_with("poule-1")
    assert coordinator.stale_recheck_attempts == 0
    assert coordinator.last_recheck_outcome is None
    assert coordinator.pending_results == []


def _outdated_and_fresh_aged(now: datetime, hours: float) -> tuple[dict, dict]:
    """Like _outdated_and_fresh, for a match that started `hours` ago."""
    earlier = now - timedelta(days=7)
    started = now - timedelta(hours=hours)
    outdated = _poule(
        _played_rencontre("m1", earlier), _unplayed_rencontre("m2", started)
    )
    fresh = _poule(
        _played_rencontre("m1", earlier), _played_rencontre("m2", started, 27, 51)
    )
    return outdated, fresh


async def test_no_extra_request_for_a_match_that_just_started(hass, freezer):
    """Under an hour the match is probably still being played."""
    coordinator = _make_coordinator(hass)
    just_started = _poule(
        _unplayed_rencontre("m", dt_util.utcnow() - timedelta(minutes=30))
    )
    coordinator.client = _FakeClient(just_started)

    await coordinator._async_fetch_poule_data()

    coordinator.client.get_poule_data.assert_awaited_once_with("poule-1")


async def test_recheck_runs_soon_after_a_match_ends(hass, freezer):
    """A score published on the FFBB reached a user 85 min late because the
    safety net waited 3 h after kick-off. A match that started 90 minutes ago
    and still has no result is now rechecked straight away."""
    coordinator = _make_coordinator(hass)
    outdated, fresh = _outdated_and_fresh_aged(dt_util.utcnow(), 1.5)
    coordinator.client = _FakeClient(outdated, fresh)

    result = await coordinator._async_fetch_poule_data()

    assert result is fresh
    assert coordinator.stale_recheck_attempts == 1
    assert coordinator.stale_responses_detected == 1
    # The diagnostics' own list of late results keeps its 3 h rule.
    assert coordinator.pending_results == []


async def test_recheck_runs_every_ten_minutes_just_after_a_match(hass, freezer):
    coordinator = _make_coordinator(hass)
    outdated, fresh = _outdated_and_fresh_aged(dt_util.utcnow(), 1.5)
    coordinator.client = _FakeClient(outdated, outdated, outdated, outdated, fresh)

    await coordinator._async_fetch_poule_data()  # normal + recheck
    assert coordinator.stale_recheck_attempts == 1

    freezer.tick(timedelta(minutes=5))
    await coordinator._async_fetch_poule_data()  # normal only: too soon
    assert coordinator.stale_recheck_attempts == 1
    assert coordinator.client.get_poule_data.await_count == 3

    freezer.tick(timedelta(minutes=5))  # 10 min after the first recheck
    result = await coordinator._async_fetch_poule_data()  # normal + recheck
    assert coordinator.stale_recheck_attempts == 2
    assert coordinator.client.get_poule_data.await_count == 5
    assert result is fresh


async def test_recheck_runs_at_most_once_an_hour_for_an_older_match(hass, freezer):
    """Past the early window (e.g. a cancelled match) the cadence is hourly."""
    coordinator = _make_coordinator(hass)
    outdated, fresh = _outdated_and_fresh_aged(dt_util.utcnow(), 12)
    coordinator.client = _FakeClient(outdated, outdated, outdated, outdated, fresh)

    await coordinator._async_fetch_poule_data()  # normal + recheck
    assert coordinator.stale_recheck_attempts == 1

    freezer.tick(timedelta(minutes=10))
    await coordinator._async_fetch_poule_data()  # normal only: too soon
    assert coordinator.stale_recheck_attempts == 1
    assert coordinator.client.get_poule_data.await_count == 3

    freezer.tick(timedelta(minutes=55))  # 65 min after the first recheck
    result = await coordinator._async_fetch_poule_data()  # normal + recheck
    assert coordinator.stale_recheck_attempts == 2
    assert coordinator.client.get_poule_data.await_count == 5
    assert result is fresh


async def test_the_chosen_answer_is_shared_through_the_poule_cache(hass, freezer):
    coordinator = _make_coordinator(hass)
    outdated, fresh = _outdated_and_fresh(dt_util.utcnow())
    coordinator.client = _FakeClient(outdated, fresh)

    first = await coordinator._async_fetch_poule_data()
    second = await coordinator._async_fetch_poule_data()

    assert first is second is fresh
    assert coordinator.client.get_poule_data.await_count == 2
    assert _get_poule_cache(hass, "poule-1").data is fresh


async def test_last_api_fetch_is_recorded_only_when_the_api_was_queried(hass, freezer):
    coordinator = _make_coordinator(hass)
    _, fresh = _outdated_and_fresh(dt_util.utcnow())
    coordinator.client = _FakeClient(fresh)
    assert coordinator.last_api_fetch_at is None

    await coordinator._async_fetch_poule_data()
    fetched_at = coordinator.last_api_fetch_at
    assert fetched_at == dt_util.utcnow()

    freezer.tick(timedelta(seconds=10))  # within the cache lifetime
    await coordinator._async_fetch_poule_data()
    assert coordinator.last_api_fetch_at == fetched_at


async def test_the_missing_score_shows_up_in_the_team_data(hass, freezer):
    """End to end: with an outdated answer for the normal request, the match
    still ends up with its score in the data the entities read."""
    coordinator = _make_coordinator(hass)
    outdated, fresh = _outdated_and_fresh(dt_util.utcnow())
    coordinator.client = _FakeClient(outdated, fresh)

    data = await coordinator._async_update_data()

    assert data.last_match is not None
    assert data.last_match.match_id == "m2"
    assert (data.last_match.team_score, data.last_match.opponent_score) == (27, 51)


# --- teams sharing a poule: a failing fetch is shared with those queued ------


def _make_sibling(hass, engagement_id: str) -> FFBBDataUpdateCoordinator:
    """Another team of the same poule (poule-1), with its own client."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        unique_id=engagement_id,
        data={
            CONF_ENGAGEMENT_ID: engagement_id,
            CONF_POULE_ID: "poule-1",
            CONF_TEAM_NAME: f"Team {engagement_id}",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_ORGANISME_ID: "org-1",
        },
    )
    entry.add_to_hass(hass)
    return FFBBDataUpdateCoordinator(hass, client=_FakeClient(_poule()), entry=entry)


class _SlowFailingClient:
    """A client whose poule request fails, but only once `gate` is released,
    so other teams can queue behind it first."""

    base_url = "https://api.example"
    token_refresh_failures = 0

    def __init__(self, error: Exception) -> None:
        self.gate = asyncio.Event()
        self.calls = 0
        self._error = error

    async def get_poule_data(self, poule_id: str, **_kwargs):
        self.calls += 1
        await self.gate.wait()
        raise self._error


async def _queue_behind(hass, failing: _SlowFailingClient, *queued):
    """Start a failing fetch, queue `queued` coordinators behind it, then let it
    fail. Returns the results of (failing, *queued), exceptions included."""
    first = _make_coordinator(hass)
    first.client = failing
    tasks = [asyncio.create_task(first._async_fetch_poule_data())]
    await asyncio.sleep(0)  # `first` takes the cache lock and starts its request
    for coordinator in queued:
        tasks.append(asyncio.create_task(coordinator._async_fetch_poule_data()))
    await asyncio.sleep(0)  # they are now waiting for the lock
    failing.gate.set()
    return await asyncio.gather(*tasks, return_exceptions=True)


async def test_teams_queued_behind_a_failing_fetch_fail_fast(hass):
    """Each queued team used to repeat the same request and wait for the same
    timeout, one after the other."""
    failing = _SlowFailingClient(FFBBConnectionError("down"))
    second, third = _make_sibling(hass, "e2"), _make_sibling(hass, "e3")

    results = await _queue_behind(hass, failing, second, third)

    assert all(isinstance(r, FFBBConnectionError) for r in results)
    assert all(str(r) == "down" for r in results)
    assert failing.calls == 1
    second.client.get_poule_data.assert_not_awaited()
    third.client.get_poule_data.assert_not_awaited()


async def test_the_failure_type_is_preserved_for_queued_teams(hass):
    """A 'not found' must still count as not found for the team that shares it."""
    failing = _SlowFailingClient(FFBBNotFoundError("poule gone"))
    sibling = _make_sibling(hass, "e2")

    results = await _queue_behind(hass, failing, sibling)

    assert all(isinstance(r, FFBBNotFoundError) for r in results)
    assert str(results[1]) == "poule gone"


async def test_a_team_that_refreshes_after_the_failure_queries_the_api_itself(hass):
    failing = _SlowFailingClient(FFBBConnectionError("down"))
    await _queue_behind(hass, failing)
    later = _make_sibling(hass, "e2")

    data = await later._async_fetch_poule_data()

    later.client.get_poule_data.assert_awaited_once()
    assert data["id"] == "poule-1"


async def test_the_failing_team_can_retry_straight_away(hass):
    """The Refresh button and the refresh action must never be blocked by the
    previous failure."""
    coordinator = _make_coordinator(hass)
    coordinator.client = _FakeClient(FFBBConnectionError("down"), _poule())

    with pytest.raises(FFBBConnectionError):
        await coordinator._async_fetch_poule_data()
    data = await coordinator._async_fetch_poule_data()

    assert coordinator.client.get_poule_data.await_count == 2
    assert data["id"] == "poule-1"
    assert _get_poule_cache(hass, "poule-1").failure_type is None


def _bye_rencontre(match_id: str, started: datetime) -> dict:
    """Return a bye round as the FFBB serves it: no opposing team at all.

    Mirrors the real payload of an "EXEMPT" round: idEngagementEquipe1 is
    null and no nomEquipe1 is given, while the tracked team is equipe2.
    """
    return {
        "id": match_id,
        "numero": "11571",
        "numeroJournee": "4",
        "resultatEquipe1": None,
        "resultatEquipe2": None,
        "joue": False,
        "date_rencontre": started.isoformat(),
        "idEngagementEquipe1": None,
        "idEngagementEquipe2": {"id": "engagement-123"},
        "salle": None,
    }


def test_bye_round_is_flagged_exempt_and_named_exempt(hass):
    """A round with no opposing team is a bye: flagged and named 'Exempt'."""
    coordinator = _make_coordinator(hass)
    started = datetime.now(UTC) + timedelta(days=3)

    data = coordinator._process_poule_data(
        _minimal_poule(_bye_rencontre("bye-1", started))
    )

    assert len(data.fixtures) == 1
    assert data.fixtures[0].match_id == "bye-1"
    assert data.fixtures[0].is_exempt is True
    assert data.fixtures[0].opponent_name == "Exempt"


def test_bye_round_does_not_replace_the_next_real_match(hass):
    """A bye dated before the next real match must not become next_match."""
    coordinator = _make_coordinator(hass)
    now = datetime.now(UTC)
    poule = _minimal_poule(_bye_rencontre("bye-1", now + timedelta(days=3)))
    poule["rencontres"].append(_unplayed_rencontre("real-1", now + timedelta(days=10)))

    data = coordinator._process_poule_data(poule)

    assert data.next_match is not None
    assert data.next_match.match_id == "real-1"
    assert data.next_match.is_exempt is False
    assert [m.match_id for m in data.fixtures] == ["bye-1", "real-1"]


def test_bye_round_alone_leaves_no_next_match(hass):
    """With only a bye left (even a past one), there is no next match."""
    coordinator = _make_coordinator(hass)
    now = datetime.now(UTC)

    for offset in (timedelta(days=3), timedelta(days=-30)):
        data = coordinator._process_poule_data(
            _minimal_poule(_bye_rencontre("bye-1", now + offset))
        )

        assert data.next_match is None
        assert [m.match_id for m in data.fixtures] == ["bye-1"]


def test_bye_round_is_never_dropped_from_fixtures(hass):
    """The bye was a scheduled fixture: it must stay in the calendar."""
    coordinator = _make_coordinator(hass)
    started = datetime.now(UTC) - timedelta(days=30)

    data = coordinator._process_poule_data(
        _minimal_poule(_bye_rencontre("bye-old", started))
    )

    assert [m.match_id for m in data.fixtures] == ["bye-old"]
    assert data.fixtures[0].is_exempt is True


def test_regular_match_is_not_exempt(hass):
    """A normal fixture with an opposing team keeps is_exempt False."""
    coordinator = _make_coordinator(hass)
    started = datetime.now(UTC) + timedelta(days=3)

    data = coordinator._process_poule_data(
        _minimal_poule(_unplayed_rencontre("regular", started))
    )

    assert data.next_match is not None
    assert data.next_match.is_exempt is False
    assert data.next_match.opponent_name == "Adversaire"


# --- phase change: the team has nothing left to play -------------------------


def _phase_issue_id(coordinator: FFBBDataUpdateCoordinator) -> str:
    return f"phase_change_{coordinator.engagement_id}"


def _phase_issue(hass, coordinator):
    return ir.async_get(hass).async_get_issue(DOMAIN, _phase_issue_id(coordinator))


def test_phase_change_delay_defaults_to_three_days(hass):
    coordinator = _make_coordinator(hass)

    assert coordinator._phase_change_after == timedelta(days=DEFAULT_PHASE_CHANGE_DAYS)
    assert DEFAULT_PHASE_CHANGE_DAYS == 3


def test_phase_change_delay_comes_from_the_options(hass):
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_ENGAGEMENT_ID: "engagement-123",
            CONF_POULE_ID: "poule-1",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_ORGANISME_ID: "org-1",
        },
        options={CONF_PHASE_CHANGE_DAYS: 10},
    )
    entry.add_to_hass(hass)

    coordinator = FFBBDataUpdateCoordinator(hass, client=None, entry=entry)

    assert coordinator._phase_change_after == timedelta(days=10)


async def test_refresh_raises_the_phase_change_issue_once_the_delay_has_passed(hass):
    """All matches played and the last one older than the delay: raise it."""
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.get_poule_data = AsyncMock(
        return_value=_poule(
            _played_rencontre("a", dt_util.utcnow() - timedelta(days=4))
        )
    )

    await coordinator._async_update_data()

    issue = _phase_issue(hass, coordinator)
    assert issue is not None
    assert issue.is_fixable is True
    assert issue.translation_key == "phase_change"
    assert issue.translation_placeholders == {"team_name": coordinator.team_name}
    assert issue.data == {"entry_id": coordinator.config_entry.entry_id}


async def test_refresh_does_not_raise_the_issue_before_the_delay(hass):
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.get_poule_data = AsyncMock(
        return_value=_poule(
            _played_rencontre("a", dt_util.utcnow() - timedelta(days=1))
        )
    )

    await coordinator._async_update_data()

    assert _phase_issue(hass, coordinator) is None


async def test_refresh_does_not_raise_the_issue_for_an_empty_calendar(hass):
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.get_poule_data = AsyncMock(return_value=_minimal_payload())

    await coordinator._async_update_data()

    assert _phase_issue(hass, coordinator) is None


def test_the_phase_change_issue_goes_away_when_a_match_is_scheduled(hass):
    """A new match appearing (phase 2 published in this poule) clears it."""
    coordinator = _make_coordinator(hass)
    now = dt_util.utcnow()
    finished = _poule(_played_rencontre("a", now - timedelta(days=10)))
    coordinator._check_phase_change(coordinator._process_poule_data(finished))
    assert _phase_issue(hass, coordinator) is not None

    scheduled = _poule(
        _played_rencontre("a", now - timedelta(days=10)),
        _unplayed_rencontre("b", now + timedelta(days=5)),
    )
    coordinator._check_phase_change(coordinator._process_poule_data(scheduled))

    assert _phase_issue(hass, coordinator) is None


def test_a_bye_round_does_not_count_as_a_match_left_to_play(hass):
    """A past bye after the last real match must not hide the phase change."""
    coordinator = _make_coordinator(hass)
    now = dt_util.utcnow()
    data = coordinator._process_poule_data(
        _poule(
            _played_rencontre("a", now - timedelta(days=20)),
            _bye_rencontre("bye-1", now - timedelta(days=6)),
        )
    )

    assert data.next_match is None
    assert coordinator._phase_change_suspected(data) is True


def test_a_stale_next_match_does_not_hide_the_phase_change(hass):
    """A match left unplayed far in the past is no match left to play."""
    coordinator = _make_coordinator(hass)
    now = dt_util.utcnow()
    data = coordinator._process_poule_data(
        _poule(
            _unplayed_rencontre("postponed", now - timedelta(days=40)),
            _played_rencontre("last", now - timedelta(days=10)),
        )
    )

    assert data.next_match is not None
    assert data.next_match.is_stale is True
    assert coordinator._phase_change_suspected(data) is True


def test_a_stale_next_match_still_waits_for_the_delay(hass):
    """The delay applies as usual: a recent last match raises nothing."""
    coordinator = _make_coordinator(hass)
    now = dt_util.utcnow()
    data = coordinator._process_poule_data(
        _poule(
            _unplayed_rencontre("postponed", now - timedelta(days=40)),
            _played_rencontre("last", now - timedelta(days=1)),
        )
    )

    assert data.next_match is not None
    assert data.next_match.is_stale is True
    assert coordinator._phase_change_suspected(data) is False


def test_a_real_upcoming_match_still_blocks_the_phase_change(hass):
    """A genuine (non-stale) next match keeps the detection silent."""
    coordinator = _make_coordinator(hass)
    now = dt_util.utcnow()
    data = coordinator._process_poule_data(
        _poule(
            _played_rencontre("a", now - timedelta(days=10)),
            _unplayed_rencontre("b", now + timedelta(days=5)),
        )
    )

    assert data.next_match is not None
    assert data.next_match.is_stale is False
    assert coordinator._phase_change_suspected(data) is False


def test_a_bye_flagged_as_played_never_becomes_the_last_match(hass):
    """Even if the API marks a bye round as played, the last real match stays."""
    coordinator = _make_coordinator(hass)
    now = datetime.now(UTC)
    bye = _bye_rencontre("bye-1", now - timedelta(days=3))
    bye["joue"] = True
    poule = _minimal_poule(_played_rencontre("real-1", now - timedelta(days=10)))
    poule["rencontres"].append(bye)

    data = coordinator._process_poule_data(poule)

    assert data.last_match is not None
    assert data.last_match.match_id == "real-1"
    assert [m.match_id for m in data.fixtures] == ["real-1", "bye-1"]


def _live_data(coordinator, *, started_ago: timedelta = timedelta(minutes=10)):
    """Team data whose next match started `started_ago` ago (inside the live window)."""
    return coordinator._process_poule_data(
        _minimal_poule(
            _unplayed_rencontre("match-live", datetime.now(UTC) - started_ago)
        )
    )


async def _fail_refresh(coordinator, error) -> None:
    coordinator._async_fetch_poule_data = AsyncMock(side_effect=error)
    with pytest.raises(UpdateFailed):
        await coordinator._async_update_data()


@pytest.mark.parametrize(
    "error",
    [
        FFBBNotFoundError("gone"),
        FFBBConnectionError("down"),
        FFBBApiError("HTTP 429"),
    ],
)
async def test_failed_refresh_without_data_uses_base_interval(hass, error):
    """Before any data was loaded there is no live window to protect: a
    shortened interval must not persist across an outage or a 404."""
    coordinator = _make_coordinator(hass)
    coordinator.update_interval = timedelta(seconds=30)

    await _fail_refresh(coordinator, error)

    assert coordinator.update_interval == timedelta(minutes=DEFAULT_SCAN_INTERVAL)


async def test_failed_refresh_outside_live_window_uses_base_interval(hass):
    coordinator = _make_coordinator(hass)
    coordinator.data = coordinator._process_poule_data(
        _minimal_poule(
            _unplayed_rencontre("match-far", datetime.now(UTC) + timedelta(days=3))
        )
    )

    await _fail_refresh(coordinator, FFBBConnectionError("down"))

    assert coordinator.update_interval == timedelta(minutes=DEFAULT_SCAN_INTERVAL)


async def test_failed_refresh_in_live_window_retries_at_live_interval(hass):
    """A blip at 21:50 of a 20:30 match must not push the next try to 22:50."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _live_data(coordinator)

    await _fail_refresh(coordinator, FFBBConnectionError("blip"))

    assert coordinator.update_interval == timedelta(minutes=LIVE_SCAN_INTERVAL)


async def test_failed_refresh_backs_off_then_returns_to_base_interval(hass):
    coordinator = _make_coordinator(hass)
    coordinator.data = _live_data(coordinator)
    seen = []

    # live interval, each backoff step, then two attempts at the base interval
    for _ in range(len(FAILURE_BACKOFF_STEPS_MINUTES) + 3):
        await _fail_refresh(coordinator, FFBBConnectionError("down"))
        seen.append(coordinator.update_interval)

    assert seen == [
        timedelta(minutes=LIVE_SCAN_INTERVAL),
        *(timedelta(minutes=m) for m in FAILURE_BACKOFF_STEPS_MINUTES),
        timedelta(minutes=DEFAULT_SCAN_INTERVAL),
        timedelta(minutes=DEFAULT_SCAN_INTERVAL),
    ]


async def test_failed_refresh_in_live_window_with_not_found_uses_base_interval(hass):
    """Retrying quickly cannot bring a vanished poule back."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _live_data(coordinator)

    await _fail_refresh(coordinator, FFBBNotFoundError("gone"))

    assert coordinator.update_interval == timedelta(minutes=DEFAULT_SCAN_INTERVAL)


async def test_successful_refresh_resets_the_retry_ladder(hass):
    coordinator = _make_coordinator(hass)
    data = _live_data(coordinator)
    coordinator.data = data
    for _ in range(3):
        await _fail_refresh(coordinator, FFBBConnectionError("down"))
    assert coordinator._consecutive_failures == 3

    coordinator._async_fetch_poule_data = AsyncMock(
        return_value=_minimal_poule(
            _unplayed_rencontre("match-live", datetime.now(UTC) - timedelta(minutes=10))
        )
    )
    await coordinator._async_update_data()
    assert coordinator._consecutive_failures == 0

    await _fail_refresh(coordinator, FFBBConnectionError("down again"))
    assert coordinator.update_interval == timedelta(minutes=LIVE_SCAN_INTERVAL)


async def test_failed_refresh_retry_never_outlasts_the_live_window(hass):
    """Third failure would wait 15 min, but the window closes in ~2 min."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _live_data(
        coordinator, started_ago=timedelta(hours=2, minutes=58)
    )
    coordinator._consecutive_failures = 2

    await _fail_refresh(coordinator, FFBBConnectionError("down"))

    assert coordinator.update_interval < timedelta(minutes=3)


async def test_token_refresh_issue_is_raised_even_when_refresh_fails(hass):
    """When both the dynamic token refresh and the fallback token fail with
    HTTP 401/403, _async_update_data raises UpdateFailed -- and must still
    surface the token_refresh_failing alert."""
    coordinator = _make_coordinator(hass)
    coordinator.client = AsyncMock()
    coordinator.client.token_refresh_failures = 3
    coordinator.client.get_poule_data = AsyncMock(
        side_effect=FFBBApiError("FFBB API returned HTTP 401")
    )

    with pytest.raises(UpdateFailed):
        await coordinator._async_update_data()

    assert (
        ir.async_get(hass).async_get_issue(DOMAIN, _token_issue_id(coordinator))
        is not None
    )


async def test_early_rechecks_ten_minutes_apart_vary_the_refresh_shape(hass, freezer):
    """Two early rechecks 10 minutes apart inside the same clock hour must pass
    distinct `refresh` values rather than repeating the same cached shape."""
    freezer.move_to("2026-10-02T14:05:00+00:00")
    coordinator = _make_coordinator(hass)
    outdated, fresh = _outdated_and_fresh_aged(dt_util.utcnow(), 1.5)
    coordinator.client = _FakeClient(outdated, outdated, outdated, fresh)

    await coordinator._async_fetch_poule_data()
    freezer.tick(timedelta(minutes=10))
    await coordinator._async_fetch_poule_data()

    recheck_calls = [
        c.kwargs["refresh"]
        for c in coordinator.client.get_poule_data.await_args_list
        if "refresh" in c.kwargs
    ]
    assert len(recheck_calls) == 2
    assert recheck_calls[0] != recheck_calls[1]


async def test_sibling_team_can_recheck_its_own_missing_result_on_cache_hit(
    hass, freezer
):
    """Team A has no pending match and fills the shared poule cache; Team B in
    the same poule hits that cache 5 s later and still rechecks its own match."""
    now = dt_util.utcnow()
    sibling_unplayed = _unplayed_rencontre("b-match", now - timedelta(hours=2))
    sibling_unplayed["idEngagementEquipe1"] = {"id": "engagement-456"}
    sibling_unplayed["idEngagementEquipe2"] = {"id": "engagement-789"}
    sibling_played = {
        **sibling_unplayed,
        "joue": True,
        "resultatEquipe1": 71,
        "resultatEquipe2": 64,
    }
    outdated = _poule(sibling_unplayed)
    fresh = _poule(sibling_played)

    team_a = _make_coordinator(hass)
    team_a.client = _FakeClient(outdated)
    team_b = _make_sibling(hass, "engagement-456")
    team_b.client = _FakeClient(fresh)
    team_c = _make_sibling(hass, "engagement-789")
    team_c.client = _FakeClient(outdated)

    assert await team_a._async_fetch_poule_data() is outdated
    assert team_a.stale_recheck_attempts == 0

    freezer.tick(timedelta(seconds=5))
    assert await team_b._async_fetch_poule_data() is fresh
    assert team_b.stale_recheck_attempts == 1
    assert _get_poule_cache(hass, "poule-1").data is fresh

    # If the score is still missing, a third sibling does not duplicate the
    # pool-wide recheck within the cooldown window.
    _get_poule_cache(hass, "poule-1").data = outdated
    await team_c._async_fetch_poule_data()
    assert team_c.stale_recheck_attempts == 0


async def test_concurrent_startup_waits_for_saved_not_found_streaks(hass):
    """A second coordinator starting while disk loading is still in flight must
    wait on the lock instead of observing an empty dict."""
    since = dt_util.utcnow() - timedelta(days=2)
    gate = asyncio.Event()
    load_calls = 0

    async def _slow_load():
        nonlocal load_calls
        load_calls += 1
        await gate.wait()
        return {NOT_FOUND_TEAM_KEY: since.isoformat()}

    first = _make_coordinator(hass)
    second = _make_coordinator(hass)
    store = hass.data.setdefault(DOMAIN, {})["_not_found_store"] = AsyncMock()
    store.async_load = _slow_load

    task1 = asyncio.create_task(first._async_setup())
    await asyncio.sleep(0)
    task2 = asyncio.create_task(second._async_setup())
    await asyncio.sleep(0)
    assert not task2.done()

    gate.set()
    await asyncio.gather(task1, task2)

    assert load_calls == 1
    assert first._not_found_since == since
    assert second._not_found_since == since


def test_null_json_fields_never_become_literal_none_strings(hass):
    """Explicit JSON nulls in IDs, numbers or team names map to '' or 'N/A'."""
    coordinator = _make_coordinator(hass)
    poule = {
        "id": "poule-1",
        "nom": None,
        "rencontres": [
            {
                "id": None,
                "numero": None,
                "numeroJournee": None,
                "joue": False,
                "nomEquipe1": None,
                "nomEquipe2": "Adversaire",
                "date_rencontre": None,
                "idEngagementEquipe1": {"id": "engagement-123"},
                "idEngagementEquipe2": {"id": None},
                "salle": None,
            }
        ],
        "classements": [
            {
                "id": "r1",
                "idEngagement": {"id": None, "nom": None},
                "nomEquipe": None,
                "position": 1,
            },
            {
                "id": "r2",
                "idEngagement": "flat-id",
                "nomEquipe": None,
                "position": 2,
            },
        ],
    }

    result = coordinator._process_poule_data(poule)
    fixture = result.fixtures[0]
    assert fixture.match_id == ""
    assert fixture.match_number == ""
    assert fixture.round_number == ""
    assert [row["team_name"] for row in result.standings] == ["N/A", "N/A"]

    summary = coordinator._summarize_pending(
        {"numero": None, "numeroJournee": None}, timedelta(hours=4)
    )
    assert summary["match_number"] == ""
    assert summary["round"] == ""


def test_undated_played_match_does_not_override_dated_last_match(hass):
    """An undated forfeit must not stick after later dated matches all season."""
    coordinator = _make_coordinator(hass)
    now = datetime.now(UTC)
    undated_forfeit = {
        "id": "forfeit",
        "numero": "1",
        "numeroJournee": "1",
        "joue": True,
        "resultatEquipe1": 20,
        "resultatEquipe2": 0,
        "nomEquipe1": "Basket Landes",
        "nomEquipe2": "Forfait Club",
        "date_rencontre": None,
        "idEngagementEquipe1": {"id": "engagement-123"},
        "idEngagementEquipe2": {"id": "engagement-456"},
        "salle": None,
    }
    only_forfeit = coordinator._process_poule_data(_poule(undated_forfeit))
    assert only_forfeit.last_match is not None
    assert only_forfeit.last_match.match_id == "forfeit"

    with_dated = coordinator._process_poule_data(
        _poule(
            _played_rencontre("dated-match", now - timedelta(days=2)), undated_forfeit
        )
    )
    assert with_dated.last_match is not None
    assert with_dated.last_match.match_id == "dated-match"


async def test_naive_ffbb_dates_are_parsed_in_europe_paris_whatever_ha_zone(hass):
    """Naive FFBB datetimes represent French local time, even on a UTC HA host."""
    await hass.config.async_set_time_zone("UTC")
    coordinator = _make_coordinator(hass)
    summer_match = _unplayed_rencontre("summer", datetime.now(UTC))
    summer_match["date_rencontre"] = "2026-09-26T16:00:00"  # CEST = UTC+2 -> 14:00 UTC
    winter_match = _unplayed_rencontre("winter", datetime.now(UTC))
    winter_match["date_rencontre"] = "2026-01-10T20:00:00"  # CET = UTC+1 -> 19:00 UTC

    data = coordinator._process_poule_data(_poule(winter_match, summer_match))

    by_id = {m.match_id: m.match_date for m in data.fixtures}
    assert by_id["winter"] == datetime(2026, 1, 10, 19, 0, tzinfo=UTC)
    assert by_id["summer"] == datetime(2026, 9, 26, 14, 0, tzinfo=UTC)


def test_non_string_dates_and_numeric_postal_codes_never_raise(hass):
    """Malformed non-string dates and integer postal codes must not raise TypeError."""
    coordinator = _make_coordinator(hass)
    weird_match = {
        "id": "m-weird",
        "numero": 42,
        "numeroJournee": 3,
        "joue": False,
        "nomEquipe1": ["bad"],
        "nomEquipe2": 999,
        "date_rencontre": 1760000000,
        "idEngagementEquipe1": {"id": "engagement-123"},
        "idEngagementEquipe2": {"id": "engagement-456"},
        "salle": {
            "libelle": "Gymnase",
            "adresse": 12,
            "commune": {"libelle": "Dax", "codePostal": 40100},
        },
    }

    data = coordinator._process_poule_data(_poule(weird_match))

    assert len(data.fixtures) == 1
    fixture = data.fixtures[0]
    assert fixture.match_date is None
    assert fixture.team_name == "Basket Landes"
    assert fixture.opponent_name == "999"
    assert fixture.opponent_engagement_id == "engagement-456"
    assert fixture.gym_postal_code == "40100"
    assert fixture.formatted_address == "Gymnase, 12, 40100, Dax"


def test_standings_expose_initial_points_irregularities_and_engagement_id(hass):
    """Standings rows expose `initial_points` (and `irregularities` for the card's
    'I' column) from Directus's `pointsInitiaux`, plus `engagement_id`."""
    coordinator = _make_coordinator(hass)
    data = {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [],
        "classements": [
            {
                "id": "r1",
                "idEngagement": {"id": "engagement-123", "nom": "Basket Landes"},
                "position": 1,
                "points": 8,
                "pointsInitiaux": "2",
            },
            {
                "id": "r-bye",
                "idEngagement": None,
                "position": 2,
            },
        ],
    }

    standings = coordinator._process_poule_data(data).standings

    assert standings[0]["engagement_id"] == "engagement-123"
    assert standings[0]["initial_points"] == 2
    assert standings[0]["irregularities"] == 2
    assert standings[1]["engagement_id"] is None
    assert standings[1]["initial_points"] is None
    assert standings[1]["irregularities"] is None


async def test_recheck_replaces_outdated_answer_when_pending_match_was_rescheduled(
    hass, freezer
):
    """A postponed match (moved to the future, still unplayed) clears pending
    results even though `_count_results` did not increase."""
    coordinator = _make_coordinator(hass)
    now = dt_util.utcnow()
    outdated = _poule(_unplayed_rencontre("m-postponed", now - timedelta(hours=2)))
    rescheduled = _poule(_unplayed_rencontre("m-postponed", now + timedelta(days=14)))
    coordinator.client = _FakeClient(outdated, rescheduled)

    result = await coordinator._async_fetch_poule_data()

    assert result is rescheduled
    assert coordinator.stale_recheck_attempts == 1
    assert coordinator.stale_responses_detected == 1
    assert coordinator.last_recheck_outcome == (
        "fresher_response_used (1 rescheduled/cleared)"
    )


# --- Team logo (engagement) takes priority over the club logo (organisme) ---

_LOGO_BASE = "https://api.ffbb.app/assets/"
_LOGO_QUERY = "?height=220&fit=contain&format=avif"


def _raw_match_with_logos(*, eng1_logo, org1_logo, eng2_logo, org2_logo):
    """A raw rencontre whose two sides carry the given team/club logos."""
    eng1: dict = {"id": "eng-1"}
    eng2: dict = {"id": "eng-2"}
    org1: dict = {"id": "org-1"}
    org2: dict = {"id": "org-2"}
    if eng1_logo is not None:
        eng1["logo"] = eng1_logo
    if eng2_logo is not None:
        eng2["logo"] = eng2_logo
    if org1_logo is not None:
        org1["logo"] = org1_logo
    if org2_logo is not None:
        org2["logo"] = org2_logo
    return {
        "id": "match-logos",
        "numero": "1",
        "numeroJournee": "1",
        "resultatEquipe1": None,
        "resultatEquipe2": None,
        "joue": False,
        "nomEquipe1": "Home",
        "nomEquipe2": "Away",
        "date_rencontre": None,
        "idEngagementEquipe1": eng1,
        "idEngagementEquipe2": eng2,
        "idOrganismeEquipe1": org1,
        "idOrganismeEquipe2": org2,
        "salle": None,
    }


def test_match_logo_prefers_team_logo_over_club_logo(hass):
    """The logo of the team is the one the FFBB website shows: it wins over
    the logo of the club, on both sides of the fixture."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    raw = _raw_match_with_logos(
        eng1_logo="team-home",
        org1_logo="club-home",
        eng2_logo="team-away",
        org2_logo="club-away",
    )

    as_home = coordinator._parse_match(raw, is_home=True)
    assert as_home.team_logo_url == f"{_LOGO_BASE}team-home{_LOGO_QUERY}"
    assert as_home.opponent_logo_url == f"{_LOGO_BASE}team-away{_LOGO_QUERY}"

    as_away = coordinator._parse_match(raw, is_home=False)
    assert as_away.team_logo_url == f"{_LOGO_BASE}team-away{_LOGO_QUERY}"
    assert as_away.opponent_logo_url == f"{_LOGO_BASE}team-home{_LOGO_QUERY}"


def test_match_logo_uses_team_logo_when_club_has_none(hass):
    """A club with no logo registered but a team that has one (the case of a
    club whose organisme `logo` is null while its engagement has a logo)."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    raw = _raw_match_with_logos(
        eng1_logo="team-home", org1_logo=None, eng2_logo="team-away", org2_logo=None
    )

    parsed = coordinator._parse_match(raw, is_home=False)

    assert parsed.team_logo_url == f"{_LOGO_BASE}team-away{_LOGO_QUERY}"
    assert parsed.opponent_logo_url == f"{_LOGO_BASE}team-home{_LOGO_QUERY}"


def test_match_logo_falls_back_to_club_logo_when_team_has_none(hass):
    """No team logo: the club logo is used, as it was before."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    raw = _raw_match_with_logos(
        eng1_logo=None, org1_logo="club-home", eng2_logo=None, org2_logo="club-away"
    )

    parsed = coordinator._parse_match(raw, is_home=True)

    assert parsed.team_logo_url == f"{_LOGO_BASE}club-home{_LOGO_QUERY}"
    assert parsed.opponent_logo_url == f"{_LOGO_BASE}club-away{_LOGO_QUERY}"


def test_match_logo_none_when_neither_team_nor_club_has_one(hass):
    """No logo anywhere resolves to None, not a broken URL."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    raw = _raw_match_with_logos(
        eng1_logo=None, org1_logo=None, eng2_logo=None, org2_logo=None
    )

    parsed = coordinator._parse_match(raw, is_home=True)

    assert parsed.team_logo_url is None
    assert parsed.opponent_logo_url is None


def test_match_logo_accepts_nested_object_shape(hass):
    """A team `logo` that comes back as an object holding the asset id (the
    shape the FFBB website receives) is read like a bare id; an object with
    no usable id is ignored in favour of the club logo."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    raw = _raw_match_with_logos(
        eng1_logo={"id": "team-home", "gradient_color": "#ba1475"},
        org1_logo=None,
        eng2_logo={"gradient_color": "#000000"},
        org2_logo="club-away",
    )

    parsed = coordinator._parse_match(raw, is_home=True)

    assert parsed.team_logo_url == f"{_LOGO_BASE}team-home{_LOGO_QUERY}"
    assert parsed.opponent_logo_url == f"{_LOGO_BASE}club-away{_LOGO_QUERY}"


def _standings_data(*, row_engagement, rencontres=()):
    return {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": list(rencontres),
        "classements": [
            {
                "id": "rank-1",
                "idEngagement": row_engagement,
                "nomEquipe": "Team",
                "matchJoues": 1,
                "points": 2,
                "position": 1,
                "gagnes": 1,
                "perdus": 0,
            }
        ],
    }


def test_standings_logo_prefers_team_logo_over_club_logo(hass):
    """A standings row carrying both logos shows the team logo."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    data = _standings_data(
        row_engagement={
            "id": "eng-1",
            "nom": "Team",
            "logo": "team-uuid",
            "idOrganisme": {"id": "org-1", "code": "OCC0031076", "logo": "club-uuid"},
        }
    )

    result = coordinator._process_poule_data(data)

    assert result.standings[0]["logo_url"] == f"{_LOGO_BASE}team-uuid{_LOGO_QUERY}"


def test_standings_logo_uses_team_logo_when_club_has_none(hass):
    """The club has no logo (`logo: null`) but the team does: the team logo
    is used instead of leaving the row without one."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    data = _standings_data(
        row_engagement={
            "id": "eng-1",
            "nom": "Team",
            "logo": "team-uuid",
            "idOrganisme": {"id": "org-1", "code": "OCC0031076", "logo": None},
        }
    )

    result = coordinator._process_poule_data(data)

    assert result.standings[0]["logo_url"] == f"{_LOGO_BASE}team-uuid{_LOGO_QUERY}"


def test_standings_logo_team_logo_falls_back_to_rencontres(hass):
    """A row whose engagement carries no logo takes the team logo found on the
    rencontres for the same engagement id, before any club logo."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    data = _standings_data(
        row_engagement="eng-flat",
        rencontres=[
            {
                "id": "match-1",
                "idEngagementEquipe1": {"id": "eng-flat", "logo": "team-from-match"},
                "idOrganismeEquipe1": {"id": "org-flat", "logo": "club-from-match"},
                "idEngagementEquipe2": {"id": "eng-other"},
                "idOrganismeEquipe2": {"id": "org-other"},
            }
        ],
    )

    result = coordinator._process_poule_data(data)

    assert (
        result.standings[0]["logo_url"] == f"{_LOGO_BASE}team-from-match{_LOGO_QUERY}"
    )


def test_standings_logo_falls_back_to_club_logo_when_team_has_none(hass):
    """No team logo anywhere: the club logo is used, as before."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    data = _standings_data(
        row_engagement={
            "id": "eng-1",
            "nom": "Team",
            "idOrganisme": {"id": "org-1", "code": "OCC0031076", "logo": "club-uuid"},
        }
    )

    result = coordinator._process_poule_data(data)

    assert result.standings[0]["logo_url"] == f"{_LOGO_BASE}club-uuid{_LOGO_QUERY}"


# --- club logos delivered as a nested object ---------------------------------
#
# Directus hands a `logo` relation back either as a bare asset id or, when the
# relation is expanded, as an object holding it under `id`. Team logos have
# always accepted both (_logo_id); the club (organisme) logos must too, instead
# of being turned into text like "{'id': '...'}" inside the URL.


def test_standings_builds_logo_url_from_club_logo_object(hass):
    """A club logo given as {"id": ...} in a classement row builds a clean URL."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    data = {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [],
        "classements": [
            {
                "id": "rank-1",
                "idEngagement": {
                    "id": "engagement-nested",
                    "nom": "Nested Org Team",
                    "idOrganisme": {
                        "id": "org-nested",
                        "code": "NAQ0040999",
                        "logo": {"id": "club-logo-uuid"},
                    },
                },
                "nomEquipe": "Nested Org Team",
                "matchJoues": 2,
                "points": 4,
                "position": 1,
                "gagnes": 2,
                "perdus": 0,
            }
        ],
    }

    result = coordinator._process_poule_data(data)

    assert result.standings[0]["logo_url"] == (
        "https://api.ffbb.app/assets/club-logo-uuid?height=220&fit=contain&format=avif"
    )


def test_standings_falls_back_to_rencontres_club_logo_objects(hass):
    """The rencontres fallback reads club logo objects on both sides of a match."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    data = {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [
            {
                "id": "match-1",
                "idEngagementEquipe1": {"id": "engagement-home"},
                "idOrganismeEquipe1": {
                    "id": "org-home",
                    "code": "NAQ0040141",
                    "logo": {"id": "home-logo-uuid"},
                },
                "idEngagementEquipe2": {"id": "engagement-away"},
                "idOrganismeEquipe2": {
                    "id": "org-away",
                    "code": "NAQ0040002",
                    "logo": {"id": "away-logo-uuid"},
                },
            }
        ],
        "classements": [
            {
                "id": "rank-home",
                "idEngagement": "engagement-home",
                "nomEquipe": "Home Team",
                "matchJoues": 1,
                "points": 2,
                "position": 1,
                "gagnes": 1,
                "perdus": 0,
            },
            {
                "id": "rank-away",
                "idEngagement": "engagement-away",
                "nomEquipe": "Away Team",
                "matchJoues": 1,
                "points": 1,
                "position": 2,
                "gagnes": 0,
                "perdus": 1,
            },
        ],
    }

    result = coordinator._process_poule_data(data)

    urls = {row["team_name"]: row["logo_url"] for row in result.standings}
    assert urls["Home Team"] == (
        "https://api.ffbb.app/assets/home-logo-uuid?height=220&fit=contain&format=avif"
    )
    assert urls["Away Team"] == (
        "https://api.ffbb.app/assets/away-logo-uuid?height=220&fit=contain&format=avif"
    )


@pytest.mark.parametrize("logo", [{"id": None}, {}, "", None, 0])
def test_standings_club_logo_without_an_id_gives_no_logo(hass, logo):
    """An empty or id-less club logo means no logo, never a broken URL."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    data = {
        "id": "poule-1",
        "nom": "Poule A",
        "rencontres": [],
        "classements": [
            {
                "id": "rank-1",
                "idEngagement": {
                    "id": "engagement-nested",
                    "nom": "Nested Org Team",
                    "idOrganisme": {
                        "id": "org-nested",
                        "code": "NAQ0040999",
                        "logo": logo,
                    },
                },
                "nomEquipe": "Nested Org Team",
                "matchJoues": 2,
                "points": 4,
                "position": 1,
                "gagnes": 2,
                "perdus": 0,
            }
        ],
    }

    result = coordinator._process_poule_data(data)

    assert result.standings[0]["logo_url"] is None


def test_match_logo_urls_from_club_logo_objects(hass):
    """A match's team/opponent logo falls back to the club logo, given as an object."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    parsed = coordinator._parse_match(
        {
            "id": "match-x",
            "numero": "1",
            "numeroJournee": "1",
            "resultatEquipe1": None,
            "resultatEquipe2": None,
            "joue": False,
            "nomEquipe1": "Basket Landes",
            "nomEquipe2": "Adversaire",
            "date_rencontre": None,
            "idOrganismeEquipe1": {"id": "org-1", "logo": {"id": "home-club-uuid"}},
            "idOrganismeEquipe2": {"id": "org-2", "logo": {"id": "away-club-uuid"}},
            "salle": None,
        },
        is_home=True,
    )

    assert parsed.team_logo_url == (
        "https://api.ffbb.app/assets/home-club-uuid?height=220&fit=contain&format=avif"
    )
    assert parsed.opponent_logo_url is not None
    assert "/assets/away-club-uuid" in parsed.opponent_logo_url
    assert "{" not in parsed.opponent_logo_url


def test_match_logo_urls_from_bare_club_logo_ids_unchanged(hass):
    """Regression guard: the usual bare-id shape still gives the same URLs."""
    coordinator = _make_coordinator_with_client(hass, "https://api.ffbb.app")
    parsed = coordinator._parse_match(
        {
            "id": "match-x",
            "numero": "1",
            "numeroJournee": "1",
            "resultatEquipe1": None,
            "resultatEquipe2": None,
            "joue": False,
            "nomEquipe1": "Basket Landes",
            "nomEquipe2": "Adversaire",
            "date_rencontre": None,
            "idOrganismeEquipe1": {"id": "org-1", "logo": "home-club-uuid"},
            "idOrganismeEquipe2": {"id": "org-2", "logo": "away-club-uuid"},
            "salle": None,
        },
        is_home=True,
    )

    assert parsed.team_logo_url == (
        "https://api.ffbb.app/assets/home-club-uuid?height=220&fit=contain&format=avif"
    )
    assert "/assets/away-club-uuid" in parsed.opponent_logo_url


def test_custom_team_name_propagates_to_data_matches_and_standings_only(
    hass, sample_poule_data
):
    """custom_team_name overrides display name in fixtures/standings, not device ID/name."""
    from custom_components.ffbb_tracker.entity import team_device_info

    entry = MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_ENGAGEMENT_ID: "engagement-123",
            CONF_POULE_ID: "poule-1",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_ORGANISME_ID: "org-1",
        },
        options={CONF_CUSTOM_TEAM_NAME: "U15 Filles"},
    )
    entry.add_to_hass(hass)
    coordinator = FFBBDataUpdateCoordinator(hass, client=None, entry=entry)

    assert coordinator.official_team_name == "Basket Landes"
    assert coordinator.custom_team_name == "U15 Filles"
    assert coordinator.team_name == "U15 Filles"
    # Device name stays anchored to the official FFBB name so entity IDs never drift
    assert (
        team_device_info(coordinator)["name"] == "Basket Landes - Excellence Régionale"
    )

    data = coordinator._process_poule_data(sample_poule_data)
    assert data.team_name == "U15 Filles"
    assert all(m.team_name == "U15 Filles" for m in data.fixtures)
    own_row = next(
        row for row in data.standings if row["engagement_id"] == "engagement-123"
    )
    assert own_row["team_name"] == "U15 Filles"
