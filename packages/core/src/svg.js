import {
  DEFAULT_END_ANGLE,
  DEFAULT_START_ANGLE,
  angleToClockFace,
  controlValueToAngle,
  formatControlValue,
  getOptionValue,
} from "./schema.js";
import { HARDWARE_BY_ID } from "./library/index.js";

const KNOB_RADII = Object.freeze({
  sm: 19,
  md: 24,
  lg: 29,
});

const THEMES = Object.freeze({
  print: {
    pageBg: "#ffffff",
    panelBg: "#ffffff",
    sectionBg: "#fafafa",
    earBg: "#f2f2f2",
    ink: "#111111",
    muted: "#525252",
    rule: "#8c8c8c",
    lightRule: "#d0d0d0",
    knobFill: "#ffffff",
    knobCenter: "#111111",
    activeFill: "#111111",
    activeText: "#ffffff",
    badgeBg: "#eeeeee",
    highlightStroke: "#111111",
  },
  dark: {
    pageBg: "#000000",
    panelBg: "#0a0a0a",
    sectionBg: "#111111",
    earBg: "#141414",
    ink: "#ffffff",
    muted: "#b5b5b5",
    rule: "#8a8a8a",
    lightRule: "#333333",
    knobFill: "#0f0f0f",
    knobCenter: "#ffffff",
    activeFill: "#ffffff",
    activeText: "#000000",
    badgeBg: "#1e1e1e",
    highlightStroke: "#f0c164",
  },
});

/**
 * Escape special XML characters for safe SVG text and attribute interpolation.
 * @param {unknown} str
 * @returns {string}
 */
export function escapeXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function polarToCartesian(cx, cy, radius, angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Number((cx + Math.sin(rad) * radius).toFixed(2)),
    y: Number((cy - Math.cos(rad) * radius).toFixed(2)),
  };
}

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

function isToggleActive(ctrl, value) {
  const states = Array.isArray(ctrl.states) ? ctrl.states : ["OUT", "IN"];
  const idx = states.indexOf(String(value));
  if (states.length === 2) return idx === 1;
  return idx === 0 || idx === 1;
}

function renderRotaryKnobSvg(ctrl, value, theme, highlighted) {
  const r = KNOB_RADII[ctrl.size || "md"] || KNOB_RADII.md;
  const cx = ctrl.x;
  const cy = ctrl.y;
  const start = Number.isFinite(ctrl.startAngle) ? ctrl.startAngle : DEFAULT_START_ANGLE;
  const end = Number.isFinite(ctrl.endAngle) ? ctrl.endAngle : DEFAULT_END_ANGLE;
  const angle = controlValueToAngle(ctrl, value);

  const parts = [];
  parts.push(`<g class="ctrl ctrl-knob" data-control-id="${escapeXml(ctrl.id)}" data-angle="${angle.toFixed(1)}">`);

  if (highlighted) {
    parts.push(
      `<circle cx="${cx}" cy="${cy}" r="${r + 12}" fill="none" stroke="${theme.highlightStroke}" stroke-width="1.5" stroke-dasharray="4 3"/>`
    );
  }

  // Clock-face radial ticks (11 ticks across sweep, thicker at start, center, end)
  const tickCount = 11;
  for (let i = 0; i < tickCount; i++) {
    const tAngle = start + (i / (tickCount - 1)) * (end - start);
    const isMajor = i === 0 || i === tickCount - 1 || Math.abs(tAngle) < 0.5;
    const inner = polarToCartesian(cx, cy, r + 3, tAngle);
    const outer = polarToCartesian(cx, cy, r + (isMajor ? 8 : 6), tAngle);
    parts.push(
      `<line x1="${inner.x}" y1="${inner.y}" x2="${outer.x}" y2="${outer.y}" stroke="${isMajor ? theme.ink : theme.rule}" stroke-width="${isMajor ? 1.4 : 0.9}"/>`
    );
  }

  // Knob body
  parts.push(
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${theme.knobFill}" stroke="${theme.ink}" stroke-width="1.8"/>`
  );
  parts.push(
    `<circle cx="${cx}" cy="${cy}" r="${Math.max(4, Math.round(r * 0.2))}" fill="none" stroke="${theme.lightRule}" stroke-width="0.9"/>`
  );

  // Pointer needle from center out to knob rim
  const ptrStart = polarToCartesian(cx, cy, 3, angle);
  const ptrEnd = polarToCartesian(cx, cy, r - 2.5, angle);
  parts.push(
    `<line x1="${ptrStart.x}" y1="${ptrStart.y}" x2="${ptrEnd.x}" y2="${ptrEnd.y}" stroke="${theme.ink}" stroke-width="2.6" stroke-linecap="round"/>`
  );

  // Control label above knob
  parts.push(
    `<text x="${cx}" y="${cy - r - 13}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10" font-weight="600" fill="${theme.ink}">${escapeXml(ctrl.label.toUpperCase())}</text>`
  );

  // Value + clock readout below knob
  const valText = formatControlValue(ctrl, value, { compact: true });
  const clockText = angleToClockFace(angle);
  parts.push(
    `<text x="${cx}" y="${cy + r + 15}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10" font-weight="600" fill="${theme.ink}">${escapeXml(valText)}</text>`
  );
  parts.push(
    `<text x="${cx}" y="${cy + r + 26}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="8.5" fill="${theme.muted}">${escapeXml(clockText)}</text>`
  );

  parts.push(`</g>`);
  return parts.join("");
}

