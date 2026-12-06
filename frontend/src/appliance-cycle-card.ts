import { LitElement, css, html, nothing } from "lit";
import { property, state } from "lit/decorators.js";
import { card as englishTexts } from "../../custom_components/appliance_cycle/translations/en.json";

interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
}
interface Hass {
  states: Record<string, HassEntity>;
  entities?: Record<string, { platform?: string }>;
  locale?: { language: string; time_format?: string };
  language: string;
  localize?: Localize;
  formatEntityState?: (stateObject: HassEntity) => string;
  loadBackendTranslation?: (category: string, integration?: string) => Promise<Localize>;
}

type Localize = (key: string, values?: Record<string, unknown>) => string;

type ActionConfig = { action: string; [key: string]: unknown };

interface CardConfig {
  type: string;
  entity: string;
  name?: string;
  icon?: string;
  color?: string;
  show_bar?: boolean;
  show_value?: boolean;
  show_start_time?: boolean;
  show_last_run?: boolean;
  vertical?: boolean;
  compact?: boolean;
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

type Gesture = "tap" | "hold" | "double_tap";

const DOMAIN = "appliance_cycle";
const HOLD_MS = 500;
const DOUBLE_TAP_MS = 250;

// -- translations ---------------------------------------------------------------------

function flatten(tree: object, prefix = ""): Record<string, string> {
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === "string") flat[prefix + key] = value;
    else Object.assign(flat, flatten(value, `${prefix}${key}.`));
  }
  return flat;
}

const FALLBACK_TEXTS = flatten(englishTexts);
let latestHass: Hass | undefined;
let loadedLocalize: Localize | undefined;

function loadTranslations(hass: Hass): Promise<void> {
  if (loading?.language === hass.language) return loading.promise;
  const promise = (hass.loadBackendTranslation?.("card", DOMAIN) ?? Promise.resolve(undefined))
    .then((localize) => {
      loadedLocalize = localize;
    })
    .catch(() => {
      loadedLocalize = undefined;
    });
  loading = { language: hass.language, promise };
  return promise;
}

