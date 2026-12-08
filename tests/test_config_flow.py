"""Tests for FFBBTrackerConfigFlow.

Covers the two scenarios that took the most back-and-forth during review:
- reconfiguring an entry towards an engagement_id already used by another
  entry must abort with "already_configured", not silently create a
  duplicate;
- reconfiguring an entry back to the *same* engagement_id it already had
  must succeed with "reconfigure_successful", not falsely abort.

Also covers the URL/raw-ID detection patterns, since a regression there
routes valid input into the wrong step silently, and the options flow
that lets the user tune the polling interval after setup.

Additionally covers the full club-search path (async_step_club and
async_step_team end to end, not just the direct-URL/ID shortcut), every
error branch surfaced from the FFBB API at each step, and the stale
device cleanup that runs when reconfiguring an entry towards a
*different* team -- a data-deleting side effect that deserves its own
test, not just visual review.
"""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import pytest
import voluptuous as vol
from homeassistant.config_entries import SOURCE_RECONFIGURE
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import device_registry as dr
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.ffbb_tracker.api import (
    FFBBApiError,
    FFBBConnectionError,
    FFBBNotFoundError,
)
from custom_components.ffbb_tracker.config_flow import (
    FFBBTrackerConfigFlow,
    FFBBTrackerOptionsFlow,
)
from custom_components.ffbb_tracker.const import (
    CONF_COMPETITION_NAME,
    CONF_CUSTOM_TEAM_NAME,
    CONF_ENGAGEMENT_ID,
    CONF_LIVE_POLLING,
    CONF_LIVE_SCAN_INTERVAL,
    CONF_LIVE_WINDOW_AFTER_HOURS,
    CONF_ORGANISME_ID,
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
    MAX_PHASE_CHANGE_DAYS,
    MAX_SCAN_INTERVAL,
)
from custom_components.ffbb_tracker.team_picker import (
    RAW_ID_PATTERN,
    URL_ID_PATTERN,
    engagement_id_from_query,
    may_be_club_search,
)

SAMPLE_ENGAGEMENT = {
    "id": "123456",
    "nom": "Basket Landes",
    "idOrganisme": {"id": "org-1", "nom": "Basket Landes", "code": "NAQ0040141"},
    "idCompetition": {"id": "comp-1", "nom": "Excellence Régionale"},
    "idPoule": {"id": "poule-1", "nom": "Poule A"},
}

SAMPLE_CLUBS = [
    {"id": "1", "nom": "Basket Landes", "code": "NAQ0040141"},
]

SAMPLE_CLUB_ENGAGEMENTS = [
    {
        "id": "123456",
        "nom": "Basket Landes",
        "idCompetition": {"id": "comp-1", "nom": "Excellence Régionale"},
        "idPoule": {"id": "poule-1", "nom": "Poule A"},
    }
]


# ---------------------------------------------------------------------------
# Pattern matching
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "url",
    [
        "https://competitions.ffbb.com/equipe/engagement/123456",
        "https://competitions.ffbb.com/equipes/123456",
        "https://competitions.ffbb.com/équipe/123456",
    ],
)
def test_url_id_pattern_matches_team_urls(url):
    """Various real-world-shaped team URLs must yield the numeric ID."""
    match = URL_ID_PATTERN.search(url)
    assert match is not None
    assert match.group(1) == "123456"


@pytest.mark.parametrize(
    "url",
    [
        "https://competitions.ffbb.com/equipes/123456/2025",
        "https://competitions.ffbb.com/equipes/123456/calendrier",
        "https://competitions.ffbb.com/equipes/123456/",
        "https://competitions.ffbb.com/equipes/123456?tab=1",
        "https://competitions.ffbb.com/equipe/engagement/123456/2025/9",
        "https://competitions.ffbb.com/ligues/naq/clubs/naq0040141/equipes/123456",
        # An intermediate segment that merely STARTS with digits is no ID.
        "https://competitions.ffbb.com/equipes/2025-2026/123456",
        "https://competitions.ffbb.com/equipes/1er-tour/123456",
        "https://competitions.ffbb.com/equipes/123456#section",
    ],
)
def test_url_id_pattern_takes_the_first_number_after_equipes(url):
    """A number that follows the engagement ID (a season, a page) is not the ID."""
    match = URL_ID_PATTERN.search(url)
    assert match is not None
    assert match.group(1) == "123456"


