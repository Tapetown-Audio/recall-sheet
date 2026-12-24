# recall-sheet (`@tapetown-audio/recall-sheet`)

A recall sheet is a record of every knob and switch on your outboard gear, so you can set it back up when a mix needs a change weeks later. Use it at [recall.tapetownstudio.com](https://recall.tapetownstudio.com/).

Open `.recall.json` format, studio hardware faceplate library, Mix Rev 1 vs. Rev 2 diff engine, and printable 19-inch rack vector SVG generator by [Tapetown Studio](https://www.tapetownstudio.com/).

Live web app target: `https://recall.tapetownstudio.com/` (100% browser-local, zero accounts, zero uploads, zero tracking).

## Why this exists

Hybrid mixing and mastering engineers rely on analog compressors, equalizers, and tape machines, yet recalling a mix weeks later still falls back to dark phone photos or subscription-locked apps.

`recall-sheet` stores every outboard setting as a plain, git-friendly `.recall.json` file right inside your DAW project folder. You can log continuous pots by both scale value and clock-face angle (`-135 deg` at `7:30` through `12:00` to `+135 deg` at `4:30`), lock stepped switches to exact ratios, frequencies, and time constants, compare two mix revisions into an exact Hardware Change List, and print crisp ink-friendly white-paper SVG/PDF recall sheets.

## Built-in studio hardware library (8 units)

| ID | Unit | Format | Highlights |
| :--- | :--- | :--- | :--- |
| `ssl-fusion` | SSL Fusion Style Stereo Colour | 2U / 19-inch | Input/Output trim, HPF, Vintage Drive, Violet EQ, HF Compressor, Stereo Image, Transformer, bypass toggles |
| `ssl-g-bus` | SSL G-Series Style Stereo Bus Compressor | 1U / 19-inch | Threshold, Make-Up, Ratio (2/4/10), Attack (0.1/0.3/1/3/10/30 ms), Release (0.1/0.3/0.6/1.2/Auto), SC HPF, In/Out |
| `teac-3440` | TEAC A-3440 Style 4-Track Tape Machine | 4U / Tape Deck | 7.5/15 ips speed, Pitch, Bias/EQ, Tape Formula, Ch 1-4 Input/Output trims, Ch 1-4 Simul-Sync (`REPRO`/`SYNC`/`INPUT`) |
| `1176-fet` | 1176 Style FET Limiting Amplifier | 2U / 19-inch | Input, Output, Attack 1-7, Release 1-7, Ratio (4/8/12/20/ALL), Meter (GR/+4/+8), In/Out |
| `la-2a-opto` | LA-2A Style Optical Leveling Amplifier | 3U / 19-inch | Limit/Compress, Gain, Peak Reduction, Meter (+10/GR/+4), Emphasis, Unit In |
| `pultec-eqp1a` | Pultec EQP-1A Style Program Equalizer | 3U / 19-inch | Low Freq (20/30/60/100 Hz), Low Boost/Atten, Bandwidth, High Freq (3-16 kHz), High Boost/Atten, Atten Sel (5/10/20 kHz), In/Out |
| `api-550a` | API 550A Style 3-Band Stepped EQ | 1U / 500-series | 3-band stepped frequencies & +/-12 dB detented gain, LF/HF Peak/Shelf toggles, 50-15k filter, In/Out |
| `custom-rack-1u` | Custom 1U / 500-Series Unit | 1U / 19-inch | Generic 6-knob + Mode + Bypass template with inline label customization |

Want your favorite outboard unit in the built-in library? See [CONTRIBUTING_GEAR.md](./CONTRIBUTING_GEAR.md) to add a unit in one JSON file via GitHub PR.

## Quick start (Node ESM library)

Zero runtime dependencies. Pure ES Modules with full TypeScript `.d.ts` definitions.

```js
import {
  HARDWARE_BY_ID,
  createHybridMixBusPreset,
  createHybridMixBusRev2Preset,
  diffRecallSheets,
  formatDiffText,
  renderRecallSheetSvg,
  serializeRecallJson,
  parseRecallJson,
} from "@tapetown-audio/recall-sheet";

const rev1 = createHybridMixBusPreset();
const rev2 = createHybridMixBusRev2Preset();

// Save portable .recall.json inside your DAW folder
const json = serializeRecallJson(rev1);
const { sheet } = parseRecallJson(json, HARDWARE_BY_ID);

// Compute exact Hardware Change List between Mix Rev 1 and Rev 2
const diff = diffRecallSheets(sheet, rev2, HARDWARE_BY_ID);
console.log(formatDiffText(diff));

// Generate crisp white-paper printable 19-inch rack vector SVG
const svg = renderRecallSheetSvg(rev2, HARDWARE_BY_ID, { theme: "print" });
```

## Local development

```sh
npm run build   # Builds hardware library index & syncs ESM core into site/public/core/
npm test        # Runs Node native unit tests (node --test)
npm run dev     # Builds and starts local preview server on http://127.0.0.1:8788
```

## Repository layout

- `packages/core/` (`@tapetown-audio/recall-sheet`): Open `.recall.json` schema, validator, 8 declarative JSON hardware definitions (`src/library/*.json`), revision diff engine (`src/diff.js`), vector SVG generator (`src/svg.js`), Markdown/text report formatters (`src/report.js`), and unit tests.
- `site/`: Static Cloudflare Workers web studio (`recall.tapetownstudio.com`) with tactile rotary knobs, presets, revision diff view, SVG export, and clean white-paper `@media print` output.
- `CONTRIBUTING_GEAR.md`: Step-by-step guide for contributing new hardware faceplates via GitHub pull request.
- `DEPLOY_CHECKLIST.md`: Cloudflare Workers and DNS checklist (held behind explicit human publish gate).

## About Tapetown Studio

Built by Rasmus Bredvig (producer and mixing engineer) and Gustav Scheel (mixing and mastering engineer) at [Tapetown Studio](https://www.tapetownstudio.com/): mix studio in central Aarhus (open and operating), recording studio on Djursland, and building [The Reserve](https://thereserve.dk/) at Friland on Djursland inside Mols Bjerge National Park (about 30 minutes from Aarhus, under 10 minutes from Aarhus Airport), opening in 2027.

Mastering at Tapetown Studio is handled in-house (Gustav Scheel), and with Emil Thomsen at ET Mastering.

## License

MIT. See [LICENSE](./LICENSE).
