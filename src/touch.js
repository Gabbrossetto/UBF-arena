// Virtual Touch Gamepad for Mobile / Tablet play + Interactive Drag & Pinch Layout Editor

const DIR_KEYS = ['left', 'right', 'up', 'down'];
const BTN_KEYS = ['light', 'heavy', 'kick', 'special1', 'special2', 'super', 'maxMode', 'sub'];
const LAYOUT_STORAGE_KEY = 'kof_touch_layout_v2';
const MIN_SCALE = 0.6;
const MAX_SCALE = 2.0;

function loadLayoutStore() {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) return { landscape: {}, portrait: {} };
    const parsed = JSON.parse(raw);
    return {
      landscape: parsed && typeof parsed.landscape === 'object' ? parsed.landscape : {},
      portrait: parsed && typeof parsed.portrait === 'object' ? parsed.portrait : {},
    };
  } catch (_) {
    return { landscape: {}, portrait: {} };
  }
}

function saveLayoutStore(store) {
  try {
    localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(store));
  } catch (_) {}
}

function cloneStore(store) {
  return JSON.parse(JSON.stringify(store));
}

export function createTouchController({
  rootEl,
  dpadEl,
  nubEl,
  buttonsRootEl,
  menuBtnEl,
  pauseBtnEl,
  configBtnEl,
  editorBarEl,
  editorSelectedEl,
  editorLiveEl,
  editorButtons = {},
  onInputChange,
  onReturnMenu,
  onPauseToggle,
  onFirstTouch,
  onOpenConfig,
  onEditModeChange,
}) {
  const state = {
    left: false,
    right: false,
    up: false,
    down: false,
    light: false,
    heavy: false,
    kick: false,
    special1: false,
    special2: false,
    super: false,
    maxMode: false,
    sub: false,
  };

  let dpadPointerId = null;
  const activeBtnPointers = new Map();

  // Interactive Layout Editor state
  let editing = false;
  let selectedId = 'dpad';
  let layoutStore = loadLayoutStore();
  let editSnapshot = null;
  const activeEditPointers = new Map();
  let dragState = null;
  let pinchState = null;
  let liveTimer = null;

  const editableEls = rootEl ? Array.from(rootEl.querySelectorAll('[data-layout-id]')) : [];
  const byId = new Map(editableEls.map((el) => [el.dataset.layoutId, el]));

  function getOriKey() {
    return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
  }

  function getBucket(ori = getOriKey()) {
    if (!layoutStore[ori] || typeof layoutStore[ori] !== 'object') {
      layoutStore[ori] = {};
    }
    return layoutStore[ori];
  }

  function announce(msg) {
    if (!editorLiveEl || !msg) return;
    editorLiveEl.textContent = msg;
    if (liveTimer) clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      if (editorLiveEl) editorLiveEl.textContent = '';
    }, 1000);
  }

  function applyElementTransform(el, cfg) {
    const tx = cfg && Number.isFinite(cfg.tx) ? cfg.tx : 0;
    const ty = cfg && Number.isFinite(cfg.ty) ? cfg.ty : 0;
    const sc = cfg && Number.isFinite(cfg.sc) ? cfg.sc : 1;
    el.style.setProperty('--tx', `${tx.toFixed(1)}px`);
    el.style.setProperty('--ty', `${ty.toFixed(1)}px`);
    el.style.setProperty('--sc', sc.toFixed(3));
  }

  function clampTransform(el, rawTx, rawTy, rawSc) {
    const sc = Math.max(MIN_SCALE, Math.min(MAX_SCALE, rawSc));
    const prevTx = parseFloat(el.style.getPropertyValue('--tx')) || 0;
    const prevTy = parseFloat(el.style.getPropertyValue('--ty')) || 0;
    const prevSc = parseFloat(el.style.getPropertyValue('--sc')) || 1;
    const rect = el.getBoundingClientRect();

    if (!rect.width || !rect.height) {
      return {
        tx: Math.round(rawTx * 10) / 10,
        ty: Math.round(rawTy * 10) / 10,
        sc: Math.round(sc * 1000) / 1000,
      };
    }

    const baseW = el.offsetWidth || (rect.width / prevSc) || 48;
    const baseH = el.offsetHeight || (rect.height / prevSc) || 48;
    const curCx = rect.left + rect.width / 2;
    const curCy = rect.top + rect.height / 2;
    const baseCx = curCx - prevTx;
    const baseCy = curCy - prevTy;

    const hw = (baseW * sc) / 2;
    const hh = (baseH * sc) / 2;
    const minCx = hw + 6;
    const maxCx = Math.max(minCx, window.innerWidth - hw - 6);
    const minCy = hh + 6;
    const maxCy = Math.max(minCy, window.innerHeight - hh - 6);

    const nextCx = Math.max(minCx, Math.min(maxCx, baseCx + rawTx));
    const nextCy = Math.max(minCy, Math.min(maxCy, baseCy + rawTy));

    return {
      tx: Math.round((nextCx - baseCx) * 10) / 10,
      ty: Math.round((nextCy - baseCy) * 10) / 10,
      sc: Math.round(sc * 1000) / 1000,
    };
  }

  function updateSelectedBadge() {
    if (!editorSelectedEl) return;
    const el = byId.get(selectedId);
    const label = (el && el.dataset.layoutLabel) || 'Joystick';
    const cfg = getBucket()[selectedId];
    const pct = Math.round(((cfg && cfg.sc) || 1) * 100);
    editorSelectedEl.textContent = `${label} · ${pct}%`;
  }

  function selectControl(id) {
    if (!byId.has(id)) return;
    selectedId = id;
    editableEls.forEach((el) => {
      el.classList.toggle('layout-selected', el.dataset.layoutId === id);
    });
    updateSelectedBadge();
  }

  function updateControl(id, rawTx, rawTy, rawSc) {
    const el = byId.get(id);
    if (!el) return;
    const next = clampTransform(el, rawTx, rawTy, rawSc);
    const bucket = getBucket();
    if (Math.abs(next.tx) < 0.2 && Math.abs(next.ty) < 0.2 && Math.abs(next.sc - 1) < 0.005) {
      delete bucket[id];
      applyElementTransform(el, null);
    } else {
      bucket[id] = next;
      applyElementTransform(el, next);
    }
    if (id === selectedId) updateSelectedBadge();
  }

  function applySavedLayout() {
    if (!editableEls.length) return;
    const bucket = getBucket();
    const rootVisible = rootEl && !rootEl.classList.contains('hidden');
    for (const el of editableEls) {
      const id = el.dataset.layoutId;
      const cfg = bucket[id];
      if (!cfg) {
        applyElementTransform(el, null);
        continue;
      }
      if (rootVisible) {
        const clamped = clampTransform(el, cfg.tx || 0, cfg.ty || 0, cfg.sc || 1);
        bucket[id] = clamped;
        applyElementTransform(el, clamped);
      } else {
        applyElementTransform(el, cfg);
      }
    }
    if (editing) updateSelectedBadge();
  }

  function resetLayout() {
    const ori = getOriKey();
    layoutStore[ori] = {};
    for (const el of editableEls) {
      applyElementTransform(el, null);
    }
    updateSelectedBadge();
    announce('Controles restaurados para o padrão');
  }

  function scaleControl(id, delta) {
    const cfg = getBucket()[id] || { tx: 0, ty: 0, sc: 1 };
    updateControl(id, cfg.tx || 0, cfg.ty || 0, (cfg.sc || 1) + delta);
    const el = byId.get(id);
    const label = (el && el.dataset.layoutLabel) || id;
    const pct = Math.round(((getBucket()[id] && getBucket()[id].sc) || 1) * 100);
    announce(`${label} em ${pct}%`);
  }

  function scaleAllControls(delta) {
    for (const el of editableEls) {
      const id = el.dataset.layoutId;
      const cfg = getBucket()[id] || { tx: 0, ty: 0, sc: 1 };
      updateControl(id, cfg.tx || 0, cfg.ty || 0, (cfg.sc || 1) + delta);
    }
    announce(delta > 0 ? 'Todos os controles aumentados' : 'Todos os controles diminuídos');
  }

  function enterEditMode() {
    if (editing || !rootEl) return;
    reset();
    editing = true;
    editSnapshot = cloneStore(layoutStore);
    rootEl.classList.add('layout-editing');
    if (editorBarEl) editorBarEl.classList.remove('hidden');
    selectControl(byId.has(selectedId) ? selectedId : 'dpad');
    requestAnimationFrame(() => applySavedLayout());
    if (onEditModeChange) onEditModeChange(true);
    announce('Modo de edição de controles ativado');
  }

  function exitEditMode({ save = true } = {}) {
    if (!editing) return;
    editing = false;
    activeEditPointers.clear();
    dragState = null;
    pinchState = null;
    if (rootEl) rootEl.classList.remove('layout-editing');
    editableEls.forEach((el) => el.classList.remove('layout-selected'));
    if (editorBarEl) editorBarEl.classList.add('hidden');

    if (save) {
      saveLayoutStore(layoutStore);
    } else if (editSnapshot) {
      layoutStore = editSnapshot;
    }
    editSnapshot = null;
    applySavedLayout();
    if (onEditModeChange) onEditModeChange(false);
  }

  // Gameplay input handling
  function emit() {
    if (onInputChange) onInputChange({ ...state });
  }

  function clearDpad() {
    dpadPointerId = null;
    for (const k of DIR_KEYS) state[k] = false;
    if (dpadEl) {
      dpadEl.classList.remove('active', 'dir-left', 'dir-right', 'dir-up', 'dir-down');
    }
    if (nubEl) {
      nubEl.style.transform = 'translate(-50%, -50%)';
    }
    emit();
  }

  function updateDpadFromEvent(e) {
    if (!dpadEl) return;
    const rect = dpadEl.getBoundingClientRect();
    const dpadScale = dpadEl.offsetWidth ? rect.width / dpadEl.offsetWidth : 1;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = Math.max(24, rect.width * 0.42);
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);

    const clampedDist = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const vx = dist > 0 ? Math.cos(angle) * clampedDist : 0;
    const vy = dist > 0 ? Math.sin(angle) * clampedDist : 0;
    if (nubEl) {
      nubEl.style.transform = `translate(calc(-50% + ${(vx / dpadScale).toFixed(1)}px), calc(-50% + ${(vy / dpadScale).toFixed(1)}px))`;
    }

    const deadzone = rect.width * 0.13;
    if (dist < deadzone) {
      state.left = false;
      state.right = false;
      state.up = false;
      state.down = false;
    } else {
      const nx = dx / dist;
      const ny = dy / dist;
      state.left = nx < -0.38;
      state.right = nx > 0.38;
      state.up = ny < -0.48;
      state.down = ny > 0.40;
    }

    dpadEl.classList.toggle('dir-left', state.left);
    dpadEl.classList.toggle('dir-right', state.right);
    dpadEl.classList.toggle('dir-up', state.up);
    dpadEl.classList.toggle('dir-down', state.down);
    emit();
  }

  function syncButtonStates() {
    for (const k of BTN_KEYS) state[k] = false;
    for (const key of activeBtnPointers.values()) {
      if (key in state) state[key] = true;
    }
    if (buttonsRootEl) {
      buttonsRootEl.querySelectorAll('[data-touch-btn]').forEach((btn) => {
        const k = btn.dataset.touchBtn;
        btn.classList.toggle('pressed', Boolean(state[k]));
      });
    }
    emit();
  }

  if (dpadEl) {
    dpadEl.addEventListener('pointerdown', (e) => {
      if (editing) return;
      e.preventDefault();
      if (onFirstTouch) onFirstTouch();
      if (dpadPointerId !== null) return;
      dpadPointerId = e.pointerId;
      dpadEl.classList.add('active');
      try {
        dpadEl.setPointerCapture(e.pointerId);
      } catch (_) {}
      updateDpadFromEvent(e);
    });

    dpadEl.addEventListener('pointermove', (e) => {
      if (editing || e.pointerId !== dpadPointerId) return;
      e.preventDefault();
      updateDpadFromEvent(e);
    });

    const endDpad = (e) => {
      if (e.pointerId !== dpadPointerId) return;
      e.preventDefault();
      clearDpad();
    };
    dpadEl.addEventListener('pointerup', endDpad);
    dpadEl.addEventListener('pointercancel', endDpad);
    dpadEl.addEventListener('lostpointercapture', endDpad);
  }

  if (buttonsRootEl) {
    buttonsRootEl.querySelectorAll('[data-touch-btn]').forEach((btn) => {
      const actionKey = btn.dataset.touchBtn;
      btn.addEventListener('pointerdown', (e) => {
        if (editing) return;
        e.preventDefault();
        if (onFirstTouch) onFirstTouch();
        activeBtnPointers.set(e.pointerId, actionKey);
        try {
          btn.setPointerCapture(e.pointerId);
        } catch (_) {}
        syncButtonStates();
      });

      const endBtn = (e) => {
        if (!activeBtnPointers.has(e.pointerId)) return;
        e.preventDefault();
        activeBtnPointers.delete(e.pointerId);
        syncButtonStates();
      };
      btn.addEventListener('pointerup', endBtn);
      btn.addEventListener('pointercancel', endBtn);
      btn.addEventListener('lostpointercapture', endBtn);
    });
  }

  if (menuBtnEl) {
    menuBtnEl.addEventListener('pointerdown', (e) => {
      if (editing) return;
      e.preventDefault();
      if (onFirstTouch) onFirstTouch();
      if (onReturnMenu) onReturnMenu();
    });
  }

  if (pauseBtnEl) {
    pauseBtnEl.addEventListener('pointerdown', (e) => {
      if (editing) return;
      e.preventDefault();
      if (onFirstTouch) onFirstTouch();
      if (onPauseToggle) onPauseToggle();
    });
  }

  if (configBtnEl) {
    configBtnEl.addEventListener('pointerdown', (e) => {
      if (editing) return;
      e.preventDefault();
      if (onFirstTouch) onFirstTouch();
      if (onOpenConfig) onOpenConfig();
    });
  }

  // Interactive drag + 2-finger pinch listeners on rootEl in edit mode
  if (rootEl) {
    rootEl.addEventListener('contextmenu', (e) => e.preventDefault());

    let firstFingerHit = false;
    rootEl.addEventListener('pointerdown', (e) => {
      if (!editing) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();

      const hitEl = e.target.closest('[data-layout-id]');
      activeEditPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        rootEl.setPointerCapture(e.pointerId);
      } catch (_) {}

      if (activeEditPointers.size === 1) {
        firstFingerHit = Boolean(hitEl);
        if (hitEl) {
          const id = hitEl.dataset.layoutId;
          selectControl(id);
          const cur = getBucket()[id] || { tx: 0, ty: 0, sc: 1 };
          dragState = {
            id,
            startX: e.clientX,
            startY: e.clientY,
            startTx: cur.tx || 0,
            startTy: cur.ty || 0,
            moved: false,
          };
        } else {
          dragState = null;
        }
        pinchState = null;
      } else if (activeEditPointers.size === 2) {
        dragState = null;
        if (!firstFingerHit && hitEl) {
          selectControl(hitEl.dataset.layoutId);
        }
        const pts = Array.from(activeEditPointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const cur = getBucket()[selectedId] || { tx: 0, ty: 0, sc: 1 };
        pinchState = {
          id: selectedId,
          initDist: Math.max(24, dist),
          initMidX: (pts[0].x + pts[1].x) / 2,
          initMidY: (pts[0].y + pts[1].y) / 2,
          startTx: cur.tx || 0,
          startTy: cur.ty || 0,
          startSc: cur.sc || 1,
        };
      }
    });

    rootEl.addEventListener('pointermove', (e) => {
      if (!editing || !activeEditPointers.has(e.pointerId)) return;
      e.preventDefault();
      activeEditPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pinchState && activeEditPointers.size >= 2) {
        const pts = Array.from(activeEditPointers.values());
        const curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const curMidX = (pts[0].x + pts[1].x) / 2;
        const curMidY = (pts[0].y + pts[1].y) / 2;
        const nextSc = pinchState.startSc * (curDist / pinchState.initDist);
        const nextTx = pinchState.startTx + (curMidX - pinchState.initMidX);
        const nextTy = pinchState.startTy + (curMidY - pinchState.initMidY);
        updateControl(pinchState.id, nextTx, nextTy, nextSc);
      } else if (dragState && activeEditPointers.size === 1) {
        const dx = e.clientX - dragState.startX;
        const dy = e.clientY - dragState.startY;
        if (!dragState.moved && Math.hypot(dx, dy) >= 4) {
          dragState.moved = true;
        }
        if (dragState.moved) {
          const curSc = (getBucket()[dragState.id] && getBucket()[dragState.id].sc) || 1;
          updateControl(dragState.id, dragState.startTx + dx, dragState.startTy + dy, curSc);
        }
      }
    });

    const endEditPointer = (e) => {
      if (!activeEditPointers.has(e.pointerId)) return;
      activeEditPointers.delete(e.pointerId);
      if (activeEditPointers.size < 2) {
        pinchState = null;
      }
      if (activeEditPointers.size === 0) {
        if (dragState && dragState.moved) {
          const el = byId.get(dragState.id);
          announce(`${(el && el.dataset.layoutLabel) || dragState.id} reposicionado`);
        }
        dragState = null;
      }
    };

    rootEl.addEventListener('pointerup', endEditPointer);
    rootEl.addEventListener('pointercancel', endEditPointer);
    rootEl.addEventListener('lostpointercapture', endEditPointer);

    rootEl.addEventListener('wheel', (e) => {
      if (!editing) return;
      e.preventDefault();
      scaleControl(selectedId, e.deltaY < 0 ? 0.06 : -0.06);
    }, { passive: false });
  }

  // Editor toolbar buttons & accessible keyboard support
  if (editorButtons.smaller) {
    editorButtons.smaller.addEventListener('click', () => editing && scaleControl(selectedId, -0.10));
  }
  if (editorButtons.bigger) {
    editorButtons.bigger.addEventListener('click', () => editing && scaleControl(selectedId, 0.10));
  }
  if (editorButtons.allSmaller) {
    editorButtons.allSmaller.addEventListener('click', () => editing && scaleAllControls(-0.10));
  }
  if (editorButtons.allBigger) {
    editorButtons.allBigger.addEventListener('click', () => editing && scaleAllControls(0.10));
  }
  if (editorButtons.reset) {
    editorButtons.reset.addEventListener('click', () => editing && resetLayout());
  }
  if (editorButtons.cancel) {
    editorButtons.cancel.addEventListener('click', () => editing && exitEditMode({ save: false }));
  }
  if (editorButtons.save) {
    editorButtons.save.addEventListener('click', () => editing && exitEditMode({ save: true }));
  }

  window.addEventListener('keydown', (e) => {
    if (!editing) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      exitEditMode({ save: false });
      return;
    }
    const cfg = getBucket()[selectedId] || { tx: 0, ty: 0, sc: 1 };
    const step = 12;
    if (e.code === 'ArrowLeft') { e.preventDefault(); updateControl(selectedId, (cfg.tx || 0) - step, cfg.ty || 0, cfg.sc || 1); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); updateControl(selectedId, (cfg.tx || 0) + step, cfg.ty || 0, cfg.sc || 1); }
    else if (e.code === 'ArrowUp') { e.preventDefault(); updateControl(selectedId, cfg.tx || 0, (cfg.ty || 0) - step, cfg.sc || 1); }
    else if (e.code === 'ArrowDown') { e.preventDefault(); updateControl(selectedId, cfg.tx || 0, (cfg.ty || 0) + step, cfg.sc || 1); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); scaleControl(selectedId, 0.10); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); scaleControl(selectedId, -0.10); }
  });

  window.addEventListener('resize', () => applySavedLayout());
  window.addEventListener('orientationchange', () => setTimeout(() => applySavedLayout(), 160));

  function reset() {
    activeBtnPointers.clear();
    if (buttonsRootEl) {
      buttonsRootEl.querySelectorAll('[data-touch-btn]').forEach((b) => b.classList.remove('pressed'));
    }
    for (const k of BTN_KEYS) state[k] = false;
    clearDpad();
  }

  applySavedLayout();

  return {
    reset,
    getState: () => ({ ...state }),
    enterEditMode,
    exitEditMode,
    isEditing: () => editing,
    applySavedLayout,
    resetLayout,
  };
}
