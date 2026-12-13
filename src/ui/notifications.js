/** Priority-ordered, deduplicated toast queue. */
export function createNotificationSystem(state, getElement) {
  function renderToasts() {
    const secondary = state.toastQueue[0];
    getElement('toast').textContent = state.toastCurrent?.s || '';
    getElement('toast').classList.toggle('show', !!state.toastCurrent);
    getElement('toastSecondary').textContent = secondary?.s || '';
    getElement('toastSecondary').classList.toggle('show', !!secondary);
  }

  function toast(message, priority = 1) {
    if (priority === 0 && state.toastCurrent) return;
    if (state.toastCurrent?.s === message || state.toastQueue.some((item) => item.s === message)) return;
    const item = { s: message, priority };
    if (!state.toastCurrent || priority > state.toastCurrent.priority) {
      if (state.toastCurrent && state.toastCurrent.priority >= 1) state.toastQueue.push(state.toastCurrent);
      state.toastCurrent = item;
      state.toastTimer = 2.2;
    } else {
      state.toastQueue.push(item);
    }
    state.toastQueue.sort((a, b) => b.priority - a.priority);
    state.toastQueue.length = Math.min(5, state.toastQueue.length);
    renderToasts();
  }

  function clearToasts() {
    state.toastQueue = [];
    state.toastCurrent = null;
    state.toastTimer = 0;
    renderToasts();
  }

  function tickToasts(dt) {
    if (!state.toastCurrent) return;
    state.toastTimer -= dt;
    if (state.toastTimer <= 0) {
      state.toastCurrent = state.toastQueue.shift() || null;
      state.toastTimer = state.toastCurrent ? 2.2 : 0;
      renderToasts();
    }
  }

  return Object.freeze({ toast, renderToasts, clearToasts, tickToasts });
}
