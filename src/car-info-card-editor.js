import { LitElement, html, css, nothing } from "lit";
import {
  DEFAULT_COLORS,
  resolveColors,
  DEFAULT_CHARGING_STATES,
  DEFAULT_POWER_LEVELS,
  fireEvent,
} from "./const.js";
import { localize, LANGUAGES, TRANSLATIONS } from "./localize.js";
import { SILHOUETTE_NAMES, DEFAULT_SILHOUETTE } from "./silhouettes.js";
import {
  standardValues,
  suggestEntity,
  scanStandardValues,
  detectDrive,
  mainEntities,
  MAIN_KEYS,
} from "./suggest.js";
import { assignSides, defaultSide } from "./layout.js";

const DRIVES = ["electric", "combustion", "hybrid"];

const COLOR_NAMES = ["0–20 %", "20–40 %", "40–60 %", "60–80 %", "80–100 %"];

// Charging states used by at least one common vehicle integration. More values
// come from the options attribute of the selected entity or can be typed in.
const KNOWN_CHARGING_STATES = [
  "charging",
  "connect_cable",
  "ready_for_charging",
  "conserving",
  "discharging",
  "charging_interrupted",
];

const GENERAL_SCHEMA = [
  { name: "name", selector: { text: {} } },
  { name: "show_name", selector: { boolean: {} } },
  { name: "show_plate", selector: { boolean: {} } },
  { name: "silhouette", selector: { select: { mode: "dropdown", options: [] } } },
  { name: "image", selector: { text: {} } },
  { name: "language", selector: { select: { mode: "dropdown", options: [] } } },
];

// ⚠️ NOT VERIFIED in HA 2026.11: device selector with an entity filter
const DEVICE_SCHEMA = [
  { name: "device", selector: { device: { entity: [{ domain: "sensor" }] } } },
];

const DRIVE_SCHEMA = [
  { name: "drive", selector: { select: { mode: "dropdown", options: [] } } },
  {
    name: "fuel_capacity",
    selector: { number: { min: 0, max: 500, step: 1, mode: "box", unit_of_measurement: "L" } },
  },
];

const ENTITY_SCHEMA = [
  { name: "battery", selector: { entity: { filter: { domain: "sensor" } } } },
  { name: "fuel", selector: { entity: { filter: { domain: "sensor" } } } },
  { name: "charging_power", selector: { entity: { filter: { domain: "sensor" } } } },
  { name: "charging_state", selector: { entity: { filter: { domain: ["sensor", "binary_sensor"] } } } },
  { name: "plate", selector: { entity: {} } },
  { name: "lock", selector: { entity: { filter: { domain: ["lock", "binary_sensor", "sensor"] } } } },
  { name: "last_update", selector: { entity: { filter: { domain: "sensor" } } } },
];

const powerField = (name) => ({
  name,
  selector: {
    number: { min: 0, max: 1000, step: 0.1, mode: "box", unit_of_measurement: "kW" },
  },
});

const VALUE_SCHEMA = [
  { name: "entity", required: true, selector: { entity: {} } },
  { name: "name", selector: { text: {} } },
  { name: "icon", selector: { icon: {} } },
];

const PATH_UP = "M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z";
const PATH_DOWN = "M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z";
const PATH_SWAP = "M21,9L17,5V8H10V10H17V13M7,11L3,15L7,19V16H14V14H7V11Z";
const PATH_DELETE =
  "M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z";

const sameArray = (a, b) =>
  Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);

const isEmpty = (v) => v === undefined || v === null || v === "";

// Loads ha-form and friends in case the editor opens before any built-in card editor.
// ⚠️ NOT VERIFIED in HA 2026.11: availability of window.loadCardHelpers.
async function loadHaComponents() {
  if (customElements.get("ha-form") && customElements.get("ha-entity-picker")) return;
  if (!window.loadCardHelpers) return;
  try {
    const helpers = await window.loadCardHelpers();
    const card = await helpers.createCardElement({ type: "entities", entities: [] });
    if (card && card.constructor.getConfigElement) {
      await card.constructor.getConfigElement();
    }
  } catch (e) {
    // The editor is limited then; YAML mode still works.
  }
}