function renderSteppedSwitchSvg(ctrl, value, theme, highlighted) {
  const r = KNOB_RADII[ctrl.size || "sm"] || KNOB_RADII.sm;
  const cx = ctrl.x;
  const cy = ctrl.y;
  const options = Array.isArray(ctrl.options) ? ctrl.options : [];
  const start = Number.isFinite(ctrl.startAngle) ? ctrl.startAngle : DEFAULT_START_ANGLE;
  const end = Number.isFinite(ctrl.endAngle) ? ctrl.endAngle : DEFAULT_END_ANGLE;
  const angle = controlValueToAngle(ctrl, value);
  const activeVal = String(value ?? ctrl.default ?? "");

  const parts = [];
  parts.push(`<g class="ctrl ctrl-switch" data-control-id="${escapeXml(ctrl.id)}" data-angle="${angle.toFixed(1)}">`);

  if (highlighted) {
    parts.push(
      `<circle cx="${cx}" cy="${cy}" r="${r + 12}" fill="none" stroke="${theme.highlightStroke}" stroke-width="1.5" stroke-dasharray="4 3"/>`
    );
  }

  // Detent dots around perimeter
  for (let i = 0; i < options.length; i++) {
    const ratio = options.length > 1 ? i / (options.length - 1) : 0.5;
    const dAngle = start + ratio * (end - start);
    const dot = polarToCartesian(cx, cy, r + 6.5, dAngle);
    const isActive = getOptionValue(options[i]) === activeVal;
    parts.push(
      `<circle cx="${dot.x}" cy="${dot.y}" r="${isActive ? 2.8 : 1.7}" fill="${isActive ? theme.ink : theme.rule}"/>`
    );
  }

  // Stepped selector cap (octagon-like notched ring + crisp bar pointer)
  parts.push(
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${theme.knobFill}" stroke="${theme.ink}" stroke-width="1.6"/>`
  );
  const tail = polarToCartesian(cx, cy, -(r * 0.45), angle);
  const tip = polarToCartesian(cx, cy, r - 2.5, angle);
  parts.push(
    `<line x1="${tail.x}" y1="${tail.y}" x2="${tip.x}" y2="${tip.y}" stroke="${theme.ink}" stroke-width="3" stroke-linecap="square"/>`
  );
  parts.push(`<circle cx="${cx}" cy="${cy}" r="3.2" fill="${theme.ink}"/>`);

  // Label above
  parts.push(
    `<text x="${cx}" y="${cy - r - 13}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10" font-weight="600" fill="${theme.ink}">${escapeXml(ctrl.label.toUpperCase())}</text>`
  );

  // Selected detent value below in crisp pill box
  const displayVal = formatControlValue(ctrl, value, { compact: true });
  const pillW = Math.max(46, Math.min(82, displayVal.length * 6.5 + 12));
  parts.push(
    `<rect x="${cx - pillW / 2}" y="${cy + r + 7}" width="${pillW}" height="16" fill="${theme.badgeBg}" stroke="${theme.rule}" stroke-width="0.9"/>`
  );
  parts.push(
    `<text x="${cx}" y="${cy + r + 18.5}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" font-weight="600" fill="${theme.ink}">${escapeXml(displayVal)}</text>`
  );

  parts.push(`</g>`);
  return parts.join("");
}