@pytest.mark.parametrize(
    ("query", "expected"),
    [
        ("https://competitions.ffbb.com/equipes/123456/2025", "123456"),
        ("123456", "123456"),
        ("Basket Landes", None),
    ],
)
def test_engagement_id_from_query(query, expected):
    assert engagement_id_from_query(query) == expected


@pytest.mark.parametrize(
    ("query", "error", "expected"),
    [
        ("40", "invalid_engagement", True),
        ("123456", "invalid_engagement", True),
        ("1", "invalid_engagement", False),  # too short to search a club for
        ("40", "cannot_connect", False),  # says nothing about the query
        ("40", "no_poule_found", False),  # a real team: not a club search
        ("40", "unknown", False),
        ("40", None, False),
        ("https://competitions.ffbb.com/equipes/40", "invalid_engagement", False),
        ("Basket Landes", "invalid_engagement", False),
    ],
)
def test_may_be_club_search(query, error, expected):
    assert may_be_club_search(query, error) is expected


def test_url_id_pattern_does_not_match_unrelated_url():
    """A club-listing URL with no /equipe(s)/ segment must not match."""
    match = URL_ID_PATTERN.search("https://competitions.ffbb.com/club/456789")
    assert match is None


@pytest.mark.parametrize("raw", ["123456", "1", "999999999999999999"])
def test_raw_id_pattern_matches_pure_digits(raw):
    assert RAW_ID_PATTERN.match(raw) is not None


@pytest.mark.parametrize("raw", ["Basket Landes", "NAQ0040141", "123abc", ""])
def test_raw_id_pattern_rejects_non_digit_queries(raw):
    assert RAW_ID_PATTERN.match(raw) is None


# ---------------------------------------------------------------------------
# Creation flow (direct ID / URL)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_create_entry_from_raw_engagement_id(hass):
    """Pasting a raw numeric ID creates an entry without club/team steps."""
    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
            return_value=SAMPLE_ENGAGEMENT,
        ),
        patch(
            "custom_components.ffbb_tracker.async_setup_entry",
            return_value=True,
        ),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "123456"},
        )

    assert result["type"] == "create_entry"
    assert result["data"][CONF_ENGAGEMENT_ID] == "123456"
    assert result["data"][CONF_TEAM_NAME] == "Basket Landes"
    assert result["data"][CONF_POULE_ID] == "poule-1"


@pytest.mark.asyncio
async def test_create_entry_aborts_without_poule(hass):
    """An engagement with no assigned poule shows a form error, not a crash."""
    engagement_without_poule = {**SAMPLE_ENGAGEMENT, "idPoule": {}}
    with patch(
        "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
        return_value=engagement_without_poule,
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "123456"},
        )

    assert result["type"] == "form"
    assert result["errors"]["base"] == "no_poule_found"


@pytest.mark.asyncio
async def test_url_shaped_query_routes_directly_without_club_search(hass):
    """A pasted team URL must skip club search entirely (the URL_ID_PATTERN
    shortcut), going straight to engagement lookup like a raw ID would.
    """
    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
            return_value=SAMPLE_ENGAGEMENT,
        ) as mock_get_engagement,
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
        ) as mock_search_clubs,
        patch(
            "custom_components.ffbb_tracker.async_setup_entry",
            return_value=True,
        ),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={
                "search_query": (
                    "https://competitions.ffbb.com/equipe/engagement/123456"
                )
            },
        )

    assert result["type"] == "create_entry"
    mock_get_engagement.assert_called_once_with("123456")
    mock_search_clubs.assert_not_called()


@pytest.mark.asyncio
async def test_query_too_short_shows_form_error(hass):
    """A free-text query under MIN_SEARCH_QUERY_LENGTH, that is neither a
    URL nor a raw numeric ID, must re-show the form with query_too_short
    instead of calling the API with a near-empty query.
    """
    with patch(
        "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
    ) as mock_search_clubs:
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "a"},
        )

    assert result["type"] == "form"
    assert result["step_id"] == "user"
    assert result["errors"]["base"] == "query_too_short"
    mock_search_clubs.assert_not_called()


@pytest.mark.asyncio
async def test_club_search_no_clubs_found_shows_form_error(hass):
    """A free-text query that matches no club must show no_clubs_found."""
    with patch(
        "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
        return_value=[],
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "Équipe Inexistante"},
        )

    assert result["type"] == "form"
    assert result["step_id"] == "user"
    assert result["errors"]["base"] == "no_clubs_found"


