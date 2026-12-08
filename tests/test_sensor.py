"""Tests for sensor.py.

coordinator.py and api.py already have solid pure-logic coverage. This
suite targets the entity layer, which had none — in particular
FFBBRankEvolutionSensor, the only *stateful* sensor in the platform
(it persists across restarts via RestoreSensor and computes a signed
diff between two positions). A silent regression there is the kind of
bug a user only discovers when the "Rank: Evolution" sensor starts
showing an inverted arrow, or gets stuck on "Unavailable" — not
something that shows up as an exception in the log.

Entities are instantiated directly against a coordinator whose `.data`
is set manually, without going through async_setup_entry or a full
entity_platform/hass wiring, matching the "test the pure logic"
approach used in test_coordinator.py. Where a test needs to call
`_handle_coordinator_update` (which ends in `self.async_write_ha_state()`
and would otherwise require the entity to be actually added to hass),
`async_write_ha_state` is monkeypatched to a no-op — we're testing the
position/diff bookkeeping, not the entity registration machinery.
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from homeassistant.helpers.restore_state import RestoreEntity
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.ffbb_tracker.const import (
    ATTR_CUSTOM_NAME,
    ATTR_GYM_CITY,
    ATTR_OFFICIAL_NAME,
    CONF_COMPETITION_NAME,
    CONF_CUSTOM_TEAM_NAME,
    CONF_ENGAGEMENT_ID,
    CONF_ORGANISME_ID,
    CONF_POULE_ID,
    CONF_TEAM_NAME,
    DOMAIN,
)
from custom_components.ffbb_tracker.coordinator import (
    FFBBDataUpdateCoordinator,
    FFBBTeamData,
    MatchDetails,
    TeamStanding,
)
from custom_components.ffbb_tracker.sensor import (
    FFBBFormSensor,
    FFBBLastMatchDateSensor,
    FFBBLastMatchOpponentSensor,
    FFBBLastMatchResultSensor,
    FFBBLastMatchScoreSensor,
    FFBBNextMatchDateSensor,
    FFBBNextMatchLocationSensor,
    FFBBNextMatchOpponentSensor,
    FFBBNextMatchVenueTypeSensor,
    FFBBPouleSensor,
    FFBBRankEvolutionExtraData,
    FFBBRankEvolutionSensor,
    FFBBRankSensor,
    FFBBTeamSensor,
    _get_form_letters,
    _safe_int_value,
    async_setup_entry,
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


def _make_match(**overrides) -> MatchDetails:
    """Build a MatchDetails with sane defaults, overridable per test."""
    defaults: dict = {
        "match_id": "match-1",
        "match_number": "1",
        "round_number": "3",
        "match_date": datetime(2026, 1, 10, 19, 0, tzinfo=UTC),
        "is_home": True,
        "team_name": "Basket Landes",
        "opponent_name": "US Mont-de-Marsan",
        "opponent_club_id": "org-2",
        "is_played": False,
        "team_score": None,
        "opponent_score": None,
        "result": None,
        "gym_name": "Gymnase Andre Chavanne",
        "gym_address": "1 rue du Stade",
        "gym_postal_code": "40000",
        "gym_city": "Mont-de-Marsan",
        "team_logo_url": None,
        "opponent_logo_url": None,
        "team_url": None,
        "opponent_url": None,
        "raw": {},
    }
    defaults.update(overrides)
    return MatchDetails(**defaults)


def _make_team_data(**overrides) -> FFBBTeamData:
    """Build an FFBBTeamData with sane defaults, overridable per test."""
    defaults: dict = {
        "engagement_id": "engagement-123",
        "poule_id": "poule-1",
        "team_name": "Basket Landes",
        "competition_name": "Excellence Régionale",
        "poule_name": "Excellence Régionale - Poule A",
        "next_match": None,
        "last_match": None,
        "team_standing": None,
        "standings": [],
        "fixtures": [],
    }
    defaults.update(overrides)
    return FFBBTeamData(**defaults)


# ---------------------------------------------------------------------------
# _safe_int_value
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("raw_value", "expected"),
    [
        (None, None),
        ("", None),
        ("3", 3),
        (3, 3),
        ("not-a-number", None),
        (True, None),
        (False, None),
        (float("inf"), None),
    ],
)
def test_safe_int_value_handles_malformed_input(raw_value, expected):
    """_safe_int_value must never raise, including on restored garbage state."""
    assert _safe_int_value(raw_value) == expected


# ---------------------------------------------------------------------------
# async_setup_entry: registers every sensor
# ---------------------------------------------------------------------------


async def test_async_setup_entry_registers_all_twelve_sensors(hass):
    """A regression here (a sensor dropped from the list) would silently
    remove an entity from every user's dashboard without any error.
    """
    coordinator = _make_coordinator(hass)
    entry = coordinator.config_entry
    entry.runtime_data = coordinator
    added: list = []

    await async_setup_entry(hass, entry, added.extend)

    assert len(added) == 13


# ---------------------------------------------------------------------------
# Date/opponent/result sensors with no dedicated coverage yet: happy path
# and the "no data yet" branch (coordinator.data or .next_match/.last_match
# is None), which is what most users see between setup and the first
# successful refresh.
# ---------------------------------------------------------------------------


def test_next_match_date_sensor_reports_scheduled_datetime(hass):
    """native_value returns the next match's date, and its attrs expose the venue."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        next_match=_make_match(
            match_date=datetime(2026, 3, 1, 20, 30, tzinfo=UTC), round_number="12"
        )
    )
    sensor = FFBBNextMatchDateSensor(coordinator)

    assert sensor.native_value == datetime(2026, 3, 1, 20, 30, tzinfo=UTC)
    assert sensor.extra_state_attributes["round"] == "12"


@pytest.mark.parametrize(("live_window_after_hours", "expected"), [(1, 3), (6, 6)])
def test_next_match_date_sensor_publishes_the_result_grace_period(
    hass, live_window_after_hours, expected
):
    """The card reads this to apply the very same "result pending" delay."""
    coordinator = _make_coordinator(hass)
    coordinator._live_window_after_hours = live_window_after_hours
    coordinator.data = _make_team_data(next_match=_make_match())

    attrs = FFBBNextMatchDateSensor(coordinator).extra_state_attributes

    assert attrs["result_grace_hours"] == expected


def test_next_match_date_sensor_none_when_no_upcoming_match(hass):
    """Between seasons, or with no fixture yet, this must be None, not crash."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(next_match=None)
    sensor = FFBBNextMatchDateSensor(coordinator)

    assert sensor.native_value is None
    assert sensor.extra_state_attributes == {}


def test_next_match_date_sensor_none_before_first_refresh(hass):
    """Before the coordinator's first successful refresh, .data is None."""
    coordinator = _make_coordinator(hass)
    sensor = FFBBNextMatchDateSensor(coordinator)

    assert sensor.native_value is None


