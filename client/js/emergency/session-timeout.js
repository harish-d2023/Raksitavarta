/**
 * session-timeout.js
 * Auto-disconnect after configurable inactivity period.
 * Resets on any user interaction.
 */
export class SessionTimeout {
  #timer     = null;
  #timeoutMs = 15 * 60 * 1000; // default 15 min
  #onTimeout = null;
  #active    = false;
  #events    = ['mousemove','keydown','click','touchstart','wheel'];
  #resetBound = null;

  /**
   * @param {Function} onTimeout - called when session expires
   */
  init(onTimeout) {
    this.#onTimeout  = onTimeout;
    this.#resetBound = () => this.#reset();
  }

  start(timeoutSeconds) {
    this.#timeoutMs = timeoutSeconds * 1000;
    this.#active    = true;
    this.#events.forEach(ev =>
      document.addEventListener(ev, this.#resetBound, { passive: true })
    );
    this.#reset();
  }

  stop() {
    this.#active = false;
    clearTimeout(this.#timer);
    this.#events.forEach(ev =>
      document.removeEventListener(ev, this.#resetBound)
    );
  }

  setDuration(seconds) {
    this.#timeoutMs = seconds * 1000;
    if (this.#active) this.#reset();
  }

  #reset() {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.stop();
      this.#onTimeout?.();
    }, this.#timeoutMs);
  }

  /** Human-readable options map. */
  static OPTIONS = { '5m': 300, '15m': 900, '30m': 1800, '1h': 3600 };
}