@pytest.mark.asyncio
async def test_club_search_connection_error_shows_cannot_connect(hass):
    """A network failure during club search must surface cannot_connect,
    not an unhandled exception.
    """
    with patch(
        "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
        side_effect=FFBBConnectionError("timeout"),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "Basket Landes"},
        )

    assert result["type"] == "form"
    assert result["errors"]["base"] == "cannot_connect"


@pytest.mark.asyncio
async def test_club_search_generic_api_error_shows_unknown(hass):
    """A non-connection API error during club search must surface
    "unknown" rather than propagating and crashing the flow.
    """
    with patch(
        "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
        side_effect=FFBBApiError("HTTP 500"),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "Basket Landes"},
        )

    assert result["type"] == "form"
    assert result["errors"]["base"] == "unknown"


# ---------------------------------------------------------------------------
# Direct URL/ID lookup: error branches
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_direct_id_not_found_shows_invalid_engagement(hass):
    """A raw ID or URL that the API 404s on must show invalid_engagement,
    not crash or silently do nothing.
    """
    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
            side_effect=FFBBNotFoundError("not found"),
        ),
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
            return_value=[],
        ),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "999999"},
        )

    assert result["type"] == "form"
    assert result["step_id"] == "user"
    assert result["errors"]["base"] == "invalid_engagement"


@pytest.mark.asyncio
async def test_a_number_that_is_no_team_falls_back_to_the_club_search(hass):
    """ "40" is not a team ID: it must search clubs instead of dead-ending."""
    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
            side_effect=FFBBNotFoundError("not found"),
        ),
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
            return_value=SAMPLE_CLUBS,
        ) as mock_search_clubs,
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "40"},
        )

    assert result["type"] == "form"
    assert result["step_id"] == "club"
    assert mock_search_clubs.call_args.args[0] == "40"


@pytest.mark.asyncio
async def test_a_known_team_id_never_searches_clubs(hass):
    """A number that IS a team keeps creating the entry, with no club search."""
    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
            return_value=SAMPLE_ENGAGEMENT,
        ),
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
        ) as mock_search_clubs,
        patch("custom_components.ffbb_tracker.async_setup_entry", return_value=True),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "123456"},
        )

    assert result["type"] == "create_entry"
    mock_search_clubs.assert_not_called()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("club_search", "error"),
    [
        ({"return_value": SAMPLE_CLUBS * 101}, "too_many_clubs"),
        ({"side_effect": FFBBConnectionError("down")}, "cannot_connect"),
        ({"side_effect": FFBBApiError("HTTP 500")}, "unknown"),
        ({"return_value": []}, "invalid_engagement"),
    ],
)
async def test_fallback_club_search_reports_its_own_error(hass, club_search, error):
    """A failing club search says why, instead of 'invalid team'.

    Only "no club found" leaves the team error: the number was most likely
    meant as a team ID. Too many clubs ("40") or a connection problem are the
    real reason and must reach the user.
    """
    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
            side_effect=FFBBNotFoundError("not found"),
        ),
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
            **club_search,
        ),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "40"},
        )

    assert result["step_id"] == "user"
    assert result["errors"]["base"] == error


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("query", "side_effect", "error"),
    [
        ("1", FFBBNotFoundError("not found"), "invalid_engagement"),
        ("40", FFBBConnectionError("down"), "cannot_connect"),
        (
            "https://competitions.ffbb.com/equipes/40",
            FFBBNotFoundError("not found"),
            "invalid_engagement",
        ),
    ],
)
async def test_no_club_search_fallback_when_the_query_cannot_be_a_club_search(
    hass, query, side_effect, error
):
    """Too short, a connection problem, or a pasted URL: no fallback search."""
    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
            side_effect=side_effect,
        ),
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
        ) as mock_search_clubs,
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": query},
        )

    assert result["step_id"] == "user"
    assert result["errors"]["base"] == error
    mock_search_clubs.assert_not_called()


@pytest.mark.asyncio
async def test_direct_id_connection_error_shows_cannot_connect(hass):
    """A network failure on the direct ID/URL path must surface
    cannot_connect.
    """
    with patch(
        "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
        side_effect=FFBBConnectionError("timeout"),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "123456"},
        )

    assert result["type"] == "form"
    assert result["errors"]["base"] == "cannot_connect"