def test_next_match_opponent_sensor_none_when_no_upcoming_match(hass):
    """The opponent-name sensor mirrors the date sensor's 'no data' behavior."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(next_match=None)
    sensor = FFBBNextMatchOpponentSensor(coordinator)

    assert sensor.native_value is None


def test_next_match_opponent_sensor_reports_opponent_name(hass):
    """native_value must surface the upcoming opponent's name, not just
    know how to return None -- this is the sensor's actual purpose.
    """
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        next_match=_make_match(opponent_name="US Mont-de-Marsan")
    )
    sensor = FFBBNextMatchOpponentSensor(coordinator)

    assert sensor.native_value == "US Mont-de-Marsan"


def test_next_match_opponent_sensor_entity_picture_reflects_logo(hass):
    """entity_picture surfaces the opponent's logo so it renders natively
    (e.g. in the logbook/history), and is None when there's no next match
    or no logo on file."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        next_match=_make_match(opponent_logo_url="https://api.ffbb.app/assets/abc")
    )
    sensor = FFBBNextMatchOpponentSensor(coordinator)
    assert sensor.entity_picture == "https://api.ffbb.app/assets/abc"

    coordinator.data = _make_team_data(next_match=None)
    assert sensor.entity_picture is None


def test_next_match_opponent_sensor_exposes_team_urls(hass):
    """Next match opponent sensor exposes team_url and opponent_url in attributes."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        next_match=_make_match(
            team_url="https://competitions.ffbb.com/equipe/engagement-123",
            opponent_url="https://competitions.ffbb.com/equipe/engagement-456",
        )
    )
    sensor = FFBBNextMatchOpponentSensor(coordinator)
    attrs = sensor.extra_state_attributes

    assert attrs["team_url"] == "https://competitions.ffbb.com/equipe/engagement-123"
    assert (
        attrs["opponent_url"] == "https://competitions.ffbb.com/equipe/engagement-456"
    )


def test_next_match_opponent_sensor_exposes_opponent_engagement_id(hass):
    """The card identifies the opponent by engagement id, never by name."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        next_match=_make_match(opponent_engagement_id="engagement-456")
    )
    attrs = FFBBNextMatchOpponentSensor(coordinator).extra_state_attributes
    assert attrs["opponent_engagement_id"] == "engagement-456"

    # A bye round has no opposing team: the id is exposed as None, not "".
    coordinator.data = _make_team_data(
        next_match=_make_match(opponent_engagement_id="", is_exempt=True)
    )
    attrs = FFBBNextMatchOpponentSensor(coordinator).extra_state_attributes
    assert attrs["opponent_engagement_id"] is None


def test_last_match_opponent_sensor_exposes_opponent_engagement_id(hass):
    """Same for the last played match."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        last_match=_make_match(is_played=True, opponent_engagement_id="engagement-789")
    )
    attrs = FFBBLastMatchOpponentSensor(coordinator).extra_state_attributes
    assert attrs["opponent_engagement_id"] == "engagement-789"


# ---------------------------------------------------------------------------
# FFBBNextMatchVenueTypeSensor: entirely untested before this -- covers the
# "home"/"away" state as well as the "no upcoming match" branch.
# ---------------------------------------------------------------------------


def test_next_match_venue_type_sensor_reports_home(hass):
    """native_value must report 'home' when the next match is_home=True."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(next_match=_make_match(is_home=True))
    sensor = FFBBNextMatchVenueTypeSensor(coordinator)

    assert sensor.native_value == "home"
    assert sensor.extra_state_attributes["is_home"] is True


def test_next_match_venue_type_sensor_reports_away(hass):
    """native_value must report 'away' when the next match is_home=False."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(next_match=_make_match(is_home=False))
    sensor = FFBBNextMatchVenueTypeSensor(coordinator)

    assert sensor.native_value == "away"
    assert sensor.extra_state_attributes["is_home"] is False


def test_next_match_venue_type_sensor_none_when_no_upcoming_match(hass):
    """No next match must yield None state and empty attrs, not a crash."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(next_match=None)
    sensor = FFBBNextMatchVenueTypeSensor(coordinator)

    assert sensor.native_value is None
    assert sensor.extra_state_attributes == {}


def test_last_match_date_sensor_reports_played_datetime(hass):
    """native_value returns the last match's date, and attrs expose the venue."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        last_match=_make_match(
            match_date=datetime(2026, 1, 5, 19, 0, tzinfo=UTC),
            is_played=True,
            gym_city="Dax",
        )
    )
    sensor = FFBBLastMatchDateSensor(coordinator)

    assert sensor.native_value == datetime(2026, 1, 5, 19, 0, tzinfo=UTC)
    assert sensor.extra_state_attributes[ATTR_GYM_CITY] == "Dax"


def test_last_match_date_sensor_exposes_the_full_address(hass):
    """The card shows name and city but opens the full address on a click, so
    the last match needs its address as well as the next one."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        last_match=_make_match(
            match_date=datetime(2026, 1, 5, 19, 0, tzinfo=UTC),
            is_played=True,
            gym_name="Gymnase André Chavanne",
            gym_address="1 rue du Stade",
            gym_postal_code="40000",
            gym_city="Mont-de-Marsan",
        )
    )
    attrs = FFBBLastMatchDateSensor(coordinator).extra_state_attributes

    assert attrs["gym_address"] == "1 rue du Stade"
    assert attrs["formatted_address"] == (
        "Gymnase André Chavanne, 1 rue du Stade, 40000, Mont-de-Marsan"
    )


def test_last_match_date_sensor_full_address_is_none_without_a_gym(hass):
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        last_match=_make_match(
            is_played=True,
            gym_name=None,
            gym_address=None,
            gym_postal_code=None,
            gym_city=None,
        )
    )
    attrs = FFBBLastMatchDateSensor(coordinator).extra_state_attributes

    assert attrs["formatted_address"] is None


def test_poule_calendar_rows_expose_the_full_address(hass):
    """Rows reached with the card's arrows need the full address too, for the
    link opened on a click (the postal code is only part of it)."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        fixtures=[
            _make_match(
                gym_name="Gymnase André Chavanne",
                gym_address="1 rue du Stade",
                gym_postal_code="40000",
                gym_city="Mont-de-Marsan",
            ),
            _make_match(
                match_id="match-2",
                gym_name=None,
                gym_address=None,
                gym_postal_code=None,
                gym_city=None,
            ),
        ]
    )
    calendar = FFBBPouleSensor(coordinator).extra_state_attributes["calendar"]

    assert calendar[0]["formatted_address"] == (
        "Gymnase André Chavanne, 1 rue du Stade, 40000, Mont-de-Marsan"
    )
    assert calendar[1]["formatted_address"] is None


def test_last_match_date_sensor_none_before_any_match_played(hass):
    """Pre-season, with no match played yet, this must be None, not crash."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(last_match=None)
    sensor = FFBBLastMatchDateSensor(coordinator)

    assert sensor.native_value is None
    assert sensor.extra_state_attributes == {}