class CarInfoCardEditor extends LitElement {
  static get properties() {
    return {
      hass: { attribute: false },
      _config: { state: true },
    };
  }

  connectedCallback() {
    super.connectedCallback();
    loadHaComponents().then(() => this.requestUpdate());
  }

  setConfig(config) {
    this._config = {
      ...config,
      entities: { ...(config.entities || {}) },
      values: (config.values || []).map((v) =>
        typeof v === "string" ? { entity: v } : { ...v }
      ),
    };
  }

  // ---------- Writing the config ----------

  _commit(config) {
    const out = { ...config };
    // Do not write empty or default values to the config
    for (const key of ["name", "image", "device"]) if (isEmpty(out[key])) delete out[key];
    if (isEmpty(out.drive) || out.drive === "auto") delete out.drive;
    if (isEmpty(out.fuel_capacity) || !(Number(out.fuel_capacity) > 0)) delete out.fuel_capacity;
    else out.fuel_capacity = Number(out.fuel_capacity);
    if (isEmpty(out.silhouette) || out.silhouette === DEFAULT_SILHOUETTE) delete out.silhouette;
    if (isEmpty(out.language) || out.language === "auto") delete out.language;
    if (out.show_name === true) delete out.show_name;
    if (out.show_plate === true) delete out.show_plate;
    const entities = {};
    for (const [k, v] of Object.entries(out.entities || {})) if (!isEmpty(v)) entities[k] = v;
    out.entities = entities;
    if (!out.charging_states || !out.charging_states.length ||
        sameArray(out.charging_states, DEFAULT_CHARGING_STATES)) {
      delete out.charging_states;
    }
    if (!out.power_levels || sameArray(out.power_levels, DEFAULT_POWER_LEVELS)) {
      delete out.power_levels;
    }
    if (!out.colors || sameArray(resolveColors(out.colors).map((c) => c.toLowerCase()), DEFAULT_COLORS)) {
      delete out.colors;
    }
    out.values = (out.values || []).map((v) => {
      const item = { entity: v.entity || "" };
      if (!isEmpty(v.type)) item.type = v.type;
      if (!isEmpty(v.name)) item.name = v.name;
      if (!isEmpty(v.icon)) item.icon = v.icon;
      if (v.position === "left" || v.position === "right") item.position = v.position;
      return item;
    });
    if (!out.values.length) delete out.values;

    this._config = { ...config };
    fireEvent(this, "config-changed", { config: out });
  }

  _generalChanged(ev) {
    ev.stopPropagation();
    const v = ev.detail.value;
    this._commit({ ...this._config, name: v.name,
      show_name: v.show_name,
      show_plate: v.show_plate,
      silhouette: v.silhouette,
      image: v.image,
      language: v.language,
    });
  }

  // Selecting a device fills the main entity fields and the standard values with
  // matching entities of it. Fields that already hold an entity of this device
  // stay as they are; empty fields and entities of other devices are replaced.
  _deviceChanged(ev) {
    ev.stopPropagation();
    const device = ev.detail.value.device;
    const entities = { ...this._config.entities };
    let values = this._config.values;
    const ids = this._entitiesOfDevice(device);
    if (ids) {
      const replace = (current) => isEmpty(current) || !ids.includes(current);
      const found = mainEntities(this.hass, ids);
      for (const key of MAIN_KEYS) {
        if (replace(entities[key])) {
          if (found[key]) entities[key] = found[key];
          // a field of another device that this device has no match for is cleared
          else if (!isEmpty(entities[key])) delete entities[key];
        }
      }
      values = values.map((v) => {
        if (!v.type || !replace(v.entity)) return v;
        const found = suggestEntity(this.hass, v.type, ids);
        return found ? { ...v, entity: found } : v;
      });
      // Scan the device: activate every standard value it offers
      const present = values.map((v) => v.type).filter(Boolean);
      const drive = DRIVES.includes(this._config.drive) ? this._config.drive : detectDrive(this.hass, ids);
      values = [...values, ...scanStandardValues(this.hass, ids, present, drive)];
    }
    this._commit({ ...this._config, device, entities, values });
  }