@pytest.mark.asyncio
async def test_direct_id_generic_api_error_shows_unknown(hass):
    """A non-connection API error on the direct ID/URL path must surface
    "unknown".
    """
    with patch(
        "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
        side_effect=FFBBApiError("HTTP 500"),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "123456"},
        )

    assert result["type"] == "form"
    assert result["errors"]["base"] == "unknown"


# ---------------------------------------------------------------------------
# Full club -> team selection flow (async_step_club / async_step_team)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_club_search_flow_creates_entry(hass):
    """The full happy path: free-text search -> pick a club -> pick a
    team -> entry created. Not just the direct-URL/ID shortcut already
    covered above.
    """
    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
            return_value=SAMPLE_CLUBS,
        ),
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_club_engagements",
            return_value=SAMPLE_CLUB_ENGAGEMENTS,
        ),
        patch(
            "custom_components.ffbb_tracker.async_setup_entry",
            return_value=True,
        ),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "Basket Landes"},
        )
        assert result["type"] == "form"
        assert result["step_id"] == "club"

        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], user_input={"club_id": "1"}
        )
        assert result["type"] == "form"
        assert result["step_id"] == "team"

        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], user_input={"engagement_id": "123456"}
        )

    assert result["type"] == "create_entry"
    assert result["data"][CONF_ENGAGEMENT_ID] == "123456"
    assert result["data"][CONF_TEAM_NAME] == "Basket Landes"
    assert result["data"][CONF_POULE_ID] == "poule-1"
    assert result["data"][CONF_ORGANISME_ID] == "1"


@pytest.mark.asyncio
async def test_a_long_team_list_can_be_filtered_before_confirming(hass):
    """Typing a filter narrows the list; submitting again confirms the team."""
    teams = [
        {
            **SAMPLE_CLUB_ENGAGEMENTS[0],
            "id": str(1000 + index),
            "idCompetition": {"id": f"comp-{index}", "nom": f"Challenge {index}"},
        }
        for index in range(8)
    ]
    teams[5]["idCompetition"]["nom"] = "Départementale U13 masculin"

    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
            return_value=SAMPLE_CLUBS,
        ),
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_club_engagements",
            return_value=teams,
        ),
        patch(
            "custom_components.ffbb_tracker.async_setup_entry",
            return_value=True,
        ),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "Basket Landes"},
        )
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], user_input={"club_id": "1"}
        )
        assert result["step_id"] == "team"
        assert "team_filter" in {str(key) for key in result["data_schema"].schema}

        # A filter only narrows the list, whatever team is in the form.
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"],
            user_input={"team_filter": "u13", "engagement_id": "1000"},
        )
        assert result["type"] == "form"
        assert result["step_id"] == "team"
        assert result["data_schema"]({})["engagement_id"] == "1005"

        # Submitting again, filter unchanged, confirms the team of the list.
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"],
            user_input={"team_filter": "u13", "engagement_id": "1005"},
        )

    assert result["type"] == "create_entry"
    assert result["data"][CONF_ENGAGEMENT_ID] == "1005"


@pytest.mark.asyncio
async def test_club_selection_with_unknown_club_id_aborts(hass):
    """Defensive fallback: if self._selected_club can't be resolved from
    self._clubs, abort with club_not_found instead of raising.

    Note: this branch is NOT reachable through the normal UI path --
    club_id always comes from a vol.In(club_options) schema built from
    self._clubs, so hass.config_entries.flow.async_configure() rejects an
    out-of-list value at schema-validation time, before this code ever
    runs (confirmed: doing so raises
    homeassistant.data_entry_flow.InvalidData, not this abort). This test
    calls the step method directly to cover the fallback itself, as a
    safety net in case self._clubs and club_options were ever to fall out
    of sync.
    """
    flow = FFBBTrackerConfigFlow()
    flow.hass = hass
    flow.context = {}
    flow._clubs = SAMPLE_CLUBS

    result = await flow.async_step_club(user_input={"club_id": "999"})

    assert result["type"] == "abort"
    assert result["reason"] == "club_not_found"


