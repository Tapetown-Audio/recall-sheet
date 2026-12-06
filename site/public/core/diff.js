import { controlValueToAngle, formatControlValue, formatNumericValue, angleToClockFace } from "./schema.js";
import { HARDWARE_BY_ID } from "./library/index.js";

function lookupHardware(unit, hardwareRegistry) {
  if (unit?.customHardware) return unit.customHardware;
  if (!unit?.hardwareId) return null;
  if (hardwareRegistry instanceof Map) {
    return hardwareRegistry.get(unit.hardwareId) || HARDWARE_BY_ID[unit.hardwareId] || null;
  }
  if (hardwareRegistry && typeof hardwareRegistry === "object") {
    return hardwareRegistry[unit.hardwareId] || HARDWARE_BY_ID[unit.hardwareId] || null;
  }
  return HARDWARE_BY_ID[unit.hardwareId] || null;
}

/**
 * Match rack units between beforeSheet and afterSheet by instanceId first,
 * falling back to (hardwareId, instanceLabel) pair when IDs differ across manual copies.
 *
 * @param {Array<object>} beforeRack
 * @param {Array<object>} afterRack
 */
function matchRackUnits(beforeRack, afterRack) {
  const matchedPairs = [];
  const usedBefore = new Set();
  const usedAfter = new Set();

  // Pass 1: exact instanceId match
  for (let i = 0; i < beforeRack.length; i++) {
    const b = beforeRack[i];
    const j = afterRack.findIndex((a, idx) => !usedAfter.has(idx) && a.instanceId === b.instanceId);
    if (j !== -1) {
      usedBefore.add(i);
      usedAfter.add(j);
      matchedPairs.push({ before: b, after: afterRack[j], beforeIndex: i, afterIndex: j });
    }
  }

  // Pass 2: fallback by hardwareId + instanceLabel
  for (let i = 0; i < beforeRack.length; i++) {
    if (usedBefore.has(i)) continue;
    const b = beforeRack[i];
    const j = afterRack.findIndex(
      (a, idx) =>
        !usedAfter.has(idx) &&
        a.hardwareId === b.hardwareId &&
        (a.instanceLabel || "") === (b.instanceLabel || "")
    );
    if (j !== -1) {
      usedBefore.add(i);
      usedAfter.add(j);
      matchedPairs.push({ before: b, after: afterRack[j], beforeIndex: i, afterIndex: j });
    }
  }

  const removedUnits = beforeRack.filter((_, idx) => !usedBefore.has(idx));
  const addedUnits = afterRack.filter((_, idx) => !usedAfter.has(idx));

  return { matchedPairs, removedUnits, addedUnits };
}

/**
 * Compare two .recall.json snapshots (e.g. Mix Rev 1 vs Mix Rev 2) and produce
 * a structured Hardware Change List.
 *
 * @param {object} beforeSheet
 * @param {object} afterSheet
 * @param {Map<string, object>|Record<string, object>} [hardwareRegistry]
 * @returns {object}
 */
