import {
  CONTROL_TYPES,
  DISPLAY_MODES,
  KNOB_SIZES,
  RACK_FORMATS,
  TOGGLE_STYLES,
  getOptionValue,
  snapKnobValue,
} from "./schema.js";

/**
 * Validate a declarative hardware faceplate definition JSON object.
 * Used both for built-in library validation and community PR checks.
 *
 * @param {unknown} def
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateHardwareDefinition(def) {
  const errors = [];

  if (!def || typeof def !== "object" || Array.isArray(def)) {
    return { valid: false, errors: ["Hardware definition must be a JSON object."] };
  }

  if (typeof def.id !== "string" || !/^[a-z0-9][a-z0-9-]{1,63}$/.test(def.id)) {
    errors.push("id must be a lowercase kebab-case slug (2-64 chars, letters/digits/hyphens).");
  }
  if (typeof def.name !== "string" || def.name.trim().length < 2) {
    errors.push("name must be a non-empty string.");
  }
  if (typeof def.shortName !== "string" || def.shortName.trim().length < 2) {
    errors.push("shortName must be a non-empty string.");
  }
  if (typeof def.category !== "string" || def.category.trim().length < 2) {
    errors.push("category must be a non-empty string (e.g. 'Compressor', 'Equalizer', 'Tape Machine').");
  }
  if (!RACK_FORMATS.includes(def.format)) {
    errors.push(`format must be one of: ${RACK_FORMATS.join(", ")}.`);
  }
  if (!Number.isInteger(def.rackUnits) || def.rackUnits < 1 || def.rackUnits > 6) {
    errors.push("rackUnits must be an integer between 1 and 6.");
  }
  if (typeof def.width !== "number" || def.width < 400 || def.width > 1200) {
    errors.push("width must be a number between 400 and 1200 (recommended: 1000).");
  }
  if (typeof def.height !== "number" || def.height < 120 || def.height > 700) {
    errors.push("height must be a number between 120 and 700.");
  }

  if (def.sections !== undefined) {
    if (!Array.isArray(def.sections)) {
      errors.push("sections must be an array when provided.");
    } else {
      def.sections.forEach((sec, idx) => {
        if (!sec || typeof sec !== "object") {
          errors.push(`sections[${idx}] must be an object.`);
          return;
        }
        if (typeof sec.id !== "string" || !sec.id) errors.push(`sections[${idx}].id is required.`);
        if (typeof sec.label !== "string" || !sec.label) errors.push(`sections[${idx}].label is required.`);
        if (typeof sec.x !== "number" || typeof sec.width !== "number" || sec.width <= 0) {
          errors.push(`sections[${idx}] must have numeric x and positive width.`);
        }
      });
    }
  }

  if (!Array.isArray(def.controls) || def.controls.length === 0) {
    errors.push("controls must be a non-empty array.");
  } else {
    const seenIds = new Set();
    def.controls.forEach((ctrl, idx) => {
      const prefix = `controls[${idx}]`;
      if (!ctrl || typeof ctrl !== "object") {
        errors.push(`${prefix} must be an object.`);
        return;
      }
      if (typeof ctrl.id !== "string" || !/^[a-z0-9_]+$/.test(ctrl.id)) {
        errors.push(`${prefix}.id must be snake_case (lowercase letters, digits, underscores).`);
      } else if (seenIds.has(ctrl.id)) {
        errors.push(`${prefix}.id "${ctrl.id}" is duplicated.`);
      } else {
        seenIds.add(ctrl.id);
      }

      if (typeof ctrl.label !== "string" || !ctrl.label.trim()) {
        errors.push(`${prefix}.label must be a non-empty string.`);
      }
      if (!CONTROL_TYPES.includes(ctrl.type)) {
        errors.push(`${prefix}.type must be one of: ${CONTROL_TYPES.join(", ")}.`);
        return;
      }
      if (typeof ctrl.x !== "number" || ctrl.x < 0 || ctrl.x > (def.width || 1000)) {
        errors.push(`${prefix}.x must be a number within faceplate width.`);
      }
      if (typeof ctrl.y !== "number" || ctrl.y < 0 || ctrl.y > (def.height || 600)) {
        errors.push(`${prefix}.y must be a number within faceplate height.`);
      }
      if (ctrl.size !== undefined && !KNOB_SIZES.includes(ctrl.size)) {
        errors.push(`${prefix}.size must be one of: ${KNOB_SIZES.join(", ")}.`);
      }

      if (ctrl.type === "knob") {
        if (typeof ctrl.min !== "number" || typeof ctrl.max !== "number" || ctrl.max <= ctrl.min) {
          errors.push(`${prefix} knob requires numeric min < max.`);
        }
        if (typeof ctrl.step !== "number" || ctrl.step <= 0) {
          errors.push(`${prefix} knob requires positive numeric step.`);
        }
        if (typeof ctrl.default !== "number" || ctrl.default < ctrl.min || ctrl.default > ctrl.max) {
          errors.push(`${prefix} knob default must be a number within [min, max].`);
        }
        if (ctrl.displayMode !== undefined && !DISPLAY_MODES.includes(ctrl.displayMode)) {
          errors.push(`${prefix}.displayMode must be one of: ${DISPLAY_MODES.join(", ")}.`);
        }
      }

      if (ctrl.type === "switch") {
        if (!Array.isArray(ctrl.options) || ctrl.options.length < 2) {
          errors.push(`${prefix} switch requires at least 2 options.`);
        } else {
          const vals = ctrl.options.map(getOptionValue);
          if (ctrl.default === undefined || !vals.includes(String(ctrl.default))) {
            errors.push(`${prefix} switch default "${ctrl.default}" must match one of its options.`);
          }
        }
      }

      if (ctrl.type === "toggle") {
        if (!Array.isArray(ctrl.states) || ctrl.states.length < 2 || ctrl.states.length > 3) {
          errors.push(`${prefix} toggle requires 2 or 3 states.`);
        } else if (!ctrl.states.includes(String(ctrl.default))) {
          errors.push(`${prefix} toggle default "${ctrl.default}" must match one of its states.`);
        }
        if (ctrl.style !== undefined && !TOGGLE_STYLES.includes(ctrl.style)) {
          errors.push(`${prefix}.style must be one of: ${TOGGLE_STYLES.join(", ")}.`);
        }
      }
    });
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate a .recall.json session document against the schema and an optional hardware registry.
 *
 * @param {unknown} doc
 * @param {Map<string, object>|Record<string, object>} [hardwareRegistry]
 * @returns {{ valid: boolean, errors: string[], warnings: string[] }}
 */
