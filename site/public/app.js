import {
  DEFAULT_END_ANGLE,
  DEFAULT_START_ANGLE,
  HARDWARE_BY_ID,
  HARDWARE_LIBRARY,
  angleToClockFace,
  controlValueToAngle,
  createDefaultValues,
  createHybridMixBusPreset,
  createHybridMixBusRev2Preset,
  createRackUnitInstance,
  createRecallSheet,
  createTrackingChainPreset,
  diffRecallSheets,
  formatControlValue,
  formatDiffMarkdown,
  formatDiffText,
  formatRecallMarkdown,
  getHardwareDefinition,
  getOptionLabel,
  getOptionValue,
  parseRecallJson,
  renderRecallSheetSvg,
  serializeRecallJson,
  snapKnobValue,
} from "./core/index.js";

const STORAGE_KEY = "tapetown_recall_sheet_draft_v1";

const state = {
  sheet: loadInitialSheet(),
  activeTab: "rack",
  previewTheme: "print",
  openCustomDrawers: new Set(),
  diffBefore: null,
  diffAfter: null,
  lastDiff: null,
};

let toastTimer = null;

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadInitialSheet() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const { sheet } = parseRecallJson(raw, HARDWARE_BY_ID);
      return sheet;
    }
  } catch {
    // Fall back cleanly to default preset
  }
  return createHybridMixBusPreset();
}

function persistDraft() {
  try {
    localStorage.setItem(STORAGE_KEY, serializeRecallJson(state.sheet));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function showToast(message, isError = false) {
  const el = document.getElementById("status-toast");
  if (!el) return;
  el.textContent = message;
  el.classList.toggle("is-error", isError);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.textContent = "";
    el.classList.remove("is-error");
  }, 4200);
}

function resolveHardware(unit) {
  if (unit.customHardware) return unit.customHardware;
  return getHardwareDefinition(unit.hardwareId);
}

function slugifyFilename(str) {
  return (
    String(str || "recall-sheet")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "recall-sheet"
  );
}

function downloadBlob(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copyText(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`Copied ${label} to clipboard.`);
  } catch {
    showToast(`Clipboard blocked. Use Download instead.`, true);
  }
}

function polar(r, angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Number((Math.sin(rad) * r).toFixed(2)),
    y: Number((-Math.cos(rad) * r).toFixed(2)),
  };
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isToggleActive(ctrl, value) {
  const states = Array.isArray(ctrl.states) ? ctrl.states : ["OUT", "IN"];
  const idx = states.indexOf(String(value));
  if (states.length === 2) return idx === 1;
  return idx === 0;
}

function isToggleMid(ctrl, value) {
  const states = Array.isArray(ctrl.states) ? ctrl.states : ["OUT", "IN"];
  return states.length === 3 && states.indexOf(String(value)) === 1;
}

function syncSessionInputs() {
  const inputs = document.querySelectorAll("[data-session-field]");
  for (const input of inputs) {
    const key = input.dataset.sessionField;
    input.value = state.sheet.session[key] ?? "";
  }
}

function buildKnobSvg(ctrl, angle) {
  const start = Number.isFinite(ctrl.startAngle) ? ctrl.startAngle : DEFAULT_START_ANGLE;
  const end = Number.isFinite(ctrl.endAngle) ? ctrl.endAngle : DEFAULT_END_ANGLE;
  const r = 24;
  const ticks = [];
  const tickCount = 11;
  for (let i = 0; i < tickCount; i++) {
    const a = start + (i / (tickCount - 1)) * (end - start);
    const major = i === 0 || i === tickCount - 1 || Math.abs(a) < 0.5;
    const p1 = polar(r + 3.5, a);
    const p2 = polar(r + (major ? 8.5 : 6.2), a);
    ticks.push(
      `<line x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" stroke="${major ? "#cfcfcf" : "#5e5e5e"}" stroke-width="${major ? 1.5 : 1}"/>`
    );
  }
  return `<svg viewBox="-36 -36 72 72" aria-hidden="true">
    ${ticks.join("")}
    <circle class="dial-ring" cx="0" cy="0" r="${r}" fill="#141414" stroke="#b5b5b5" stroke-width="1.8"/>
    <circle cx="0" cy="0" r="5" fill="none" stroke="#3a3a3a" stroke-width="1"/>
    <g class="dial-rotor" transform="rotate(${angle.toFixed(1)})">
      <line class="dial-pointer" x1="0" y1="-3" x2="0" y2="-${r - 2.5}" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round"/>
    </g>
  </svg>`;
}

function buildSwitchSvg(ctrl, value, angle) {
  const start = Number.isFinite(ctrl.startAngle) ? ctrl.startAngle : DEFAULT_START_ANGLE;
  const end = Number.isFinite(ctrl.endAngle) ? ctrl.endAngle : DEFAULT_END_ANGLE;
  const options = Array.isArray(ctrl.options) ? ctrl.options : [];
  const activeVal = String(value);
  const r = 22;

  const dots = options.map((opt, idx) => {
    const ratio = options.length > 1 ? idx / (options.length - 1) : 0.5;
    const a = start + ratio * (end - start);
    const pt = polar(r + 7.5, a);
    const active = getOptionValue(opt) === activeVal;
    return `<circle class="detent-dot" data-opt-val="${escapeHtml(getOptionValue(opt))}" cx="${pt.x}" cy="${pt.y}" r="${active ? 3 : 1.8}" fill="${active ? "#ffffff" : "#5e5e5e"}"/>`;
  });

  return `<svg viewBox="-36 -36 72 72" aria-hidden="true">
    ${dots.join("")}
    <circle class="dial-ring" cx="0" cy="0" r="${r}" fill="#141414" stroke="#9e9e9e" stroke-width="1.6"/>
    <g class="dial-rotor" transform="rotate(${angle.toFixed(1)})">
      <line class="dial-pointer" x1="0" y1="8" x2="0" y2="-${r - 2}" stroke="#ffffff" stroke-width="3.2" stroke-linecap="square"/>
    </g>
    <circle cx="0" cy="0" r="3.4" fill="#ffffff"/>
  </svg>`;
}

