"""Tests for serving and registering the bundled FFBB Tracker Lovelace card."""

from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED
from homeassistant.core import CoreState, HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.loader import async_get_integration
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.ffbb_tracker import async_remove_entry
from custom_components.ffbb_tracker.const import (
    CONF_ENGAGEMENT_ID,
    CONF_POULE_ID,
    DOMAIN,
)
from custom_components.ffbb_tracker.frontend import (
    CARD_FILENAME,
    CARD_URL,
    FRONTEND_URL_BASE,
    LEGACY_CARD_ISSUE_ID,
    WWW_DIR,
    async_register_frontend,
    async_unregister_frontend,
)


class _FakeResources:
    """Minimal in-memory stand-in for Lovelace ResourceStorageCollection."""

    def __init__(
        self, items: list[dict[str, str]] | None = None, *, loaded: bool = True
    ) -> None:
        self._items: list[dict[str, str]] = list(items or [])
        self.loaded = loaded
        self.load_calls = 0
        self.created: list[dict[str, str]] = []
        self.updated: list[tuple[str, dict[str, str]]] = []
        self.deleted: list[str] = []

    async def async_load(self) -> None:
        self.load_calls += 1
        self.loaded = True

    def async_items(self) -> list[dict[str, str]]:
        return list(self._items)

    async def async_create_item(self, data: dict[str, str]) -> dict[str, str]:
        item = {"id": f"res-{len(self._items) + 1}", **data}
        self._items.append(item)
        self.created.append(data)
        return item

    async def async_update_item(
        self, item_id: str, data: dict[str, str]
    ) -> dict[str, str]:
        for item in self._items:
            if item["id"] == item_id:
                item.update(data)
                self.updated.append((item_id, data))
                return item
        raise KeyError(item_id)

    async def async_delete_item(self, item_id: str) -> None:
        self._items = [item for item in self._items if item["id"] != item_id]
        self.deleted.append(item_id)


def _attach_http(hass: HomeAssistant) -> AsyncMock:
    mock_register = AsyncMock()
    hass.http = SimpleNamespace(async_register_static_paths=mock_register)  # type: ignore[assignment]
    return mock_register


def test_bundled_www_assets_exist() -> None:
    """The built JS bundle and fallback crest must be shipped inside www/."""
    assert (WWW_DIR / CARD_FILENAME).is_file()
    assert (WWW_DIR / "brand" / "icon.png").is_file()

    repo_root = Path(__file__).resolve().parent.parent
    manifest_version = json.loads(
        (repo_root / "custom_components" / "ffbb_tracker" / "manifest.json").read_text(
            encoding="utf-8"
        )
    )["version"]
    frontend_version = json.loads(
        (repo_root / "frontend" / "package.json").read_text(encoding="utf-8")
    )["version"]
    assert manifest_version == frontend_version


async def test_register_frontend_creates_static_path_and_resource(
    hass: HomeAssistant,
) -> None:
    """Registering frontend serves www/ once and creates the versioned resource."""
    mock_static = _attach_http(hass)
    resources = _FakeResources(loaded=False)
    hass.data["lovelace"] = SimpleNamespace(
        resource_mode="storage", resources=resources
    )
    hass.state = CoreState.running

    version = str((await async_get_integration(hass, DOMAIN)).version)
    expected_url = f"{CARD_URL}?v={version}"

    await async_register_frontend(hass)
    await async_register_frontend(hass)

    assert mock_static.await_count == 1
    configs = mock_static.await_args.args[0]
    assert len(configs) == 1
    assert configs[0].url_path == FRONTEND_URL_BASE
    assert configs[0].path == str(WWW_DIR)
    assert configs[0].cache_headers is False

    assert resources.load_calls == 1
    assert resources.created == [{"res_type": "module", "url": expected_url}]
    assert resources.updated == []


async def test_register_frontend_updates_outdated_resource(
    hass: HomeAssistant,
) -> None:
    """An existing embedded resource with an old version query is updated in place."""
    _attach_http(hass)
    resources = _FakeResources(
        items=[
            {"id": "other", "url": "/local/other-card.js"},
            {"id": "ffbb-1", "url": f"{CARD_URL}?v=0.0.1"},
        ]
    )
    hass.data["lovelace"] = SimpleNamespace(
        resource_mode="storage", resources=resources
    )
    hass.state = CoreState.running

    version = str((await async_get_integration(hass, DOMAIN)).version)
    expected_url = f"{CARD_URL}?v={version}"

    await async_register_frontend(hass)

    assert resources.created == []
    assert resources.updated == [
        ("ffbb-1", {"res_type": "module", "url": expected_url})
    ]


async def test_register_frontend_updates_unversioned_resource(
    hass: HomeAssistant,
) -> None:
    """An existing embedded resource without `?v=` is upgraded to the versioned URL."""
    _attach_http(hass)
    resources = _FakeResources(items=[{"id": "ffbb-bare", "url": CARD_URL}])
    hass.data["lovelace"] = SimpleNamespace(
        resource_mode="storage", resources=resources
    )
    hass.state = CoreState.running

    version = str((await async_get_integration(hass, DOMAIN)).version)
    await async_register_frontend(hass)

    assert resources.updated == [
        ("ffbb-bare", {"res_type": "module", "url": f"{CARD_URL}?v={version}"})
    ]


