# FFBB Tracker - Changelog

All notable changes to this project are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.5.0] — 2027-01-01

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

### ✨ New features
- **Bundled Lovelace card**: the **FFBB Tracker Card** is now shipped directly inside the integration (`custom_components/ffbb_tracker/www/`) and registered automatically in Home Assistant's Lovelace resources (with automatic cache busting on updates). One installation now provides both the integration and the dashboard card, under a single unified version (`1.5.0`).
- **Smooth migration for existing users**: if you previously installed the standalone `ha-ffbb-tracker-card` repository, a non-blocking warning in **Settings > System > Repairs** reminds you that you can safely uninstall it without losing your dashboards.

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

## [1.1.1] — 2026-12-09

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

### 🔧 Changed
- **Minimum Home Assistant version raised to 2026.7.0** (was 2026.3.0 in 1.0.0 and 2026.6.0 in 1.1.0). Home Assistant 2026.7.0 fixes an XSS in the Statistics Graph card ([CVE-2026-91130](https://github.com/advisories/GHSA-wx4m-69m9-gx3m)), so the integration now requires it. Update Home Assistant before upgrading the integration.

### 🐛 Fixed
- Repair dialogs (season rollover, phase change) now show the custom team name, like the repair alert itself, instead of the official FFBB name.

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

## [1.1.0] — 2026-12-08

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

### ✨ New features
- **Custom team name (`custom_team_name`)**: optional display name configurable both during initial team setup and in integration options. Automatically propagates to the new `Team` sensor, pool attributes, calendar events, standings row, services, and `ha-ffbb-tracker-card`, while keeping the device name anchored to the official FFBB name.
- **New `Team` sensor (`sensor.*_team`)**: exposes the active display name as its state along with `official_name`, `custom_name`, `competition`, and `engagement_id` attributes for use in dashboards and automations.

### 🙏 Thanks
- Thanks to [@developpeurbox](https://github.com/developpeurbox) for issue [#3](https://github.com/Adrien40/ha-ffbb-tracker/issues/3)!

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

## [1.0.0] — 2026-12-02

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀

### ✨ New features
- First stable release.

# 🏀🏀🏀🏀🏀🏀🏀🏀🏀🏀
