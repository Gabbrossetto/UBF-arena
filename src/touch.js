// Virtual Touch Gamepad for Mobile / Tablet play (multi-touch Pointer Events)

const DIR_KEYS = ['left', 'right', 'up', 'down'];
const BTN_KEYS = ['light', 'heavy', 'kick', 'special1', 'special2', 'super', 'maxMode'];

export function createTouchController({
  rootEl,
  dpadEl,
  nubEl,
  buttonsRootEl,
  pauseBtnEl,
  onInputChange,
  onPauseToggle,
  onFirstTouch,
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
  };

  let dpadPointerId = null;
  // Map<pointerId, string> for action buttons
  const activeBtnPointers = new Map();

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
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = Math.max(24, rect.width * 0.42);
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);

    // Clamp visual nub inside pad
    const clampedDist = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const vx = dist > 0 ? Math.cos(angle) * clampedDist : 0;
    const vy = dist > 0 ? Math.sin(angle) * clampedDist : 0;
    if (nubEl) {
      nubEl.style.transform = `translate(calc(-50% + ${vx.toFixed(1)}px), calc(-50% + ${vy.toFixed(1)}px))`;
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
      // Slightly stricter vertical threshold for up to avoid accidental jumps when walking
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
      if (e.pointerId !== dpadPointerId) return;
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

  if (pauseBtnEl) {
    pauseBtnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (onFirstTouch) onFirstTouch();
      if (onPauseToggle) onPauseToggle();
    });
  }

  // Prevent context menu on long-press over touch controls
  if (rootEl) {
    rootEl.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function reset() {
    activeBtnPointers.clear();
    if (buttonsRootEl) {
      buttonsRootEl.querySelectorAll('[data-touch-btn]').forEach((b) => b.classList.remove('pressed'));
    }
    for (const k of BTN_KEYS) state[k] = false;
    clearDpad();
  }

  return {
    reset,
    getState: () => ({ ...state }),
  };
}
