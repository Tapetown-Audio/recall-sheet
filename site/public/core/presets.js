import { createRackUnitInstance, createRecallSheet } from "./schema.js";
import { getHardwareDefinition } from "./library/index.js";

/**
 * Create a realistic Hybrid Mix Bus recall sheet:
 * SSL Fusion -> SSL G-Bus -> TEAC A-3440 1/4-inch tape return.
 * @returns {object}
 */
export function createHybridMixBusPreset() {
  const fusion = getHardwareDefinition("ssl-fusion");
  const gbus = getHardwareDefinition("ssl-g-bus");
  const teac = getHardwareDefinition("teac-3440");

  return createRecallSheet(
    {
      project: "Album Session",
      song: "Track 01 - Hybrid Mix Bus Example",
      artist: "Example Band",
      engineer: "Studio Engineer",
      studio: "Mix Room A",
      revision: "Mix Rev 1",
      date: "2026-12-06",
      sampleRate: "48 kHz / 24-bit",
      bpm: "124",
      signalChainNotes: "DAW Mix Bus Out 1-2 -> SSL Fusion -> SSL G-Bus -> TEAC 3440 (Ch 1-2 Repro) -> ADC In 1-2.",
    },
    [
      createRackUnitInstance(fusion, {
        instanceId: "mixbus-ssl-fusion",
        instanceLabel: "Mix Bus - SSL Fusion",
        slot: "Rack A 1-2U",
        grMeter: "HF Comp 1 dB on chorus cymbals",
        notes: "Balanced +4 dBu insert. Drive LED kissing amber on snare hits.",
        values: {
          input_trim: 1.5,
          hpf: "30",
          drive: 3.5,
          density: 4.5,
          drive_in: "IN",
          low_gain: 1.5,
          low_freq: "50",
          violet_in: "IN",
          high_gain: 2.0,
          high_freq: "12",
          hf_threshold: 4.0,
          hf_xover: 9.5,
          hf_comp_in: "IN",
          width: 1.0,
          space: 0.5,
          image_in: "IN",
          output_trim: -1.0,
          transformer_in: "IN",
          bypass: "IN",
        },
      }),
      createRackUnitInstance(gbus, {
        instanceId: "mixbus-ssl-g-bus",
        instanceLabel: "Mix Bus - SSL G-Bus",
        slot: "Rack A 3U",
        grMeter: "2-3 dB GR on chorus kick/snare",
        notes: "Return peaking around -4.5 dBFS in DAW.",
        values: {
          threshold: 2.5,
          makeup: 2.0,
          ratio: "4",
          attack: "10",
          release: "Auto",
          sc_hpf: "90",
          ext_sc: "INT",
          comp_in: "IN",
        },
      }),
      createRackUnitInstance(teac, {
        instanceId: "mixbus-teac-3440",
        instanceLabel: "Stereo Tape Print - TEAC 3440",
        slot: "Tape Cart",
        grMeter: "VU +1 to +3 dB on peaks (0 VU = 250 nWb/m)",
        notes: "Ch 1-2 stereo pair printed at 15 ips on SM911, Repro monitor to ADC.",
        values: {
          tape_speed: "15",
          pitch: 0,
          bias: "HIGH",
          eq_curve: "NAB",
          tape_formula: "SM911",
          ch1_input: 6.5,
          ch1_output: 6.0,
          ch1_sync: "REPRO",
          ch2_input: 6.5,
          ch2_output: 6.0,
          ch2_sync: "REPRO",
          ch3_input: 0,
          ch3_output: 0,
          ch3_sync: "INPUT",
          ch4_input: 0,
          ch4_output: 0,
          ch4_sync: "INPUT",
        },
      }),
    ]
  );
}

/**
 * Create a realistic Rev 2 counterpart for the Hybrid Mix Bus preset
 * (used for instant Revision Diff demonstrations).
 * @returns {object}
 */
export function createHybridMixBusRev2Preset() {
  const rev2 = createHybridMixBusPreset();
  rev2.session.revision = "Mix Rev 2";
  rev2.session.date = "2026-12-08";
  rev2.session.signalChainNotes =
    "DAW Mix Bus Out 1-2 -> SSL Fusion (tighter HF comp, louder low shelf) -> SSL G-Bus (30 ms attack) -> TEAC 3440 -> ADC In 1-2.";

  // SSL Fusion revisions
  rev2.rack[0].values.drive = 4.5;
  rev2.rack[0].values.low_gain = 2.5;
  rev2.rack[0].values.high_freq = "16";
  rev2.rack[0].values.hf_threshold = 2.0;
  rev2.rack[0].grMeter = "HF Comp 2 dB on chorus cymbals";

  // SSL G-Bus revisions
  rev2.rack[1].values.threshold = 1.5;
  rev2.rack[1].values.attack = "30";
  rev2.rack[1].values.sc_hpf = "120";
  rev2.rack[1].grMeter = "3-4 dB GR on chorus kick/snare";

  // TEAC 3440 revisions
  rev2.rack[2].values.ch1_input = 7.0;
  rev2.rack[2].values.ch2_input = 7.0;
  rev2.rack[2].notes = "Pushed input +0.5 for extra tape glue on chorus. 15 ips SM911.";

  return rev2;
}