def test_last_match_opponent_sensor_reports_name(hass):
    """native_value returns the last opponent's name."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        last_match=_make_match(opponent_name="Stade Montois", is_played=True)
    )
    sensor = FFBBLastMatchOpponentSensor(coordinator)

    assert sensor.native_value == "Stade Montois"


def test_last_match_opponent_sensor_none_before_any_match_played(hass):
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(last_match=None)
    sensor = FFBBLastMatchOpponentSensor(coordinator)

    assert sensor.native_value is None


def test_last_match_opponent_sensor_entity_picture_and_logo_attrs(hass):
    """entity_picture and extra_state_attributes both surface the logos for
    the last played match; both are None/empty with no match played yet."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        last_match=_make_match(
            is_played=True,
            team_logo_url="https://api.ffbb.app/assets/team",
            opponent_logo_url="https://api.ffbb.app/assets/opp",
            team_url="https://competitions.ffbb.com/equipe/engagement-123",
            opponent_url="https://competitions.ffbb.com/equipe/engagement-456",
        )
    )
    sensor = FFBBLastMatchOpponentSensor(coordinator)
    assert sensor.entity_picture == "https://api.ffbb.app/assets/opp"
    assert sensor.extra_state_attributes == {
        "opponent_engagement_id": None,
        "team_url": "https://competitions.ffbb.com/equipe/engagement-123",
        "opponent_url": "https://competitions.ffbb.com/equipe/engagement-456",
        "team_logo_url": "https://api.ffbb.app/assets/team",
        "opponent_logo_url": "https://api.ffbb.app/assets/opp",
    }

    coordinator.data = _make_team_data(last_match=None)
    assert sensor.entity_picture is None
    assert sensor.extra_state_attributes == {}


@pytest.mark.parametrize("result", ["win", "loss", "draw"])
def test_last_match_result_sensor_reports_each_possible_result(hass, result):
    """Every value _attr_options declares (win/loss/draw) must round-trip."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        last_match=_make_match(is_played=True, result=result)
    )
    sensor = FFBBLastMatchResultSensor(coordinator)

    assert sensor.native_value == result


def test_last_match_result_sensor_none_before_any_match_played(hass):
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(last_match=None)
    sensor = FFBBLastMatchResultSensor(coordinator)

    assert sensor.native_value is None


# ---------------------------------------------------------------------------
# FFBBPouleSensor: pool metadata and complete calendar extraction
# ---------------------------------------------------------------------------


def test_poule_sensor_reports_name_and_attrs(hass):
    """native_value returns the pool name; attrs expose competition/team/calendar."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(poule_name="Excellence - Poule A")
    sensor = FFBBPouleSensor(coordinator)

    assert sensor.native_value == "Excellence - Poule A"
    assert sensor.extra_state_attributes["competition"] == "Excellence Régionale"
    assert sensor.extra_state_attributes["team"] == "Basket Landes"
    assert sensor.extra_state_attributes["engagement_id"] == "engagement-123"
    assert (
        sensor.extra_state_attributes["url"]
        == "https://competitions.ffbb.com/poule/poule-1"
    )
    assert sensor.extra_state_attributes["calendar"] == []


def test_poule_sensor_none_when_name_empty_and_truncates_over_255(hass):
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(poule_name="")
    assert FFBBPouleSensor(coordinator).native_value is None

    coordinator.data = _make_team_data(poule_name="P" * 300)
    assert len(FFBBPouleSensor(coordinator).native_value) == 255

    coordinator.data = _make_team_data(
        next_match=_make_match(opponent_name="N" * 300),
        last_match=_make_match(opponent_name="L" * 300, is_played=True),
    )
    assert len(FFBBNextMatchOpponentSensor(coordinator).native_value) == 255
    assert len(FFBBLastMatchOpponentSensor(coordinator).native_value) == 255


def test_poule_sensor_none_before_first_refresh(hass):
    coordinator = _make_coordinator(hass)
    sensor = FFBBPouleSensor(coordinator)

    assert sensor.native_value is None
    assert sensor.extra_state_attributes == {}


def test_poule_sensor_calendar_formats_home_and_away_matches(hass):
    """Verify calendar formatting for home vs away, played vs unplayed matches.

    Home matches keep home_team as the tracked team and score as team - opponent.
    Away matches invert home_team to opponent and score as opponent - team.
    Unplayed matches expose score as None.
    Round numbers are safely parsed to integers or fallback to strings.
    Logos, URLs and gym venues are accurately mapped according to venue type.
    """
    coordinator = _make_coordinator(hass)

    played_home = _make_match(
        match_id="m1",
        match_number="101",
        round_number="1",
        match_date=datetime(2026, 9, 12, 20, 0, tzinfo=UTC),
        is_home=True,
        team_name="Basket Landes",
        opponent_name="US Mont-de-Marsan",
        opponent_engagement_id="engagement-456",
        team_logo_url="https://api.ffbb.app/assets/landes.png",
        opponent_logo_url="https://api.ffbb.app/assets/mdm.png",
        team_url="https://ffbb.com/landes",
        opponent_url="https://ffbb.com/mdm",
        gym_name="Espace Francois Mitterrand",
        gym_city="Mont-de-Marsan",
        is_played=True,
        team_score=82,
        opponent_score=74,
        result="win",
    )

    played_away = _make_match(
        match_id="m2",
        match_number="102",
        round_number="2",
        match_date=datetime(2026, 9, 19, 20, 0, tzinfo=UTC),
        is_home=False,
        team_name="Basket Landes",
        opponent_name="AS Dax",
        team_logo_url="https://api.ffbb.app/assets/landes.png",
        opponent_logo_url="https://api.ffbb.app/assets/dax.png",
        gym_name="Salle Maurice Boyau",
        gym_city="Dax",
        is_played=True,
        team_score=70,
        opponent_score=65,
        result="win",
    )

    unplayed_away = _make_match(
        match_id="m3",
        match_number="103",
        round_number="3",
        match_date=datetime(2026, 9, 26, 20, 0, tzinfo=UTC),
        is_home=False,
        team_name="Basket Landes",
        opponent_name="Elan Bearnais",
        is_played=False,
        team_score=None,
        opponent_score=None,
    )

    unplayed_no_date = _make_match(
        match_id="m4",
        match_number="104",
        round_number="Finale",
        match_date=None,
        is_home=True,
        team_name="Basket Landes",
        opponent_name="TBD",
        is_played=False,
        team_score=None,
        opponent_score=None,
    )

    coordinator.data = _make_team_data(
        fixtures=[played_home, played_away, unplayed_away, unplayed_no_date]
    )
    sensor = FFBBPouleSensor(coordinator)
    calendar = sensor.extra_state_attributes["calendar"]

    assert len(calendar) == 4

    # 1. Played Home Match
    assert calendar[0]["round"] == 1
    assert calendar[0]["match_number"] == "101"
    assert calendar[0]["home_team"] == "Basket Landes"
    assert calendar[0]["away_team"] == "US Mont-de-Marsan"
    assert calendar[0]["home_engagement_id"] == "engagement-123"
    assert calendar[0]["away_engagement_id"] == "engagement-456"
    assert calendar[0]["home_logo"] == "https://api.ffbb.app/assets/landes.png"
    assert calendar[0]["away_logo"] == "https://api.ffbb.app/assets/mdm.png"
    assert calendar[0]["home_url"] == "https://ffbb.com/landes"
    assert calendar[0]["away_url"] == "https://ffbb.com/mdm"
    assert calendar[0]["gym_name"] == "Espace Francois Mitterrand"
    assert calendar[0]["score"] == "82 - 74"
    assert calendar[0]["is_played"] is True
    assert calendar[0]["result"] == "win"
    assert calendar[0]["date"] == "2026-09-12T20:00:00+00:00"

    # 2. Played Away Match (teams, logos and scores inverted)
    assert calendar[1]["round"] == 2
    assert calendar[1]["match_number"] == "102"
    assert calendar[1]["home_team"] == "AS Dax"
    assert calendar[1]["away_team"] == "Basket Landes"
    assert calendar[1]["home_logo"] == "https://api.ffbb.app/assets/dax.png"
    assert calendar[1]["away_logo"] == "https://api.ffbb.app/assets/landes.png"
    assert calendar[1]["gym_name"] == "Salle Maurice Boyau"
    assert calendar[1]["score"] == "65 - 70"
    assert calendar[1]["is_played"] is True
    assert calendar[1]["date"] == "2026-09-19T20:00:00+00:00"

    # 3. Unplayed Away Match (no score)
    assert calendar[2]["round"] == 3
    assert calendar[2]["home_team"] == "Elan Bearnais"
    assert calendar[2]["away_team"] == "Basket Landes"
    assert calendar[2]["score"] is None
    assert calendar[2]["is_played"] is False
    assert calendar[2]["date"] == "2026-09-26T20:00:00+00:00"

    # 4. Non-numeric round and missing date
    assert calendar[3]["round"] == "Finale"
    assert calendar[3]["home_team"] == "Basket Landes"
    assert calendar[3]["away_team"] == "TBD"
    assert calendar[3]["score"] is None
    assert calendar[3]["date"] is None


