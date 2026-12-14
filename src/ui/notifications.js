/** Priority-ordered, deduplicated toast queue. */
export function createNotificationSystem(state, getElement) {
  const recent = new Map();
  let sequence = 0;

  function renderToasts() {
    const secondary = state.toastQueue[0];
    const primaryElement = getElement('toast');
    const secondaryElement = getElement('toastSecondary');
    primaryElement.textContent = state.toastCurrent?.s || '';
    primaryElement.classList.toggle('show', !!state.toastCurrent);
    secondaryElement.textContent = secondary?.s || '';
    secondaryElement.classList.toggle('show', !!secondary);
  }

  function toast(message, priority = 1) {
    const text = String(message || '').trim();
    if (!text) return;
    if (state.toastCurrent?.s === text || state.toastQueue.some((item) => item.s === text)) return;
    const now = Date.now();
    const previous = recent.get(text);
    if (previous && now - previous < 1600) return;
    recent.set(text, now);
    if (recent.size > 80) {
      for (const [key, at] of recent) if (now - at > 10000) recent.delete(key);
    }

    const item = { s: text, priority: Number.isFinite(priority) ? priority : 1, sequence: ++sequence };
    if (item.priority === 0 && state.toastCurrent) return;
    if (!state.toastCurrent) {
      state.toastCurrent = item;
      state.toastTimer = 2.2;
    } else if (item.priority > state.toastCurrent.priority) {
      if (state.toastCurrent.priority > 0) state.toastQueue.push(state.toastCurrent);
      state.toastCurrent = item;
      state.toastTimer = 2.2;
    } else {
      state.toastQueue.push(item);
    }
    state.toastQueue.sort((a, b) => b.priority - a.priority || a.sequence - b.sequence);
    if (state.toastQueue.length > 5) state.toastQueue.length = 5;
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
