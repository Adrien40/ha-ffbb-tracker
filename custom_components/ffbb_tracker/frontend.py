"""Serve and register the bundled FFBB Tracker Lovelace card."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Final

from homeassistant.components.http import StaticPathConfig  # type: ignore[attr-defined]
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED
from homeassistant.core import CoreState, Event, HomeAssistant
from homeassistant.helpers import issue_registry as ir
from homeassistant.loader import async_get_integration

from .const import DOMAIN

_LOGGER = logging.getLogger(__name__)

FRONTEND_URL_BASE: Final = f"/{DOMAIN}"
CARD_FILENAME: Final = "ha-ffbb-tracker-card.js"
CARD_URL: Final = f"{FRONTEND_URL_BASE}/{CARD_FILENAME}"
WWW_DIR: Final = Path(__file__).parent / "www"
LEGACY_CARD_ISSUE_ID: Final = "legacy_card_resource"
LEGACY_CARD_MARKER: Final = "/ha-ffbb-tracker-card/"


def _is_embedded_card_url(url: str) -> bool:
    """Return True if the resource URL points to this integration's bundled card."""
    return url == CARD_URL or url.startswith(f"{CARD_URL}?")


async def _async_card_version(hass: HomeAssistant) -> str:
    """Return the integration version from manifest.json for cache busting."""
    integration = await async_get_integration(hass, DOMAIN)
    return str(integration.version)


def _get_storage_resources(hass: HomeAssistant) -> Any | None:
    """Return Lovelace's storage resource collection, or None if unavailable/YAML."""
    lovelace = hass.data.get("lovelace")
    if lovelace is None:
        return None
    if getattr(lovelace, "resource_mode", None) != "storage":
        return None
    resources = getattr(lovelace, "resources", None)
    if resources is None or not hasattr(resources, "async_create_item"):
        return None
    return resources


async def _async_register_lovelace_resource(hass: HomeAssistant) -> None:
    """Ensure the bundled card is registered in Lovelace resources (storage mode)."""
    resources = _get_storage_resources(hass)
    if resources is None:
        if hass.data.get("lovelace") is not None:
            _LOGGER.info(
                "Lovelace is not in storage mode; add '%s' (type: module) manually to your Lovelace resources to use the FFBB Tracker card.",
                CARD_URL,
            )
        return

    if not resources.loaded:
        await resources.async_load()

    version = await _async_card_version(hass)
    versioned_url = f"{CARD_URL}?v={version}"

    existing_id: str | None = None
    existing_url: str | None = None
    has_legacy = False

    for item in resources.async_items():
        url = str(item.get("url", ""))
        if _is_embedded_card_url(url):
            existing_id = str(item["id"])
            existing_url = url
        elif LEGACY_CARD_MARKER in url:
            has_legacy = True

    if existing_id is None:
        _LOGGER.debug("Registering FFBB Tracker Lovelace card: %s", versioned_url)
        await resources.async_create_item({"res_type": "module", "url": versioned_url})
    elif existing_url != versioned_url:
        _LOGGER.debug(
            "Updating FFBB Tracker Lovelace card resource to %s", versioned_url
        )
        await resources.async_update_item(
            existing_id, {"res_type": "module", "url": versioned_url}
        )

    if has_legacy:
        ir.async_create_issue(
            hass,
            DOMAIN,
            LEGACY_CARD_ISSUE_ID,
            is_fixable=False,
            is_persistent=False,
            severity=ir.IssueSeverity.WARNING,
            translation_key=LEGACY_CARD_ISSUE_ID,
        )
    else:
        ir.async_delete_issue(hass, DOMAIN, LEGACY_CARD_ISSUE_ID)


async def async_register_frontend(hass: HomeAssistant) -> None:
    """Serve the bundled card static directory and register its Lovelace resource."""
    domain_data: dict[str, Any] = hass.data.setdefault(DOMAIN, {})

    if (
        not domain_data.get("_static_path_registered")
        and getattr(hass, "http", None) is not None
    ):
        await hass.http.async_register_static_paths(
            [
                StaticPathConfig(
                    url_path=FRONTEND_URL_BASE,
                    path=str(WWW_DIR),
                    cache_headers=False,
                )
            ]
        )
        domain_data["_static_path_registered"] = True

    async def _on_started(_event: Event | None = None) -> None:
        await _async_register_lovelace_resource(hass)

    if hass.state is CoreState.running:
        await _on_started()
    elif not domain_data.get("_frontend_listener_registered"):
        domain_data["_frontend_listener_registered"] = True
        hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, _on_started)


async def async_unregister_frontend(hass: HomeAssistant) -> None:
    """Remove the bundled card Lovelace resource when the last entry is removed."""
    ir.async_delete_issue(hass, DOMAIN, LEGACY_CARD_ISSUE_ID)

    resources = _get_storage_resources(hass)
    if resources is None:
        return

    if not resources.loaded:
        await resources.async_load()

    for item in list(resources.async_items()):
        url = str(item.get("url", ""))
        if _is_embedded_card_url(url):
            await resources.async_delete_item(str(item["id"]))