# ---------------------------------------------------------------------------
# Next match location: 255-char truncation guard
# ---------------------------------------------------------------------------


def test_next_match_location_truncates_to_255_chars(hass):
    """A formatted_address longer than 255 chars must be truncated for the state."""
    coordinator = _make_coordinator(hass)
    long_gym_name = "Gymnase " + ("Très Long Nom " * 20)  # comfortably over 255 chars
    match = _make_match(gym_name=long_gym_name)
    coordinator.data = _make_team_data(next_match=match)

    sensor = FFBBNextMatchLocationSensor(coordinator)

    assert len(match.formatted_address) > 255
    assert sensor.native_value == match.formatted_address[:255]
    assert len(sensor.native_value) == 255


def test_next_match_location_none_when_no_address(hass):
    """No next_match / no gym data must yield a None state, not an empty string."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        next_match=_make_match(
            gym_name=None, gym_address=None, gym_postal_code=None, gym_city=None
        )
    )

    sensor = FFBBNextMatchLocationSensor(coordinator)

    assert sensor.native_value is None


# ---------------------------------------------------------------------------
# Next match opponent: GPS navigation links
# ---------------------------------------------------------------------------


def test_next_match_opponent_generates_navigation_urls(hass):
    """Google Maps / Waze / geo URLs are built from the URL-encoded address.

    Uses quote() (%20 for spaces), not quote_plus() (+ for spaces): Waze's
    own deep-link documentation requires %20, and its mobile app does not
    reliably decode '+' as a space.
    """
    coordinator = _make_coordinator(hass)
    match = _make_match(
        gym_name="Gymnase André Chavanne",
        gym_address="1 rue du Stade",
        gym_postal_code="40000",
        gym_city="Mont-de-Marsan",
    )
    coordinator.data = _make_team_data(next_match=match)

    sensor = FFBBNextMatchOpponentSensor(coordinator)
    attrs = sensor.extra_state_attributes

    encoded = "Gymnase%20Andr%C3%A9%20Chavanne%2C%201%20rue%20du%20Stade%2C%2040000%2C%20Mont-de-Marsan"
    assert attrs["navigation_url"] == f"geo:0,0?q={encoded}"
    assert (
        attrs["google_maps_url"]
        == f"https://www.google.com/maps/dir/?api=1&destination={encoded}"
    )
    assert attrs["waze_url"] == f"https://www.waze.com/ul?q={encoded}&navigate=yes"


def test_next_match_location_generates_navigation_urls(hass):
    """Same URL-building logic, duplicated on the location sensor -- must
    stay in sync with FFBBNextMatchOpponentSensor's version (nothing here
    is shared code, so a fix applied to one and not the other would
    otherwise go unnoticed).
    """
    coordinator = _make_coordinator(hass)
    match = _make_match(
        gym_name="Gymnase André Chavanne",
        gym_address="1 rue du Stade",
        gym_postal_code="40000",
        gym_city="Mont-de-Marsan",
    )
    coordinator.data = _make_team_data(next_match=match)

    sensor = FFBBNextMatchLocationSensor(coordinator)
    attrs = sensor.extra_state_attributes

    encoded = "Gymnase%20Andr%C3%A9%20Chavanne%2C%201%20rue%20du%20Stade%2C%2040000%2C%20Mont-de-Marsan"
    assert attrs["navigation_url"] == f"geo:0,0?q={encoded}"
    assert (
        attrs["google_maps_url"]
        == f"https://www.google.com/maps/dir/?api=1&destination={encoded}"
    )
    assert attrs["waze_url"] == f"https://www.waze.com/ul?q={encoded}&navigate=yes"


def test_next_match_opponent_urls_are_none_without_address(hass):
    """With no gym data at all, navigation URLs must stay None, not raise."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        next_match=_make_match(
            gym_name=None, gym_address=None, gym_postal_code=None, gym_city=None
        )
    )

    sensor = FFBBNextMatchOpponentSensor(coordinator)
    attrs = sensor.extra_state_attributes

    assert attrs["navigation_url"] is None
    assert attrs["google_maps_url"] is None
    assert attrs["waze_url"] is None


# ---------------------------------------------------------------------------
# Last match score
# ---------------------------------------------------------------------------


def test_last_match_score_formats_and_exposes_scores(hass):
    """The state is the formatted score; team/opponent scores also land in attrs."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        last_match=_make_match(is_played=True, team_score=68, opponent_score=54)
    )

    sensor = FFBBLastMatchScoreSensor(coordinator)

    assert sensor.native_value == "68 - 54"
    assert sensor.extra_state_attributes["team_score"] == 68
    assert sensor.extra_state_attributes["opponent_score"] == 54


def test_last_match_score_none_when_score_missing(hass):
    """A match without a final score must not render a partial/garbage string."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        last_match=_make_match(is_played=False, team_score=None, opponent_score=None)
    )

    sensor = FFBBLastMatchScoreSensor(coordinator)

    assert sensor.native_value is None