async def test_register_frontend_defers_until_ha_started(
    hass: HomeAssistant,
) -> None:
    """During startup, Lovelace resource registration waits for HA_STARTED."""
    _attach_http(hass)
    resources = _FakeResources()
    hass.data["lovelace"] = SimpleNamespace(
        resource_mode="storage", resources=resources
    )
    hass.state = CoreState.starting

    await async_register_frontend(hass)
    await async_register_frontend(hass)
    assert resources.created == []

    hass.bus.async_fire(EVENT_HOMEASSISTANT_STARTED)
    await hass.async_block_till_done()

    assert len(resources.created) == 1


@pytest.mark.parametrize(
    "lovelace_obj",
    [
        None,
        SimpleNamespace(resource_mode="yaml", resources=None),
        SimpleNamespace(resource_mode="storage", resources=None),
        SimpleNamespace(resource_mode="storage", resources=object()),
    ],
)
async def test_register_frontend_skips_non_storage_or_missing_lovelace(
    hass: HomeAssistant, lovelace_obj: object
) -> None:
    """Missing Lovelace or YAML mode must not raise."""
    hass.http = None  # type: ignore[assignment]
    if lovelace_obj is not None:
        hass.data["lovelace"] = lovelace_obj
    hass.state = CoreState.running

    await async_register_frontend(hass)
    await async_unregister_frontend(hass)


async def test_register_frontend_detects_and_clears_legacy_card_issue(
    hass: HomeAssistant,
) -> None:
    """A legacy standalone ha-ffbb-tracker-card resource raises a repair warning."""
    _attach_http(hass)
    resources = _FakeResources(
        items=[
            {
                "id": "legacy-1",
                "url": "/hacsfiles/ha-ffbb-tracker-card/ha-ffbb-tracker-card.js",
            }
        ]
    )
    hass.data["lovelace"] = SimpleNamespace(
        resource_mode="storage", resources=resources
    )
    hass.state = CoreState.running

    await async_register_frontend(hass)

    issue_reg = ir.async_get(hass)
    issue = issue_reg.async_get_issue(DOMAIN, LEGACY_CARD_ISSUE_ID)
    assert issue is not None
    assert issue.severity == ir.IssueSeverity.WARNING

    await resources.async_delete_item("legacy-1")
    await async_register_frontend(hass)

    assert issue_reg.async_get_issue(DOMAIN, LEGACY_CARD_ISSUE_ID) is None


async def test_unregister_frontend_removes_only_embedded_resource(
    hass: HomeAssistant,
) -> None:
    """Unregistering deletes only the bundled FFBB resource and clears the issue."""
    resources = _FakeResources(
        items=[
            {"id": "keep-1", "url": "/local/something-else.js"},
            {"id": "ffbb-1", "url": f"{CARD_URL}?v=1.2.0"},
        ],
        loaded=False,
    )
    hass.data["lovelace"] = SimpleNamespace(
        resource_mode="storage", resources=resources
    )
    ir.async_create_issue(
        hass,
        DOMAIN,
        LEGACY_CARD_ISSUE_ID,
        is_fixable=False,
        is_persistent=False,
        severity=ir.IssueSeverity.WARNING,
        translation_key=LEGACY_CARD_ISSUE_ID,
    )

    await async_unregister_frontend(hass)

    assert resources.load_calls == 1
    assert resources.deleted == ["ffbb-1"]
    assert [i["id"] for i in resources.async_items()] == ["keep-1"]
    assert ir.async_get(hass).async_get_issue(DOMAIN, LEGACY_CARD_ISSUE_ID) is None


async def test_remove_entry_unregisters_frontend_only_on_last_entry(
    hass: HomeAssistant,
) -> None:
    """The bundled resource stays registered while another team entry remains."""
    resources = _FakeResources(items=[{"id": "ffbb-1", "url": f"{CARD_URL}?v=1.2.0"}])
    hass.data["lovelace"] = SimpleNamespace(
        resource_mode="storage", resources=resources
    )

    entry1 = MockConfigEntry(
        domain=DOMAIN,
        unique_id="eng-1",
        data={CONF_ENGAGEMENT_ID: "eng-1", CONF_POULE_ID: "poule-1"},
    )
    entry2 = MockConfigEntry(
        domain=DOMAIN,
        unique_id="eng-2",
        data={CONF_ENGAGEMENT_ID: "eng-2", CONF_POULE_ID: "poule-2"},
    )
    entry1.add_to_hass(hass)
    entry2.add_to_hass(hass)

    # Simulate removing entry1 while entry2 is still configured.
    await hass.config_entries.async_remove(entry1.entry_id)
    await hass.async_block_till_done()
    assert resources.deleted == []

    # Removing the last remaining entry cleans up the bundled resource.
    await hass.config_entries.async_remove(entry2.entry_id)
    await hass.async_block_till_done()
    assert resources.deleted == ["ffbb-1"]
    assert resources.async_items() == []

    # Re-registering (as async_setup_entry does when a new team is added later
    # without restarting Home Assistant) restores the Lovelace resource.
    hass.state = CoreState.running
    await async_register_frontend(hass)
    assert len(resources.async_items()) == 1

    # Direct call when already removed stays safe.
    await async_remove_entry(hass, entry2)
