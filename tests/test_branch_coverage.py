"""Edge-case tests covering the remaining partial branches across modules."""

from __future__ import annotations

from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.ffbb_tracker import async_unload_entry
from custom_components.ffbb_tracker.api import FFBBClient
from custom_components.ffbb_tracker.config_flow import FFBBTrackerConfigFlow
from custom_components.ffbb_tracker.const import (
    CONF_COMPETITION_NAME,
    CONF_ENGAGEMENT_ID,
    CONF_POULE_ID,
    CONF_TEAM_NAME,
    DOMAIN,
)
from custom_components.ffbb_tracker.coordinator import FFBBDataUpdateCoordinator
from custom_components.ffbb_tracker.event import FFBBRankChangedEvent
from custom_components.ffbb_tracker.repairs import SeasonRolloverRepairFlow
from custom_components.ffbb_tracker.sensor import FFBBRankEvolutionSensor


async def test_unload_entry_returns_false_when_platforms_fail_to_unload(hass):
    """When platform unloading fails, the poule cache is left untouched."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_ENGAGEMENT_ID: "eng-1",
            CONF_POULE_ID: "poule-1",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Régionale",
        },
    )
    entry.add_to_hass(hass)

    with (
        patch.object(
            hass.config_entries,
            "async_unload_platforms",
            AsyncMock(return_value=False),
        ),
        patch("custom_components.ffbb_tracker.drop_unused_poule_cache") as mock_drop,
    ):
        assert await async_unload_entry(hass, entry) is False
        mock_drop.assert_not_called()


async def test_api_limit_warnings_fire_once_per_poule(caplog):
    """Hitting the rencontres/classements limit twice only logs each warning once."""
    client = FFBBClient(session=MagicMock())
    payload = {
        "id": "poule-limit",
        "rencontres": [{}] * client._RENCONTRES_LIMIT,
        "classements": [{}] * client._CLASSEMENTS_LIMIT,
    }
    client._request = AsyncMock(return_value=payload)  # type: ignore[method-assign]

    with caplog.at_level("WARNING"):
        await client.get_poule_data("poule-limit")
        await client.get_poule_data("poule-limit")

    rencontres_warnings = [
        r for r in caplog.records if "Fixture list for pool" in r.message
    ]
    classements_warnings = [
        r for r in caplog.records if "Standings for pool" in r.message
    ]
    assert len(rencontres_warnings) == 1
    assert len(classements_warnings) == 1


async def test_config_flow_team_step_unknown_engagement_reshows_form(hass):
    """Submitting an engagement_id absent from _engagements re-shows the form."""
    flow = FFBBTrackerConfigFlow()
    flow.hass = hass
    flow._engagements = [
        {
            "id": "eng-real",
            "idPoule": {"id": "poule-1", "nom": "Poule A"},
            "idCompetition": {"nom": "Dep"},
        }
    ]

    result = await flow.async_step_team({"engagement_id": "eng-unknown"})
    assert result["type"] == "form"
    assert result["step_id"] == "team"


def test_coordinator_not_found_before_threshold_and_backoff_without_boundary(hass):
    """Cover 404 before threshold and backoff when there is no upcoming live boundary."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_ENGAGEMENT_ID: "eng-1",
            CONF_POULE_ID: "poule-1",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Régionale",
        },
    )
    entry.add_to_hass(hass)
    coord = FFBBDataUpdateCoordinator(hass, MagicMock(), entry)

    # First 404 records timestamp; second 404 immediately after is below threshold
    coord._not_found_since = dt_util.utcnow() - timedelta(minutes=1)
    coord._handle_not_found()

    # Backoff when fast < base and _next_live_boundary returns None
    coord.data = SimpleNamespace()  # type: ignore[assignment]
    coord._consecutive_failures = 1
    coord._compute_update_interval = MagicMock(return_value=timedelta(minutes=5))  # type: ignore[method-assign]
    coord._next_live_boundary = MagicMock(return_value=None)  # type: ignore[method-assign]
    assert coord._failure_retry_interval() == timedelta(minutes=5)


def test_rank_changed_event_handles_none_position(hass):
    """When team standing position is None, _known_position is left unchanged."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_ENGAGEMENT_ID: "eng-1",
            CONF_POULE_ID: "poule-1",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Régionale",
        },
    )
    entry.add_to_hass(hass)
    coord = FFBBDataUpdateCoordinator(hass, MagicMock(), entry)
    coord.data = SimpleNamespace(team_standing=SimpleNamespace(position=None))  # type: ignore[assignment]

    event_entity = FFBBRankChangedEvent(coord)
    event_entity.hass = hass
    event_entity.async_write_ha_state = MagicMock()
    event_entity._known_position = 3
    event_entity._handle_coordinator_update()
    assert event_entity._known_position == 3


async def test_repair_flow_team_step_reuses_chooser_and_handles_unknown_id(hass):
    """Calling async_step_team twice reuses _chooser and handles unknown engagement_id."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={CONF_ENGAGEMENT_ID: "eng-old", CONF_POULE_ID: "poule-old"},
    )
    entry.add_to_hass(hass)
    flow = SeasonRolloverRepairFlow(entry.entry_id)
    flow.hass = hass
    flow._engagements = [
        {
            "id": "eng-new",
            "idPoule": {"id": "poule-new", "nom": "Poule B"},
            "idCompetition": {"nom": "Reg"},
        }
    ]

    first = await flow.async_step_team(None)
    assert first["type"] == "form"
    assert flow._chooser is not None

    second = await flow.async_step_team({"engagement_id": "eng-missing"})
    assert second["type"] == "form"
    assert second["step_id"] == "team"


async def test_rank_evolution_sensor_edge_branches(hass):
    """Cover malformed restored data, non-int position, and unchanged restored rank."""
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={
            CONF_ENGAGEMENT_ID: "eng-1",
            CONF_POULE_ID: "poule-1",
            CONF_TEAM_NAME: "Basket Landes",
            CONF_COMPETITION_NAME: "Régionale",
        },
    )
    entry.add_to_hass(hass)
    coord = FFBBDataUpdateCoordinator(hass, MagicMock(), entry)

    # 1. Malformed extra data + non-int standing position in async_added_to_hass & update
    coord.data = SimpleNamespace(team_standing=SimpleNamespace(position=None))  # type: ignore[assignment]
    sensor = FFBBRankEvolutionSensor(coord)
    sensor.hass = hass
    sensor.async_write_ha_state = MagicMock()
    sensor.async_get_last_extra_data = AsyncMock(
        return_value=SimpleNamespace(as_dict=lambda: "not-a-dict")
    )
    await sensor.async_added_to_hass()
    assert sensor._current_position is None
    sensor._handle_coordinator_update()
    assert sensor._current_position is None

    # 2. Restored position equals current coordinator position (no rank change)
    coord.data = SimpleNamespace(team_standing=SimpleNamespace(position=4))  # type: ignore[assignment]
    sensor2 = FFBBRankEvolutionSensor(coord)
    sensor2.hass = hass
    sensor2.async_get_last_extra_data = AsyncMock(
        return_value=SimpleNamespace(
            as_dict=lambda: {"current_position": 4, "previous_position": 2}
        )
    )
    await sensor2.async_added_to_hass()
    assert sensor2._current_position == 4
    assert sensor2._previous_position == 2
    await coord.async_shutdown()