/**
 * Create a realistic Analog Tracking Chain recall sheet:
 * 1176 FET + LA-2A Opto (Vocal) + Pultec EQP-1A (Bass) + API 550A (Snare Top).
 * @returns {object}
 */
export function createTrackingChainPreset() {
  const fet = getHardwareDefinition("1176-fet");
  const la2a = getHardwareDefinition("la-2a-opto");
  const pultec = getHardwareDefinition("pultec-eqp1a");
  const api = getHardwareDefinition("api-550a");

  return createRecallSheet(
    {
      project: "Live Room Tracking",
      song: "Track 02 - Analog Tracking Chain Example",
      artist: "Example Band",
      engineer: "Studio Engineer",
      studio: "Live Room + Control Room",
      revision: "Tracking Day 1",
      date: "2026-12-06",
      sampleRate: "96 kHz / 24-bit",
      bpm: "112",
      signalChainNotes: "Lead Vocal: Pre -> 1176 -> LA-2A. Bass DI: Pre -> Pultec EQP-1A. Snare Top: Pre -> API 550A.",
    },
    [
      createRackUnitInstance(fet, {
        instanceId: "track-vox-1176",
        instanceLabel: "Lead Vocal - 1176 FET",
        slot: "Rack B 1-2U",
        grMeter: "3-5 dB GR on loud phrases",
        notes: "Medium-slow attack (3), fast release (6) to catch vocal peaks before LA-2A.",
        values: {
          input: 28,
          output: 24,
          attack: 3,
          release: 6,
          ratio: "4",
          meter: "GR",
          comp_in: "IN",
        },
      }),
      createRackUnitInstance(la2a, {
        instanceId: "track-vox-la2a",
        instanceLabel: "Lead Vocal - LA-2A Opto",
        slot: "Rack B 3-5U",
        grMeter: "2-3 dB smooth GR",
        notes: "Patched post-1176 via TT patchbay rows C4 -> D4.",
        values: {
          limit_compress: "COMP",
          gain: 44,
          peak_reduction: 38,
          meter: "GR",
          emphasis: 10,
          unit_in: "IN",
        },
      }),
      createRackUnitInstance(pultec, {
        instanceId: "track-bass-pultec",
        instanceLabel: "Bass - Pultec EQP-1A",
        slot: "Rack B 6-8U",
        grMeter: "N/A (Passive tube EQ)",
        notes: "60 Hz simultaneous boost/atten trick for tight sub weight without mud.",
        values: {
          low_boost: 4.5,
          low_atten: 3.0,
          low_freq: "60",
          bandwidth: 4.5,
          high_boost: 2.0,
          high_freq: "3",
          high_atten: 0,
          atten_sel: "10",
          eq_in: "IN",
        },
      }),
      createRackUnitInstance(api, {
        instanceId: "track-snare-api550a",
        instanceLabel: "Snare Top - API 550A",
        slot: "500 Rack Slot 2",
        grMeter: "N/A (500-series EQ)",
        notes: "+2 dB body at 200 Hz, +4 dB crack at 5 kHz, band-pass filter out.",
        values: {
          lf_freq: "200",
          lf_gain: "+2",
          lf_shape: "PEAK",
          mf_freq: "1.5",
          mf_gain: "0",
          hf_freq: "5",
          hf_gain: "+4",
          hf_shape: "SHELF",
          filter_in: "OUT",
          eq_in: "IN",
        },
      }),
    ]
  );
}

export const BUILT_IN_PRESETS = Object.freeze([
  {
    id: "hybrid-mix-bus",
    name: "Hybrid Mix Bus (SSL Fusion + G-Bus + TEAC 3440)",
    description: "Stereo hybrid mix bus chain into 1/4-inch tape.",
    create: createHybridMixBusPreset,
  },
  {
    id: "tracking-chain",
    name: "Tracking Chain (1176 + LA-2A + Pultec + API 550A)",
    description: "Classic vocal, bass, and snare outboard tracking rack.",
    create: createTrackingChainPreset,
  },
]);

/**
 * Create a deep-copied built-in preset recall sheet by id.
 * @param {string} presetId
 * @returns {object | null}
 */
export function createPresetSheet(presetId) {
  if (presetId === "hybrid-mix-bus-rev2") return createHybridMixBusRev2Preset();
  const match = BUILT_IN_PRESETS.find((p) => p.id === presetId);
  return match ? match.create() : null;
}