  // Ticking a standard value adds it with a suggested entity; unticking removes it
  _toggleStandard(type, on) {
    const values = this._config.values.filter((v) => v.type !== type);
    if (on) {
      const used = values.map((v) => v.entity);
      const entity = suggestEntity(this.hass, type, this._deviceEntities(), used) || "";
      values.push({ type, entity });
    }
    this._commit({ ...this._config, values });
  }

  // Other sensors of the selected device that are not shown yet
  _otherSensors() {
    const ids = this._deviceEntities();
    if (!ids) return [];
    const used = [...Object.values(this._config.entities), ...this._config.values.map((v) => v.entity)];
    return ids
      .filter((id) => /^(sensor|binary_sensor)\./.test(id) && this.hass.states[id] && !used.includes(id))
      .map((id) => ({ id, name: this._shortName(id) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  // Values added from the list of other sensors (no type), to tick them off again
  _isOtherValue(id) {
    return this._config.values.some((v) => v.entity === id && !v.type);
  }

  _toggleOther(id, on) {
    const values = on
      ? [...this._config.values, { entity: id }]
      : this._config.values.filter((v) => !(v.entity === id && !v.type));
    this._commit({ ...this._config, values });
  }

  // Entity name without the device name in front
  _shortName(id) {
    const s = this.hass.states[id];
    const full = (s && s.attributes.friendly_name) || id;
    const entry = this.hass.entities && this.hass.entities[id];
    const device = entry && this.hass.devices && this.hass.devices[entry.device_id];
    const prefix = device && (device.name_by_user || device.name);
    return prefix && full.startsWith(prefix + " ") ? full.slice(prefix.length + 1) : full;
  }

  _driveChanged(ev) {
    ev.stopPropagation();
    const v = ev.detail.value;
    this._commit({ ...this._config, drive: v.drive, fuel_capacity: v.fuel_capacity });
  }

  // Same rule as the card: the option drive, otherwise by the entities
  _drive() {
    const cfg = this._config;
    if (DRIVES.includes(cfg.drive)) return cfg.drive;
    const { battery, fuel } = cfg.entities;
    if (battery && fuel) return "hybrid";
    return fuel ? "combustion" : "electric";
  }

  _driveSchema() {
    const options = ["auto", ...DRIVES].map((d) => ({ value: d, label: this._t(`drive.${d}`) }));
    return DRIVE_SCHEMA.filter((s) => s.name !== "fuel_capacity" || this._drive() !== "electric").map((s) =>
      s.name === "drive" ? { ...s, selector: { select: { mode: "dropdown", options } } } : s
    );
  }

  _entitiesChanged(ev) {
    ev.stopPropagation();
    this._commit({ ...this._config, entities: { ...ev.detail.value } });
  }

  _chargingChanged(ev) {
    ev.stopPropagation();
    const v = ev.detail.value;
    const levels = [v.power_1, v.power_2, v.power_3].map((n, i) =>
      Number.isFinite(Number(n)) && !isEmpty(n) ? Number(n) : DEFAULT_POWER_LEVELS[i]
    );
    this._commit({
      ...this._config,
      charging_states: v.charging_states || [],
      power_levels: levels,
    });
  }

  _valueChanged(index, ev) {
    ev.stopPropagation();
    const values = [...this._config.values];
    values[index] = { ...ev.detail.value };
    this._commit({ ...this._config, values });
  }

  _moveValue(index, delta) {
    const values = [...this._config.values];
    const target = index + delta;
    if (target < 0 || target >= values.length) return;
    [values[index], values[target]] = [values[target], values[index]];
    this._commit({ ...this._config, values });
  }

  // Moves a value to the other side; the usual side of a standard value is not stored
  _switchSide(index, current) {
    const values = [...this._config.values];
    const target = current === "left" ? "right" : "left";
    const { position, ...rest } = values[index];
    values[index] = defaultSide(rest) === target ? rest : { ...rest, position: target };
    this._commit({ ...this._config, values });
  }

  _removeValue(index) {
    const values = this._config.values.filter((_, i) => i !== index);
    this._commit({ ...this._config, values });
  }

  _addValue(ev) {
    ev.stopPropagation();
    const entity = ev.detail.value && ev.detail.value.entity;
    if (!entity) return;
    this._commit({ ...this._config, values: [...this._config.values, { entity }] });
    // Clear the picker again
    ev.target.data = {};
  }

  _colorChanged(index, ev) {
    const colors = [...resolveColors(this._config.colors)];
    colors[index] = ev.target.value;
    this._commit({ ...this._config, colors });
  }

  _resetColors() {
    const { colors, ...rest } = this._config;
    this._commit(rest);
  }

  // ---------- Rendering ----------

  _t(key, vars) {
    return localize(this.hass, key, vars, this._config && this._config.language);
  }

  _label = (schema) => {
    if (schema.name === "name" && schema._value) return this._t("label.value_name");
    return this._t(`label.${schema.name}`) || schema.name;
  };

  _helper = (schema) => this._t(`helper.${schema.name}`);

  // Entities of the selected device; undefined means "no filter"
  _deviceEntities() {
    return this._entitiesOfDevice(this._config.device);
  }

  _entitiesOfDevice(device) {
    if (!device || !this.hass || !this.hass.entities) return undefined;
    const ids = Object.values(this.hass.entities)
      .filter((e) => e.device_id === device)
      .map((e) => e.entity_id);
    return ids.length ? ids : undefined;
  }

  // Restricts the entity pickers of a schema to the selected device.
  // Entities that are already configured stay selectable.
  _filterSchema(schema, current = []) {
    const ids = this._deviceEntities();
    if (!ids) return schema;
    const include = [...new Set([...ids, ...current.filter(Boolean)])];
    return schema.map((s) =>
      s.selector && s.selector.entity
        ? { ...s, selector: { entity: { ...s.selector.entity, include_entities: include } } }
        : s
    );
  }

  _generalSchema() {
    const options = SILHOUETTE_NAMES.map((n) => ({ value: n, label: this._t(`silhouette.${n}`) || n }));
    const languages = [
      { value: "auto", label: this._t("language.auto") },
      ...LANGUAGES.map((l) => ({ value: l, label: TRANSLATIONS[l]["language.name"] })),
    ];
    return GENERAL_SCHEMA.map((s) =>
      s.name === "silhouette"
        ? { ...s, selector: { select: { mode: "dropdown", options } } }
        : s.name === "language"
        ? { ...s, selector: { select: { mode: "dropdown", options: languages } } }
        : s
    );
  }

  _chargingSchema() {
    const stateObj =
      this.hass && this._config.entities.charging_state
        ? this.hass.states[this._config.entities.charging_state]
        : undefined;
    const fromEntity =
      stateObj && Array.isArray(stateObj.attributes.options) ? stateObj.attributes.options : [];
    const current = this._config.charging_states || DEFAULT_CHARGING_STATES;
    const options = [...new Set([...fromEntity, ...KNOWN_CHARGING_STATES, ...current])];
    return [
      {
        name: "charging_states",
        selector: {
          select: {
            multiple: true,
            custom_value: true,
            mode: "list",
            options: options.map((o) => ({ value: o, label: o })),
          },
        },
      },
      {
        type: "grid",
        name: "",
        schema: [powerField("power_1"), powerField("power_2"), powerField("power_3")],
      },
    ];
  }

  _form(schema, data, handler) {
    return html`<ha-form
      .hass=${this.hass}
      .data=${data}
      .schema=${schema}
      .computeLabel=${this._label}
      .computeHelper=${this._helper}
      @value-changed=${handler}
    ></ha-form>`;
  }

  render() {
    if (!this._config || !this.hass) return nothing;
    const cfg = this._config;
    const levels = cfg.power_levels || DEFAULT_POWER_LEVELS;
    const colors = resolveColors(cfg.colors);
    const valueSchema = VALUE_SCHEMA.map((s) => (s.name === "name" ? { ...s, _value: true } : s));
    const drive = this._drive();
    const hidden =
      drive === "combustion" ? ["battery", "charging_power", "charging_state"] : drive === "electric" && !cfg.drive ? [] : [];
    const entitySchema = this._filterSchema(
      ENTITY_SCHEMA.filter((e) => !hidden.includes(e.name)),
      Object.values(cfg.entities)
    );
    const sides = assignSides(cfg.values);

    return html`
      <div class="section">
        <h3>${this._t("editor.general")}</h3>
        ${this._form(
          this._generalSchema(),
          {
            name: cfg.name || "",
            show_name: cfg.show_name !== false,
            show_plate: cfg.show_plate !== false,
            silhouette: cfg.silhouette || DEFAULT_SILHOUETTE,
            image: cfg.image || "",
            language: cfg.language || "auto",
          },
          this._generalChanged
        )}
      </div>

      <div class="section">
        <h3>${this._t("editor.entities")}</h3>
        ${this._form(DEVICE_SCHEMA, { device: cfg.device || "" }, this._deviceChanged)}
        ${this._form(
          this._driveSchema(),
          { drive: cfg.drive || "auto", fuel_capacity: cfg.fuel_capacity },
          this._driveChanged
        )}
        ${this._form(entitySchema, cfg.entities, this._entitiesChanged)}
      </div>

      ${this._drive() === "combustion" ? nothing : html`<div class="section">
        <h3>${this._t("editor.charging")}</h3>
        <p class="note">${this._t("editor.charging_note")}</p>
        ${this._form(
          this._chargingSchema(),
          {
            charging_states: cfg.charging_states || DEFAULT_CHARGING_STATES,
            power_1: levels[0],
            power_2: levels[1],
            power_3: levels[2],
          },
          this._chargingChanged
        )}
      </div>`}

      <div class="section">
        <h3>${this._t("editor.values")}</h3>
        <div class="quick">
          ${standardValues(this._drive()).map(
            (type) => html`
              <label>
                <input
                  type="checkbox"
                  data-type=${type}
                  .checked=${cfg.values.some((v) => v.type === type)}
                  @change=${(ev) => this._toggleStandard(type, ev.target.checked)}
                />
                ${this._t(`value.${type}`)}
              </label>
            `
          )}
        </div>
        <p class="note">${this._t("editor.quick_note")}</p>
        <p class="note">${this._t("editor.values_note")}</p>
        ${cfg.values.map(
          (v, i) => html`
            <div class="value-row">
              <div class="value-head">
                <span class="badge">${this._t(sides[i] === "left" ? "editor.left" : "editor.right")} · ${i + 1}</span>
                <span class="spacer"></span>
                ${this._iconButton(PATH_UP, this._t("editor.move_up"), i === 0, () => this._moveValue(i, -1))}
                ${this._iconButton(PATH_DOWN, this._t("editor.move_down"), i === cfg.values.length - 1, () =>
                  this._moveValue(i, 1)
                )}
                ${this._iconButton(PATH_SWAP, this._t("editor.switch_side"), false, () =>
                  this._switchSide(i, sides[i])
                )}
                ${this._iconButton(PATH_DELETE, this._t("editor.remove"), false, () => this._removeValue(i))}
              </div>
              ${this._form(this._filterSchema(valueSchema, [v.entity]), v, (ev) =>
                this._valueChanged(i, ev)
              )}
            </div>
          `
        )}
        ${this._renderOtherSensors(cfg)}
        <div class="add">
          ${this._form(
            this._filterSchema([{ name: "entity", selector: { entity: {} } }]),
            {},
            this._addValue
          )}
          <span class="note">${this._t("editor.add_note")}</span>
        </div>
      </div>

      <div class="section">
        <h3>${this._t("editor.colors")}</h3>
        <div class="colors">
          ${colors.map(
            (c, i) => html`
              <label class="color">
                <input
                  type="color"
                  .value=${/^#[0-9a-f]{6}$/i.test(c) ? c : "#000000"}
                  @change=${(ev) => this._colorChanged(i, ev)}
                />
                <span>${COLOR_NAMES[i] || this._t("editor.full_color")}</span>
              </label>
            `
          )}
        </div>
        <button class="text-button" @click=${this._resetColors} ?disabled=${!cfg.colors}>
          ${this._t("editor.reset_colors")}
        </button>
      </div>
    `;
  }

  // Checkboxes for the device's other sensors: those already shown as own
  // values stay in the list (ticked), the rest can be added with one tick
  _renderOtherSensors(cfg) {
    const shown = cfg.values
      .filter((v) => !v.type && v.entity && this.hass.states[v.entity])
      .map((v) => ({ id: v.entity, name: this._shortName(v.entity) }));
    const ids = this._deviceEntities() || [];
    const list = [...shown.filter((o) => ids.includes(o.id)), ...this._otherSensors()];
    if (!list.length) return nothing;
    return html`
      <h4>${this._t("editor.other_sensors")}</h4>
      <div class="quick other">
        ${list.map(
          (o) => html`
            <label title=${o.id}>
              <input
                type="checkbox"
                data-entity=${o.id}
                .checked=${this._isOtherValue(o.id)}
                @change=${(ev) => this._toggleOther(o.id, ev.target.checked)}
              />
              ${o.name}
            </label>
          `
        )}
      </div>
    `;
  }

  _iconButton(path, label, disabled, handler) {
    return html`<button
      class="icon-button"
      title=${label}
      aria-label=${label}
      ?disabled=${disabled}
      @click=${handler}
    >
      <svg viewBox="0 0 24 24"><path d=${path}></path></svg>
    </button>`;
  }

  static get styles() {
    return css`
      :host {
        display: block;
      }
      .section {
        margin-bottom: 24px;
      }
      h3 {
        font-size: 1rem;
        font-weight: 500;
        margin: 0 0 8px;
      }
      .note {
        color: var(--secondary-text-color);
        font-size: 0.85rem;
        margin: 0 0 8px;
      }
      .value-row {
        border: 1px solid var(--divider-color, #e0e0e0);
        border-radius: 8px;
        padding: 4px 12px 12px;
        margin-bottom: 8px;
      }
      .value-head {
        display: flex;
        align-items: center;
        gap: 2px;
      }
      .spacer {
        flex: 1;
      }
      .badge {
        font-size: 0.75rem;
        color: var(--secondary-text-color);
      }
      .icon-button {
        background: none;
        border: none;
        border-radius: 50%;
        width: 36px;
        height: 36px;
        padding: 6px;
        cursor: pointer;
        color: var(--secondary-text-color);
      }
      .icon-button:hover:not([disabled]) {
        background: var(--secondary-background-color, rgba(127, 127, 127, 0.15));
      }
      .icon-button[disabled] {
        opacity: 0.3;
        cursor: default;
      }
      .icon-button svg {
        width: 24px;
        height: 24px;
        fill: currentColor;
      }
      .add {
        margin-top: 8px;
      }
      .quick {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
        gap: 6px 12px;
        margin-bottom: 8px;
      }
      h4 {
        font-size: 0.9rem;
        font-weight: 500;
        margin: 16px 0 6px;
      }
      .quick label {
        display: flex;
        align-items: center;
        gap: 6px;
        cursor: pointer;
      }
      .quick input {
        width: 18px;
        height: 18px;
        accent-color: var(--primary-color, #03a9f4);
      }
      .colors {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        margin-bottom: 8px;
      }
      .color {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        font-size: 0.75rem;
        color: var(--secondary-text-color);
      }
      .color input {
        width: 48px;
        height: 32px;
        padding: 0;
        border: 1px solid var(--divider-color, #e0e0e0);
        border-radius: 6px;
        background: none;
        cursor: pointer;
      }
      .text-button {
        background: none;
        border: none;
        color: var(--primary-color, #03a9f4);
        font: inherit;
        font-weight: 500;
        padding: 6px 0;
        cursor: pointer;
      }
      .text-button[disabled] {
        color: var(--disabled-text-color, #bdbdbd);
        cursor: default;
      }
    `;
  }
}

if (!customElements.get("car-info-card-editor")) {
  customElements.define("car-info-card-editor", CarInfoCardEditor);
}
