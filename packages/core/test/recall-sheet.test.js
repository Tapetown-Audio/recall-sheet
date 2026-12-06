import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_START_ANGLE,
  DEFAULT_END_ANGLE,
  HARDWARE_LIBRARY,
  HARDWARE_BY_ID,
  getHardwareDefinition,
  listHardwareDefinitions,
  validateHardwareDefinition,
  validateRecallSheet,
  serializeRecallJson,
  parseRecallJson,
  snapKnobValue,
  angleToClockFace,
  controlValueToAngle,
  formatControlValue,
  createRecallSheet,
  createRackUnitInstance,
  createHybridMixBusPreset,
  createHybridMixBusRev2Preset,
  createTrackingChainPreset,
  createPresetSheet,
  diffRecallSheets,
  formatDiffText,
  formatDiffMarkdown,
  escapeXml,
  renderUnitSvg,
  renderRecallSheetSvg,
  formatRecallMarkdown,
  formatRecallText,
} from "../src/index.js";

test("all 8 built-in hardware definitions exist and pass strict validation", () => {
  const expectedIds = [
    "ssl-fusion",
    "ssl-g-bus",
    "teac-3440",
    "1176-fet",
    "la-2a-opto",
    "pultec-eqp1a",
    "api-550a",
    "custom-rack-1u",
  ];

  assert.equal(HARDWARE_LIBRARY.length, 8);
  assert.equal(listHardwareDefinitions().length, 8);

  for (const id of expectedIds) {
    const def = getHardwareDefinition(id);
    assert.ok(def, `Missing hardware definition: ${id}`);
    const res = validateHardwareDefinition(def);
    assert.equal(res.valid, true, `Validation failed for ${id}: ${res.errors.join("; ")}`);
    assert.equal(res.errors.length, 0);

    // Verify all controls stay inside active 19-inch faceplate area (between rack ears 34..966)
    for (const ctrl of def.controls) {
      assert.ok(ctrl.x >= 42 && ctrl.x <= def.width - 42, `${id}.${ctrl.id} x out of bounds: ${ctrl.x}`);
      assert.ok(ctrl.y >= 32 && ctrl.y <= def.height - 20, `${id}.${ctrl.id} y out of bounds: ${ctrl.y}`);
    }
  }
});

test("authentic studio hardware details are faithfully represented", () => {
  const gbus = getHardwareDefinition("ssl-g-bus");
  const attackOpts = gbus.controls.find((c) => c.id === "attack").options.map((o) => o.value);
  assert.deepEqual(attackOpts, ["0.1", "0.3", "1", "3", "10", "30"]);
  const releaseOpts = gbus.controls.find((c) => c.id === "release").options.map((o) => o.value);
  assert.deepEqual(releaseOpts, ["0.1", "0.3", "0.6", "1.2", "Auto"]);
  const ratioOpts = gbus.controls.find((c) => c.id === "ratio").options.map((o) => o.value);
  assert.deepEqual(ratioOpts, ["2", "4", "10"]);

  const fet = getHardwareDefinition("1176-fet");
  const fetRatios = fet.controls.find((c) => c.id === "ratio").options.map((o) => o.value);
  assert.deepEqual(fetRatios, ["4", "8", "12", "20", "ALL"]);

  const pultec = getHardwareDefinition("pultec-eqp1a");
  const lowFreqs = pultec.controls.find((c) => c.id === "low_freq").options.map((o) => o.value);
  assert.deepEqual(lowFreqs, ["20", "30", "60", "100"]);
  const highFreqs = pultec.controls.find((c) => c.id === "high_freq").options.map((o) => o.value);
  assert.deepEqual(highFreqs, ["3", "4", "5", "8", "10", "12", "16"]);
  const attenSel = pultec.controls.find((c) => c.id === "atten_sel").options.map((o) => o.value);
  assert.deepEqual(attenSel, ["5", "10", "20"]);

  const teac = getHardwareDefinition("teac-3440");
  const speedOpts = teac.controls.find((c) => c.id === "tape_speed").options.map((o) => o.value);
  assert.deepEqual(speedOpts, ["7.5", "15"]);
  const ch1Sync = teac.controls.find((c) => c.id === "ch1_sync").states;
  assert.deepEqual(ch1Sync, ["REPRO", "SYNC", "INPUT"]);

  const api = getHardwareDefinition("api-550a");
  const lfGain = api.controls.find((c) => c.id === "lf_gain").options.map((o) => o.value);
  assert.equal(lfGain[0], "-12");
  assert.equal(lfGain[lfGain.length - 1], "+12");
});