export function validateRecallSheet(doc, hardwareRegistry) {
  const errors = [];
  const warnings = [];

  if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
    return { valid: false, errors: ["Recall sheet must be a JSON object."], warnings };
  }

  if (typeof doc.schemaVersion !== "string" || !/^\d+\.\d+\.\d+$/.test(doc.schemaVersion)) {
    errors.push("schemaVersion must be a semver string (e.g. '1.0.0').");
  }

  if (!doc.session || typeof doc.session !== "object" || Array.isArray(doc.session)) {
    errors.push("session metadata object is required.");
  } else {
    const stringFields = ["project", "song", "artist", "engineer", "studio", "revision", "date", "signalChainNotes"];
    for (const field of stringFields) {
      if (doc.session[field] !== undefined && typeof doc.session[field] !== "string") {
        errors.push(`session.${field} must be a string.`);
      }
    }
    if (doc.session.date && !/^\d{4}-\d{2}-\d{2}$/.test(doc.session.date)) {
      warnings.push(`session.date "${doc.session.date}" is not ISO YYYY-MM-DD format.`);
    }
  }

  if (!Array.isArray(doc.rack)) {
    errors.push("rack must be an array of hardware unit instances.");
  } else {
    const seenInstances = new Set();
    const lookupHardware = (id) => {
      if (!hardwareRegistry) return null;
      if (hardwareRegistry instanceof Map) return hardwareRegistry.get(id) || null;
      return hardwareRegistry[id] || null;
    };

    doc.rack.forEach((unit, idx) => {
      const prefix = `rack[${idx}]`;
      if (!unit || typeof unit !== "object") {
        errors.push(`${prefix} must be an object.`);
        return;
      }
      if (typeof unit.instanceId !== "string" || !unit.instanceId.trim()) {
        errors.push(`${prefix}.instanceId must be a non-empty string.`);
      } else if (seenInstances.has(unit.instanceId)) {
        errors.push(`${prefix}.instanceId "${unit.instanceId}" is duplicated.`);
      } else {
        seenInstances.add(unit.instanceId);
      }

      if (typeof unit.hardwareId !== "string" || !unit.hardwareId.trim()) {
        errors.push(`${prefix}.hardwareId must be a non-empty string.`);
      }
      if (!unit.values || typeof unit.values !== "object" || Array.isArray(unit.values)) {
        errors.push(`${prefix}.values must be an object mapping control IDs to values.`);
      }

      let hwDef = unit.customHardware || lookupHardware(unit.hardwareId);
      if (unit.customHardware) {
        const customCheck = validateHardwareDefinition(unit.customHardware);
        if (!customCheck.valid) {
          customCheck.errors.forEach((e) => errors.push(`${prefix}.customHardware: ${e}`));
          hwDef = null;
        }
      } else if (hardwareRegistry && !hwDef) {
        warnings.push(`${prefix} references unknown hardwareId "${unit.hardwareId}" without embedded customHardware.`);
      }

      if (hwDef && unit.values && typeof unit.values === "object") {
        const ctrlMap = new Map(hwDef.controls.map((c) => [c.id, c]));
        for (const [k, v] of Object.entries(unit.values)) {
          const ctrl = ctrlMap.get(k);
          if (!ctrl) {
            warnings.push(`${prefix}.values.${k} is not defined on "${hwDef.id}".`);
            continue;
          }
          if (ctrl.type === "knob") {
            if (typeof v !== "number" || !Number.isFinite(v)) {
              errors.push(`${prefix}.values.${k} must be a finite number.`);
            } else if (v < ctrl.min || v > ctrl.max) {
              errors.push(`${prefix}.values.${k} (${v}) is outside [${ctrl.min}, ${ctrl.max}].`);
            }
          } else if (ctrl.type === "switch") {
            const validVals = ctrl.options.map(getOptionValue);
            if (!validVals.includes(String(v))) {
              errors.push(`${prefix}.values.${k} ("${v}") is not a valid option for ${ctrl.label}.`);
            }
          } else if (ctrl.type === "toggle") {
            if (!ctrl.states.includes(String(v))) {
              errors.push(`${prefix}.values.${k} ("${v}") is not a valid state for ${ctrl.label}.`);
            }
          }
        }
      }
    });
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Serialize a recall sheet into clean, git-friendly formatted JSON.
 * @param {object} sheet
 * @returns {string}
 */
export function serializeRecallJson(sheet) {
  return `${JSON.stringify(sheet, null, 2)}\n`;
}

/**
 * Parse and validate a .recall.json text string.
 * Throws an Error if JSON syntax or schema validation fails.
 *
 * @param {string} jsonText
 * @param {Map<string, object>|Record<string, object>} [hardwareRegistry]
 * @returns {{ sheet: object, warnings: string[] }}
 */
export function parseRecallJson(jsonText, hardwareRegistry) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    throw new Error(`Invalid JSON in recall sheet: ${err.message}`);
  }
  const result = validateRecallSheet(parsed, hardwareRegistry);
  if (!result.valid) {
    throw new Error(`Invalid .recall.json schema: ${result.errors.join(" | ")}`);
  }

  // Normalize knob numbers gently if registry is present
  if (hardwareRegistry) {
    const lookup = (id) => (hardwareRegistry instanceof Map ? hardwareRegistry.get(id) : hardwareRegistry[id]);
    for (const unit of parsed.rack) {
      const def = unit.customHardware || lookup(unit.hardwareId);
      if (!def) continue;
      for (const ctrl of def.controls) {
        if (ctrl.type === "knob" && unit.values[ctrl.id] !== undefined) {
          unit.values[ctrl.id] = snapKnobValue(unit.values[ctrl.id], ctrl);
        }
      }
    }
  }

  return { sheet: parsed, warnings: result.warnings };
}