# ---------------------------------------------------------------------------
# FFBBRankEvolutionExtraData: the RestoreSensor payload contract
# ---------------------------------------------------------------------------


def test_rank_evolution_extra_data_round_trips():
    """as_dict() -> from_dict() must reproduce the original values exactly."""
    original = FFBBRankEvolutionExtraData(current_position=3, previous_position=5)

    restored = FFBBRankEvolutionExtraData.from_dict(original.as_dict())

    assert restored is not None
    assert restored.current_position == 3
    assert restored.previous_position == 5


def test_rank_evolution_extra_data_from_dict_sanitizes_string_positions():
    """Positions stored/restored as strings (legacy state) must still parse as int."""
    restored = FFBBRankEvolutionExtraData.from_dict(
        {"current_position": "3", "previous_position": "5"}
    )

    assert restored is not None
    assert restored.current_position == 3
    assert restored.previous_position == 5


@pytest.mark.parametrize("malformed", [None, "not-a-dict", 42, []])
def test_rank_evolution_extra_data_from_dict_rejects_non_dict(malformed):
    """A non-dict restored payload must return None, not raise."""
    assert FFBBRankEvolutionExtraData.from_dict(malformed) is None


def test_rank_evolution_extra_data_from_dict_handles_missing_keys():
    """Missing keys in the restored payload must fall back to None, not KeyError."""
    restored = FFBBRankEvolutionExtraData.from_dict({})

    assert restored is not None
    assert restored.current_position is None
    assert restored.previous_position is None


# ---------------------------------------------------------------------------
# FFBBRankEvolutionSensor: diff sign convention and dynamic icon
# ---------------------------------------------------------------------------


def _trigger_update(sensor: FFBBRankEvolutionSensor, monkeypatch) -> None:
    """Call _handle_coordinator_update without requiring a hass-registered entity."""
    monkeypatch.setattr(sensor, "async_write_ha_state", lambda: None)
    sensor._handle_coordinator_update()


def test_rank_evolution_first_update_establishes_zero_baseline(hass, monkeypatch):
    """On the very first update (cold start), current == previous, so diff is 0."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        team_standing=TeamStanding(
            position=5, points=10, played=5, won=5, lost=0, raw={}
        )
    )
    sensor = FFBBRankEvolutionSensor(coordinator)

    _trigger_update(sensor, monkeypatch)

    assert sensor.native_value == "0"
    assert sensor.extra_state_attributes["current_position"] == 5
    assert sensor.extra_state_attributes["previous_position"] == 5


def test_rank_evolution_shows_positive_diff_when_rank_improves(hass, monkeypatch):
    """Moving from position 5 to position 3 (a better rank) must show '+2' and an up arrow.

    This pins down the sign convention: diff = previous_position - current_position,
    so a *numerically lower* (better) position produces a *positive* diff. Flipping
    this by accident would make the sensor say "+2" when a team actually dropped
    two spots, which is the kind of bug nobody notices until a user complains their
    team is "climbing" after a loss.
    """
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        team_standing=TeamStanding(
            position=5, points=10, played=5, won=5, lost=0, raw={}
        )
    )
    sensor = FFBBRankEvolutionSensor(coordinator)
    _trigger_update(sensor, monkeypatch)  # baseline: current=5, previous=5

    coordinator.data = _make_team_data(
        team_standing=TeamStanding(
            position=3, points=13, played=6, won=6, lost=0, raw={}
        )
    )
    _trigger_update(sensor, monkeypatch)

    assert sensor.native_value == "+2"


def test_rank_evolution_shows_negative_diff_when_rank_drops(hass, monkeypatch):
    """Moving from position 3 to position 6 (a worse rank) must show '-3' and a down arrow."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        team_standing=TeamStanding(
            position=3, points=13, played=6, won=6, lost=0, raw={}
        )
    )
    sensor = FFBBRankEvolutionSensor(coordinator)
    _trigger_update(sensor, monkeypatch)  # baseline: current=3, previous=3

    coordinator.data = _make_team_data(
        team_standing=TeamStanding(
            position=6, points=13, played=7, won=6, lost=1, raw={}
        )
    )
    _trigger_update(sensor, monkeypatch)

    assert sensor.native_value == "-3"