@pytest.mark.asyncio
async def test_club_engagements_no_teams_found_shows_form_error(hass):
    """A club with no valid poule-assigned engagements must show
    no_teams_found rather than an empty, confusing team list.
    """
    engagements_without_poule = [
        {"id": "1", "nom": "Basket Landes", "idPoule": {}},
    ]
    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
            return_value=SAMPLE_CLUBS,
        ),
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_club_engagements",
            return_value=engagements_without_poule,
        ),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "Basket Landes"},
        )
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], user_input={"club_id": "1"}
        )

    assert result["type"] == "form"
    assert result["step_id"] == "club"
    assert result["errors"]["base"] == "no_teams_found"


@pytest.mark.asyncio
async def test_club_engagements_connection_error_shows_cannot_connect(hass):
    """A network failure while fetching a club's teams must surface
    cannot_connect.
    """
    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
            return_value=SAMPLE_CLUBS,
        ),
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_club_engagements",
            side_effect=FFBBConnectionError("timeout"),
        ),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "Basket Landes"},
        )
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], user_input={"club_id": "1"}
        )

    assert result["type"] == "form"
    assert result["step_id"] == "club"
    assert result["errors"]["base"] == "cannot_connect"


@pytest.mark.asyncio
async def test_club_engagements_generic_api_error_shows_unknown(hass):
    """A non-connection API error while fetching a club's teams must
    surface "unknown".
    """
    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.search_clubs",
            return_value=SAMPLE_CLUBS,
        ),
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_club_engagements",
            side_effect=FFBBApiError("HTTP 500"),
        ),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": "user"},
            data={"search_query": "Basket Landes"},
        )
        result = await hass.config_entries.flow.async_configure(
            result["flow_id"], user_input={"club_id": "1"}
        )

    assert result["type"] == "form"
    assert result["step_id"] == "club"
    assert result["errors"]["base"] == "unknown"


# ---------------------------------------------------------------------------
# Reconfiguration: anti-duplicate + same-team round-trip
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_reconfigure_to_already_tracked_engagement_aborts(hass):
    """Reconfiguring towards an engagement_id used by *another* entry aborts."""
    entry_a = MockConfigEntry(
        domain=DOMAIN,
        unique_id="123456",
        data={
            CONF_ENGAGEMENT_ID: "123456",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_POULE_ID: "poule-1",
            CONF_ORGANISME_ID: "org-1",
        },
    )
    entry_a.add_to_hass(hass)

    entry_b = MockConfigEntry(
        domain=DOMAIN,
        unique_id="456789",
        data={
            CONF_ENGAGEMENT_ID: "456789",
            CONF_TEAM_NAME: "Autre Équipe",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_POULE_ID: "poule-1",
            CONF_ORGANISME_ID: "org-2",
        },
    )
    entry_b.add_to_hass(hass)

    with patch(
        "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
        return_value=SAMPLE_ENGAGEMENT,
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": SOURCE_RECONFIGURE, "entry_id": entry_b.entry_id},
            data={"search_query": "123456"},
        )

    assert result["type"] == "abort"
    assert result["reason"] == "already_configured"
    assert entry_b.data[CONF_ENGAGEMENT_ID] == "456789"


@pytest.mark.asyncio
async def test_reconfigure_to_same_engagement_succeeds(hass):
    """Reconfiguring an entry back to its own current engagement_id
    must succeed, not falsely trigger the anti-duplicate abort.
    """
    entry = MockConfigEntry(
        domain=DOMAIN,
        unique_id="123456",
        data={
            CONF_ENGAGEMENT_ID: "123456",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_POULE_ID: "poule-1",
            CONF_ORGANISME_ID: "org-1",
        },
    )
    entry.add_to_hass(hass)

    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
            return_value=SAMPLE_ENGAGEMENT,
        ),
        patch(
            "custom_components.ffbb_tracker.async_setup_entry",
            return_value=True,
        ),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": SOURCE_RECONFIGURE, "entry_id": entry.entry_id},
            data={"search_query": "123456"},
        )

    assert result["type"] == "abort"
    assert result["reason"] == "reconfigure_successful"
    assert entry.data[CONF_ENGAGEMENT_ID] == "123456"


