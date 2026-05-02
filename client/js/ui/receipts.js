/**
 * receipts.js
 * Read receipt state machine: sent → delivered → read.
 * Synced via P2P control messages.
 */
export class ReadReceipts {
  static STATES = { sent: '✓', delivered: '✓✓', read: '✓✓' };
  static CLASSES = { sent: 'receipt-sent', delivered: 'receipt-delivered', read: 'receipt-read' };

  /**
   * Update the receipt indicator for a message bubble.
   * @param {string} msgId
   * @param {'sent'|'delivered'|'read'} state
   */
  static update(msgId, state) {
    const el = document.getElementById(`receipt-${msgId}`);
    if (!el) return;
    el.textContent = ReadReceipts.STATES[state] ?? '';
    el.className   = `receipt ${ReadReceipts.CLASSES[state] ?? ''}`;
    el.title       = state.charAt(0).toUpperCase() + state.slice(1);
  }

  /** Build the receipt element HTML string for embedding in message bubbles. */
  static html(msgId) {
    return `<span id="receipt-${msgId}" class="receipt receipt-sent" title="Sent">✓</span>`;
  }
}
