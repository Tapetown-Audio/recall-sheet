# Contributing Hardware Faceplates to `recall-sheet`

Every built-in hardware unit in `@tapetown-audio/recall-sheet` is a single declarative JSON file inside `packages/core/src/library/`. Adding a new compressor, equalizer, preamp, console strip, or tape machine takes about 10 minutes and requires zero JavaScript UI code.

## Design principles

1. **Geometric, clean markings only:** Describe controls using standard engineering labels (`Input`, `Threshold`, `Attack`, `Low Boost`, `Ratio`) and generic model names (`1176 Style FET Limiting Amplifier`). Never embed trademarked manufacturer logos or copyrighted front-panel photos.
2. **Accurate studio detents:** Use real hardware steps (`0.1 / 0.3 / 1 / 3 / 10 / 30 ms`, `-12` to `+12 dB`, `20 / 30 / 60 / 100 Hz`) rather than generic `0-10` approximations when the real front panel is stepped.
3. **Clean 1000-unit coordinate canvas:** Standard 19-inch rack units use `width: 1000`. Rack ears occupy `0..34` on the left and `966..1000` on the right, leaving `x: 42..958` for sections and controls.

## Step-by-step PR checklist

1. **Fork and copy a starter file:**
   ```sh
   cp packages/core/src/library/custom-rack-1u.json packages/core/src/library/<your-unit-slug>.json
   ```
   The filename must match `"id"` (lowercase kebab-case, for example `distressor-el8.json` with `"id": "distressor-el8"`).

2. **Define metadata and sections:**
   - `format`: `"19-inch"`, `"500-series"`, `"desktop"`, or `"tape-deck"`
   - `rackUnits`: integer `1` to `6`
   - `width`: `1000` (recommended)
   - `height`: `180` to `210` for 1U, `220` to `300` for 2U/3U, `320` to `360` for 4U/tape decks
   - `sections`: array of `{ "id", "label", "x", "width" }` inside `x: 42..958`

3. **Add controls:**
   - **`knob`** (continuous rotary potentiometer, default sweep `-135 deg` at `7:30` to `+135 deg` at `4:30`):
     ```json
     {
       "id": "threshold",
       "label": "Threshold",
       "type": "knob",
       "section": "dynamics",
       "x": 120,
       "y": 106,
       "size": "md",
       "min": -20,
       "max": 20,
       "step": 0.5,
       "default": 0,
       "unit": "dB",
       "bipolar": true,
       "displayMode": "both"
     }
     ```
   - **`switch`** (stepped rotary detent selector):
     ```json
     {
       "id": "ratio",
       "label": "Ratio",
       "type": "switch",
       "section": "dynamics",
       "x": 260,
       "y": 106,
       "size": "sm",
       "options": [
         { "value": "2", "label": "2:1" },
         { "value": "4", "label": "4:1" },
         { "value": "10", "label": "10:1" }
       ],
       "default": "4"
     }
     ```
   - **`toggle`** (2-state or 3-state pushbutton or lever switch):
     ```json
     {
       "id": "comp_in",
       "label": "Comp In",
       "type": "toggle",
       "section": "dynamics",
       "x": 890,
       "y": 106,
       "states": ["OUT", "IN"],
       "default": "IN",
       "style": "pushbutton"
     }
     ```
     (`style` can be `"pushbutton"`, `"toggle"`, or `"lever"`.)

4. **Keep generous spacing between controls:**
   - Leave at least `68` units horizontally between `sm` knobs, `90` between `md` knobs, and `115` between `lg` knobs so readouts never collide on screen or in printed SVG sheets.
   - Leave at least `100` units vertically between rows.

5. **Rebuild and validate locally:**
   ```sh
   npm run build
   npm test
   ```
   `build-library.mjs` automatically runs `validateHardwareDefinition` on every JSON file in `packages/core/src/library/` and catches schema issues, invalid defaults, or duplicate control IDs.

6. **Inspect visually in the browser:**
   ```sh
   npm run dev
   ```
   Open `http://127.0.0.1:8788`, add your new unit from the dropdown, test dragging knobs and toggling switches, and inspect the **Print Sheet Preview** tab before opening your pull request.
