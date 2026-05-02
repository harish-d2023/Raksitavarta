/**
 * panic.js
 * Panic button: instantly wipes all messages, clears DOM, reloads page.
 * Triggered by red button click OR Ctrl+Shift+X hotkey.
 */
export class PanicButton {
  #store   = null;
  #webrtc  = null;
  #onPanic = null;

  /**
   * @param {MemoryStore} store
   * @param {WebRTCManager} webrtc
   * @param {Function} onPanic - additional cleanup callback
   */
  init(store, webrtc, onPanic) {
    this.#store   = store;
    this.#webrtc  = webrtc;
    this.#onPanic = onPanic;

    // Keyboard shortcut: Ctrl+Shift+X
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.key === 'X') {
        e.preventDefault();
        this.trigger();
      }
    });
  }

  /** Bind to a button element. */
  bindButton(btn) {
    btn.addEventListener('click', () => this.trigger());
  }

  trigger() {
    // 1. Wipe all message memory
    this.#store?.wipeAll();
    // 2. Close P2P connection
    this.#webrtc?.close();
    // 3. Custom cleanup
    this.#onPanic?.();
    // 4. Wipe DOM content
    const chat = document.getElementById('messages-container');
    if (chat) {
      // Overwrite text content with noise before clearing
      chat.querySelectorAll('.msg-text').forEach(el => {
        el.textContent = '████████████████';
        el.textContent = '';
      });
      chat.innerHTML = '';
    }
    // 5. Clear session storage
    sessionStorage.clear();
    // 6. Hard reload to blank state
    setTimeout(() => window.location.replace('/'), 100);
  }
}
