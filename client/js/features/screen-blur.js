/**
 * screen-blur.js
 * Blurs the chat UI on tab switch or after idle period.
 * Click/focus/return to unblur.
 */
export class ScreenBlur {
  #blurEl      = null;
  #idleTimer   = null;
  #idleMs      = 60_000; // default 1 minute
  #enabled     = true;
  #lastActivity = Date.now();

  /**
   * @param {HTMLElement} overlay - the blur overlay element
   * @param {number} idleSeconds - idle timeout in seconds (0 = disabled)
   */
  init(overlay, idleSeconds = 60) {
    this.#blurEl  = overlay;
    this.#idleMs  = idleSeconds > 0 ? idleSeconds * 1000 : Infinity;

    // Tab visibility change
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.#blur();
      else                  this.#unblur();
    });

    // Idle detection
    const resetIdle = () => {
      this.#lastActivity = Date.now();
      this.#resetIdleTimer();
      this.#unblur();
    };
    ['mousemove', 'keydown', 'click', 'touchstart'].forEach(ev =>
      document.addEventListener(ev, resetIdle, { passive: true })
    );

    // Unblur on overlay click
    this.#blurEl?.addEventListener('click', () => this.#unblur());

    this.#resetIdleTimer();
  }

  setIdleTimeout(seconds) {
    this.#idleMs = seconds > 0 ? seconds * 1000 : Infinity;
    this.#resetIdleTimer();
  }

  setEnabled(val) { this.#enabled = val; }

  forceBlur()   { this.#blur(); }
  forceUnblur() { this.#unblur(); }

  #blur() {
    if (!this.#enabled || !this.#blurEl) return;
    this.#blurEl.classList.add('active');
  }

  #unblur() {
    this.#blurEl?.classList.remove('active');
    this.#resetIdleTimer();
  }

  #resetIdleTimer() {
    clearTimeout(this.#idleTimer);
    if (this.#idleMs === Infinity) return;
    this.#idleTimer = setTimeout(() => this.#blur(), this.#idleMs);
  }

  destroy() { clearTimeout(this.#idleTimer); }
}