function renderToggleSvg(ctrl, value, theme, highlighted) {
  const cx = ctrl.x;
  const cy = ctrl.y;
  const stateStr = String(value ?? ctrl.default ?? "OUT");
  const states = Array.isArray(ctrl.states) ? ctrl.states : ["OUT", "IN"];
  const idx = Math.max(0, states.indexOf(stateStr));
  const active = isToggleActive(ctrl, stateStr);
  const style = ctrl.style || "pushbutton";

  const parts = [];
  parts.push(`<g class="ctrl ctrl-toggle" data-control-id="${escapeXml(ctrl.id)}" data-state="${escapeXml(stateStr)}">`);

  if (highlighted) {
    parts.push(
      `<rect x="${cx - 28}" y="${cy - 28}" width="56" height="60" fill="none" stroke="${theme.highlightStroke}" stroke-width="1.5" stroke-dasharray="4 3"/>`
    );
  }

  parts.push(
    `<text x="${cx}" y="${cy - 18}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" font-weight="600" fill="${theme.ink}">${escapeXml(ctrl.label.toUpperCase())}</text>`
  );

  if (style === "pushbutton") {
    const fill = active ? theme.activeFill : theme.knobFill;
    const textFill = active ? theme.activeText : theme.ink;
    parts.push(
      `<rect x="${cx - 22}" y="${cy - 10}" width="44" height="22" fill="${fill}" stroke="${theme.ink}" stroke-width="1.5"/>`
    );
    parts.push(
      `<text x="${cx}" y="${cy + 4.5}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9.5" font-weight="600" fill="${textFill}">${escapeXml(stateStr)}</text>`
    );
  } else {
    // Toggle or 3-way lever bat
    parts.push(`<circle cx="${cx}" cy="${cy}" r="9" fill="${theme.knobFill}" stroke="${theme.ink}" stroke-width="1.4"/>`);
    let batY = cy - 11;
    if (states.length === 2) {
      batY = idx === 1 ? cy - 12 : cy + 12;
    } else if (states.length === 3) {
      batY = idx === 0 ? cy - 12 : idx === 1 ? cy : cy + 12;
    }
    parts.push(
      `<line x1="${cx}" y1="${cy}" x2="${cx}" y2="${batY}" stroke="${theme.ink}" stroke-width="3.2" stroke-linecap="round"/>`
    );
    parts.push(`<circle cx="${cx}" cy="${batY}" r="3.2" fill="${theme.ink}"/>`);
    parts.push(
      `<text x="${cx}" y="${cy + 24}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="9" font-weight="600" fill="${theme.ink}">${escapeXml(stateStr)}</text>`
    );
  }

  parts.push(`</g>`);
  return parts.join("");
}

/**
 * Render a single 19-inch rack unit as a standalone SVG group or complete <svg> document.
 *
 * @param {object} unit
 * @param {object} hardwareDef
 * @param {{ theme?: "print"|"dark", standalone?: boolean, offsetY?: number, changedControls?: Set<string> }} [options]
 * @returns {{ svg: string, height: number, width: number }}
 */
