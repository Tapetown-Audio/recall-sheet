import { formatControlValue } from "./schema.js";
import { HARDWARE_BY_ID } from "./library/index.js";
import { formatDiffMarkdown, formatDiffText } from "./diff.js";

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
 * Format a .recall.json session as a clean Markdown summary
 * suitable for DAW session folders, Git repositories, or artist portals.
 *
 * @param {object} sheet
 * @param {Map<string, object>|Record<string, object>} [hardwareRegistry]
 * @returns {string}
 */
export function formatRecallMarkdown(sheet, hardwareRegistry = HARDWARE_BY_ID) {
  const s = sheet?.session || {};
  const rack = Array.isArray(sheet?.rack) ? sheet.rack : [];
  const heading = [s.artist, s.song].filter(Boolean).join(" - ") || s.project || "Analog Recall Sheet";

  const lines = [];
  lines.push(`# ${heading}`);
  lines.push("");

  const metaPairs = [
    ["Revision", s.revision],
    ["Project", s.project],
    ["Artist", s.artist],
    ["Song", s.song],
    ["Engineer", s.engineer],
    ["Studio", s.studio],
    ["Date", s.date],
    ["Format", s.sampleRate],
    ["BPM", s.bpm],
  ].filter(([, val]) => val && String(val).trim());

  for (const [label, val] of metaPairs) {
    lines.push(`- **${label}:** ${val}`);
  }
  if (s.signalChainNotes && s.signalChainNotes.trim()) {
    lines.push(`- **Signal Chain:** ${s.signalChainNotes.trim()}`);
  }
  lines.push("");

  if (rack.length === 0) {
    lines.push("_No hardware units logged._");
    return lines.join("\n") + "\n";
  }

  for (let i = 0; i < rack.length; i++) {
    const unit = rack[i];
    const def = lookupHardware(unit, hardwareRegistry);
    const title = unit.instanceLabel || def?.name || unit.hardwareId;
    const slotNote = unit.slot ? ` [${unit.slot}]` : "";
    const bypassNote = unit.bypassed ? " (BYPASSED)" : "";

    lines.push(`## ${i + 1}. ${title}${slotNote}${bypassNote}`);
    lines.push("");
    if (unit.grMeter && unit.grMeter.trim()) {
      lines.push(`- **VU / GR Meter:** ${unit.grMeter.trim()}`);
    }
    if (unit.notes && unit.notes.trim()) {
      lines.push(`- **Notes:** ${unit.notes.trim()}`);
    }
    if ((unit.grMeter && unit.grMeter.trim()) || (unit.notes && unit.notes.trim())) {
      lines.push("");
    }

    lines.push("| Control | Setting |");
    lines.push("| :--- | :--- |");
    const values = unit.values || {};
    if (def?.controls) {
      for (const ctrl of def.controls) {
        const val = values[ctrl.id] !== undefined ? values[ctrl.id] : ctrl.default;
        lines.push(`| ${ctrl.label} | ${formatControlValue(ctrl, val)} |`);
      }
    } else {
      for (const [k, v] of Object.entries(values)) {
        lines.push(`| ${k} | ${String(v)} |`);
      }
    }
    lines.push("");
  }

  return lines.join("\n").trimEnd() + "\n";
}

/**
 * Format a .recall.json session as plain text for DAW notepad plugins or email notes.
 *
 * @param {object} sheet
 * @param {Map<string, object>|Record<string, object>} [hardwareRegistry]
 * @returns {string}
 */
export function formatRecallText(sheet, hardwareRegistry = HARDWARE_BY_ID) {
  const s = sheet?.session || {};
  const rack = Array.isArray(sheet?.rack) ? sheet.rack : [];
  const heading = [s.artist, s.song].filter(Boolean).join(" - ") || s.project || "ANALOG RECALL SHEET";

  const lines = [];
  lines.push(`ANALOG RECALL SHEET: ${heading}`);
  if (s.revision || s.date) {
    lines.push(`Revision: ${s.revision || "n/a"} | Date: ${s.date || "n/a"}`);
  }
  const sub = [
    s.engineer ? `Engineer: ${s.engineer}` : "",
    s.studio ? `Studio: ${s.studio}` : "",
    s.sampleRate ? `Format: ${s.sampleRate}` : "",
    s.bpm ? `BPM: ${s.bpm}` : "",
  ].filter(Boolean);
  if (sub.length > 0) lines.push(sub.join(" | "));
  if (s.signalChainNotes && s.signalChainNotes.trim()) {
    lines.push(`Signal Chain: ${s.signalChainNotes.trim()}`);
  }
  lines.push("");

  for (let i = 0; i < rack.length; i++) {
    const unit = rack[i];
    const def = lookupHardware(unit, hardwareRegistry);
    const title = unit.instanceLabel || def?.name || unit.hardwareId;
    const slotNote = unit.slot ? ` [${unit.slot}]` : "";
    const bypassNote = unit.bypassed ? " [BYPASSED]" : "";
    lines.push(`${i + 1}. ${title}${slotNote}${bypassNote}`);
    if (unit.grMeter && unit.grMeter.trim()) lines.push(`   Meter: ${unit.grMeter.trim()}`);
    if (unit.notes && unit.notes.trim()) lines.push(`   Notes: ${unit.notes.trim()}`);

    const values = unit.values || {};
    if (def?.controls) {
      for (const ctrl of def.controls) {
        const val = values[ctrl.id] !== undefined ? values[ctrl.id] : ctrl.default;
        lines.push(`   - ${ctrl.label}: ${formatControlValue(ctrl, val)}`);
      }
    } else {
      for (const [k, v] of Object.entries(values)) {
        lines.push(`   - ${k}: ${String(v)}`);
      }
    }
    lines.push("");
  }

  return lines.join("\n").trimEnd() + "\n";
}

export { formatDiffMarkdown, formatDiffText };