function buildMiniDialSvg(angle) {
  const r = 11;
  const p = polar(r - 1.5, angle);
  return `<svg width="28" height="28" viewBox="-14 -14 28 28" aria-hidden="true">
    <circle cx="0" cy="0" r="${r}" fill="#121212" stroke="#9a9a9a" stroke-width="1.3"/>
    <line x1="0" y1="0" x2="${p.x}" y2="${p.y}" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

function createKnobControlElement(unit, ctrl) {
  const wrap = document.createElement("div");
  wrap.className = "hw-ctrl";
  wrap.dataset.controlId = ctrl.id;

  const label = document.createElement("div");
  label.className = "hw-ctrl-label";
  label.textContent = ctrl.label;
  wrap.appendChild(label);

  const rawVal = unit.values[ctrl.id] !== undefined ? unit.values[ctrl.id] : ctrl.default;
  const initialVal = snapKnobValue(rawVal, ctrl);
  const initialAngle = controlValueToAngle(ctrl, initialVal);

  const dial = document.createElement("div");
  dial.className = `knob-dial size-${ctrl.size || "md"}`;
  dial.tabIndex = 0;
  dial.setAttribute("role", "slider");
  dial.setAttribute("aria-label", `${unit.instanceLabel} ${ctrl.label}`);
  dial.setAttribute("aria-valuemin", String(ctrl.min));
  dial.setAttribute("aria-valuemax", String(ctrl.max));
  dial.setAttribute("aria-valuenow", String(initialVal));
  dial.setAttribute("aria-valuetext", formatControlValue(ctrl, initialVal));
  dial.title = `${ctrl.label}: drag up/down, Shift+drag fine, scroll wheel, double-click to reset`;
  dial.innerHTML = buildKnobSvg(ctrl, initialAngle);
  wrap.appendChild(dial);

  const readoutRow = document.createElement("div");
  readoutRow.className = "knob-readout-row";

  const valBtn = document.createElement("button");
  valBtn.type = "button";
  valBtn.className = "knob-val-btn";
  valBtn.textContent = formatControlValue(ctrl, initialVal, { compact: true });
  valBtn.title = "Click to type exact value";

  const clockSpan = document.createElement("span");
  clockSpan.className = "knob-clock";
  clockSpan.textContent = angleToClockFace(initialAngle);

  readoutRow.appendChild(valBtn);
  readoutRow.appendChild(clockSpan);
  wrap.appendChild(readoutRow);

  const applyValue = (nextVal, save = true) => {
    const snapped = snapKnobValue(nextVal, ctrl);
    unit.values[ctrl.id] = snapped;
    const angle = controlValueToAngle(ctrl, snapped);
    const rotor = dial.querySelector(".dial-rotor");
    if (rotor) rotor.setAttribute("transform", `rotate(${angle.toFixed(1)})`);
    valBtn.textContent = formatControlValue(ctrl, snapped, { compact: true });
    clockSpan.textContent = angleToClockFace(angle);
    dial.setAttribute("aria-valuenow", String(snapped));
    dial.setAttribute("aria-valuetext", formatControlValue(ctrl, snapped));
    if (save) persistDraft();
  };

  // Smooth vertical drag with Shift fine-adjust
  let dragging = false;
  let startY = 0;
  let startVal = initialVal;

  dial.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    startY = e.clientY;
    startVal = Number(unit.values[ctrl.id] ?? ctrl.default);
    dial.classList.add("is-dragging");
    dial.setPointerCapture(e.pointerId);
    dial.focus();
  });

  dial.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dy = startY - e.clientY;
    const span = ctrl.max - ctrl.min;
    const sensitivity = e.shiftKey ? 520 : 145;
    const nextVal = startVal + (dy / sensitivity) * span;
    applyValue(nextVal, false);
  });

  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    dial.classList.remove("is-dragging");
    try {
      dial.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture already released
    }
    persistDraft();
  };
  dial.addEventListener("pointerup", endDrag);
  dial.addEventListener("pointercancel", endDrag);

  // Mouse wheel step
  dial.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1 : -1;
      const cur = Number(unit.values[ctrl.id] ?? ctrl.default);
      applyValue(cur + dir * ctrl.step, true);
    },
    { passive: false }
  );

  // Double-click reset to hardware default
  dial.addEventListener("dblclick", () => {
    applyValue(ctrl.default, true);
    showToast(`Reset ${ctrl.label} to ${formatControlValue(ctrl, ctrl.default, { compact: true })}.`);
  });

  // Keyboard navigation
  dial.addEventListener("keydown", (e) => {
    const cur = Number(unit.values[ctrl.id] ?? ctrl.default);
    if (e.key === "ArrowUp" || e.key === "ArrowRight") {
      e.preventDefault();
      applyValue(cur + ctrl.step, true);
    } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
      e.preventDefault();
      applyValue(cur - ctrl.step, true);
    } else if (e.key === "PageUp") {
      e.preventDefault();
      applyValue(cur + ctrl.step * 5, true);
    } else if (e.key === "PageDown") {
      e.preventDefault();
      applyValue(cur - ctrl.step * 5, true);
    } else if (e.key === "Home") {
      e.preventDefault();
      applyValue(ctrl.min, true);
    } else if (e.key === "End") {
      e.preventDefault();
      applyValue(ctrl.max, true);
    }
  });

  // Click-to-type exact numeric value
  valBtn.addEventListener("click", () => {
    const input = document.createElement("input");
    input.type = "number";
    input.className = "knob-inline-input";
    input.step = String(ctrl.step);
    input.min = String(ctrl.min);
    input.max = String(ctrl.max);
    input.value = String(unit.values[ctrl.id] ?? ctrl.default);

    const commit = () => {
      const parsed = Number(input.value);
      if (Number.isFinite(parsed)) {
        applyValue(parsed, true);
      }
      input.replaceWith(valBtn);
    };

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commit();
      } else if (e.key === "Escape") {
        input.replaceWith(valBtn);
      }
    });
    input.addEventListener("blur", commit);

    valBtn.replaceWith(input);
    input.focus();
    input.select();
  });

  return wrap;
}

function createSwitchControlElement(unit, ctrl) {
  const wrap = document.createElement("div");
  wrap.className = "hw-ctrl";
  wrap.dataset.controlId = ctrl.id;

  const label = document.createElement("div");
  label.className = "hw-ctrl-label";
  label.textContent = ctrl.label;
  wrap.appendChild(label);

  const options = Array.isArray(ctrl.options) ? ctrl.options : [];
  const currentVal = String(unit.values[ctrl.id] ?? ctrl.default ?? getOptionValue(options[0] ?? ""));
  const initialAngle = controlValueToAngle(ctrl, currentVal);

  const dial = document.createElement("div");
  dial.className = `knob-dial size-${ctrl.size || "sm"}`;
  dial.tabIndex = 0;
  dial.title = `${ctrl.label}: click to step, Shift+click back, drag up/down, or select below`;
  dial.innerHTML = buildSwitchSvg(ctrl, currentVal, initialAngle);
  wrap.appendChild(dial);

  const select = document.createElement("select");
  select.className = "switch-select";
  select.setAttribute("aria-label", `${unit.instanceLabel} ${ctrl.label}`);
  for (const opt of options) {
    const o = document.createElement("option");
    o.value = getOptionValue(opt);
    o.textContent = getOptionLabel(opt);
    if (o.value === currentVal) o.selected = true;
    select.appendChild(o);
  }
  wrap.appendChild(select);

  const applyOption = (nextVal) => {
    const strVal = String(nextVal);
    unit.values[ctrl.id] = strVal;
    select.value = strVal;
    const angle = controlValueToAngle(ctrl, strVal);
    const rotor = dial.querySelector(".dial-rotor");
    if (rotor) rotor.setAttribute("transform", `rotate(${angle.toFixed(1)})`);
    dial.querySelectorAll(".detent-dot").forEach((dot) => {
      const isAct = dot.dataset.optVal === strVal;
      dot.setAttribute("r", isAct ? "3" : "1.8");
      dot.setAttribute("fill", isAct ? "#ffffff" : "#5e5e5e");
    });
    persistDraft();
  };

  const stepIndex = (delta) => {
    const idx = Math.max(0, options.findIndex((o) => getOptionValue(o) === String(unit.values[ctrl.id] ?? ctrl.default)));
    const nextIdx = (idx + delta + options.length) % options.length;
    applyOption(getOptionValue(options[nextIdx]));
  };

  let dragStartY = 0;
  let dragStartIdx = 0;
  let moved = false;
  let dragging = false;

  dial.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    moved = false;
    dragStartY = e.clientY;
    dragStartIdx = Math.max(
      0,
      options.findIndex((o) => getOptionValue(o) === String(unit.values[ctrl.id] ?? ctrl.default))
    );
    dial.classList.add("is-dragging");
    dial.setPointerCapture(e.pointerId);
  });

  dial.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dy = dragStartY - e.clientY;
    if (Math.abs(dy) > 10) moved = true;
    if (!moved) return;
    const stepDelta = Math.round(dy / 22);
    const nextIdx = Math.max(0, Math.min(options.length - 1, dragStartIdx + stepDelta));
    applyOption(getOptionValue(options[nextIdx]));
  });

  const endSwitchDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    dial.classList.remove("is-dragging");
    try {
      dial.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    if (!moved) {
      stepIndex(e.shiftKey ? -1 : 1);
    }
  };
  dial.addEventListener("pointerup", endSwitchDrag);
  dial.addEventListener("pointercancel", endSwitchDrag);

  dial.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const idx = Math.max(0, options.findIndex((o) => getOptionValue(o) === String(unit.values[ctrl.id] ?? ctrl.default)));
      const nextIdx = Math.max(0, Math.min(options.length - 1, idx + (e.deltaY < 0 ? 1 : -1)));
      applyOption(getOptionValue(options[nextIdx]));
    },
    { passive: false }
  );

  dial.addEventListener("keydown", (e) => {
    if (e.key === "ArrowUp" || e.key === "ArrowRight" || e.key === " ") {
      e.preventDefault();
      stepIndex(1);
    } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
      e.preventDefault();
      stepIndex(-1);
    }
  });

  select.addEventListener("change", () => applyOption(select.value));

  return wrap;
}

function createToggleControlElement(unit, ctrl) {
  const wrap = document.createElement("div");
  wrap.className = "hw-ctrl";
  wrap.dataset.controlId = ctrl.id;

  const label = document.createElement("div");
  label.className = "hw-ctrl-label";
  label.textContent = ctrl.label;
  wrap.appendChild(label);

  const states = Array.isArray(ctrl.states) ? ctrl.states : ["OUT", "IN"];
  const currentVal = String(unit.values[ctrl.id] ?? ctrl.default ?? states[0]);

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "toggle-btn";
  const updateVisual = (val) => {
    btn.classList.toggle("is-active", isToggleActive(ctrl, val));
    btn.classList.toggle("is-mid", isToggleMid(ctrl, val));
    btn.innerHTML = `<span class="toggle-dot" aria-hidden="true"></span><span>${escapeHtml(val)}</span>`;
    btn.setAttribute("aria-label", `${unit.instanceLabel} ${ctrl.label}: ${val}`);
  };
  updateVisual(currentVal);

  btn.addEventListener("click", () => {
    const idx = states.indexOf(String(unit.values[ctrl.id] ?? ctrl.default));
    const nextState = states[(idx + 1) % states.length];
    unit.values[ctrl.id] = nextState;
    updateVisual(nextState);
    persistDraft();
  });

  wrap.appendChild(btn);
  return wrap;
}

function renderCustomLabelsDrawer(unit, def) {
  const drawer = document.createElement("div");
  drawer.className = "custom-labels-drawer";

  const intro = document.createElement("div");
  intro.className = "small muted";
  intro.textContent =
    "Customize control labels inline for this rack unit. Your custom layout embeds directly inside .recall.json when saved.";
  drawer.appendChild(intro);

  const grid = document.createElement("div");
  grid.className = "custom-labels-grid";

  const ensureCustomDef = () => {
    if (!unit.customHardware) {
      unit.customHardware = deepClone(def);
    }
    return unit.customHardware;
  };

  for (const ctrl of def.controls) {
    const field = document.createElement("div");
    field.className = "field";

    const lbl = document.createElement("label");
    lbl.textContent = ctrl.id;
    field.appendChild(lbl);

    const input = document.createElement("input");
    input.type = "text";
    input.className = "input";
    input.value = ctrl.label;
    input.addEventListener("input", () => {
      const custom = ensureCustomDef();
      const target = custom.controls.find((c) => c.id === ctrl.id);
      if (target) {
        target.label = input.value.trim() || ctrl.id;
        // Live update label on faceplate without closing input focus
        const card = drawer.closest(".unit-card");
        const ctrlEl = card?.querySelector(`.hw-ctrl[data-control-id="${ctrl.id}"] .hw-ctrl-label`);
        if (ctrlEl) ctrlEl.textContent = target.label;
        persistDraft();
      }
    });
    field.appendChild(input);
    grid.appendChild(field);
  }

  drawer.appendChild(grid);
  return drawer;
}

function renderRack() {
  const mount = document.getElementById("rack-stack");
  if (!mount) return;
  mount.innerHTML = "";

  const rack = state.sheet.rack;
  if (!rack || rack.length === 0) {
    const empty = document.createElement("div");
    empty.className = "rack-empty";
    empty.innerHTML = `<p>No hardware units in this rack yet.</p><p class="small muted" style="margin-top:6px;">Choose a unit from <strong>Add Unit</strong> above, or load the Hybrid Mix Bus or Tracking Chain preset.</p>`;
    mount.appendChild(empty);
    return;
  }

  rack.forEach((unit, idx) => {
    const def = resolveHardware(unit);
    const card = document.createElement("article");
    card.className = `unit-card${unit.bypassed ? " is-bypassed" : ""}`;
    card.dataset.instanceId = unit.instanceId;

    // Header
    const head = document.createElement("div");
    head.className = "unit-header";

    const titleGroup = document.createElement("div");
    titleGroup.className = "unit-title-group";

    const slotInput = document.createElement("input");
    slotInput.type = "text";
    slotInput.className = "input unit-slot-input";
    slotInput.value = unit.slot || "";
    slotInput.placeholder = "Slot (e.g. A 1-2U)";
    slotInput.setAttribute("aria-label", "Rack slot");
    slotInput.addEventListener("input", () => {
      unit.slot = slotInput.value;
      persistDraft();
    });

    const labelInput = document.createElement("input");
    labelInput.type = "text";
    labelInput.className = "input unit-label-input";
    labelInput.value = unit.instanceLabel || def?.name || unit.hardwareId;
    labelInput.setAttribute("aria-label", "Unit label");
    labelInput.addEventListener("input", () => {
      unit.instanceLabel = labelInput.value;
      persistDraft();
    });

    const tag = document.createElement("span");
    tag.className = "unit-meta-tag";
    tag.textContent = def ? `${def.rackUnits}U | ${def.format}` : unit.hardwareId;

    titleGroup.appendChild(slotInput);
    titleGroup.appendChild(labelInput);
    titleGroup.appendChild(tag);

    const actions = document.createElement("div");
    actions.className = "unit-actions";

    const addBtn = (text, cls, title, handler, disabled = false) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `btn btn-sm ${cls}`.trim();
      b.textContent = text;
      b.title = title;
      b.disabled = disabled;
      b.addEventListener("click", handler);
      actions.appendChild(b);
    };

    addBtn("Up", "", "Move unit up", () => {
      if (idx === 0) return;
      [rack[idx - 1], rack[idx]] = [rack[idx], rack[idx - 1]];
      persistDraft();
      renderRack();
    }, idx === 0);

    addBtn("Down", "", "Move unit down", () => {
      if (idx >= rack.length - 1) return;
      [rack[idx], rack[idx + 1]] = [rack[idx + 1], rack[idx]];
      persistDraft();
      renderRack();
    }, idx === rack.length - 1);

    addBtn("Dup", "", "Duplicate unit", () => {
      const copy = deepClone(unit);
      copy.instanceId = `${unit.hardwareId}-${Math.random().toString(36).slice(2, 7)}`;
      copy.instanceLabel = `${unit.instanceLabel || def?.shortName || unit.hardwareId} (Copy)`;
      rack.splice(idx + 1, 0, copy);
      persistDraft();
      renderRack();
      showToast(`Duplicated ${unit.instanceLabel || unit.hardwareId}.`);
    });

    addBtn(
      unit.bypassed ? "Bypassed" : "Active",
      unit.bypassed ? "btn-warn" : "",
      "Toggle unit bypass state",
      () => {
        unit.bypassed = !unit.bypassed;
        persistDraft();
        renderRack();
      }
    );

    if (def) {
      const isOpen = state.openCustomDrawers.has(unit.instanceId);
      addBtn(
        isOpen ? "Done Labels" : "Labels",
        "",
        "Rename controls inline for custom hardware",
        () => {
          if (state.openCustomDrawers.has(unit.instanceId)) {
            state.openCustomDrawers.delete(unit.instanceId);
          } else {
            state.openCustomDrawers.add(unit.instanceId);
          }
          renderRack();
        }
      );

      addBtn("Reset", "", "Reset all controls to hardware defaults", () => {
        unit.values = createDefaultValues(def);
        persistDraft();
        renderRack();
        showToast(`Reset ${unit.instanceLabel || def.shortName} to defaults.`);
      });
    }

    addBtn("Remove", "btn-danger", "Remove unit from rack", () => {
      rack.splice(idx, 1);
      state.openCustomDrawers.delete(unit.instanceId);
      persistDraft();
      renderRack();
      showToast(`Removed unit from rack.`);
    });

    head.appendChild(titleGroup);
    head.appendChild(actions);
    card.appendChild(head);

    // Interactive faceplate
    if (def) {
      const scrollWrap = document.createElement("div");
      scrollWrap.className = "faceplate-scroll";

      const canvas = document.createElement("div");
      canvas.className = "faceplate-canvas";
      canvas.style.aspectRatio = `${def.width} / ${def.height}`;
      canvas.style.minHeight = `${Math.round(def.height * 0.92)}px`;

      // Rack ears
      for (const side of ["left", "right"]) {
        const ear = document.createElement("div");
        ear.className = `rack-ear ${side}`;
        const holeCount = def.height >= 260 ? 3 : 2;
        for (let h = 0; h < holeCount; h++) {
          const hole = document.createElement("div");
          hole.className = "rack-hole";
          ear.appendChild(hole);
        }
        canvas.appendChild(ear);
      }

      // Sections
      for (const sec of def.sections || []) {
        const secEl = document.createElement("div");
        secEl.className = "hw-section";
        secEl.style.left = `${(sec.x / def.width) * 100}%`;
        secEl.style.width = `${(sec.width / def.width) * 100}%`;
        const secTitle = document.createElement("div");
        secTitle.className = "hw-section-title";
        secTitle.textContent = sec.label;
        secEl.appendChild(secTitle);
        canvas.appendChild(secEl);
      }

      // Controls
      for (const ctrl of def.controls) {
        let el;
        if (ctrl.type === "knob") {
          el = createKnobControlElement(unit, ctrl);
        } else if (ctrl.type === "switch") {
          el = createSwitchControlElement(unit, ctrl);
        } else if (ctrl.type === "toggle") {
          el = createToggleControlElement(unit, ctrl);
        }
        if (el) {
          el.style.left = `${(ctrl.x / def.width) * 100}%`;
          el.style.top = `${(ctrl.y / def.height) * 100}%`;
          canvas.appendChild(el);
        }
      }

      scrollWrap.appendChild(canvas);
      card.appendChild(scrollWrap);

      if (state.openCustomDrawers.has(unit.instanceId)) {
        card.appendChild(renderCustomLabelsDrawer(unit, def));
      }
    } else {
      const unknown = document.createElement("div");
      unknown.className = "hint-strip";
      unknown.style.margin = "12px";
      unknown.textContent = `Unknown hardwareId "${unit.hardwareId}" without embedded customHardware definition.`;
      card.appendChild(unknown);
    }

    // Footer: VU/GR Meter + Patchbay/Unit Notes
    const foot = document.createElement("div");
    foot.className = "unit-footer";

    const meterWrap = document.createElement("div");
    meterWrap.className = "unit-footer-field";
    const meterLabel = document.createElement("label");
    meterLabel.textContent = "VU / GR";
    const meterInput = document.createElement("input");
    meterInput.type = "text";
    meterInput.className = "input";
    meterInput.value = unit.grMeter || "";
    meterInput.placeholder = "e.g. 2-3 dB GR on chorus snare";
    meterInput.addEventListener("input", () => {
      unit.grMeter = meterInput.value;
      persistDraft();
    });
    meterWrap.appendChild(meterLabel);
    meterWrap.appendChild(meterInput);

    const notesWrap = document.createElement("div");
    notesWrap.className = "unit-footer-field";
    const notesLabel = document.createElement("label");
    notesLabel.textContent = "Patch / Notes";
    const notesInput = document.createElement("input");
    notesInput.type = "text";
    notesInput.className = "input";
    notesInput.value = unit.notes || "";
    notesInput.placeholder = "Patchbay routing, tape formula, calibration notes";
    notesInput.addEventListener("input", () => {
      unit.notes = notesInput.value;
      persistDraft();
    });
    notesWrap.appendChild(notesLabel);
    notesWrap.appendChild(notesInput);

    foot.appendChild(meterWrap);
    foot.appendChild(notesWrap);
    card.appendChild(foot);

    mount.appendChild(card);
  });
}

function renderPrintPreview() {
  const previewMount = document.getElementById("svg-preview-mount");
  if (!previewMount) return;
  const svg = renderRecallSheetSvg(state.sheet, HARDWARE_BY_ID, { theme: state.previewTheme });
  previewMount.innerHTML = svg;
}

function updatePrintMountForBrowserPrint() {
  const printMount = document.getElementById("print-sheet-mount");
  if (!printMount) return;
  printMount.innerHTML = renderRecallSheetSvg(state.sheet, HARDWARE_BY_ID, { theme: "print" });
}

function renderDiffView() {
  const beforeMeta = document.getElementById("diff-before-meta");
  const afterMeta = document.getElementById("diff-after-meta");
  const out = document.getElementById("diff-results");

  if (beforeMeta) {
    beforeMeta.textContent = state.diffBefore
      ? `${state.diffBefore.session.song || state.diffBefore.session.project || "Snapshot A"} | ${state.diffBefore.session.revision || "Rev A"} (${state.diffBefore.rack.length} units)`
      : "No snapshot loaded yet. Drop a .recall.json file here.";
  }
  if (afterMeta) {
    afterMeta.textContent = state.diffAfter
      ? `${state.diffAfter.session.song || state.diffAfter.session.project || "Snapshot B"} | ${state.diffAfter.session.revision || "Rev B"} (${state.diffAfter.rack.length} units)`
      : "No snapshot loaded yet. Drop a .recall.json file here.";
  }

  if (!out) return;
  if (!state.diffBefore || !state.diffAfter) {
    state.lastDiff = null;
    out.innerHTML = `<div class="rack-empty"><p>Load both Snapshot A and Snapshot B (or click <strong>Load Demo Diff</strong> above) to generate a Hardware Change List.</p></div>`;
    return;
  }

  const diff = diffRecallSheets(state.diffBefore, state.diffAfter, HARDWARE_BY_ID);
  state.lastDiff = diff;

  const html = [];
  html.push(`<div class="diff-summary-bar">
    <div>
      <div class="diff-drop-title">${escapeHtml(diff.beforeRevision)} &rarr; ${escapeHtml(diff.afterRevision)}</div>
      <div class="small muted">${diff.summary.totalChangedControls} control(s) moved across ${diff.summary.totalModifiedUnits} unit(s) &middot; +${diff.summary.totalAddedUnits} added &middot; -${diff.summary.totalRemovedUnits} removed</div>
    </div>
  </div>`);

  if (!diff.summary.hasChanges) {
    html.push(`<div class="rack-empty"><p>Snapshots are identical. Zero knob, switch, unit, or metadata differences found.</p></div>`);
    out.innerHTML = html.join("");
    return;
  }

  if (diff.addedUnits.length > 0) {
    html.push(`<div class="diff-unit-block"><div class="diff-unit-head"><span class="diff-added">+ Added Units</span></div><div style="padding:12px;">`);
    for (const u of diff.addedUnits) {
      html.push(`<div>+ <strong>${escapeHtml(u.unitName)}</strong> ${u.slot ? `<span class="muted">[${escapeHtml(u.slot)}]</span>` : ""} <code>${escapeHtml(u.hardwareId)}</code></div>`);
    }
    html.push(`</div></div>`);
  }

  if (diff.removedUnits.length > 0) {
    html.push(`<div class="diff-unit-block"><div class="diff-unit-head"><span class="diff-removed">- Removed Units</span></div><div style="padding:12px;">`);
    for (const u of diff.removedUnits) {
      html.push(`<div>- <strong>${escapeHtml(u.unitName)}</strong> ${u.slot ? `<span class="muted">[${escapeHtml(u.slot)}]</span>` : ""} <code>${escapeHtml(u.hardwareId)}</code></div>`);
    }
    html.push(`</div></div>`);
  }

  for (const unit of diff.unitChanges) {
    html.push(`<div class="diff-unit-block">
      <div class="diff-unit-head">
        <span>${escapeHtml(unit.unitName)} ${unit.slot ? `<span class="small muted">[${escapeHtml(unit.slot)}]</span>` : ""}</span>
        <span class="small muted">${unit.controlChanges.length} control change(s)</span>
      </div>`);

    if (unit.metaChanges.length > 0) {
      html.push(`<div style="padding:10px 14px;border-bottom:1px solid #222;">`);
      for (const m of unit.metaChanges) {
        html.push(`<div class="small"><strong>${escapeHtml(m.label)}:</strong> <span class="muted">${escapeHtml(m.before || "(empty)")}</span> &rarr; ${escapeHtml(m.after || "(empty)")}</div>`);
      }
      html.push(`</div>`);
    }

    if (unit.controlChanges.length > 0) {
      html.push(`<div class="diff-table-wrap"><table class="diff-table">
        <thead><tr><th>Control</th><th>Dial Change</th><th>Before</th><th>After</th><th>Delta</th></tr></thead>
        <tbody>`);
      for (const c of unit.controlChanges) {
        const dialCell =
          c.angleBefore !== null && c.angleAfter !== null
            ? `<span class="mini-dial-pair">${buildMiniDialSvg(c.angleBefore)}<span class="muted">&rarr;</span>${buildMiniDialSvg(c.angleAfter)}</span>`
            : `<span class="small muted">toggle</span>`;
        html.push(`<tr>
          <td><strong>${escapeHtml(c.label)}</strong></td>
          <td>${dialCell}</td>
          <td class="muted">${escapeHtml(c.beforeFormatted)}</td>
          <td>${escapeHtml(c.afterFormatted)}</td>
          <td class="diff-delta">${escapeHtml(c.type === "knob" ? c.deltaText : "switched")}</td>
        </tr>`);
      }
      html.push(`</tbody></table></div>`);
    }

    html.push(`</div>`);
  }

  if (diff.sessionChanges.length > 0) {
    html.push(`<div class="diff-unit-block"><div class="diff-unit-head"><span>Session Metadata Changes</span></div><div style="padding:12px;">`);
    for (const s of diff.sessionChanges) {
      html.push(`<div class="small"><strong>${escapeHtml(s.label)}:</strong> <span class="muted">${escapeHtml(s.before || "(empty)")}</span> &rarr; ${escapeHtml(s.after || "(empty)")}</div>`);
    }
    html.push(`</div></div>`);
  }

  out.innerHTML = html.join("");
}

function populateHardwareDropdownAndTable() {
  const select = document.getElementById("select-hardware");
  const tbody = document.getElementById("library-table-body");

  if (select) {
    select.innerHTML = "";
    for (const def of HARDWARE_LIBRARY) {
      const opt = document.createElement("option");
      opt.value = def.id;
      opt.textContent = `${def.shortName} (${def.rackUnits}U ${def.category})`;
      select.appendChild(opt);
    }
  }

  if (tbody) {
    tbody.innerHTML = "";
    for (const def of HARDWARE_LIBRARY) {
      const tr = document.createElement("tr");
      const ctrlSummary = def.controls.map((c) => c.label).join(", ");
      tr.innerHTML = `
        <td><code>${escapeHtml(def.id)}</code></td>
        <td><strong>${escapeHtml(def.name)}</strong><div class="small muted">${escapeHtml(def.description || "")}</div></td>
        <td style="white-space:nowrap;">${def.rackUnits}U / ${escapeHtml(def.format)}</td>
        <td class="small">${escapeHtml(ctrlSummary)}</td>
      `;
      tbody.appendChild(tr);
    }
  }
}

function setActiveTab(tabName) {
  state.activeTab = tabName;
  for (const name of ["rack", "diff", "print"]) {
    const btn = document.getElementById(`tab-${name}`);
    const panel = document.getElementById(`panel-${name}`);
    const active = name === tabName;
    if (btn) btn.setAttribute("aria-selected", active ? "true" : "false");
    if (panel) panel.hidden = !active;
  }
  if (tabName === "print") renderPrintPreview();
  if (tabName === "diff") renderDiffView();
}

async function readRecallFile(file) {
  const text = await file.text();
  const { sheet, warnings } = parseRecallJson(text, HARDWARE_BY_ID);
  return { sheet, warnings };
}

function wireDropzone(el, onFile) {
  if (!el) return;
  el.addEventListener("dragover", (e) => {
    e.preventDefault();
    el.classList.add("is-dragover");
  });
  el.addEventListener("dragleave", () => el.classList.remove("is-dragover"));
  el.addEventListener("drop", async (e) => {
    e.preventDefault();
    el.classList.remove("is-dragover");
    const file = e.dataTransfer?.files?.[0];
    if (file) await onFile(file);
  });
}

function init() {
  populateHardwareDropdownAndTable();
  syncSessionInputs();
  renderRack();
  renderDiffView();

  // Tabs
  document.getElementById("tab-rack")?.addEventListener("click", () => setActiveTab("rack"));
  document.getElementById("tab-diff")?.addEventListener("click", () => setActiveTab("diff"));
  document.getElementById("tab-print")?.addEventListener("click", () => setActiveTab("print"));

  // Session metadata bindings
  document.querySelectorAll("[data-session-field]").forEach((input) => {
    input.addEventListener("input", () => {
      state.sheet.session[input.dataset.sessionField] = input.value;
      persistDraft();
    });
  });

  // Presets
  document.getElementById("btn-preset-mixbus")?.addEventListener("click", () => {
    state.sheet = createHybridMixBusPreset();
    state.openCustomDrawers.clear();
    persistDraft();
    syncSessionInputs();
    renderRack();
    showToast("Loaded Hybrid Mix Bus preset (SSL Fusion + SSL G-Bus + TEAC 3440).");
  });

  document.getElementById("btn-preset-tracking")?.addEventListener("click", () => {
    state.sheet = createTrackingChainPreset();
    state.openCustomDrawers.clear();
    persistDraft();
    syncSessionInputs();
    renderRack();
    showToast("Loaded Tracking Chain preset (1176 + LA-2A + Pultec + API 550A).");
  });

  document.getElementById("btn-blank-rack")?.addEventListener("click", () => {
    state.sheet = createRecallSheet({ revision: "Mix Rev 1" }, []);
    state.openCustomDrawers.clear();
    persistDraft();
    syncSessionInputs();
    renderRack();
    showToast("Started a new blank recall sheet.");
  });

  // Add unit
  document.getElementById("btn-add-unit")?.addEventListener("click", () => {
    const hwId = document.getElementById("select-hardware")?.value;
    const def = getHardwareDefinition(hwId);
    if (!def) return;
    const unit = createRackUnitInstance(def, {
      slot: `Unit ${state.sheet.rack.length + 1}`,
    });
    state.sheet.rack.push(unit);
    if (hwId === "custom-rack-1u") {
      state.openCustomDrawers.add(unit.instanceId);
    }
    persistDraft();
    renderRack();
    showToast(`Added ${def.shortName} to rack.`);
  });

  // Import / Save / Export / Print / Copy
  const importInput = document.getElementById("input-import-json");
  document.getElementById("btn-import-json")?.addEventListener("click", () => importInput?.click());
  importInput?.addEventListener("change", async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const { sheet, warnings } = await readRecallFile(file);
      state.sheet = sheet;
      state.openCustomDrawers.clear();
      persistDraft();
      syncSessionInputs();
      renderRack();
      showToast(
        warnings.length > 0
          ? `Loaded ${file.name} (${warnings.length} warning(s)).`
          : `Loaded ${file.name} (${sheet.rack.length} unit(s)).`
      );
    } catch (err) {
      showToast(err.message, true);
    } finally {
      importInput.value = "";
    }
  });

  document.getElementById("btn-save-json")?.addEventListener("click", () => {
    const base = slugifyFilename(
      [state.sheet.session.song || state.sheet.session.project || "session", state.sheet.session.revision]
        .filter(Boolean)
        .join("-")
    );
    downloadBlob(serializeRecallJson(state.sheet), `${base}.recall.json`, "application/json;charset=utf-8");
    showToast(`Saved ${base}.recall.json`);
  });

  const exportSvg = (theme) => {
    const base = slugifyFilename(
      [state.sheet.session.song || state.sheet.session.project || "recall-sheet", state.sheet.session.revision]
        .filter(Boolean)
        .join("-")
    );
    const svg = renderRecallSheetSvg(state.sheet, HARDWARE_BY_ID, { theme });
    downloadBlob(svg, `${base}.svg`, "image/svg+xml;charset=utf-8");
    showToast(`Exported ${base}.svg (${theme} theme).`);
  };

  document.getElementById("btn-export-svg")?.addEventListener("click", () => exportSvg("print"));
  document.getElementById("btn-preview-download-svg")?.addEventListener("click", () => exportSvg(state.previewTheme));

  const triggerPrint = () => {
    updatePrintMountForBrowserPrint();
    window.print();
  };
  document.getElementById("btn-print-pdf")?.addEventListener("click", triggerPrint);
  document.getElementById("btn-preview-print")?.addEventListener("click", triggerPrint);
  window.addEventListener("beforeprint", updatePrintMountForBrowserPrint);

  document.getElementById("btn-copy-md")?.addEventListener("click", () => {
    copyText(formatRecallMarkdown(state.sheet, HARDWARE_BY_ID), "Markdown recall summary");
  });

  // Print preview theme toggle
  const setPreviewTheme = (theme) => {
    state.previewTheme = theme;
    const pBtn = document.getElementById("btn-preview-theme-print");
    const dBtn = document.getElementById("btn-preview-theme-dark");
    if (pBtn) {
      pBtn.classList.toggle("btn-primary", theme === "print");
      pBtn.setAttribute("aria-pressed", theme === "print" ? "true" : "false");
    }
    if (dBtn) {
      dBtn.classList.toggle("btn-primary", theme === "dark");
      dBtn.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    }
    renderPrintPreview();
  };
  document.getElementById("btn-preview-theme-print")?.addEventListener("click", () => setPreviewTheme("print"));
  document.getElementById("btn-preview-theme-dark")?.addEventListener("click", () => setPreviewTheme("dark"));

  // Diff controls
  const loadDiffSide = async (side, file) => {
    try {
      const { sheet } = await readRecallFile(file);
      if (side === "before") state.diffBefore = sheet;
      else state.diffAfter = sheet;
      renderDiffView();
      showToast(`Loaded ${file.name} into Snapshot ${side === "before" ? "A" : "B"}.`);
    } catch (err) {
      showToast(err.message, true);
    }
  };

  const diffBeforeInput = document.getElementById("input-diff-before");
  const diffAfterInput = document.getElementById("input-diff-after");
  document.getElementById("btn-diff-load-before")?.addEventListener("click", () => diffBeforeInput?.click());
  document.getElementById("btn-diff-load-after")?.addEventListener("click", () => diffAfterInput?.click());
  diffBeforeInput?.addEventListener("change", () => {
    if (diffBeforeInput.files?.[0]) loadDiffSide("before", diffBeforeInput.files[0]);
    diffBeforeInput.value = "";
  });
  diffAfterInput?.addEventListener("change", () => {
    if (diffAfterInput.files?.[0]) loadDiffSide("after", diffAfterInput.files[0]);
    diffAfterInput.value = "";
  });

  wireDropzone(document.getElementById("drop-diff-before"), (f) => loadDiffSide("before", f));
  wireDropzone(document.getElementById("drop-diff-after"), (f) => loadDiffSide("after", f));

  document.getElementById("btn-diff-use-current-before")?.addEventListener("click", () => {
    state.diffBefore = deepClone(state.sheet);
    renderDiffView();
    showToast("Loaded current rack into Snapshot A (Before).");
  });
  document.getElementById("btn-diff-use-current-after")?.addEventListener("click", () => {
    state.diffAfter = deepClone(state.sheet);
    renderDiffView();
    showToast("Loaded current rack into Snapshot B (After).");
  });

  document.getElementById("btn-diff-demo")?.addEventListener("click", () => {
    state.diffBefore = createHybridMixBusPreset();
    state.diffAfter = createHybridMixBusRev2Preset();
    renderDiffView();
    showToast("Loaded demo Mix Rev 1 vs Mix Rev 2 comparison.");
  });

  document.getElementById("btn-diff-copy-md")?.addEventListener("click", () => {
    if (!state.lastDiff) {
      showToast("Load two snapshots first.", true);
      return;
    }
    copyText(formatDiffMarkdown(state.lastDiff), "Markdown change list");
  });

  document.getElementById("btn-diff-copy-txt")?.addEventListener("click", () => {
    if (!state.lastDiff) {
      showToast("Load two snapshots first.", true);
      return;
    }
    copyText(formatDiffText(state.lastDiff), "plain-text change list");
  });
}

document.addEventListener("DOMContentLoaded", init);