@pytest.mark.asyncio
async def test_reconfigure_to_new_engagement_updates_entry(hass):
    """Reconfiguring to a genuinely new, unused engagement_id updates the entry."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        unique_id="123456",
        data={
            CONF_ENGAGEMENT_ID: "123456",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_POULE_ID: "poule-1",
            CONF_ORGANISME_ID: "org-1",
        },
    )
    entry.add_to_hass(hass)

    new_engagement = {
        **SAMPLE_ENGAGEMENT,
        "id": "999999",
        "nom": "Nouvelle Équipe",
    }
    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
            return_value=new_engagement,
        ),
        patch(
            "custom_components.ffbb_tracker.async_setup_entry",
            return_value=True,
        ),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": SOURCE_RECONFIGURE, "entry_id": entry.entry_id},
            data={"search_query": "999999"},
        )

    assert result["type"] == "abort"
    assert result["reason"] == "reconfigure_successful"
    assert entry.data[CONF_ENGAGEMENT_ID] == "999999"
    assert entry.unique_id == "999999"


@pytest.mark.asyncio
async def test_reconfigure_to_new_engagement_moves_the_device_to_the_new_team(hass):
    """Reconfiguring towards a different team must keep the device -- with
    its area, entities and customizations -- and point it at the new
    engagement_id, instead of deleting it and recreating everything (see
    tests/test_entity_migration.py for the entities).
    """
    entry = MockConfigEntry(
        domain=DOMAIN,
        unique_id="123456",
        data={
            CONF_ENGAGEMENT_ID: "123456",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_POULE_ID: "poule-1",
            CONF_ORGANISME_ID: "org-1",
        },
    )
    entry.add_to_hass(hass)

    device_registry = dr.async_get(hass)
    old_device = device_registry.async_get_or_create(
        config_entry_id=entry.entry_id,
        identifiers={(DOMAIN, "123456")},
        name="Basket Landes - Excellence Régionale",
    )
    assert device_registry.async_get(old_device.id) is not None

    new_engagement = {
        **SAMPLE_ENGAGEMENT,
        "id": "999999",
        "nom": "Nouvelle Équipe",
    }
    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
            return_value=new_engagement,
        ),
        patch(
            "custom_components.ffbb_tracker.async_setup_entry",
            return_value=True,
        ),
    ):
        result = await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": SOURCE_RECONFIGURE, "entry_id": entry.entry_id},
            data={"search_query": "999999"},
        )

    assert result["type"] == "abort"
    assert result["reason"] == "reconfigure_successful"
    moved = device_registry.async_get(old_device.id)
    assert moved is not None
    assert moved.identifiers == {(DOMAIN, "999999")}


@pytest.mark.asyncio
async def test_reconfigure_to_same_engagement_keeps_device(hass):
    """Reconfiguring back to the *same* engagement_id must NOT remove the
    device -- only a genuine team change should trigger cleanup.
    """
    entry = MockConfigEntry(
        domain=DOMAIN,
        unique_id="123456",
        data={
            CONF_ENGAGEMENT_ID: "123456",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_POULE_ID: "poule-1",
            CONF_ORGANISME_ID: "org-1",
        },
    )
    entry.add_to_hass(hass)

    device_registry = dr.async_get(hass)
    device = device_registry.async_get_or_create(
        config_entry_id=entry.entry_id,
        identifiers={(DOMAIN, "123456")},
        name="Basket Landes - Excellence Régionale",
    )

    with (
        patch(
            "custom_components.ffbb_tracker.config_flow.FFBBClient.get_engagement",
            return_value=SAMPLE_ENGAGEMENT,
        ),
        patch(
            "custom_components.ffbb_tracker.async_setup_entry",
            return_value=True,
        ),
    ):
        await hass.config_entries.flow.async_init(
            DOMAIN,
            context={"source": SOURCE_RECONFIGURE, "entry_id": entry.entry_id},
            data={"search_query": "123456"},
        )

    assert device_registry.async_get(device.id) is not None


# ---------------------------------------------------------------------------
# Options flow: polling intervals and live match tracking
# ---------------------------------------------------------------------------


def _make_tracked_entry() -> MockConfigEntry:
    return MockConfigEntry(
        domain=DOMAIN,
        unique_id="123456",
        data={
            CONF_ENGAGEMENT_ID: "123456",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_POULE_ID: "poule-1",
            CONF_ORGANISME_ID: "org-1",
        },
    )


async def test_options_flow_defaults_to_default_scan_interval(hass):
    """With no option stored yet, the form pre-fills default options."""
    entry = _make_tracked_entry()
    entry.add_to_hass(hass)

    result = await hass.config_entries.options.async_init(entry.entry_id)

    assert result["type"] == "form"
    assert result["step_id"] == "init"
    schema_defaults = result["data_schema"]({})
    assert schema_defaults[CONF_SCAN_INTERVAL] == DEFAULT_SCAN_INTERVAL
    assert schema_defaults[CONF_LIVE_POLLING] == DEFAULT_LIVE_POLLING
    assert schema_defaults[CONF_LIVE_SCAN_INTERVAL] == DEFAULT_LIVE_SCAN_INTERVAL
    assert (
        schema_defaults[CONF_LIVE_WINDOW_AFTER_HOURS] == DEFAULT_LIVE_WINDOW_AFTER_HOURS
    )


async def test_options_flow_prefills_current_stored_interval(hass):
    """Previously saved options must be shown as the form's defaults."""
    entry = _make_tracked_entry()
    entry.add_to_hass(hass)
    hass.config_entries.async_update_entry(
        entry,
        options={
            CONF_SCAN_INTERVAL: 30,
            CONF_LIVE_POLLING: False,
            CONF_LIVE_SCAN_INTERVAL: 10,
            CONF_LIVE_WINDOW_AFTER_HOURS: 4,
        },
    )

    result = await hass.config_entries.options.async_init(entry.entry_id)
    schema_defaults = result["data_schema"]({})

    assert schema_defaults[CONF_SCAN_INTERVAL] == 30
    assert schema_defaults[CONF_LIVE_POLLING] is False
    assert schema_defaults[CONF_LIVE_SCAN_INTERVAL] == 10
    assert schema_defaults[CONF_LIVE_WINDOW_AFTER_HOURS] == 4