def test_rank_evolution_unchanged_position_keeps_zero(hass, monkeypatch):
    """Two consecutive updates at the same position must not drift the diff."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        team_standing=TeamStanding(
            position=4, points=8, played=4, won=4, lost=0, raw={}
        )
    )
    sensor = FFBBRankEvolutionSensor(coordinator)
    _trigger_update(sensor, monkeypatch)
    _trigger_update(sensor, monkeypatch)  # same position again

    assert sensor.native_value == "0"


def test_rank_evolution_dash_when_standings_not_yet_published(hass, monkeypatch):
    """Before any standings exist, the sensor must show '-' rather than 'Unavailable'.

    This is a deliberate UX choice documented in sensor.py: returning None here
    would render the entity greyed-out/"Unavailable", which users mistake for a
    broken integration during pre-season or for youth categories without a
    published ranking yet.
    """
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(team_standing=None)
    sensor = FFBBRankEvolutionSensor(coordinator)

    _trigger_update(sensor, monkeypatch)

    assert sensor.native_value == "-"
    # A stable code that Home Assistant translates, not a sentence in French.
    assert sensor.extra_state_attributes["status"] == "waiting_first_ranking"


def test_rank_evolution_resumes_diffing_after_restore(hass, monkeypatch):
    """Restored positions (simulating async_added_to_hass) must seed the next diff.

    Simulates what async_added_to_hass does after a restart: the sensor starts
    with _current_position/_previous_position already populated from storage
    instead of None. The very next coordinator update must diff against that
    restored baseline, not silently reset it.
    """
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        team_standing=TeamStanding(
            position=4, points=8, played=4, won=4, lost=0, raw={}
        )
    )
    sensor = FFBBRankEvolutionSensor(coordinator)

    # Simulate a restored state from a previous session, as async_added_to_hass
    # would set it from FFBBRankEvolutionExtraData.
    sensor._current_position = 4
    sensor._previous_position = 5

    _trigger_update(sensor, monkeypatch)  # position unchanged (4): no shift expected

    assert sensor.native_value == "+1"  # 5 - 4, preserved from the restored data


def test_extra_restore_state_data_reflects_current_and_previous_position(hass):
    """`extra_restore_state_data` is what HA actually persists to storage on
    shutdown -- it must reflect the sensor's in-memory positions exactly,
    or a restart would silently lose or corrupt the evolution baseline.
    """
    coordinator = _make_coordinator(hass)
    sensor = FFBBRankEvolutionSensor(coordinator)
    sensor._current_position = 3
    sensor._previous_position = 5

    extra = sensor.extra_restore_state_data

    assert extra.current_position == 3
    assert extra.previous_position == 5


def test_the_sensor_exposes_its_positions_under_the_name_home_assistant_reads():
    """The positions used to sit in a property called `extra_restore_data`,
    which Home Assistant never reads, so they were never saved and the
    evolution started over at every restart. The tests checked the property
    and the restore logic separately, never that Home Assistant would call it.
    """
    assert hasattr(RestoreEntity, "extra_restore_state_data")
    assert not hasattr(RestoreEntity, "extra_restore_data")
    assert isinstance(FFBBRankEvolutionSensor.extra_restore_state_data, property), (
        "must override the hook Home Assistant reads"
    )
    assert not hasattr(FFBBRankEvolutionSensor, "extra_restore_data")


async def test_async_added_to_hass_restores_positions_from_storage(hass, monkeypatch):
    """With no coordinator data yet, async_added_to_hass must load
    _current_position/_previous_position straight from the last stored
    extra data, without attempting to diff against a standing that
    doesn't exist yet.
    """
    coordinator = _make_coordinator(hass)
    sensor = FFBBRankEvolutionSensor(coordinator)
    sensor.hass = hass
    monkeypatch.setattr(
        "homeassistant.helpers.restore_state.RestoreEntity.async_added_to_hass",
        AsyncMock(return_value=None),
    )
    stored = FFBBRankEvolutionExtraData(current_position=7, previous_position=9)
    monkeypatch.setattr(
        sensor,
        "async_get_last_extra_data",
        AsyncMock(return_value=SimpleNamespace(as_dict=stored.as_dict)),
    )

    await sensor.async_added_to_hass()

    assert sensor._current_position == 7
    assert sensor._previous_position == 9

    # async_added_to_hass() registers the sensor as the coordinator's first
    # listener, which arms its periodic refresh timer. Shut it down so no
    # timer is left dangling after the test (pytest-homeassistant-custom-
    # component's verify_cleanup fixture fails the test otherwise).
    await coordinator.async_shutdown()


async def test_async_added_to_hass_rediffs_against_restored_baseline(hass, monkeypatch):
    """If the coordinator already has fresher data by the time the entity
    is added (a real startup race), async_added_to_hass must diff that
    data against the just-restored baseline immediately, instead of
    waiting for the next coordinator update to notice the position moved.
    """
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        team_standing=TeamStanding(
            position=4, points=8, played=4, won=4, lost=0, raw={}
        )
    )
    sensor = FFBBRankEvolutionSensor(coordinator)
    sensor.hass = hass
    monkeypatch.setattr(
        "homeassistant.helpers.restore_state.RestoreEntity.async_added_to_hass",
        AsyncMock(return_value=None),
    )
    stored = FFBBRankEvolutionExtraData(current_position=6, previous_position=6)
    monkeypatch.setattr(
        sensor,
        "async_get_last_extra_data",
        AsyncMock(return_value=SimpleNamespace(as_dict=stored.as_dict)),
    )

    await sensor.async_added_to_hass()

    # Restored baseline was 6; the coordinator now reports position 4, so
    # this must shift previous_position to the old current (6) and adopt
    # the new one (4) -- exactly what a coordinator update would do.
    assert sensor._previous_position == 6
    assert sensor._current_position == 4

    # See comment in test_async_added_to_hass_restores_positions_from_storage.
    await coordinator.async_shutdown()


async def test_async_added_to_hass_without_prior_restore_data(hass, monkeypatch):
    """A brand-new entity (nothing in storage yet, e.g. first-ever startup)
    must not crash on async_get_last_extra_data() returning None, and must
    still establish a baseline from the coordinator's current data.
    """
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        team_standing=TeamStanding(
            position=2, points=8, played=4, won=4, lost=0, raw={}
        )
    )
    sensor = FFBBRankEvolutionSensor(coordinator)
    sensor.hass = hass
    monkeypatch.setattr(
        "homeassistant.helpers.restore_state.RestoreEntity.async_added_to_hass",
        AsyncMock(return_value=None),
    )
    monkeypatch.setattr(
        sensor, "async_get_last_extra_data", AsyncMock(return_value=None)
    )

    await sensor.async_added_to_hass()

    assert sensor._current_position == 2
    assert sensor._previous_position == 2

    # See comment in test_async_added_to_hass_restores_positions_from_storage.
    await coordinator.async_shutdown()


def _icon_for_range(ranges: dict[str, str], default: str, value: float) -> str:
    """Replicate HA's range-icon algorithm: highest range key <= value."""
    candidates = [
        (float(key), icon) for key, icon in ranges.items() if float(key) <= value
    ]
    if not candidates:
        return default
    return max(candidates, key=lambda pair: pair[0])[1]


def test_rank_evolution_icons_json_covers_every_possible_native_value():
    """icons.json must resolve the right icon for every value native_value can emit.

    The dynamic `icon` property was removed from FFBBRankEvolutionSensor in
    favor of icon translations (icons.json range-based icons, HA 2025.5+),
    which HA resolves by parsing the entity's *state string* as a float and
    picking the highest range key <= that value -- so this test drives the
    same algorithm against real native_value() outputs rather than trusting
    Python logic that no longer exists.
    """
    icons_path = (
        Path(__file__).parent.parent
        / "custom_components"
        / "ffbb_tracker"
        / "icons.json"
    )
    data = json.loads(icons_path.read_text())
    node = data["entity"]["sensor"]["rank_evolution"]
    default = node["default"]
    ranges = node["range"]

    # A team can climb/drop many places in one update (e.g. after a bye week
    # or a bulk results correction), not just +/-1 -- exercise a wider spread.
    assert _icon_for_range(ranges, default, float("+3")) == "mdi:arrow-up-bold"
    assert _icon_for_range(ranges, default, float("+1")) == "mdi:arrow-up-bold"
    assert _icon_for_range(ranges, default, float("0")) == "mdi:minus"
    assert _icon_for_range(ranges, default, float("-1")) == "mdi:arrow-down-bold"
    assert _icon_for_range(ranges, default, float("-8")) == "mdi:arrow-down-bold"
    # native_value() returns "-" (non-numeric) while awaiting the first
    # published ranking -- HA falls back to "default" when the state can't
    # be parsed as a number.
    assert default == "mdi:minus"


# ---------------------------------------------------------------------------
# FFBBRankSensor: sanity check that it stays independent of the evolution sensor
# ---------------------------------------------------------------------------


def test_rank_sensor_reports_current_position_and_standings(hass):
    """The plain rank sensor exposes position as state and the full table as attrs."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        team_standing=TeamStanding(
            position=2, points=10, played=5, won=5, lost=0, raw={}
        ),
        standings=[{"position": 1, "team_name": "Other"}],
    )

    sensor = FFBBRankSensor(coordinator)

    assert sensor.native_value == 2
    assert sensor.extra_state_attributes["standings"] == [
        {"position": 1, "team_name": "Other"}
    ]


def test_rank_sensor_none_when_no_standing(hass):
    """No team_standing (not yet ranked) must yield a None state, not an error."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(team_standing=None)

    sensor = FFBBRankSensor(coordinator)

    assert sensor.native_value is None