test("rotary potentiometer angle sweep (-135 to +135 deg) and clock-face formatting", () => {
  assert.equal(DEFAULT_START_ANGLE, -135);
  assert.equal(DEFAULT_END_ANGLE, 135);

  const knob = { id: "drive", label: "Drive", type: "knob", min: 0, max: 10, step: 0.5, default: 5, displayMode: "both" };
  assert.equal(controlValueToAngle(knob, 0), -135);
  assert.equal(controlValueToAngle(knob, 5), 0);
  assert.equal(controlValueToAngle(knob, 10), 135);

  assert.equal(angleToClockFace(-135), "7:30");
  assert.equal(angleToClockFace(-90), "9:00");
  assert.equal(angleToClockFace(0), "12:00");
  assert.equal(angleToClockFace(90), "3:00");
  assert.equal(angleToClockFace(135), "4:30");

  assert.equal(snapKnobValue(3.74, knob), 3.5);
  assert.equal(snapKnobValue(3.76, knob), 4);
  assert.equal(snapKnobValue(99, knob), 10);
  assert.equal(snapKnobValue(-5, knob), 0);

  assert.equal(formatControlValue(knob, 5), "5.0 (12:00)");
  assert.equal(formatControlValue(knob, 5, { compact: true }), "5.0");
});

test("built-in studio presets validate cleanly and survive .recall.json roundtrip", () => {
  for (const presetId of ["hybrid-mix-bus", "hybrid-mix-bus-rev2", "tracking-chain"]) {
    const sheet = createPresetSheet(presetId);
    assert.ok(sheet, `Preset ${presetId} missing`);

    const validation = validateRecallSheet(sheet, HARDWARE_BY_ID);
    assert.equal(validation.valid, true, `${presetId} errors: ${validation.errors.join("; ")}`);
    assert.equal(validation.warnings.length, 0, `${presetId} warnings: ${validation.warnings.join("; ")}`);

    const serialized = serializeRecallJson(sheet);
    const { sheet: parsed, warnings } = parseRecallJson(serialized, HARDWARE_BY_ID);
    assert.equal(warnings.length, 0);
    assert.deepEqual(parsed, sheet);
  }
});

test("validateRecallSheet catches malformed JSON, out-of-range knobs, and invalid switch options", () => {
  assert.throws(() => parseRecallJson("{ broken json", HARDWARE_BY_ID), /Invalid JSON/);

  const badSheet = createHybridMixBusPreset();
  badSheet.rack[0].values.drive = 99; // max is 10
  badSheet.rack[1].values.ratio = "99:1"; // invalid switch option
  badSheet.rack[1].values.comp_in = "MAYBE"; // invalid toggle state

  const check = validateRecallSheet(badSheet, HARDWARE_BY_ID);
  assert.equal(check.valid, false);
  assert.ok(check.errors.some((e) => e.includes("drive")));
  assert.ok(check.errors.some((e) => e.includes("ratio")));
  assert.ok(check.errors.some((e) => e.includes("comp_in")));
});

