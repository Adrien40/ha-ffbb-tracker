[![Français](https://img.shields.io/badge/Langue-Fran%C3%A7ais-blue)](README.fr.md) [![English](https://img.shields.io/badge/Language-English-red)](#)

# FFBB Tracker for Home Assistant 🏀
[![hacs_badge](https://img.shields.io/badge/HACS-Custom-FF6B00.svg)](https://github.com/hacs/integration)
[![GitHub Release](https://img.shields.io/github/v/release/Adrien40/ha-ffbb-tracker)](https://github.com/Adrien40/ha-ffbb-tracker/releases)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](https://github.com/Adrien40/ha-ffbb-tracker/blob/main/LICENSE)
[![Quality Scale](https://img.shields.io/badge/HA%20Quality%20Scale-Platinum-e5e4e2)](https://github.com/Adrien40/ha-ffbb-tracker/blob/main/custom_components/ffbb_tracker/quality_scale.yaml)

[![Tests](https://img.shields.io/github/actions/workflow/status/Adrien40/ha-ffbb-tracker/tests.yaml?branch=main&label=tests)](https://github.com/Adrien40/ha-ffbb-tracker/actions/workflows/tests.yaml)
[![Linting](https://img.shields.io/github/actions/workflow/status/Adrien40/ha-ffbb-tracker/ruff.yaml?branch=main&label=lint)](https://github.com/Adrien40/ha-ffbb-tracker/actions/workflows/ruff.yaml)
[![Typing](https://img.shields.io/github/actions/workflow/status/Adrien40/ha-ffbb-tracker/mypy.yaml?branch=main&label=mypy%20--strict)](https://github.com/Adrien40/ha-ffbb-tracker/actions/workflows/mypy.yaml)
[![HACS](https://img.shields.io/github/actions/workflow/status/Adrien40/ha-ffbb-tracker/hacs.yaml?branch=main&label=hacs)](https://github.com/Adrien40/ha-ffbb-tracker/actions/workflows/hacs.yaml)
[![Hassfest](https://img.shields.io/github/actions/workflow/status/Adrien40/ha-ffbb-tracker/hassfest.yaml?branch=main&label=hassfest)](https://github.com/Adrien40/ha-ffbb-tracker/actions/workflows/hassfest.yaml)
[![CodeQL](https://img.shields.io/github/actions/workflow/status/Adrien40/ha-ffbb-tracker/codeql.yaml?branch=main&label=codeql)](https://github.com/Adrien40/ha-ffbb-tracker/actions/workflows/codeql.yaml)

A **comprehensive Home Assistant integration** to track match results, schedules, and standings for basketball teams competing in FFBB (French Basketball Federation) championships, with no user account or private API key required. 🛡️

> ℹ️ **Good to know**: This integration queries the public Directus API used by the official `competitions.ffbb.com` web app, reusing the same public, read-only access token and browser User-Agent as the official site. No personal account or credentials are required. It fetches fixtures, results, and pool standings in a single optimized request.

> 🖥️ **Dashboard card included**: No second repository to install! The interactive **FFBB Tracker Card** (fixtures, live scores, standings, and match modals) is bundled inside this integration and registered automatically in Home Assistant's Lovelace resources. Just add a card from your dashboard picker and search for **FFBB Tracker**. *(In Lovelace YAML mode, add `/ffbb_tracker/ha-ffbb-tracker-card.js` as a `module` resource. If you previously installed the standalone `ha-ffbb-tracker-card` repository, you can safely uninstall it from HACS / Marketplace without losing your dashboards.)*

If you find this project useful, you can support its development 🙏

<a href="https://www.buymeacoffee.com/adrien40"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" width="160"></a>

---

## ⚡ Overview
- 🏀 Full tracking of your favorite teams (Departmental, Regional, National)
- 📅 Complete match schedule natively synchronized in Home Assistant
- ⏱️ Live next match details: date, opponent, home or away status
- 🏀 Ready-to-use "Game day" and "Match in progress" binary sensors for simple automations, no templating needed
- 📍 One-click directions: direct Google Maps and Waze gym links generated in entity attributes
- 🏆 Last played match: final score, opponent, and outcome (win, loss, draw)
- 📊 Pool standings and dynamic rank evolution tracking (+1, -2, 0) with persistence across restarts
- 📈 Recent form sensor summarizing the last 5 results (e.g. `W-W-L-W-D`) with current streak
- ⚡ "Match finished" and "Rank change" event entities to trigger automations the instant something happens, not on every polling cycle
- 🧩 Ready-to-import automation Blueprints for Telegram notifications, no templating required
- 🛠️ Three action services ready for automations and notification scripts (Telegram, pre-game alerts)
- 🔧 Automatic repair notification if a team can no longer be found (season rollover), with a guided fix that searches for the team again
- 🔄 Phase change detection: when the team has no match left, FFBB Tracker looks for it in its new pool and proposes it in one click (plus a "Phase change suspected" binary sensor and a Telegram Blueprint)
- 🔍 Fast setup: search by club name, official club code (e.g. NAQ0040141), or direct team URL copy-paste
- ⚙️ Simple 2-minute installation via the Marketplace or HACS

---

## 📸 Preview in Home Assistant

### 📊 Overview

<p align="center">
  <img src="docs/screenshots/en/card_preview.gif" width="500">
</p>

<p align="center">
  <em>📊 Overview with the bundled <strong>FFBB Tracker Card</strong> Lovelace card (installed automatically with the integration)</em>
</p>

### 🔍 Entities Overview
<p align="center">
  <img src="docs/screenshots/entities_overview.png" width="350" alt="Entities Overview">
</p>
<p align="center">
  <em>🔍 Entities automatically created for each tracked team</em>
</p>

### 📅 Official Calendar
<p align="center">
  <img src="docs/screenshots/calendar.png" width="450" alt="Official Calendar Event">
</p>
<p align="center">
  <em>📅 Match fixtures, venue address, and results directly in your calendar</em>
</p>

---

### 💡 Why this integration?
Designed for basketball players, parents, coaches, and supporters wishing to integrate team schedules and results into their smart home:

* **🛡️ Zero account needed:** No personal credentials or private tokens required; the integration utilizes the public token provided for official FFBB web apps.
* **🚗 Instant GPS navigation:** No more searching for gym addresses on game days; complete street addresses, postal codes, and direct GPS launch links are available in your dashboard and notification engines.
* **📈 Reliable rank tracking:** Position changes (+1, -2, 0) are saved to Home Assistant permanent storage and persist across system restarts without losing track of previous standings.
* **⚡ Lightweight and polite:** Polling is centralized per pool to minimize requests and prevent unnecessary load on FFBB servers.

---

### ✅ Compatibility and Requirements
* 🏷️ **Supported competitions**: All teams and championships available on `competitions.ffbb.com` (seniors, youth, departmental, regional, and national divisions).
* ⚙️ **Required Home Assistant version**: Version 2026.7.0 or higher.
* 🌐 **Internet connection**: Required to fetch data from FFBB servers.
* 🔍 **Search methods**:
  * By club or city name (e.g., *Basket Landes*, *Paris*).
  * By official club code (e.g., *NAQ0040141*).
  * By full team URL copied from `competitions.ffbb.com` or raw numeric engagement ID.

---

### ✨ Key Features
* 📅 **Native Home Assistant Calendar**: Browse the entire season in your calendar dashboard with tip-off times, round numbers, final scores, and gym details.
* 🚗 **Integrated GPS Navigation**: Ready-to-use Waze and Google Maps deep links in sensor attributes to start navigation in one tap.
* 📈 **Rank Evolution Sensor**: Detects rank shifts between updates, featuring an adaptive dynamic icon (arrow up, arrow down, or neutral dash).
* 📊 **Recent Form Sensor**: Compact string of the last 5 results (e.g. `W-W-L-W-D`), with win/loss/draw counts and the current streak in its attributes.
* ⚡ **Event Entities for Instant Automations**: `event.*_match_finished` fires exactly once per new result (win/loss/draw), and `event.*_rank_changed` fires exactly once when the pool position moves — both survive Home Assistant restarts without re-firing on old data, unlike triggering on a sensor's state.
* 🔄 **Seamless Reconfiguration**: Switch team or pool directly using the "Reconfigure" button without removing the entry or leaving orphaned devices behind. The team's existing entities and device are kept (same entity IDs, custom names, history and area), so your automations and dashboards keep working.
* 🛠️ **Dedicated Actions (Services)**:
  * `ffbb_tracker.refresh`: Triggers an immediate manual data update.
  * `ffbb_tracker.get_next_matches`: Returns upcoming fixtures as a structured dictionary for automations.
  * `ffbb_tracker.get_standings`: Returns full pool standings (points, wins, losses, played games).
* 🔄 **One-Click Manual Refresh**: An explicit `button` entity to trigger an on-demand update anytime without waiting for the next polling cycle.
* ⚙️ **Dynamic Polling & Live Match Options**: Adjust the regular polling interval (15 to 1440 minutes), enable fast polling on match days (2 to 15 minutes), set the post-match score-wait window (1 to 6 hours), and configure the delay before a phase-change / season-rollover alert (`phase_change_days`, 1 to 30 days).

---

### 🚀 Installation

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Adrien40&repository=ha-ffbb-tracker&category=integration)

#### Via the Marketplace (Home Assistant 2026.11 and later)
Since 2026.11, HACS is built into Home Assistant as the **Marketplace**. This repository isn't (yet) in its catalog, so add it from its link. Click this button to open the Marketplace, then continue at step 2:

[![Open your Home Assistant instance and show the custom repositories you added to the Marketplace.](https://my.home-assistant.io/badges/marketplace_repositories.svg)](https://my.home-assistant.io/redirect/marketplace_repositories/)

Or open it by hand (step 1):

1. Go to **Settings** > **Marketplace** (administrators only). The first time, read the notice and accept it.
2. Click **Add from link** in the top-right corner.
3. Enter `https://github.com/Adrien40/ha-ffbb-tracker` and click **Add**.
4. Search for **FFBB Tracker**, open it, click **Install**, then **Install** again to confirm.
5. The setup page opens by itself. If it doesn't, or if Home Assistant asks for a restart (**Settings** > **System** > **Repairs**), restart, then go to **Settings** > **Devices & services** > **Add integration** and search for **FFBB Tracker**.

Updates then show up under **Settings** > **Updates**. Restart Home Assistant after updating the integration.

<details>
<summary><h4>Via HACS (Home Assistant up to 2026.10)</h4></summary>

This repository isn't (yet) in the default HACS list, so you'll need to add it as a custom repository.

1. Open **HACS** in your Home Assistant web interface.
2. Click the 3 dots in the top-right corner and select **Custom repositories**.
3. In the **Repository** field, paste: `https://github.com/Adrien40/ha-ffbb-tracker`
4. In the **Type** dropdown, select **Integration**, then click **Add**.
5. Once added, click **Download** on the integration card that appears (select the latest release).
6. **Restart Home Assistant completely**.
7. Go to **Settings** > **Devices & services** > **Add integration**, and search for **FFBB Tracker**.

HACS can no longer be installed on 2026.11 and later. If you already use it, nothing to do: Home Assistant migrates it to the Marketplace when it starts after the update, and the integration stays installed and keeps receiving updates.

</details>

<details>
<summary><h4>Manual</h4></summary>

1. Download the latest release zip archive from the [Releases](https://github.com/Adrien40/ha-ffbb-tracker/releases) page.
2. Copy the `custom_components/ffbb_tracker` folder into your Home Assistant `custom_components` directory.
3. Restart Home Assistant.

</details>

---

### 📊 Available Sensors and Entities

Each configured team creates a dedicated device exposing 12 sensors, 3 binary sensors, 2 event entities, 1 button, and 1 calendar:

| Entity | Class / Unit | Description |
| :--- | :--- | :--- |
| 🔄 **Refresh** | Button | Manually triggers an immediate coordinator update. |
| 🗓️ **Schedule Calendar** | Calendar | Official calendar containing all scheduled and completed fixtures for the pool. |
| 🏀 **Game Day** | Binary sensor | On whenever the tracked team has a match scheduled for today (local date). |
| 🏟️ **Match in Progress** | Binary sensor | On from kickoff until the result is published (or the waiting window expires). |
| 😴 **Phase Change Suspected** | Binary sensor | On when the team has no match left and its last match is older than the configured delay (3 days by default, set in the options). A repair then offers to follow the team to its new pool. |
| ⚡ **Match Finished** | Event | Fires once when a new match result is published, with opponent, score, point difference, venue (home/away), round, and gym details in event data. |
| ⚡ **Rank Change** | Event | Fires once when the pool position actually moves, with the old and new position in event data (`event.<team>_rank_changed`). |
| 📊 **Rank** | Integer | Current position of the team in its pool (`sensor.<team>_rank`). *(Includes full standings table in attributes)* |
| 📈 **Rank Evolution** | Text | Position difference (`+1`, `-2`, `0`) with dynamic icon (`sensor.<team>_rank_evolution`). |
| 📉 **Recent Form** | Text | Last 5 results as a compact string (e.g. `W-W-L-W-D`). *(Includes win/loss/draw counts and current streak in attributes)* |
| 🛡️ **Team** | Text | Active display name of the team (custom name if set, otherwise the official FFBB name). *(Attributes: `official_name`, `custom_name`, `competition`, `engagement_id`)* |
| 📅 **Last Match: Date** | Timestamp | Date and time of the last played game. |
| 👥 **Last Match: Opponent** | Text | Name of the last opponent faced. |
| 🏆 **Last Match: Result** | Status | Outcome of the last match: **Win** (`win`), **Loss** (`loss`), or **Draw** (`draw`). |
| 🔢 **Last Match: Score** | Text | Formatted final score (e.g., `78 - 65`). |
| 🏆 **Pool** | Text | Official name of the pool and current championship phase. |
| 📅 **Next Match: Date** | Timestamp | Scheduled tip-off date and time of the upcoming match. |
| 👥 **Next Match: Opponent** | Text | Name of the upcoming opponent. *(Contains gym details, Maps and Waze URLs in attributes)* |
| 📍 **Next Match: Location** | Text | Full formatted address of the gym where the game will take place. |
| 🏟️ **Next Match: Venue** | Status | Indicates whether the game is played at **Home** (`home`) or **Away** (`away`). |

---

### 🗺️ GPS Navigation Attributes

The `next_match_location` and `next_match_opponent` entities expose attributes designed for travel planning:

* `gym_name`: venue or sports facility name
* `gym_address`: street address
* `gym_city`: municipality
* `formatted_address`: full address in one line (name, street, postal code, city); also on `last_match_date` and on each row of the `calendar` attribute of the pool sensor
* `navigation_url`: `geo:0,0?q=...` URI to open the phone's default maps app
* `google_maps_url`: direct Google Maps navigation URL
* `waze_url`: direct Waze navigation launch link

---

### 🖼️ Club Logos

`next_match_opponent`, `next_match_venue_type`, `next_match_location`, `last_match_date`, and `last_match_opponent` all expose:

* `team_logo_url`: your tracked team's logo, as shown on the FFBB website (the club's logo is used when the team has none)
* `opponent_logo_url`: the opposing team's logo (same rule)

Both are `None` when neither the team nor its club has a logo on file with the FFBB — always check for a value before using either in a template. The two `*_opponent` sensors also set `entity_picture` to the opponent's logo, so it shows up natively in the logbook, history, and most entity cards without any extra configuration.

---

### 🚀 Configuration

1. Go to **Settings** > **Devices & services**.
2. Click **Add integration** and search for **FFBB Tracker**.
3. Fill in the search form:
   * **Club search**: enter a few characters of the club or city name (e.g., `Bordeaux` or `Basket Landes`). Select your club, then pick the team from the retrieved list.
   * **Direct search**: paste the team page URL copied from `competitions.ffbb.com` (e.g., `https://competitions.ffbb.com/equipes/123456789`) or provide the raw numeric engagement ID.
4. *(Optional)* **Custom team name**: set a display name used everywhere (Team sensor, calendar, services, repairs, dashboards). Leave it blank to keep the official FFBB name. You can change it later in the integration **Options**; the device keeps the official name.
5. Pool and championship details are detected and configured automatically.

---

### 🛠️ Actions and Automations (Examples)

#### Actions (Services)

* `ffbb_tracker.refresh`: Forces an immediate refresh (optional `entry_id`; targets all loaded teams when omitted).
* `ffbb_tracker.get_next_matches`: Returns upcoming fixtures (`entry_id` optional, `limit` from `1` to `20`, default `3`). Response contains `teams` (each entry with `team_name`, `competition`, and `matches`).
* `ffbb_tracker.get_standings`: Returns the full pool standings table (`entry_id` optional). Response contains `standings` (each entry with `team_name`, `competition`, `poule`, and `standings`).

<details>
<summary>⚙️ Example: Calling <code>ffbb_tracker.get_next_matches</code> with <code>response_variable</code></summary>

```yaml
action: ffbb_tracker.get_next_matches
data:
  limit: 3
response_variable: next_matches
```

The response variable exposes `next_matches.teams` (each item containing `team_name`, `competition`, and `matches` with `date`, `team`, `opponent`, `is_home`, `gym`, `address`, `postal_code`, `city`, and `formatted_address`).

</details>

#### Example: Interactive match-eve notification and schedule alerts (Companion App)

<details>
<summary>📱 View full mobile app automation example</summary>

```yaml
alias: Basketball - Team Tracker (Companion)
description: >-
  Eve reminder, schedule alerts, and interactive refresh via the mobile app
triggers:
  - trigger: time
    at: "19:00:00"
    id: eve_reminder
  - trigger: state
    entity_id:
      - sensor.my_team_next_match_date
      - sensor.my_team_next_match_location
      - sensor.my_team_next_match_opponent
    to: null
    id: schedule_alert
  - trigger: event
    event_type: mobile_app_notification_action
    event_data:
      action: refresh_match
    id: callback_refresh
conditions: []
actions:
  - if:
      - condition: trigger
        id: callback_refresh
    then:
      - action: button.press
        target:
          entity_id: button.my_team_refresh
      - delay: "00:00:02"
  - if:
      - condition: trigger
        id: schedule_alert
    then:
      - delay: "00:00:02"
  - condition: template
    value_template: |-
      {% if trigger is not defined or trigger.id is not defined %}
        true
      {% elif trigger.id == 'callback_refresh' %}
        true
      {% elif trigger.id == 'eve_reminder' %}
        {% set match_utc = as_datetime(states('sensor.my_team_next_match_date'), default=none) %}
        {% set match_dt = as_local(match_utc) if match_utc is not none else none %}
        {{ match_dt is not none and match_dt.date() == (now().date() + timedelta(days=1)) }}
      {% elif trigger.id == 'schedule_alert' %}
        {{ trigger.from_state is not none and
           trigger.to_state is not none and
           trigger.from_state.state != 'unavailable' and
           trigger.to_state.state not in ['unknown', 'unavailable', ''] and
           trigger.from_state.state != trigger.to_state.state }}
      {% else %}
        false
      {% endif %}
  - action: notify.mobile_app_smartphone
    data:
      title: 🏀 My Team
      message: >-
        {%- set dt_utc =
        as_datetime(states('sensor.my_team_next_match_date'), default=none) -%}

        {%- set dt = as_local(dt_utc) if dt_utc is not none else none -%}

        {%- set days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday',
        'Saturday', 'Sunday'] -%}

        {%- set months = ['January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December'] -%}

        {%- set location = states('sensor.my_team_next_match_location') -%}

        {%- set is_home = state_attr('sensor.my_team_next_match_location',
        'is_home') -%}

        {%- if trigger is defined and trigger.id is defined and trigger.id ==
        'schedule_alert' -%}
          {%- set old_number = trigger.from_state.attributes.get('match_number') if trigger.from_state is not none else none -%}
          {%- set new_number = trigger.to_state.attributes.get('match_number') if trigger.to_state is not none else none -%}
          {%- if trigger.from_state is not none and trigger.from_state.state not in ['unknown', 'unavailable', ''] and not (old_number is not none and new_number is not none and old_number != new_number) -%}
            {%- set status = '⚠️ Match updated' -%}
          {%- else -%}
            {%- set status = '📢 New match scheduled' -%}
          {%- endif -%}
        {%- else -%}
          {%- if dt is not none -%}
            {%- set delta = (dt.date() - now().date()).days -%}
            {%- set status = '🔥 Match today!' if delta == 0 else ('🔥 Match tomorrow!' if delta == 1 else ('⏳ Match in ' ~ delta ~ ' days!' if delta > 1 else '🏀 Next match')) -%}
          {%- else -%}
            {%- set status = '🏀 Next match' -%}
          {%- endif -%}
        {%- endif -%}

        {{ status }}

        👥 Opponent: {{ states('sensor.my_team_next_match_opponent')
        | title if has_value('sensor.my_team_next_match_opponent') else 'Not specified' }}

        📅 Date: {% if dt is not none %}{{ days[dt.weekday()] }}, {{ months[dt.month - 1] }}
        {{ dt.day }}{% else %}Unknown date{% endif %}

        ⏰ Tip-off: {% if dt is not none %}{{ dt.strftime('%H:%M') }}{%
        else %}Unknown{% endif %}

        🏟️ Court: {% if is_home is none %}Not specified{% elif is_home %}🏠 Home{% else %}🚗 Away{% endif
        %}

        📍 Location: {{ location | title if
        has_value('sensor.my_team_next_match_location') else 'Not specified'
        }}
      data:
        tag: basketball_match_notif
        group: basketball_match
        notification_icon: mdi:basketball
        channel: Basketball
        importance: high
        persistent: true
        sticky: true
        clickAction: noAction
        actions: >-
          {% set gmaps = state_attr('sensor.my_team_next_match_location',
          'google_maps_url') | default('', true) %} {% set waze_clean =
          state_attr('sensor.my_team_next_match_location', 'waze_url') |
          default('', true) | replace('+', '%20') %} {% set buttons =
          [{'action': 'refresh_match', 'title': '🔄
          Refresh'}] %} {% if gmaps.startswith('http') %}
            {% set buttons = buttons + [{'action': 'URI', 'title': '🗺️ Maps', 'uri': gmaps}] %}
          {% endif %} {% if waze_clean.startswith('http') %}
            {% set buttons = buttons + [{'action': 'URI', 'title': '🚗 Waze', 'uri': waze_clean}] %}
          {% endif %} {{ buttons }}
mode: restart
max_exceeded: silent
```

</details>

#### Ready-made Blueprints (no templating needed)

Prefer clicking over writing YAML? 4 automation Blueprints ship in [`blueprints/automation/ffbb_tracker`](blueprints/automation/ffbb_tracker): match-result and rank-change alerts are built on the `event` entities (firing once per change and never replaying on restart), the match notification pack uses the `sensor` entities, and the phase-change alert uses the `binary_sensor`.

| Blueprint | What it does | Import |
| :--- | :--- | :---: |
| **Full Telegram notification pack** | Matchday-eve reminder plus interactive buttons (Refresh, Maps, Waze) for one team. | [![Open your Home Assistant instance and show the Blueprint import dialog with a specific Blueprint pre-filled.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FAdrien40%2Fha-ffbb-tracker%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fffbb_tracker%2Fmatch_notifications_telegram.yaml) |
| **Match result notification** | Telegram message with opponent, score, and venue as soon as a new result comes in. | [![Open your Home Assistant instance and show the Blueprint import dialog with a specific Blueprint pre-filled.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FAdrien40%2Fha-ffbb-tracker%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fffbb_tracker%2Fmatch_result_notification_telegram.yaml) |
| **Rank change notification** | Telegram message with the old and new pool position as soon as it moves. | [![Open your Home Assistant instance and show the Blueprint import dialog with a specific Blueprint pre-filled.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FAdrien40%2Fha-ffbb-tracker%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fffbb_tracker%2Frank_changed_notification_telegram.yaml) |
| **Phase change notification** | Telegram message when the team has no match left, telling you to follow it to its new pool from the Home Assistant [Repairs](https://my.home-assistant.io/redirect/repairs/) page. | [![Open your Home Assistant instance and show the Blueprint import dialog with a specific Blueprint pre-filled.](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FAdrien40%2Fha-ffbb-tracker%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fffbb_tracker%2Fphase_change_notification_telegram.yaml) |

---

### ⚠️ Known Limitations

* **Engagement ID changes between seasons**: The FFBB re-assigns a new internal engagement ID to each team every season. If a tracked team's entities stop updating and stay unavailable for several days while the season is clearly still active, the most likely cause is that the team's engagement ID has changed. When this persists for 3 days, the integration now raises a repair notification automatically (**Settings** > **System** > **Repairs**) with a guided fix that searches for the team again right there. You can also do the same at any time with **Settings** > **Devices & services** > **FFBB Tracker** > **Reconfigure**, to pick it up under its new ID — the team's existing entities and device are kept, with their entity IDs, custom names, history and area (only the team they follow changes, and the device is renamed after it), so your automations and dashboard cards keep working. The rank evolution sensor starts over, since positions in another pool can't be compared.
* **No official API**: This integration relies on the public Directus endpoints used by the official web app rather than a documented, stable API. Breaking changes on the FFBB's side (schema changes, stricter bot filtering) can affect the integration without notice; see the [Troubleshooting](#-troubleshooting) section and open an [issue](https://github.com/Adrien40/ha-ffbb-tracker/issues) if something stops working.
* **How the integration identifies itself**: to read the same public data as the FFBB's web app, the integration uses that web app's public, read-only access key (a default is bundled; the current one is fetched from the FFBB's public configuration when the API rejects it) and sends the User-Agent, Origin and Referer headers of a regular browser, because the API's bot filtering would otherwise reject its requests. It never uses your credentials and creates no account. Requests are spaced out by at least half a second, and polling happens every 60 minutes by default (15 at the shortest, and every 2 minutes at the shortest, only around a live match). This is an independent project and is not endorsed by the FFBB: if the FFBB asks for it to stop, or offers an official API, this will be changed.

---

### 🗑️ Uninstalling

1. Go to **Settings** > **Devices & services**, open the **FFBB Tracker** integration, and remove each configured team (three-dot menu > **Delete**). This also removes the associated device and all its entities from the entity registry.
2. If installed via the Marketplace: open **Settings** > **Marketplace**, open **FFBB Tracker**, click the 3 dots and select **Uninstall** (remove the configured teams first, as in step 1: an integration that is still set up cannot be uninstalled). If installed via HACS (before 2026.11): open **HACS** > **FFBB Tracker**, and select **Remove**.
3. If installed manually: delete the `custom_components/ffbb_tracker` folder from your Home Assistant configuration directory.
4. Restart Home Assistant.

No credentials, tokens, or external accounts are created by this integration, so there is nothing to revoke elsewhere.

---

### 🐛 Troubleshooting

<details>
<summary>⚠️ Frequently Asked Questions</summary>

* **No teams found when searching for a club**: Some sports associations have not yet registered their rosters for the next phase, or the pool schedule has not been officially released by the committee or league.
* **The GPS link directs to the town center instead of the gym**: In smaller facilities, the municipality may not have provided a precise street address to the federation. In this case, the link combines the gym name and town name to optimize routing.
* **A score is late or missing**: results appear once the club has entered them on the FFBB site. If the score is on competitions.ffbb.com but still not in Home Assistant after a few hours, press **Refresh**, then download the diagnostics (device menu ⋮ › *Download diagnostics*) and attach the file to an [issue](https://github.com/Adrien40/ha-ffbb-tracker/issues): its `api` section shows when the FFBB API was last queried and what it answered. The integration also re-checks on its own, with a differently formulated request, when a match of your team still has no result 1 hour after it started (every 10 minutes for the first 6 hours, then hourly).
* **The "Match finished" event shows the previous match, or did not fire, after a restart**: Home Assistant restores the last event of an event entity (type, opponent, score, round...) when it starts, so the entity keeps showing the last match it fired for. An event with no attributes at all (no `round`, no opponent) only means it has never fired yet (new installation) or that the team was just changed. A result published **while Home Assistant was off** is already known at the first refresh after the restart, so no event fires for it and the entity stays one match behind. The permanent `last_match_result`, `last_match_score` and `last_match_date` sensors always hold the real latest result: use them if an automation must not miss a result after a restart.
* **The rank evolution sensor shows 0 after a restart**: This is expected during initial setup; as soon as the next standings update occurs, the actual shift (+1, -1, etc.) will be computed and preserved.

</details>

---

### 🌐 Supported Languages

The integration is fully available in **French** <img src="https://hatscripts.github.io/circle-flags/flags/fr.svg" width="16" valign="middle"> and **English** <img src="https://hatscripts.github.io/circle-flags/flags/gb.svg" width="16" valign="middle"> (configuration flow, entities, and calendar).

If you would like to see the integration translated into another language or contribute to a translation, feel free to open an [issue](https://github.com/Adrien40/ha-ffbb-tracker/issues) or contact me directly on GitHub.

---

### 🤝 Contributions and Support
For bug reports or feature requests, please open an [Issue](https://github.com/Adrien40/ha-ffbb-tracker/issues) on this repository.

### ⚖️ License and Disclaimer
This project is licensed under the **GPLv3**. It is an independent, open-source project and is not officially affiliated with the French Basketball Federation (FFBB). Use of this software is at your own discretion.

---

**Developed with ❤️ by @Adrien40**

<a href="https://www.buymeacoffee.com/adrien40"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" width="180"></a>

<!-- Keywords: Home Assistant custom integration, FFBB, Basketball, basket, scores, standings, calendar, sports tracker, local automation -->