def test_rank_sensor_attrs_empty_before_first_refresh(hass):
    """Before the coordinator's first successful refresh, .data is None --
    extra_state_attributes must return {} rather than raising on
    self.coordinator.data.poule_name.
    """
    coordinator = _make_coordinator(hass)
    sensor = FFBBRankSensor(coordinator)

    assert sensor.extra_state_attributes == {}


# ---------------------------------------------------------------------------
# _get_form_letters
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("language", ["fr", "fr-FR", "fr_BE", "FR"])
def test_get_form_letters_returns_french_for_french_instance(hass, language):
    """French and regional French language tags must use French letter codes."""
    hass.config.language = language

    letters = _get_form_letters(hass)

    assert letters == {"win": "V", "loss": "D", "draw": "N"}


@pytest.mark.parametrize("language", ["de", "en-US", ""])
def test_get_form_letters_defaults_to_english_for_other_languages(hass, language):
    """An unsupported or blank language code must fall back to English."""
    hass.config.language = language

    letters = _get_form_letters(hass)

    assert letters == {"win": "W", "loss": "L", "draw": "D"}


def test_get_form_letters_defaults_to_english_when_hass_is_none():
    """No hass object at all (e.g. entity not yet added) must not raise."""
    assert _get_form_letters(None) == {"win": "W", "loss": "L", "draw": "D"}


# ---------------------------------------------------------------------------
# FFBBFormSensor
# ---------------------------------------------------------------------------


def _played(match_id: str, result: str) -> MatchDetails:
    """Shorthand for a played fixture with only the fields the form
    sensor actually reads (is_played and result).
    """
    return _make_match(match_id=match_id, is_played=True, result=result)


def test_form_sensor_none_when_no_played_matches(hass):
    """A season with no played matches yet must yield a None state, not a
    crash or an empty-string form.
    """
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(
        fixtures=[_make_match(match_id="m1", is_played=False, result=None)]
    )

    sensor = FFBBFormSensor(coordinator)

    assert sensor.native_value is None
    assert sensor.extra_state_attributes == {}


def test_form_sensor_none_before_first_refresh(hass):
    """Before the coordinator's first successful refresh, .data is None --
    _recent_played_matches must return [] rather than raising on
    self.coordinator.data.fixtures.
    """
    coordinator = _make_coordinator(hass)
    sensor = FFBBFormSensor(coordinator)

    assert sensor.native_value is None
    assert sensor.extra_state_attributes == {}


def test_form_sensor_orders_most_recent_match_first(hass):
    """fixtures is stored oldest-to-newest; the form string must read
    most-recent-first, matching how a person would say "we won our last
    match" (first) rather than burying it at the end.
    """
    coordinator = _make_coordinator(hass)
    hass.config.language = "en"
    coordinator.data = _make_team_data(
        fixtures=[
            _played("m1", "loss"),
            _played("m2", "win"),
        ]
    )

    sensor = FFBBFormSensor(coordinator)
    sensor.hass = hass

    assert sensor.native_value == "W-L"


def test_form_sensor_only_considers_the_last_five_played_matches(hass):
    """A team with more than 5 played matches must only be summarized by
    the 5 most recent ones -- older results must not leak into the form
    string or the win/loss/draw counts.
    """
    coordinator = _make_coordinator(hass)
    hass.config.language = "en"
    coordinator.data = _make_team_data(
        fixtures=[
            _played("m1", "loss"),  # oldest, must be excluded
            _played("m2", "win"),
            _played("m3", "win"),
            _played("m4", "loss"),
            _played("m5", "win"),
            _played("m6", "win"),  # most recent
        ]
    )

    sensor = FFBBFormSensor(coordinator)
    sensor.hass = hass

    assert sensor.native_value == "W-W-L-W-W"
    assert sensor.extra_state_attributes["matches_considered"] == 5
    assert sensor.extra_state_attributes["wins"] == 4
    assert sensor.extra_state_attributes["losses"] == 1
    assert sensor.extra_state_attributes["draws"] == 0


def test_form_sensor_excludes_unplayed_and_result_less_fixtures(hass):
    """Upcoming fixtures, and played matches without a computed result
    (the is_played=True-but-malformed-score edge case), must not appear
    in the form string.
    """
    coordinator = _make_coordinator(hass)
    hass.config.language = "en"
    coordinator.data = _make_team_data(
        fixtures=[
            _played("m1", "win"),
            _make_match(match_id="m2", is_played=True, result=None),  # malformed
            _make_match(match_id="m3", is_played=False, result=None),  # upcoming
            _played("m4", "loss"),
        ]
    )

    sensor = FFBBFormSensor(coordinator)
    sensor.hass = hass

    assert sensor.native_value == "L-W"


def test_form_sensor_current_streak_counts_consecutive_identical_results(hass):
    """A current_streak of "3W" means the 3 most recent played matches were
    all wins; it must stop counting at the first different result.
    """
    coordinator = _make_coordinator(hass)
    hass.config.language = "en"
    coordinator.data = _make_team_data(
        fixtures=[
            _played("m1", "loss"),
            _played("m2", "win"),
            _played("m3", "win"),
            _played("m4", "win"),
        ]
    )

    sensor = FFBBFormSensor(coordinator)
    sensor.hass = hass

    assert sensor.extra_state_attributes["current_streak"] == "3W"


def test_form_sensor_current_streak_is_not_capped_by_the_form_window(hass):
    """8 wins in a row read "8W" even though the state only shows 5 matches."""
    coordinator = _make_coordinator(hass)
    hass.config.language = "en"
    coordinator.data = _make_team_data(
        fixtures=[_played("l1", "loss")] + [_played(f"w{i}", "win") for i in range(8)]
    )

    sensor = FFBBFormSensor(coordinator)
    sensor.hass = hass

    assert sensor.native_value == "W-W-W-W-W"
    attributes = sensor.extra_state_attributes
    assert attributes["current_streak"] == "8W"
    assert attributes["matches_considered"] == 5
    assert attributes["wins"] == 5


def test_form_sensor_streak_of_one_when_result_just_changed(hass):
    """A single most-recent result different from the one before it must
    report a streak of 1, not a stale/leftover count.
    """
    coordinator = _make_coordinator(hass)
    hass.config.language = "en"
    coordinator.data = _make_team_data(
        fixtures=[
            _played("m1", "win"),
            _played("m2", "win"),
            _played("m3", "loss"),
        ]
    )

    sensor = FFBBFormSensor(coordinator)
    sensor.hass = hass

    assert sensor.extra_state_attributes["current_streak"] == "1L"


# ---------------------------------------------------------------------------
# Recorder: large attributes must stay out of the database
# ---------------------------------------------------------------------------