async def test_options_flow_saves_valid_interval(hass):
    """Submitting a value inside the allowed range updates entry.options."""
    entry = _make_tracked_entry()
    entry.add_to_hass(hass)

    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], user_input={CONF_SCAN_INTERVAL: 15}
    )

    assert result["type"] == "create_entry"
    assert entry.options[CONF_SCAN_INTERVAL] == 15


async def test_options_flow_schema_rejects_out_of_range_interval(hass):
    """The schema itself must reject a value above MAX_SCAN_INTERVAL.

    This checks the vol.Range bound directly, since the exact error-surfacing
    behavior of HA's flow manager isn't something to assert on blindly.
    """
    entry = _make_tracked_entry()
    entry.add_to_hass(hass)

    result = await hass.config_entries.options.async_init(entry.entry_id)
    schema = result["data_schema"]

    with pytest.raises(vol.MultipleInvalid):
        schema({CONF_SCAN_INTERVAL: MAX_SCAN_INTERVAL + 1})


async def test_options_flow_schema_coerces_string_input_to_int(hass):
    """A numeric string from the UI must be coerced to int, not rejected."""
    entry = _make_tracked_entry()
    entry.add_to_hass(hass)

    result = await hass.config_entries.options.async_init(entry.entry_id)
    schema = result["data_schema"]

    assert schema({CONF_SCAN_INTERVAL: "20"})[CONF_SCAN_INTERVAL] == 20


async def test_options_flow_defaults_the_phase_change_delay_to_three_days(hass):
    entry = _make_tracked_entry()
    entry.add_to_hass(hass)

    result = await hass.config_entries.options.async_init(entry.entry_id)

    schema_defaults = result["data_schema"]({})
    assert schema_defaults[CONF_PHASE_CHANGE_DAYS] == DEFAULT_PHASE_CHANGE_DAYS
    assert DEFAULT_PHASE_CHANGE_DAYS == 3


async def test_options_flow_prefills_the_stored_phase_change_delay(hass):
    entry = _make_tracked_entry()
    entry.add_to_hass(hass)
    hass.config_entries.async_update_entry(entry, options={CONF_PHASE_CHANGE_DAYS: 7})

    result = await hass.config_entries.options.async_init(entry.entry_id)

    assert result["data_schema"]({})[CONF_PHASE_CHANGE_DAYS] == 7


async def test_options_flow_saves_the_phase_change_delay(hass):
    entry = _make_tracked_entry()
    entry.add_to_hass(hass)

    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"], user_input={CONF_PHASE_CHANGE_DAYS: 5}
    )

    assert result["type"] == "create_entry"
    assert entry.options[CONF_PHASE_CHANGE_DAYS] == 5


