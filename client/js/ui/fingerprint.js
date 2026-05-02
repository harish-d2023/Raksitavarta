/**
 * fingerprint.js
 * Displays the 4-emoji MITM verification fingerprint in the UI.
 */
export class FingerprintDisplay {
  #el = null;

  /** @param {HTMLElement} container */
  mount(container) {
    this.#el = container;
    this.#el.innerHTML = `
      <span class="fp-label">🔗 Connection ID</span>
      <span class="fp-emojis" id="fp-emojis" title="Verify this matches your peer's display">
        <span class="fp-spinner">◌</span>
      </span>
    `;
  }

  /** Show the computed fingerprint. */
  show(fingerprint) {
    const el = document.getElementById('fp-emojis');
    if (!el) return;
    el.innerHTML = '';
    fingerprint.split(' ').forEach(emoji => {
      const span = document.createElement('span');
      span.className   = 'fp-emoji';
      span.textContent = emoji;
      el.appendChild(span);
    });
    this.#el?.classList.add('verified');
  }

  setVerifying() {
    const el = document.getElementById('fp-emojis');
    if (el) el.innerHTML = '<span class="fp-spinner">◌</span> Computing…';
  }
}