# Home Assistant's recorder refuses to store a state's attributes once their
# JSON form exceeds this size (it logs a warning and drops them).
_RECORDER_MAX_ATTRIBUTES_BYTES = 16384


def _season_fixtures(count: int) -> list[MatchDetails]:
    """Return `count` realistic, fully played fixtures with logos and URLs."""
    logo = (
        "https://api.ffbb.app/assets/3f2a9c1e-7b4d-4e8a-9c21-5d6e7f8a9b0c"
        "?height=220&fit=contain&format=avif"
    )
    url = (
        "https://competitions.ffbb.com/ligues/ara/comites/0042/clubs/"
        "ara0042030/equipes/200000003456789"
    )
    return [
        _make_match(
            match_id=f"match-{i}",
            match_number=str(1000 + i),
            round_number=str(i + 1),
            team_name="BASKET CLUB SAINTE SIGOLENE 1",
            opponent_name="US MONTREAL LA CLUSE BASKET 2",
            is_played=True,
            team_score=68,
            opponent_score=54,
            result="win",
            team_logo_url=logo,
            opponent_logo_url=logo,
            team_url=url,
            opponent_url=url,
        )
        for i in range(count)
    ]


def _standings_rows(count: int) -> list[dict]:
    """Return `count` realistic standings rows, as built by the coordinator."""
    url = (
        "https://competitions.ffbb.com/ligues/ara/comites/0042/clubs/"
        "ara0042030/equipes/200000003456789"
    )
    logo = (
        "https://api.ffbb.app/assets/3f2a9c1e-7b4d-4e8a-9c21-5d6e7f8a9b0c"
        "?height=220&fit=contain&format=avif"
    )
    return [
        {
            "position": i + 1,
            "engagement_id": f"2000000034567{i:02d}",
            "team_name": "BASKET CLUB SAINTE SIGOLENE 1",
            "points": 30,
            "played": 15,
            "won": 13,
            "lost": 2,
            "draws": 0,
            "initial_points": 0,
            "irregularities": 0,
            "forfeits": 0,
            "defaults": 0,
            "referee_penalties": 0,
            "coach_penalties": 0,
            "total_penalties": 0,
            "points_for": 1100,
            "points_against": 900,
            "points_diff": 200,
            "quotient": "1.222",
            "url": url,
            "team_url": url,
            "logo_url": logo,
        }
        for i in range(count)
    ]


def _recorded_size(sensor) -> int:
    """Size in bytes of the attributes the recorder would actually store."""
    unrecorded = sensor._unrecorded_attributes
    recorded = {
        key: value
        for key, value in sensor.extra_state_attributes.items()
        if key not in unrecorded
    }
    return len(json.dumps(recorded))


def test_poule_sensor_calendar_is_excluded_from_the_recorder(hass):
    """A full 22-match season exceeds the recorder's 16 KB attribute cap.

    Unless `calendar` is declared unrecorded, Home Assistant drops *all*
    of the sensor's attributes from history and logs a warning.
    """
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(fixtures=_season_fixtures(22))
    sensor = FFBBPouleSensor(coordinator)

    full_size = len(json.dumps(sensor.extra_state_attributes))
    assert full_size > _RECORDER_MAX_ATTRIBUTES_BYTES, "fixture no longer realistic"

    assert "calendar" in sensor._unrecorded_attributes
    assert _recorded_size(sensor) < _RECORDER_MAX_ATTRIBUTES_BYTES
    # Still available live (dashboards, templates, automations).
    assert len(sensor.extra_state_attributes["calendar"]) == 22


def test_rank_sensor_standings_is_excluded_from_the_recorder(hass):
    """The full standings table is bulky live data, not history."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(standings=_standings_rows(14))
    sensor = FFBBRankSensor(coordinator)

    assert "standings" in sensor._unrecorded_attributes
    assert _recorded_size(sensor) < _RECORDER_MAX_ATTRIBUTES_BYTES
    assert len(sensor.extra_state_attributes["standings"]) == 14


# ---------------------------------------------------------------------------
# match_number on the next-match sensors the blueprint triggers on
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "sensor_class",
    [FFBBNextMatchDateSensor, FFBBNextMatchOpponentSensor, FFBBNextMatchLocationSensor],
)
def test_the_three_sensors_the_blueprint_watches_expose_the_match_number(
    hass, sensor_class
):
    """The notifications blueprint triggers on these three sensors and tells a
    new match from an update by comparing the match number before and after,
    so each of them must carry it."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(next_match=_make_match(match_number="11549"))

    attributes = sensor_class(coordinator).extra_state_attributes

    assert attributes["match_number"] == "11549"


@pytest.mark.parametrize(
    "sensor_class", [FFBBNextMatchOpponentSensor, FFBBNextMatchLocationSensor]
)
def test_match_number_disappears_with_the_match(hass, sensor_class):
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(next_match=None)

    assert sensor_class(coordinator).extra_state_attributes == {}


def test_next_match_location_sensor_exposes_formatted_address(hass):
    """README documents `formatted_address` on `next_match_location` alongside
    `next_match_opponent`, `last_match_date` and `poule.calendar`."""
    coordinator = _make_coordinator(hass)
    coordinator.data = _make_team_data(next_match=_make_match())

    attrs = FFBBNextMatchLocationSensor(coordinator).extra_state_attributes

    assert attrs["formatted_address"] == (
        "Gymnase Andre Chavanne, 1 rue du Stade, 40000, Mont-de-Marsan"
    )


def test_team_sensor_returns_official_name_by_default(hass):
    """Without a custom name option, the Team sensor exposes the official name."""
    coordinator = _make_coordinator(hass)
    sensor = FFBBTeamSensor(coordinator)

    assert sensor.native_value == "Basket Landes"
    assert sensor.extra_state_attributes == {
        ATTR_OFFICIAL_NAME: "Basket Landes",
        ATTR_CUSTOM_NAME: None,
        "competition": "Excellence Régionale",
        "engagement_id": "engagement-123",
    }


def test_team_sensor_prefers_trimmed_custom_name_from_options(hass):
    """Issue #3: custom_team_name option drives the Team sensor and its attributes."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_ENGAGEMENT_ID: "engagement-123",
            CONF_POULE_ID: "poule-1",
            CONF_TEAM_NAME: "ENTENTE SPORTIVE - 2",
            CONF_COMPETITION_NAME: "Excellence Régionale",
            CONF_ORGANISME_ID: "org-1",
        },
        options={CONF_CUSTOM_TEAM_NAME: "  U15 Léo  "},
    )
    entry.add_to_hass(hass)
    coordinator = FFBBDataUpdateCoordinator(hass, client=None, entry=entry)
    sensor = FFBBTeamSensor(coordinator)

    assert sensor.native_value == "U15 Léo"
    assert sensor.extra_state_attributes == {
        ATTR_OFFICIAL_NAME: "ENTENTE SPORTIVE - 2",
        ATTR_CUSTOM_NAME: "U15 Léo",
        "competition": "Excellence Régionale",
        "engagement_id": "engagement-123",
    }