async def test_options_flow_schema_rejects_an_out_of_range_phase_change_delay(hass):
    entry = _make_tracked_entry()
    entry.add_to_hass(hass)

    result = await hass.config_entries.options.async_init(entry.entry_id)

    with pytest.raises(vol.MultipleInvalid):
        result["data_schema"]({CONF_PHASE_CHANGE_DAYS: MAX_PHASE_CHANGE_DAYS + 1})


async def test_options_flow_custom_team_name_defaults_saves_trims_and_clears(hass):
    """Issue #3: custom_team_name defaults to '', strips whitespace on save, and clears."""
    entry = _make_tracked_entry()
    entry.add_to_hass(hass)

    # Default is empty string
    init_res = await hass.config_entries.options.async_init(entry.entry_id)
    assert init_res["data_schema"]({})[CONF_CUSTOM_TEAM_NAME] == ""

    # Saving trims surrounding spaces
    saved = await hass.config_entries.options.async_configure(
        init_res["flow_id"], user_input={CONF_CUSTOM_TEAM_NAME: "  U15 Léo  "}
    )
    assert saved["type"] == "create_entry"
    assert entry.options[CONF_CUSTOM_TEAM_NAME] == "U15 Léo"

    # Re-opening pre-fills saved value; clearing saves ""
    reopen = await hass.config_entries.options.async_init(entry.entry_id)
    assert reopen["data_schema"]({})[CONF_CUSTOM_TEAM_NAME] == "U15 Léo"
    cleared = await hass.config_entries.options.async_configure(
        reopen["flow_id"], user_input={CONF_CUSTOM_TEAM_NAME: "   "}
    )
    assert cleared["type"] == "create_entry"
    assert entry.options[CONF_CUSTOM_TEAM_NAME] == ""


async def test_initial_team_step_saves_custom_team_name_in_options(hass):
    """Setting custom_team_name during initial setup stores it in entry.options."""
    flow = FFBBTrackerConfigFlow()
    flow.hass = hass
    flow.context = {}
    flow._selected_club = {"id": "org-1", "nom": "Basket Landes"}
    flow._engagements = [
        {
            "id": "123456",
            "nom": "ENTENTE SPORTIVE - 2",
            "idCompetition": {"nom": "Excellence Régionale"},
            "idPoule": {"id": "poule-1"},
            "idOrganisme": {"id": "org-1"},
        }
    ]

    form = await flow.async_step_team()
    assert form["type"] == "form"
    assert CONF_CUSTOM_TEAM_NAME in form["data_schema"]({"engagement_id": "123456"})

    res = await flow.async_step_team(
        {"engagement_id": "123456", CONF_CUSTOM_TEAM_NAME: "  U15 Léo  "}
    )
    assert res["type"] == "create_entry"
    assert res["options"] == {CONF_CUSTOM_TEAM_NAME: "U15 Léo"}


async def test_config_flow_reconfigure_team_form_hides_custom_name(
    hass: HomeAssistant,
) -> None:
    """Reconfigure team form omits custom_team_name field."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Team A",
        data={CONF_ENGAGEMENT_ID: "12345", CONF_TEAM_NAME: "Team A"},
        unique_id="12345",
    )
    entry.add_to_hass(hass)

    flow = FFBBTrackerConfigFlow()
    flow.hass = hass
    flow._reconfigure_entry = entry
    flow._team_chooser = MagicMock()
    flow._team_chooser.schema_fields.return_value = {}
    flow._team_chooser.errors = {}

    res = await flow.async_step_team()
    assert res["type"] is FlowResultType.FORM
    assert CONF_CUSTOM_TEAM_NAME not in res["data_schema"].schema


async def test_options_flow_without_custom_team_name_key(
    hass: HomeAssistant,
) -> None:
    """Options flow handles user_input without custom_team_name key."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        title="Team A",
        data={CONF_ENGAGEMENT_ID: "12345", CONF_TEAM_NAME: "Team A"},
        unique_id="12345",
    )
    entry.add_to_hass(hass)

    flow = FFBBTrackerOptionsFlow()
    flow.hass = hass
    flow.handler = entry.entry_id
    res = await flow.async_step_init(user_input={CONF_SCAN_INTERVAL: 60})
    assert res["type"] is FlowResultType.CREATE_ENTRY
    assert res["data"] == {CONF_SCAN_INTERVAL: 60}
