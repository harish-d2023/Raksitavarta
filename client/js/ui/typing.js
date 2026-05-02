/**
 * typing.js
 * Typing indicator — debounced P2P control messages.
 */
export class TypingIndicator {
  #webrtc    = null;
  #sendTimer = null;
  #hideTimer = null;
  #isTyping  = false;
  #indicatorEl = null;
  #DEBOUNCE_MS = 1500;
  #HIDE_MS     = 3000;

  init(webrtc, indicatorEl) {
    this.#webrtc      = webrtc;
    this.#indicatorEl = indicatorEl;
  }

  /** Call on every keydown in the message input. */
  onInput() {
    if (!this.#isTyping) {
      this.#isTyping = true;
      this.#webrtc?.send({ type: 'typing', state: true });
    }
    clearTimeout(this.#sendTimer);
    this.#sendTimer = setTimeout(() => {
      this.#isTyping = false;
      this.#webrtc?.send({ type: 'typing', state: false });
    }, this.#DEBOUNCE_MS);
  }

  /** Call when message is sent to immediately stop typing indicator. */
  onSend() {
    clearTimeout(this.#sendTimer);
    if (this.#isTyping) {
      this.#isTyping = false;
      this.#webrtc?.send({ type: 'typing', state: false });
    }
  }

  /** Handle incoming typing control message from peer. */
  handlePeerTyping(state) {
    clearTimeout(this.#hideTimer);
    if (state) {
      this.#indicatorEl?.classList.add('visible');
      // Auto-hide after 3s in case stop event is missed
      this.#hideTimer = setTimeout(() => this.#indicatorEl?.classList.remove('visible'), this.#HIDE_MS);
    } else {
      this.#indicatorEl?.classList.remove('visible');
    }
  }
}