export function diffRecallSheets(beforeSheet, afterSheet, hardwareRegistry = HARDWARE_BY_ID) {
  const beforeSession = beforeSheet?.session || {};
  const afterSession = afterSheet?.session || {};
  const sessionFields = [
    ["project", "Project"],
    ["song", "Song"],
    ["artist", "Artist"],
    ["engineer", "Engineer"],
    ["studio", "Studio"],
    ["revision", "Revision"],
    ["date", "Date"],
    ["sampleRate", "Sample Rate"],
    ["bpm", "BPM"],
    ["signalChainNotes", "Signal Chain Notes"],
  ];

  const sessionChanges = [];
  for (const [key, label] of sessionFields) {
    const prev = String(beforeSession[key] ?? "");
    const next = String(afterSession[key] ?? "");
    if (prev !== next) {
      sessionChanges.push({ field: key, label, before: prev, after: next });
    }
  }

  const beforeRack = Array.isArray(beforeSheet?.rack) ? beforeSheet.rack : [];
  const afterRack = Array.isArray(afterSheet?.rack) ? afterSheet.rack : [];
  const { matchedPairs, removedUnits, addedUnits } = matchRackUnits(beforeRack, afterRack);

  const unitChanges = [];
  let totalChangedControls = 0;

  for (const pair of matchedPairs) {
    const { before, after, beforeIndex, afterIndex } = pair;
    const def = lookupHardware(after, hardwareRegistry) || lookupHardware(before, hardwareRegistry);

    const metaChanges = [];
    const metaFields = [
      ["instanceLabel", "Label"],
      ["slot", "Rack Slot"],
      ["bypassed", "Bypassed"],
      ["grMeter", "VU / GR Meter"],
      ["notes", "Unit Notes"],
    ];
    for (const [field, label] of metaFields) {
      const prev = field === "bypassed" ? Boolean(before[field]) : String(before[field] ?? "");
      const next = field === "bypassed" ? Boolean(after[field]) : String(after[field] ?? "");
      if (prev !== next) {
        metaChanges.push({
          field,
          label,
          before: field === "bypassed" ? (prev ? "BYPASSED" : "ACTIVE") : prev,
          after: field === "bypassed" ? (next ? "BYPASSED" : "ACTIVE") : next,
        });
      }
    }

    const controlChanges = [];
    const beforeValues = before.values || {};
    const afterValues = after.values || {};
    const orderedControls = def?.controls
      ? def.controls
      : Array.from(new Set([...Object.keys(beforeValues), ...Object.keys(afterValues)])).map((id) => ({
          id,
          label: id,
          type: typeof afterValues[id] === "number" ? "knob" : "toggle",
        }));

    for (const ctrl of orderedControls) {
      const prevRaw = beforeValues[ctrl.id];
      const nextRaw = afterValues[ctrl.id];
      if (prevRaw === nextRaw) continue;
      if (typeof prevRaw === "number" && typeof nextRaw === "number" && Math.abs(prevRaw - nextRaw) < 1e-9) {
        continue;
      }

      const beforeFormatted = formatControlValue(ctrl, prevRaw);
      const afterFormatted = formatControlValue(ctrl, nextRaw);

      let delta = null;
      let deltaText = "";
      let angleBefore = null;
      let angleAfter = null;

      if (ctrl.type === "knob" && typeof prevRaw === "number" && typeof nextRaw === "number") {
        delta = Number((nextRaw - prevRaw).toFixed(4));
        const sign = delta > 0 ? "+" : "";
        const numDelta = formatNumericValue(Math.abs(delta), { ...ctrl, bipolar: false });
        deltaText = `${sign}${delta < 0 ? "-" : ""}${numDelta}`;
        angleBefore = controlValueToAngle(ctrl, prevRaw);
        angleAfter = controlValueToAngle(ctrl, nextRaw);
      } else if (ctrl.type === "switch") {
        angleBefore = controlValueToAngle(ctrl, prevRaw);
        angleAfter = controlValueToAngle(ctrl, nextRaw);
        deltaText = `${formatControlValue(ctrl, prevRaw, { compact: true })} -> ${formatControlValue(ctrl, nextRaw, { compact: true })}`;
      } else {
        deltaText = `${beforeFormatted} -> ${afterFormatted}`;
      }

      controlChanges.push({
        controlId: ctrl.id,
        label: ctrl.label,
        type: ctrl.type,
        beforeRaw: prevRaw,
        afterRaw: nextRaw,
        beforeFormatted,
        afterFormatted,
        beforeClock: angleBefore !== null ? angleToClockFace(angleBefore) : null,
        afterClock: angleAfter !== null ? angleToClockFace(angleAfter) : null,
        angleBefore,
        angleAfter,
        delta,
        deltaText,
      });
    }

    if (controlChanges.length > 0 || metaChanges.length > 0) {
      totalChangedControls += controlChanges.length;
      unitChanges.push({
        instanceId: after.instanceId || before.instanceId,
        hardwareId: after.hardwareId || before.hardwareId,
        unitName: after.instanceLabel || def?.name || after.hardwareId,
        slot: after.slot || before.slot || "",
        reordered: beforeIndex !== afterIndex,
        metaChanges,
        controlChanges,
      });
    }
  }

  const hasChanges =
    sessionChanges.length > 0 ||
    addedUnits.length > 0 ||
    removedUnits.length > 0 ||
    unitChanges.length > 0;

  return {
    beforeRevision: beforeSession.revision || "Snapshot A",
    afterRevision: afterSession.revision || "Snapshot B",
    beforeDate: beforeSession.date || "",
    afterDate: afterSession.date || "",
    sessionChanges,
    addedUnits: addedUnits.map((u) => {
      const def = lookupHardware(u, hardwareRegistry);
      return {
        instanceId: u.instanceId,
        hardwareId: u.hardwareId,
        unitName: u.instanceLabel || def?.name || u.hardwareId,
        slot: u.slot || "",
      };
    }),
    removedUnits: removedUnits.map((u) => {
      const def = lookupHardware(u, hardwareRegistry);
      return {
        instanceId: u.instanceId,
        hardwareId: u.hardwareId,
        unitName: u.instanceLabel || def?.name || u.hardwareId,
        slot: u.slot || "",
      };
    }),
    unitChanges,
    summary: {
      hasChanges,
      totalSessionChanges: sessionChanges.length,
      totalAddedUnits: addedUnits.length,
      totalRemovedUnits: removedUnits.length,
      totalModifiedUnits: unitChanges.length,
      totalChangedControls,
    },
  };
}

/**
 * Format a Revision Diff as a crisp plain-text Hardware Change List.
 * @param {object} diff
 * @returns {string}
 */