test("diffRecallSheets produces exact Hardware Change List for Mix Rev 1 vs Rev 2", () => {
  const rev1 = createHybridMixBusPreset();
  const rev2 = createHybridMixBusRev2Preset();

  // Identical sheet comparison reports zero changes
  const noDiff = diffRecallSheets(rev1, rev1, HARDWARE_BY_ID);
  assert.equal(noDiff.summary.hasChanges, false);
  assert.equal(noDiff.summary.totalChangedControls, 0);

  // Add a Pultec in Rev 2 and remove nothing to verify added unit reporting
  const pultec = getHardwareDefinition("pultec-eqp1a");
  rev2.rack.push(
    createRackUnitInstance(pultec, {
      instanceId: "mixbus-pultec-added",
      instanceLabel: "Master Air - Pultec EQP-1A",
      slot: "Rack A 4-6U",
    })
  );

  const diff = diffRecallSheets(rev1, rev2, HARDWARE_BY_ID);
  assert.equal(diff.summary.hasChanges, true);
  assert.equal(diff.summary.totalAddedUnits, 1);
  assert.equal(diff.summary.totalRemovedUnits, 0);
  assert.equal(diff.summary.totalModifiedUnits, 3);
  assert.equal(diff.summary.totalChangedControls, 9);

  // Verify SSL Fusion drive moved 3.5 -> 4.5 (+1.0)
  const fusionDiff = diff.unitChanges.find((u) => u.hardwareId === "ssl-fusion");
  assert.ok(fusionDiff);
  const driveChange = fusionDiff.controlChanges.find((c) => c.controlId === "drive");
  assert.ok(driveChange);
  assert.equal(driveChange.beforeRaw, 3.5);
  assert.equal(driveChange.afterRaw, 4.5);
  assert.equal(driveChange.delta, 1);
  assert.equal(driveChange.deltaText, "+1.0");

  // Verify SSL G-Bus attack moved 10 ms -> 30 ms
  const gbusDiff = diff.unitChanges.find((u) => u.hardwareId === "ssl-g-bus");
  const attackChange = gbusDiff.controlChanges.find((c) => c.controlId === "attack");
  assert.equal(attackChange.beforeFormatted, "10 ms");
  assert.equal(attackChange.afterFormatted, "30 ms");

  // Verify text and Markdown diff formatters
  const textOut = formatDiffText(diff);
  assert.ok(textOut.includes("HARDWARE CHANGE LIST: Mix Rev 1 -> Mix Rev 2"));
  assert.ok(textOut.includes("ADDED UNITS:"));
  assert.ok(textOut.includes("Master Air - Pultec EQP-1A"));
  assert.ok(textOut.includes("Attack: 10 ms -> 30 ms"));

  const mdOut = formatDiffMarkdown(diff);
  assert.ok(mdOut.includes("## Hardware Change List: Mix Rev 1 -> Mix Rev 2"));
  assert.ok(mdOut.includes("| Drive |"));
  assert.ok(mdOut.includes("| +1.0 |"));
});

test("diffRecallSheets detects removed units and bypass/meter/notes changes", () => {
  const before = createTrackingChainPreset();
  const after = createTrackingChainPreset();
  after.rack.pop(); // remove API 550A
  after.rack[0].bypassed = true;
  after.rack[0].grMeter = "Bypassed for verse";

  const diff = diffRecallSheets(before, after, HARDWARE_BY_ID);
  assert.equal(diff.summary.totalRemovedUnits, 1);
  assert.equal(diff.removedUnits[0].hardwareId, "api-550a");
  const fetChanges = diff.unitChanges.find((u) => u.hardwareId === "1176-fet");
  assert.ok(fetChanges.metaChanges.some((m) => m.field === "bypassed" && m.after === "BYPASSED"));
  assert.ok(fetChanges.metaChanges.some((m) => m.field === "grMeter"));
});

test("renderRecallSheetSvg generates crisp printable SVG with accurate angles and strict XML escaping", () => {
  const sheet = createHybridMixBusPreset();
  sheet.session.song = `Track <01> & "Raw" 'Mix'`;
  sheet.rack[0].notes = `Inject <script>alert("xss")</script> & check 'quotes'`;
  sheet.rack[1].bypassed = true;

  const printSvg = renderRecallSheetSvg(sheet, HARDWARE_BY_ID, { theme: "print" });
  assert.ok(printSvg.startsWith(`<?xml version="1.0" encoding="UTF-8"?>`));
  assert.ok(printSvg.includes(`<svg xmlns="http://www.w3.org/2000/svg"`));
  assert.ok(printSvg.includes(`fill="#ffffff"`));
  assert.ok(printSvg.includes(`BYPASSED`));

  // Strict XML escaping checks
  assert.ok(!printSvg.includes(`<script>`), "Unescaped script tag found in SVG");
  assert.ok(printSvg.includes(`&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;`));
  assert.ok(printSvg.includes(`Track &lt;01&gt; &amp; &quot;Raw&quot; &apos;Mix&apos;`));

  // Verify dark theme and changed control highlight halo
  const changedMap = new Map([["mixbus-ssl-fusion", new Set(["drive"])]]);
  const darkSvg = renderRecallSheetSvg(sheet, HARDWARE_BY_ID, {
    theme: "dark",
    changedControlMap: changedMap,
  });
  assert.ok(darkSvg.includes(`fill="#000000"`));
  assert.ok(darkSvg.includes(`stroke="#f0c164"`));

  // Standalone unit SVG rendering for custom template
  const customDef = getHardwareDefinition("custom-rack-1u");
  const customUnit = createRackUnitInstance(customDef, { instanceLabel: "Custom Preamp" });
  const unitSvg = renderUnitSvg(customUnit, customDef);
  assert.ok(unitSvg.svg.includes(`Custom Preamp`));
  assert.ok(unitSvg.svg.includes(`data-angle="0.0"`)); // default 5 out of 0..10 = 12:00 (0.0 deg)

  // escapeXml utility sanity
  assert.equal(escapeXml(`<a & "b" 'c'>`), `&lt;a &amp; &quot;b&quot; &apos;c&apos;&gt;`);
});

