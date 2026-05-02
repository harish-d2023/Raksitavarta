/**
 * clipboard.js
 * Copy-protection: automatically clears clipboard 10 seconds after any copy.
 */
export class ClipboardManager {
  #clearTimer = null;
  #CLEAR_MS   = 10_000;

  /**
   * Copy text to clipboard and schedule auto-clear after 10 seconds.
   * @param {string} text
   * @returns {Promise<void>}
   */
  async copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      this.#scheduleClear();
      return true;
    } catch {
      // Fallback for older browsers
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity  = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      this.#scheduleClear();
      return true;
    }
  }

  #scheduleClear() {
    clearTimeout(this.#clearTimer);
    this.#clearTimer = setTimeout(async () => {
      try { await navigator.clipboard.writeText(''); } catch { /* ignore */ }
    }, this.#CLEAR_MS);
  }

  destroy() { clearTimeout(this.#clearTimer); }
}