export function renderUnitSvg(unit, hardwareDef, options = {}) {
  const theme = THEMES[options.theme === "dark" ? "dark" : "print"];
  const standalone = options.standalone !== false;
  const offsetY = Number(options.offsetY ?? 0);
  const changedSet = options.changedControls instanceof Set ? options.changedControls : null;

  const w = Number(hardwareDef.width || 1000);
  const faceH = Number(hardwareDef.height || 220);
  const headerH = 34;
  const hasFooter = Boolean((unit.notes && unit.notes.trim()) || (unit.grMeter && unit.grMeter.trim()));
  const footerH = hasFooter ? 28 : 0;
  const totalH = headerH + faceH + footerH;

  const title = unit.instanceLabel || hardwareDef.name || unit.hardwareId;
  const slotText = unit.slot ? `[${unit.slot}] ` : "";
  const rackTag = `${hardwareDef.rackUnits || 1}U | ${hardwareDef.format || "19-inch"}`;

  const g = [];
  g.push(`<g class="rack-unit" data-instance-id="${escapeXml(unit.instanceId)}" transform="translate(0, ${offsetY})">`);

  // Outer unit frame
  g.push(
    `<rect x="0" y="0" width="${w}" height="${totalH}" fill="${theme.panelBg}" stroke="${theme.ink}" stroke-width="1.6"/>`
  );

  // Unit header strip
  g.push(
    `<rect x="0" y="0" width="${w}" height="${headerH}" fill="${theme.earBg}" stroke="${theme.ink}" stroke-width="1"/>`
  );
  g.push(
    `<text x="14" y="21" font-family="Hanken Grotesk, Helvetica, Arial, sans-serif" font-size="14" font-weight="600" fill="${theme.ink}">${escapeXml(slotText + title)}</text>`
  );

  if (unit.bypassed) {
    g.push(
      `<rect x="${w - 230}" y="7" width="84" height="20" fill="${theme.activeFill}" stroke="${theme.ink}" stroke-width="1"/>`
    );
    g.push(
      `<text x="${w - 188}" y="20.5" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="10" font-weight="600" fill="${theme.activeText}">BYPASSED</text>`
    );
  }

  g.push(
    `<text x="${w - 14}" y="21" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="10.5" fill="${theme.muted}">${escapeXml(rackTag)}</text>`
  );

  // Faceplate group shifted below header
  g.push(`<g transform="translate(0, ${headerH})"${unit.bypassed ? ' opacity="0.58"' : ""}>`);

  // 19-inch rack ears left & right
  g.push(`<rect x="0" y="0" width="34" height="${faceH}" fill="${theme.earBg}" stroke="${theme.rule}" stroke-width="0.9"/>`);
  g.push(`<rect x="${w - 34}" y="0" width="34" height="${faceH}" fill="${theme.earBg}" stroke="${theme.rule}" stroke-width="0.9"/>`);

  // Mounting screw slots
  const earYs = faceH >= 240 ? [28, faceH / 2, faceH - 28] : [28, faceH - 28];
  for (const ey of earYs) {
    g.push(`<rect x="10" y="${ey - 4}" width="14" height="8" rx="4" fill="${theme.panelBg}" stroke="${theme.rule}" stroke-width="1"/>`);
    g.push(`<rect x="${w - 24}" y="${ey - 4}" width="14" height="8" rx="4" fill="${theme.panelBg}" stroke="${theme.rule}" stroke-width="1"/>`);
  }

  // Sections
  for (const sec of hardwareDef.sections || []) {
    g.push(
      `<rect x="${sec.x}" y="10" width="${sec.width}" height="${faceH - 20}" fill="${theme.sectionBg}" stroke="${theme.lightRule}" stroke-width="1"/>`
    );
    g.push(
      `<text x="${sec.x + 8}" y="24" font-family="IBM Plex Mono, monospace" font-size="9.5" font-weight="600" letter-spacing="0.8" fill="${theme.muted}">${escapeXml(sec.label)}</text>`
    );
  }

  // Controls
  const values = unit.values || {};
  for (const ctrl of hardwareDef.controls || []) {
    const val = values[ctrl.id] !== undefined ? values[ctrl.id] : ctrl.default;
    const isHighlighted = Boolean(changedSet && changedSet.has(ctrl.id));
    if (ctrl.type === "knob") {
      g.push(renderRotaryKnobSvg(ctrl, val, theme, isHighlighted));
    } else if (ctrl.type === "switch") {
      g.push(renderSteppedSwitchSvg(ctrl, val, theme, isHighlighted));
    } else if (ctrl.type === "toggle") {
      g.push(renderToggleSvg(ctrl, val, theme, isHighlighted));
    }
  }

  g.push(`</g>`);

  // Optional footer strip for GR/VU meter & patch notes
  if (hasFooter) {
    const fy = headerH + faceH;
    g.push(
      `<rect x="0" y="${fy}" width="${w}" height="${footerH}" fill="${theme.sectionBg}" stroke="${theme.rule}" stroke-width="0.9"/>`
    );
    const metaParts = [];
    if (unit.grMeter && unit.grMeter.trim()) metaParts.push(`METER: ${unit.grMeter.trim()}`);
    if (unit.notes && unit.notes.trim()) metaParts.push(`NOTES: ${unit.notes.trim()}`);
    g.push(
      `<text x="14" y="${fy + 18}" font-family="IBM Plex Mono, monospace" font-size="10" fill="${theme.ink}">${escapeXml(metaParts.join("   |   "))}</text>`
    );
  }

  g.push(`</g>`);

  const innerSvg = g.join("\n");
  if (!standalone) {
    return { svg: innerSvg, width: w, height: totalH };
  }

  const wrapped = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${totalH}" width="${w}" height="${totalH}" role="img" aria-label="${escapeXml(title)} recall diagram">`,
    innerSvg,
    `</svg>`,
  ].join("\n");

  return { svg: wrapped, width: w, height: totalH };
}