test("formatRecallMarkdown and formatRecallText produce clean structured session summaries", () => {
  const sheet = createTrackingChainPreset();

  const md = formatRecallMarkdown(sheet, HARDWARE_BY_ID);
  assert.ok(md.includes("# Example Band - Track 02 - Analog Tracking Chain Example"));
  assert.ok(md.includes("## 1. Lead Vocal - 1176 FET [Rack B 1-2U]"));
  assert.ok(md.includes("| Ratio | 4:1 |"));
  assert.ok(md.includes("## 3. Bass - Pultec EQP-1A [Rack B 6-8U]"));
  assert.ok(md.includes("## 4. Snare Top - API 550A [500 Rack Slot 2]"));

  const txt = formatRecallText(sheet, HARDWARE_BY_ID);
  assert.ok(txt.includes("ANALOG RECALL SHEET:"));
  assert.ok(txt.includes("1. Lead Vocal - 1176 FET [Rack B 1-2U]"));
  assert.ok(txt.includes("- Low CPS: 60 Hz"));
  assert.ok(txt.includes("- HF Gain: +4 dB"));
});

test("empty recall sheet renders cleanly in SVG, Markdown, and text without throwing", () => {
  const empty = createRecallSheet({ song: "Blank Session" }, []);
  const svg = renderRecallSheetSvg(empty, HARDWARE_BY_ID);
  assert.ok(svg.includes("No hardware units in rack yet"));
  const md = formatRecallMarkdown(empty, HARDWARE_BY_ID);
  assert.ok(md.includes("_No hardware units logged._"));
  const txt = formatRecallText(empty, HARDWARE_BY_ID);
  assert.ok(txt.includes("Blank Session"));
});

test("no two controls overlap on any built-in hardware faceplate", () => {
  for (const def of HARDWARE_LIBRARY) {
    for (let i = 0; i < def.controls.length; i++) {
      for (let j = i + 1; j < def.controls.length; j++) {
        const a = def.controls[i];
        const b = def.controls[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        assert.ok(
          dist >= 60,
          `${def.id}: controls "${a.id}" (${a.x},${a.y}) and "${b.id}" (${b.x},${b.y}) are too close (${dist.toFixed(1)}px)`
        );
      }
    }
  }
});

test("embedded customHardware survives .recall.json roundtrip, diff, and SVG rendering", () => {
  const baseCustom = structuredClone(getHardwareDefinition("custom-rack-1u"));
  baseCustom.controls[0].label = "Preamp Gain";
  baseCustom.controls[1].label = "Output Pad";

  const unit = createRackUnitInstance(baseCustom, {
    instanceId: "custom-pre-1",
    instanceLabel: "Neve 1073 Style Pre",
    customHardware: baseCustom,
    values: { param_1: 7.5, param_2: 3.0 },
  });

  const sheetA = createRecallSheet({ song: "Custom Test", revision: "Rev 1" }, [unit]);
  const serialized = serializeRecallJson(sheetA);
  const { sheet: parsed, warnings } = parseRecallJson(serialized, HARDWARE_BY_ID);
  assert.equal(warnings.length, 0);
  assert.equal(parsed.rack[0].customHardware.controls[0].label, "Preamp Gain");

  const svg = renderRecallSheetSvg(parsed, HARDWARE_BY_ID, { theme: "print" });
  assert.ok(svg.includes("PREAMP GAIN"));
  assert.ok(svg.includes("OUTPUT PAD"));

  // Diff fallback matching when instanceId differs but hardwareId + instanceLabel match
  const sheetB = structuredClone(parsed);
  sheetB.session.revision = "Rev 2";
  sheetB.rack[0].instanceId = "custom-pre-renamed-id";
  sheetB.rack[0].values.param_1 = 8.5;

  const diff = diffRecallSheets(parsed, sheetB, HARDWARE_BY_ID);
  assert.equal(diff.summary.totalAddedUnits, 0);
  assert.equal(diff.summary.totalRemovedUnits, 0);
  assert.equal(diff.summary.totalChangedControls, 1);
  assert.equal(diff.unitChanges[0].controlChanges[0].label, "Preamp Gain");
  assert.equal(diff.unitChanges[0].controlChanges[0].deltaText, "+1.0");
});
