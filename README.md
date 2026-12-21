# Appliance Cycle Tracker

How long has the washing machine been running, and how long until it's done?
Appliance Cycle Tracker watches the power (W) or current (A) sensor of a smart plug, detects when an
appliance starts and stops, and estimates the time left from an average run length that you set
and that learns from every real run.

It comes with a dashboard card:

```
 ⏳  Washer                                   18 min
     Running for 1:12:05 · since 13:02     left · ready 14:32
 ██████████████████████████████░░░░░░░░
```

## Install

**HACS:** add `https://github.com/svenbw/appliance-cycle-tracker` as a custom repository (category *Integration*), install it, and restart HA.
**Manual:** copy `custom_components/appliance_cycle` into your `config/custom_components/` and restart.

Then go to **Settings → Devices & services → Add integration → Appliance Cycle Tracker**, once per appliance:

| Setting | Meaning |
|---|---|
| Power or current sensor | The plug/meter the appliance is on. |
| Start threshold | Running once use goes above this (in the sensor's unit: e.g. `10` W or `0.05` A). Standby must stay below it. |
| Average run length | Your first guess. Change it later with the *Average run length* entity. |
| *Detection and learning* (collapsed) | |
| Stop threshold | Running ends at or below this. Empty = start threshold. Lower it for hysteresis. |
| Start delay (30 s) | Use must stay above the threshold this long; spikes are ignored. The run counts from the first moment. |
| Stop delay (180 s) | Use must stay low this long before the run ends. Keep it longer than the longest pause between phases of a washer/dishwasher. The run ends at the first low moment. |
| Dead zone after start (0 min) | For this long after the start, drops are ignored (washer filling with water, dishwasher heating up). |
| Low periods before stopping (1) | How many times use must stay low for the stop delay, with use going up in between, before the run ends. For long pauses such as a dishwasher's drying phase. |
| Same run if it restarts within (0 = off) | A start this soon after a stop carries on as the same run: the start time is kept, the stop is not recorded and the average is not touched by it. The stop is still reported when it happens (event, notification), and again at the real end. Counted from the first low moment, so it only matters when longer than the stop delay. |
| Watchdog: give up after (0 = off) | A run this long is ended without being recorded, and `appliance_cycle_watchdog` fires. Catches standby use that stays above the threshold. A new run only starts after use first drops below the stop threshold. |
| Ignore runs shorter than (5 min) | Shorter runs are not recorded and don't touch the average. |
| Learning (30%) | How far each finished run moves the average towards its real length. 0% = keep your value, 100% = use the last run. |

## The card

The card loads automatically (no resource to add). **Edit dashboard → Add card → Appliance Cycle Tracker**, or:

```yaml
type: custom:appliance-cycle-card
entity: binary_sensor.washer_running
name: Washer      # optional
icon: mdi:washing-machine   # optional
```

- **Running:** time running (live clock), start time, time left, expected ready time, progress bar.
  If it takes longer than the average, it shows `+6 min longer than usual` in the warning color.
- **Off:** the usual run length and the last run (length, end time).
- Tap opens the details of the Running sensor (change it under *Interactions*).

All options (everything except `entity` is optional and can be set in the card editor):

| Option | Default | What |
|---|---|---|
| `entity` | | the appliance's Running sensor |
| `name` | sensor name | |
| `icon` | hourglass | |
| `color` | running color of the theme | running color: a theme color (`blue`, `teal`, `amber`, ...) or any CSS color |
| `show_bar` | `true` | progress bar while running |
| `show_value` | `true` | time left / usual run on the right |
| `show_start_time` | `true` | "since 10:15" and "ready 12:45" |
| `show_last_run` | `true` | last run length and end time when off |
| `vertical` | `false` | icon above the text, 2 rows high (like a vertical tile) |
| `compact` | `false` | hide the second line |
| `tap_action` | `more-info` | standard [actions](https://www.home-assistant.io/dashboards/actions/) |
| `hold_action` | `none` | |
| `double_tap_action` | `none` | |

```yaml
type: custom:appliance-cycle-card
entity: binary_sensor.dryer_running
name: Dryer
icon: mdi:tumble-dryer
color: teal
show_start_time: false
vertical: true
hold_action:
  action: navigate
  navigation_path: /dashboard-laundry
```

### Styling

The card follows your theme. To change its look, set any of these variables in a theme or with
[card-mod](https://github.com/thomasloven/lovelace-card-mod). Every one falls back to the theme
(or the default shown).

| Variable | What | Default |
|---|---|---|
| `--appliance-cycle-accent` | running color (icon, time left, bar); the card's `color` option wins over it | `--state-binary_sensor-running-on-color`, else `--primary-color` |
| `--appliance-cycle-over-color` | color when the run takes longer than usual | `--warning-color` |
| `--appliance-cycle-idle-color` | icon color when off | `--state-inactive-color` |
| `--appliance-cycle-padding` | space inside the card (and around the bar) | `10px` |
| `--appliance-cycle-icon-size` | icon area size | `36px` |
| `--appliance-cycle-icon-background` | circle behind the icon (none, like the tile card) | `transparent` |
| `--appliance-cycle-icon-radius` | icon corners (`50%` = round) | `50%` |
| `--appliance-cycle-value-size` | font size of the big "time left" value | `16px` |
| `--appliance-cycle-bar-height` | progress bar height | `3px` |
| `--appliance-cycle-bar-radius` | progress bar corners | `2px` |

In a theme (applies to every appliance card):

```yaml
my-theme:
  appliance-cycle-accent: "#00b894"
  appliance-cycle-bar-height: 10px
  appliance-cycle-bar-radius: 5px
```

For one card, with card-mod:

```yaml
type: custom:appliance-cycle-card
entity: binary_sensor.washer_running
card_mod:
  style: |
    ha-card {
      --appliance-cycle-accent: var(--blue-color);
      --appliance-cycle-icon-radius: 12px;
    }
```

## Entities (per appliance)

| Entity | |
|---|---|
| `binary_sensor.<name>_running` | on while running. Attributes: `started_at`, `estimated_end`, `average_minutes`, `last_run_minutes`, `last_run_ended_at`, `runs_recorded` |
| `number.<name>_average_run_length` | the average in minutes: set it yourself any time; every finished run nudges it |
| `sensor.<name>_started` / `_estimated_end` | timestamps |
| `sensor.<name>_running_for` / `_time_remaining` | minutes, refreshed every 30 s while running |
| `sensor.<name>_progress` | % of the average, capped at 100 |
| `sensor.<name>_last_run_length` | minutes |

A run that is going on when HA restarts keeps its start time.

The appliance is listed under **Connected devices** on the page of the device that measures its
power, e.g. the smart plug.

### Notify when done

The easy way: open **Notify when done** when adding the appliance (or later under
*Configure*) and pick one or more phones with the Home Assistant app (listed by device
name) or other notify services. The message is a template with `name`, `duration_minutes`,
`average_minutes`, `started_at` and `ended_at`; the title is the appliance's name. By
default you are also told when the watchdog gives up on a run.

For more control, use the events in an automation. Every finished run fires `appliance_cycle_run_finished` (`name`, `started_at`, `ended_at`,
`duration_minutes`, `average_minutes`):

```yaml
automation:
  - alias: Appliance done
    triggers:
      - trigger: event
        event_type: appliance_cycle_run_finished
    actions:
      - action: notify.mobile_app_phone
        data:
          message: "{{ trigger.event.data.name }} is done ({{ trigger.event.data.duration_minutes | round }} min)"
```

`appliance_cycle_watchdog` has the same fields and fires when the watchdog ends a run.

Or "almost done": trigger on `sensor.washer_time_remaining` below 5.

## Translations

Every text, the dashboard card's included, lives in
`custom_components/appliance_cycle/translations/<language>.json` (`strings.json` is the English source, keep
`en.json` identical). To add a language, copy `en.json` to e.g. `nl.json` and translate the values:

- `config`, `options`, `entity`: setup dialogs and entity names, shown in each user's language.
- `notification`: the default notification and watchdog messages (Jinja templates), in the
  system language set under Settings → System → General.
- `card`: the dashboard card and its editor (`{time}`-style placeholders), in each user's language.
  Standard editor labels (Name, Icon, Color, Tap behavior, ...) and the state text come from HA itself.
  The English texts are built into the card as a fallback, so run `npm run build` after changing `en.json`.

Missing keys fall back to English.

## Development

```
custom_components/appliance_cycle/
  detector.py      pure start/stop detection and learning (stdlib only, unit tested)
  timer.py         HA glue: state listener, timers, storage (.storage/appliance_cycle.<entry_id>)
  config_flow.py   setup and options flow
  binary_sensor.py / sensor.py / number.py
  www/             BUILT card bundle (committed, do not edit)
  brand/           integration icon (rendered from brand-src/icon.svg)
  icons.json       entity icons
frontend/          Lit + Vite source of the card
brand-src/         icon source: inkscape icon.svg -w 256 -h 256 -o ../custom_components/appliance_cycle/brand/icon.png (and -w 512 for icon@2x.png)
tests/             detector unit tests + HA integration tests
dev/               docker compose HA on :8124 with a fake washer (drag "Washer watts")
```

```
python3 -m venv .venv && .venv/bin/pip install -r requirements_test.txt
.venv/bin/python -m pytest
cd frontend && npm install && npm run build
```
