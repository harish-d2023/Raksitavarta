/**
 * self-destruct.js
 * Manages self-destructing message timers.
 * Timers run on the receiver's side; the sender's client mirrors via metadata.
 */
export class SelfDestruct {
  #timers    = new Map(); // msgId → timeoutId
  #onExpire  = null;

  /** @param {Function} onExpire - called with (msgId) when timer fires */
  constructor(onExpire) {
    this.#onExpire = onExpire;
  }

  /**
   * Start a self-destruct countdown for a message.
   * @param {string} msgId
   * @param {number} seconds - 0 means "never"
   */
  start(msgId, seconds) {
    if (!seconds || seconds <= 0) return;
    this.cancel(msgId); // clear any existing timer

    const id = setTimeout(() => {
      this.#timers.delete(msgId);
      this.#onExpire?.(msgId);
    }, seconds * 1000);

    this.#timers.set(msgId, { id, seconds, startedAt: Date.now() });
    this.#updateRing(msgId, seconds);
  }

  cancel(msgId) {
    const t = this.#timers.get(msgId);
    if (t) { clearTimeout(t.id); this.#timers.delete(msgId); }
  }

  cancelAll() {
    this.#timers.forEach(t => clearTimeout(t.id));
    this.#timers.clear();
  }

  /** Remaining seconds for a message, or null. */
  remaining(msgId) {
    const t = this.#timers.get(msgId);
    if (!t) return null;
    return Math.max(0, t.seconds - Math.floor((Date.now() - t.startedAt) / 1000));
  }

  /** Animate the SVG countdown ring on the message bubble. */
  #updateRing(msgId, seconds) {
    const el = document.getElementById(`sd-ring-${msgId}`);
    if (!el) return;
    el.style.setProperty('--sd-duration', `${seconds}s`);
    el.classList.add('ticking');
  }

  /** Convenience: parse label to seconds. */
  static parseTimer(label) {
    const map = { '5s': 5, '30s': 30, '1m': 60, '5m': 300, 'never': 0 };
    return map[label] ?? 0;
  }
}
