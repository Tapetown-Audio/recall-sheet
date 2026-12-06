/**
 * Open .recall.json schema constants, unit-value formatters, and analog dial geometry.
 */

export const RECALL_SCHEMA_URI = "https://recall.tapetownstudio.com/schema/recall-sheet/v1";
export const RECALL_SCHEMA_VERSION = "1.0.0";

export const CONTROL_TYPES = Object.freeze(["knob", "switch", "toggle"]);
export const RACK_FORMATS = Object.freeze(["19-inch", "500-series", "desktop", "tape-deck"]);
export const KNOB_SIZES = Object.freeze(["sm", "md", "lg"]);
export const DISPLAY_MODES = Object.freeze(["value", "clock", "both"]);
export const TOGGLE_STYLES = Object.freeze(["pushbutton", "toggle", "lever"]);

/** Standard 270-degree studio potentiometer sweep: -135 deg (7:30) to +135 deg (4:30). */
export const DEFAULT_START_ANGLE = -135;
export const DEFAULT_END_ANGLE = 135;

/**
 * Clamp a numeric value to [min, max].
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Snap a numeric knob value to the control's step resolution and range.
 * @param {number} value
 * @param {object} control
 * @returns {number}
 */
export function snapKnobValue(value, control) {
  const min = Number(control.min ?? 0);
  const max = Number(control.max ?? 10);
  const step = Number(control.step ?? 0.5);
  const clamped = clamp(Number(value), min, max);
  if (!Number.isFinite(step) || step <= 0) {
    return Number(clamped.toFixed(4));
  }
  const steps = Math.round((clamped - min) / step);
  const snapped = clamp(min + steps * step, min, max);
  // Eliminate floating-point noise based on step precision
  const decimals = Math.max(0, (String(step).split(".")[1] || "").length);
  return Number(snapped.toFixed(decimals));
}

/**
 * Convert a potentiometer angle in degrees (0 deg = 12:00, +30 deg = 1:00, -150 deg = 7:00, +150 deg = 5:00)
 * into a human clock-face string rounded to the nearest 5 minutes (e.g. "10:30", "12:00", "2:15").
 * @param {number} angleDeg
 * @returns {string}
 */
export function angleToClockFace(angleDeg) {
  const totalMinutesRaw = 720 + (angleDeg / 30) * 60;
  const rounded = Math.round(totalMinutesRaw / 5) * 5;
  const mod12 = ((rounded % 720) + 720) % 720;
  const hour = Math.floor(mod12 / 60) || 12;
  const minute = mod12 % 60;
  return `${hour}:${String(minute).padStart(2, "0")}`;
}

/**
 * Compute pointer angle in degrees (0 deg = 12 o'clock) for any knob or stepped switch control.
 * @param {object} control
 * @param {number|string} value
 * @returns {number}
 */
export function controlValueToAngle(control, value) {
  const start = Number.isFinite(control.startAngle) ? control.startAngle : DEFAULT_START_ANGLE;
  const end = Number.isFinite(control.endAngle) ? control.endAngle : DEFAULT_END_ANGLE;

  if (control.type === "knob") {
    const min = Number(control.min ?? 0);
    const max = Number(control.max ?? 10);
    const span = max - min;
    if (span === 0) return 0;
    const ratio = clamp((Number(value) - min) / span, 0, 1);
    return start + ratio * (end - start);
  }

  if (control.type === "switch") {
    const options = Array.isArray(control.options) ? control.options : [];
    if (options.length <= 1) return 0;
    const idx = options.findIndex((opt) => getOptionValue(opt) === String(value));
    const safeIdx = idx >= 0 ? idx : 0;
    const ratio = safeIdx / (options.length - 1);
    return start + ratio * (end - start);
  }

  return 0;
}

/**
 * Extract canonical value string from a switch option (string or { value, label }).
 * @param {string|{value:string,label?:string}} opt
 * @returns {string}
 */
export function getOptionValue(opt) {
  if (opt && typeof opt === "object") return String(opt.value);
  return String(opt);
}

/**
 * Extract display label from a switch option.
 * @param {string|{value:string,label?:string}} opt
 * @returns {string}
 */
export function getOptionLabel(opt) {
  if (opt && typeof opt === "object") return String(opt.label ?? opt.value);
  return String(opt);
}

/**
 * Format a numeric value cleanly with optional sign and unit.
 * @param {number} num
 * @param {object} control
 * @returns {string}
 */