export function translate(key: string, values: Record<string, unknown> = {}): string {
  const fullKey = `component.${DOMAIN}.card.${key}`;
  const text = loadedLocalize?.(fullKey, values) || latestHass?.localize?.(fullKey, values);
  if (text) return text;
  return (FALLBACK_TEXTS[key] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
}

const STANDARD_LABELS: Record<string, [key: string, english: string]> = {
  name: ["ui.panel.lovelace.editor.card.generic.name", "Name"],
  icon: ["ui.panel.lovelace.editor.card.generic.icon", "Icon"],
  color: ["ui.panel.lovelace.editor.card.generic.color", "Color"],
  content: ["ui.panel.lovelace.editor.card.generic.content", "Content"],
  layout: ["ui.panel.lovelace.editor.edit_card.tab_layout", "Layout"],
  vertical: ["ui.panel.lovelace.editor.card.tile.content_layout_options.vertical", "Vertical"],
  interactions: ["ui.panel.lovelace.editor.card.generic.interactions", "Interactions"],
  tap_action: ["ui.panel.lovelace.editor.card.generic.tap_action", "Tap behavior"],
  hold_action: ["ui.panel.lovelace.editor.card.generic.hold_action", "Hold behavior"],
  double_tap_action: ["ui.panel.lovelace.editor.card.generic.double_tap_action", "Double tap behavior"],
};

function editorLabel(name: string): string {
  const standard = STANDARD_LABELS[name];
  if (!standard) return translate(`editor.${name}`);
  return latestHass?.localize?.(standard[0]) || standard[1];
}

const THEME_COLORS = new Set([
  "primary", "accent", "red", "pink", "purple", "deep-purple", "indigo", "blue", "light-blue", "cyan",
  "teal", "green", "light-green", "lime", "yellow", "amber", "orange", "deep-orange", "brown",
  "light-grey", "grey", "dark-grey", "blue-grey", "black", "white", "disabled",
]);

export function cssColor(color: string | undefined): string | undefined {
  if (!color || color === "state" || color === "none") return undefined;
  return THEME_COLORS.has(color) ? `var(--${color}-color)` : color;
}

/** 42 min · 1 h 05 min */
export function formatDuration(seconds: number): string {
  const totalMinutes = Math.max(0, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return translate("duration_minutes", { minutes });
  return translate("duration_hours", { hours, minutes: String(minutes).padStart(2, "0") });
}

/** 1:02:07 · 12:07 */
export function formatClock(seconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secondsText = String(totalSeconds % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${secondsText}` : `${minutes}:${secondsText}`;
}

class ApplianceCycleCard extends LitElement {
  @property({ attribute: false }) hass?: Hass;
  @state() private _config?: CardConfig;
  @state() private _now = Date.now();
  private _clockTimer?: number;
  private _holdTimer?: number;
  private _doubleTapTimer?: number;
  private _held = false;

  static async getConfigForm() {
    const hass = latestHass ?? (document.querySelector("home-assistant") as { hass?: Hass } | null)?.hass;
    if (hass) await loadTranslations(hass);
    return {
      schema: [
        {
          name: "entity",
          required: true,
          selector: { entity: { filter: { integration: DOMAIN, domain: "binary_sensor" } } },
        },
        {
          type: "grid",
          name: "",
          schema: [
            { name: "name", selector: { text: {} } },
            { name: "icon", selector: { icon: {} } },
          ],
        },
        { name: "color", selector: { ui_color: { default_color: "state", include_state: true } } },
        {
          name: "content",
          type: "expandable",
          flatten: true,
          icon: "mdi:text-short",
          schema: [
            {
              type: "grid",
              name: "",
              schema: [
                { name: "show_bar", default: true, selector: { boolean: {} } },
                { name: "show_value", default: true, selector: { boolean: {} } },
                { name: "show_start_time", default: true, selector: { boolean: {} } },
                { name: "show_last_run", default: true, selector: { boolean: {} } },
              ],
            },
          ],
        },
        {
          name: "layout",
          type: "expandable",
          flatten: true,
          icon: "mdi:view-grid-outline",
          schema: [
            {
              type: "grid",
              name: "",
              schema: [
                { name: "vertical", default: false, selector: { boolean: {} } },
                { name: "compact", default: false, selector: { boolean: {} } },
              ],
            },
          ],
        },
        {
          name: "interactions",
          type: "expandable",
          flatten: true,
          icon: "mdi:gesture-tap",
          schema: [
            { name: "tap_action", selector: { ui_action: { default_action: "more-info" } } },
            { name: "hold_action", selector: { ui_action: { default_action: "none" } } },
            { name: "double_tap_action", selector: { ui_action: { default_action: "none" } } },
          ],
        },
      ],
      computeLabel: (schema: { name: string }) => editorLabel(schema.name),
    };
  }

  static getStubConfig(hass: Hass) {
    const entity = Object.keys(hass.states).find(
      (id) => id.startsWith("binary_sensor.") && hass.entities?.[id]?.platform === DOMAIN,
    );
    return { entity: entity ?? "" };
  }

  setConfig(config: CardConfig) {
    if (!config.entity) throw new Error(translate("choose_entity"));
    this._config = config;
  }

  getCardSize() {
    return this._config?.vertical ? 2 : 1;
  }

  getGridOptions() {
    return this._config?.vertical
      ? { columns: 6, rows: 2, min_columns: 3, min_rows: 2 }
      : { columns: 12, rows: 1, min_columns: 6, min_rows: 1 };
  }

  protected willUpdate() {
    if (!this.hass) return;
    latestHass = this.hass;
    if (loading?.language !== this.hass.language) {
      loadTranslations(this.hass).then(() => this.requestUpdate());
    }
  }

  connectedCallback() {
    super.connectedCallback();
    this._clockTimer = window.setInterval(() => {
      if (this._stateObject?.state === "on") this._now = Date.now();
    }, 1000);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.clearInterval(this._clockTimer);
    window.clearTimeout(this._holdTimer);
    window.clearTimeout(this._doubleTapTimer);
  }

  private get _stateObject(): HassEntity | undefined {
    return this._config && this.hass?.states[this._config.entity];
  }

  private _time(iso: string): string {
    const language = this.hass?.locale?.language ?? this.hass?.language ?? "en";
    const timeFormat = this.hass?.locale?.time_format;
    const hour12 = timeFormat === "12" ? true : timeFormat === "24" ? false : undefined;
    return new Date(iso).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit", hour12 });
  }

  // -- actions (HA runs them: more-info, toggle, navigate, perform-action, ...) --------

  private _hasAction(key: "tap_action" | "hold_action" | "double_tap_action"): boolean {
    const action = this._config?.[key];
    if (key === "tap_action") return action?.action !== "none"; // default: more-info
    return action !== undefined && action.action !== "none";
  }

  private _fireAction(gesture: Gesture) {
    const config = this._config!;
    this.dispatchEvent(
      new CustomEvent("hass-action", {
        detail: {
          config: {
            entity: config.entity,
            tap_action: config.tap_action ?? { action: "more-info" },
            hold_action: config.hold_action,
            double_tap_action: config.double_tap_action,
          },
          action: gesture,
        },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _onPointerDown() {
    this._held = false;
    if (!this._hasAction("hold_action")) return;
    this._holdTimer = window.setTimeout(() => {
      this._held = true;
      this._fireAction("hold");
    }, HOLD_MS);
  }

  private _onPointerEnd() {
    window.clearTimeout(this._holdTimer);
  }

  private _onClick() {
    if (this._held) {
      this._held = false;
      return;
    
    if (!this._hasAction("double_tap_action")) {
      if (this._hasAction("tap_action")) this._fireAction("tap");
      return;
    }
    if (this._doubleTapTimer !== undefined) {
      window.clearTimeout(this._doubleTapTimer);
      this._doubleTapTimer = undefined;
      this._fireAction("double_tap");
    } else {
      this._doubleTapTimer = window.setTimeout(() => {
        this._doubleTapTimer = undefined;
        if (this._hasAction("tap_action")) this._fireAction("tap");
      }, DOUBLE_TAP_MS);
    }
  }

  private _onKeyDown(event: KeyboardEvent) {
    if ((event.key === "Enter" || event.key === " ") && this._hasAction("tap_action")) {
      event.preventDefault();
      this._fireAction("tap");
    }
  }

  private _onContextMenu(event: Event) {
    if (this._hasAction("hold_action")) event.preventDefault(); // long press on touch screens
  }

  // -- rendering ---------------------------------------------------------------------

  render() {
    const config = this._config;
    if (!config || !this.hass) return nothing;
    const stateObject = this._stateObject;
    if (!stateObject) {
      return html`<ha-card><div class="warning">${translate("entity_not_found", { entity: config.entity })}</div></ha-card>`;
    }

    const attributes = stateObject.attributes;
    const name =
      config.name ||
      (attributes.friendly_name as string | undefined)?.replace(/\s*Running$/i, "") ||
      stateObject.entity_id;
    const running = stateObject.state === "on" && Boolean(attributes.started_at);
    const averageSeconds = (attributes.average_minutes ?? 0) * 60;
    const icon = config.icon || (running ? "mdi:timer-sand" : "mdi:timer-sand-complete");
    const showValue = config.show_value !== false;
    const vertical = config.vertical === true;

    let secondary: unknown;
    let value: string;
    let label: string;
    let over = false;
    let percent = 0;

    if (running) {
      const elapsed = (this._now - Date.parse(attributes.started_at)) / 1000;
      const remaining = averageSeconds - elapsed;
      over = remaining < 0;
      percent = averageSeconds > 0 ? Math.min(100, (elapsed / averageSeconds) * 100) : 100;
      secondary = html`<span class="clock">${translate("running_for", { time: formatClock(elapsed) })}</span>${config.show_start_time !== false
        ? ` · ${translate("since", { time: this._time(attributes.started_at) })}`
        : nothing}`;
      if (over) {
        value = `+${formatDuration(-remaining)}`;
        label = translate("longer_than_usual");
      } else {
        value = formatDuration(remaining);
        label =
          config.show_start_time !== false
            ? translate("left_ready", { time: this._time(attributes.estimated_end) })
            : translate("left");
      }
    } else {
      const lastRun =
        config.show_last_run !== false && attributes.last_run_minutes != null
          ? formatDuration(attributes.last_run_minutes * 60)
          : null;
      const status = this.hass.formatEntityState?.(stateObject) ?? stateObject.state;
      const lastRunText = !lastRun
        ? ""
        : attributes.last_run_ended_at
          ? translate("last_run_ended", { duration: lastRun, time: this._time(attributes.last_run_ended_at) })
          : translate("last_run", { duration: lastRun });
      secondary = lastRunText ? `${status} · ${lastRunText}` : status;
      value = formatDuration(averageSeconds);
      label = translate("usual_run");
    }

    const configColor = cssColor(config.color);
    const interactive = this._hasAction("tap_action") || this._hasAction("hold_action") || this._hasAction("double_tap_action");
    const classes = [running ? "running" : "", over ? "over" : "", vertical ? "vertical" : "", interactive ? "interactive" : ""]
      .filter(Boolean)
      .join(" ");

    // Vertical: icon, name, and one line under it (the value if shown, otherwise the status).
    const secondLine = config.compact
      ? nothing
      : vertical
        ? showValue
          ? html`<div class="secondary"><span class="inline-value">${value}</span> ${label}</div>`
          : html`<div class="secondary">${secondary}</div>`
        : html`<div class="secondary">${secondary}</div>`;

    return html`
      <ha-card
        class=${classes}
        style=${configColor ? `--config-color: ${configColor}` : ""}
        role=${interactive ? "button" : nothing}
        tabindex=${interactive ? "0" : nothing}
        @click=${this._onClick}
        @pointerdown=${this._onPointerDown}
        @pointerup=${this._onPointerEnd}
        @pointerleave=${this._onPointerEnd}
        @pointercancel=${this._onPointerEnd}
        @contextmenu=${this._onContextMenu}
        @keydown=${this._onKeyDown}
      >
        <div class="row">
          <div class="icon"><ha-icon .icon=${icon}></ha-icon></div>
          <div class="info">
            <div class="name">${name}</div>
            ${secondLine}
          </div>
          ${showValue && !vertical
            ? html`<div class="big">
                <div class="value">${value}</div>
                ${config.compact ? nothing : html`<div class="label">${label}</div>`}
              </div>`
            : nothing}
        </div>
        ${running && config.show_bar !== false
          ? html`<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(percent)}>
              <div class="fill" style="width:${percent}%"></div>
            </div>`
          : nothing}
      </ha-card>
    `;
  }

  static styles = css`
    ha-card {
      position: relative;
      padding: var(--appliance-cycle-padding, 10px);
      height: 100%;
      min-height: 56px;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      justify-content: center;
      --accent: var(
        --config-color,
        var(--appliance-cycle-accent,
        var(--state-binary_sensor-running-on-color, var(--primary-color)))
      );
      --idle: var(--appliance-cycle-idle-color, var(--state-inactive-color, var(--secondary-text-color)));
    }
    ha-card.over {
      --accent: var(--appliance-cycle-over-color, var(--warning-color, #ffa600));
    }
    .row {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .icon {
      flex: none;
      width: var(--appliance-cycle-icon-size, 36px);
      height: var(--appliance-cycle-icon-size, 36px);
      --mdc-icon-size: 24px;
      border-radius: var(--appliance-cycle-icon-radius, 50%);
      display: grid;
      place-items: center;
      /* Like HA's tile card: no bubble behind an icon that is not clickable. */
      color: var(--idle);
      background: var(--appliance-cycle-icon-background, transparent);
    }
    .running .icon {
      color: var(--accent);
    }
    .info {
      flex: 1;
      min-width: 0;
    }
    .name {
      font-weight: 500;
      font-size: 14px;
      line-height: 20px;
      letter-spacing: 0.1px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .secondary {
      color: var(--primary-text-color);
      font-size: 12px;
      line-height: 16px;
      letter-spacing: 0.4px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .clock {
      font-variant-numeric: tabular-nums;
    }
    .big {
      flex: none;
      text-align: right;
    }
    .value {
      font-size: var(--appliance-cycle-value-size, 16px);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      line-height: 20px;
    }
    .running .value {
      color: var(--accent);
    }
    .label {
      color: var(--secondary-text-color);
      font-size: 11px;
      line-height: 14px;
    }
    .bar {
      position: absolute;
      left: var(--appliance-cycle-padding, 10px);
      right: var(--appliance-cycle-padding, 10px);
      bottom: 4px;
      height: var(--appliance-cycle-bar-height, 3px);
      border-radius: var(--appliance-cycle-bar-radius, 2px);
      background: color-mix(in srgb, var(--accent) 15%, transparent);
      overflow: hidden;
    }
    .fill {
      height: 100%;
      border-radius: var(--appliance-cycle-bar-radius, 2px);
      background: var(--accent);
      transition: width 1s linear;
    }
    ha-card.interactive {
      cursor: pointer;
    }
    ha-card:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: -2px;
    }
    .vertical .row {
      flex-direction: column;
      text-align: center;
      gap: 6px;
    }
    .vertical .info {
      width: 100%;
    }
    .inline-value {
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      color: var(--primary-text-color);
    }
    .running .inline-value {
      color: var(--accent);
    }
    .warning {
      color: var(--error-color);
    }
    @media (prefers-reduced-motion: reduce) {
      .fill { transition: none; }
    }
  `;
}

if (!customElements.get("appliance-cycle-card")) {
  customElements.define("appliance-cycle-card", ApplianceCycleCard);
  (window as any).customCards = (window as any).customCards || [];
  (window as any).customCards.push({
    type: "appliance-cycle-card",
    get name() {
      return translate("card_name");
    },
    get description() {
      return translate("card_description");
    },
    preview: true,
  });
}