export function formatDiffText(diff) {
  const lines = [];
  lines.push(`HARDWARE CHANGE LIST: ${diff.beforeRevision} -> ${diff.afterRevision}`);
  if (diff.beforeDate || diff.afterDate) {
    lines.push(`Dates: ${diff.beforeDate || "n/a"} -> ${diff.afterDate || "n/a"}`);
  }
  lines.push(
    `Summary: ${diff.summary.totalChangedControls} control(s) moved across ${diff.summary.totalModifiedUnits} unit(s), +${diff.summary.totalAddedUnits} added, -${diff.summary.totalRemovedUnits} removed`
  );
  lines.push("");

  if (!diff.summary.hasChanges) {
    lines.push("No hardware or session differences found.");
    return lines.join("\n");
  }

  if (diff.addedUnits.length > 0) {
    lines.push("ADDED UNITS:");
    for (const u of diff.addedUnits) {
      lines.push(`  + ${u.unitName}${u.slot ? ` [${u.slot}]` : ""} (${u.hardwareId})`);
    }
    lines.push("");
  }

  if (diff.removedUnits.length > 0) {
    lines.push("REMOVED UNITS:");
    for (const u of diff.removedUnits) {
      lines.push(`  - ${u.unitName}${u.slot ? ` [${u.slot}]` : ""} (${u.hardwareId})`);
    }
    lines.push("");
  }

  for (const unit of diff.unitChanges) {
    lines.push(`${unit.unitName}${unit.slot ? ` [${unit.slot}]` : ""}:`);
    for (const m of unit.metaChanges) {
      lines.push(`  * ${m.label}: ${m.before || "(empty)"} -> ${m.after || "(empty)"}`);
    }
    for (const c of unit.controlChanges) {
      const deltaNote = c.type === "knob" && c.deltaText ? ` (${c.deltaText})` : "";
      lines.push(`  - ${c.label}: ${c.beforeFormatted} -> ${c.afterFormatted}${deltaNote}`);
    }
    lines.push("");
  }

  if (diff.sessionChanges.length > 0) {
    lines.push("SESSION METADATA:");
    for (const s of diff.sessionChanges) {
      lines.push(`  - ${s.label}: ${s.before || "(empty)"} -> ${s.after || "(empty)"}`);
    }
  }

  return lines.join("\n").trimEnd() + "\n";
}

/**
 * Format a Revision Diff as clean Markdown (for DAW session notes or GitHub).
 * @param {object} diff
 * @returns {string}
 */
export function formatDiffMarkdown(diff) {
  const lines = [];
  lines.push(`## Hardware Change List: ${diff.beforeRevision} -> ${diff.afterRevision}`);
  lines.push("");
  lines.push(
    `- **Controls moved:** ${diff.summary.totalChangedControls} across ${diff.summary.totalModifiedUnits} unit(s)`
  );
  lines.push(`- **Units added:** ${diff.summary.totalAddedUnits} | **Units removed:** ${diff.summary.totalRemovedUnits}`);
  lines.push("");

  if (!diff.summary.hasChanges) {
    lines.push("No hardware or session differences detected.");
    return lines.join("\n") + "\n";
  }

  if (diff.addedUnits.length > 0) {
    lines.push("### Added Units");
    for (const u of diff.addedUnits) {
      lines.push(`- **+ ${u.unitName}**${u.slot ? ` (${u.slot})` : ""} \`${u.hardwareId}\``);
    }
    lines.push("");
  }

  if (diff.removedUnits.length > 0) {
    lines.push("### Removed Units");
    for (const u of diff.removedUnits) {
      lines.push(`- **- ${u.unitName}**${u.slot ? ` (${u.slot})` : ""} \`${u.hardwareId}\``);
    }
    lines.push("");
  }

  for (const unit of diff.unitChanges) {
    lines.push(`### ${unit.unitName}${unit.slot ? ` (${unit.slot})` : ""}`);
    if (unit.metaChanges.length > 0) {
      for (const m of unit.metaChanges) {
        lines.push(`- **${m.label}:** ${m.before || "(empty)"} -> ${m.after || "(empty)"}`);
      }
      lines.push("");
    }
    if (unit.controlChanges.length > 0) {
      lines.push("| Control | Before | After | Delta |");
      lines.push("| :--- | :--- | :--- | :--- |");
      for (const c of unit.controlChanges) {
        const deltaCell = c.type === "knob" && c.deltaText ? c.deltaText : "switched";
        lines.push(`| ${c.label} | ${c.beforeFormatted} | ${c.afterFormatted} | ${deltaCell} |`);
      }
      lines.push("");
    }
  }

  if (diff.sessionChanges.length > 0) {
    lines.push("### Session Metadata");
    for (const s of diff.sessionChanges) {
      lines.push(`- **${s.label}:** ${s.before || "(empty)"} -> ${s.after || "(empty)"}`);
    }
    lines.push("");
  }

  return lines.join("\n").trimEnd() + "\n";
}