export function formatNumericValue(num, control) {
  const step = Number(control.step ?? 0.5);
  const decimals = Math.max(0, Math.min(2, (String(step).split(".")[1] || "").length));
  const fixed = Number(num).toFixed(decimals);
  const clean = decimals > 0 ? fixed.replace(/\.00$/, ".0") : fixed;
  const prefix = control.bipolar && Number(num) > 0 ? "+" : "";
  const unit = control.unit ? ` ${control.unit}` : "";
  return `${prefix}${clean}${unit}`.trim();
}

/**
 * Format any control value for reports, diffs, and faceplate readouts.
 * @param {object} control
 * @param {number|string} value
 * @param {{ compact?: boolean }} [options]
 * @returns {string}
 */
export function formatControlValue(control, value, options = {}) {
  if (control.type === "knob") {
    const num = snapKnobValue(Number(value ?? control.default ?? 0), control);
    const angle = controlValueToAngle(control, num);
    const clock = angleToClockFace(angle);
    const mode = control.displayMode || "value";
    const numStr = formatNumericValue(num, control);

    if (mode === "clock") {
      return clock;
    }
    if (mode === "both" && !options.compact) {
      return `${numStr} (${clock})`;
    }
    return numStr;
  }

  if (control.type === "switch") {
    const opts = Array.isArray(control.options) ? control.options : [];
    const match = opts.find((opt) => getOptionValue(opt) === String(value));
    const label = match ? getOptionLabel(match) : String(value ?? control.default ?? "");
    return control.unit && !label.includes(control.unit) && label !== "OFF"
      ? `${label} ${control.unit}`
      : label;
  }

  if (control.type === "toggle") {
    return String(value ?? control.default ?? "OUT");
  }

  return String(value ?? "");
}

/**
 * Create a map of default control values for a hardware definition.
 * @param {object} hardwareDef
 * @returns {Record<string, number|string>}
 */
export function createDefaultValues(hardwareDef) {
  const values = {};
  for (const ctrl of hardwareDef.controls || []) {
    if (ctrl.type === "knob") {
      values[ctrl.id] = snapKnobValue(Number(ctrl.default ?? ctrl.min ?? 0), ctrl);
    } else if (ctrl.type === "switch") {
      const first = ctrl.options?.[0];
      values[ctrl.id] = ctrl.default !== undefined ? String(ctrl.default) : getOptionValue(first ?? "");
    } else if (ctrl.type === "toggle") {
      values[ctrl.id] = ctrl.default !== undefined ? String(ctrl.default) : String(ctrl.states?.[0] ?? "OUT");
    }
  }
  return values;
}

/**
 * Create a new rack unit instance from a hardware definition.
 * @param {object} hardwareDef
 * @param {object} [overrides]
 * @returns {object}
 */
export function createRackUnitInstance(hardwareDef, overrides = {}) {
  const defaults = createDefaultValues(hardwareDef);
  const mergedValues = { ...defaults, ...(overrides.values || {}) };
  const instance = {
    instanceId: overrides.instanceId || `${hardwareDef.id}-${Math.random().toString(36).slice(2, 7)}`,
    hardwareId: hardwareDef.id,
    instanceLabel: overrides.instanceLabel ?? hardwareDef.shortName ?? hardwareDef.name,
    slot: overrides.slot ?? "",
    bypassed: Boolean(overrides.bypassed ?? false),
    grMeter: overrides.grMeter ?? "",
    notes: overrides.notes ?? "",
    values: mergedValues,
  };
  if (overrides.customHardware) {
    instance.customHardware = overrides.customHardware;
  }
  return instance;
}

/**
 * Create a blank .recall.json session document.
 * @param {object} [sessionOverrides]
 * @param {Array<object>} [rack]
 * @returns {object}
 */
export function createRecallSheet(sessionOverrides = {}, rack = []) {
  const today = new Date().toISOString().slice(0, 10);
  return {
    $schema: RECALL_SCHEMA_URI,
    schemaVersion: RECALL_SCHEMA_VERSION,
    session: {
      project: sessionOverrides.project ?? "",
      song: sessionOverrides.song ?? "",
      artist: sessionOverrides.artist ?? "",
      engineer: sessionOverrides.engineer ?? "",
      studio: sessionOverrides.studio ?? "",
      revision: sessionOverrides.revision ?? "Mix Rev 1",
      date: sessionOverrides.date ?? today,
      sampleRate: sessionOverrides.sampleRate ?? "48 kHz / 24-bit",
      bpm: sessionOverrides.bpm ?? "",
      signalChainNotes: sessionOverrides.signalChainNotes ?? "",
    },
    rack: Array.isArray(rack) ? rack : [],
  };
}