/**
 * Render an entire .recall.json session into a crisp, ink-friendly printable
 * 19-inch rack vector SVG recall sheet (A4/Letter friendly).
 *
 * @param {object} sheet
 * @param {Map<string, object>|Record<string, object>} [hardwareRegistry]
 * @param {{ theme?: "print"|"dark", changedControlMap?: Map<string, Set<string>> }} [options]
 * @returns {string}
 */
export function renderRecallSheetSvg(sheet, hardwareRegistry = HARDWARE_BY_ID, options = {}) {
  const themeKey = options.theme === "dark" ? "dark" : "print";
  const theme = THEMES[themeKey];
  const marginX = 30;
  const innerW = 1000;
  const pageW = innerW + marginX * 2;
  const session = sheet?.session || {};

  const titleLine = [session.artist, session.song].filter(Boolean).join(" - ") || session.project || "Analog Recall Sheet";
  const revisionBadge = session.revision || "Recall Sheet";
  const metaLine1 = [
    session.project ? `Project: ${session.project}` : "",
    session.engineer ? `Engineer: ${session.engineer}` : "",
    session.studio ? `Studio: ${session.studio}` : "",
    session.date ? `Date: ${session.date}` : "",
  ]
    .filter(Boolean)
    .join("   |   ");
  const metaLine2 = [
    session.sampleRate ? `Format: ${session.sampleRate}` : "",
    session.bpm ? `BPM: ${session.bpm}` : "",
    `Units: ${Array.isArray(sheet?.rack) ? sheet.rack.length : 0}`,
  ]
    .filter(Boolean)
    .join("   |   ");

  const hasChainNotes = Boolean(session.signalChainNotes && session.signalChainNotes.trim());
  const headerH = hasChainNotes ? 124 : 102;

  let cursorY = 28 + headerH + 18;
  const unitBlocks = [];

  const rack = Array.isArray(sheet?.rack) ? sheet.rack : [];
  for (const unit of rack) {
    const def = lookupHardware(unit, hardwareRegistry);
    if (!def) {
      // Fallback box for unknown hardware IDs
      const fallbackH = 74;
      unitBlocks.push(
        `<g transform="translate(${marginX}, ${cursorY})">
  <rect x="0" y="0" width="${innerW}" height="${fallbackH}" fill="${theme.sectionBg}" stroke="${theme.ink}" stroke-width="1.4" stroke-dasharray="6 4"/>
  <text x="16" y="28" font-family="Hanken Grotesk, Helvetica, Arial, sans-serif" font-size="14" font-weight="600" fill="${theme.ink}">${escapeXml(unit.instanceLabel || unit.hardwareId)} (Unknown hardware template)</text>
  <text x="16" y="50" font-family="IBM Plex Mono, monospace" font-size="10.5" fill="${theme.muted}">hardwareId: ${escapeXml(unit.hardwareId)} | Values logged: ${Object.keys(unit.values || {}).length}</text>
</g>`
      );
      cursorY += fallbackH + 16;
      continue;
    }

    const changedControls = options.changedControlMap?.get(unit.instanceId);
    const rendered = renderUnitSvg(unit, def, {
      theme: themeKey,
      standalone: false,
      offsetY: 0,
      changedControls,
    });

    unitBlocks.push(`<g transform="translate(${marginX}, ${cursorY})">\n${rendered.svg}\n</g>`);
    cursorY += rendered.height + 18;
  }

  if (rack.length === 0) {
    unitBlocks.push(
      `<g transform="translate(${marginX}, ${cursorY})">
  <rect x="0" y="0" width="${innerW}" height="96" fill="${theme.sectionBg}" stroke="${theme.rule}" stroke-width="1.2" stroke-dasharray="6 4"/>
  <text x="${innerW / 2}" y="53" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="12" fill="${theme.muted}">No hardware units in rack yet. Add units in Recall Sheet Studio.</text>
</g>`
    );
    cursorY += 116;
  }

  const footerH = 38;
  const totalH = cursorY + footerH + 16;

  const svg = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${pageW} ${totalH}" width="${pageW}" height="${totalH}" role="img" aria-label="${escapeXml(titleLine)} analog recall sheet">`,
    `<title>${escapeXml(titleLine)} (${escapeXml(revisionBadge)})</title>`,
    `<rect x="0" y="0" width="${pageW}" height="${totalH}" fill="${theme.pageBg}"/>`,
    // Session Header Box
    `<g transform="translate(${marginX}, 28)">`,
    `<rect x="0" y="0" width="${innerW}" height="${headerH}" fill="${theme.panelBg}" stroke="${theme.ink}" stroke-width="1.8"/>`,
    `<text x="16" y="28" font-family="Hanken Grotesk, Helvetica, Arial, sans-serif" font-size="21" font-weight="600" fill="${theme.ink}">${escapeXml(titleLine)}</text>`,
    `<rect x="${innerW - 186}" y="12" width="170" height="24" fill="${theme.activeFill}"/>`,
    `<text x="${innerW - 101}" y="28" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" font-weight="600" fill="${theme.activeText}">${escapeXml(revisionBadge.toUpperCase())}</text>`,
    `<line x1="0" y1="46" x2="${innerW}" y2="46" stroke="${theme.lightRule}" stroke-width="1"/>`,
    `<text x="16" y="66" font-family="IBM Plex Mono, monospace" font-size="11" fill="${theme.ink}">${escapeXml(metaLine1 || "Open .recall.json Hardware Recall Sheet")}</text>`,
    `<text x="16" y="86" font-family="IBM Plex Mono, monospace" font-size="10.5" fill="${theme.muted}">${escapeXml(metaLine2)}</text>`,
    hasChainNotes
      ? `<text x="16" y="109" font-family="IBM Plex Mono, monospace" font-size="10" fill="${theme.ink}">SIGNAL CHAIN: ${escapeXml(session.signalChainNotes.trim())}</text>`
      : "",
    `</g>`,
    // Units
    ...unitBlocks,
    // Sheet Footer
    `<g transform="translate(${marginX}, ${cursorY + 6})">`,
    `<line x1="0" y1="0" x2="${innerW}" y2="0" stroke="${theme.rule}" stroke-width="1" stroke-dasharray="4 4"/>`,
    `<text x="0" y="22" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="${theme.muted}">Generated with Recall Sheet Studio (recall.tapetownstudio.com) | Open .recall.json v${escapeXml(sheet?.schemaVersion || "1.0.0")} | Tapetown Studio</text>`,
    `<text x="${innerW}" y="22" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="9.5" fill="${theme.muted}">Pointer sweep: -135 deg (7:30) to +135 deg (4:30)</text>`,
    `</g>`,
    `</svg>`,
  ]
    .filter(Boolean)
    .join("\n");

  return svg;
}
