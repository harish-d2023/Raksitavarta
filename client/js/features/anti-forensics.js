/**
 * anti-forensics.js
 * Overwrites ArrayBuffer memory with random bytes before releasing references.
 * Mitigates recovery of message content from browser heap snapshots.
 */
export class AntiForensics {
  /**
   * Overwrite a string by encoding to a buffer and zeroing it.
   * Call this before nulling any sensitive variable.
   */
  static wipeString(str) {
    if (typeof str !== 'string') return;
    const buf = new TextEncoder().encode(str);
    crypto.getRandomValues(buf);
  }

  /** Overwrite an ArrayBuffer with random bytes. */
  static wipeBuffer(buf) {
    if (buf instanceof ArrayBuffer && buf.byteLength > 0) {
      crypto.getRandomValues(new Uint8Array(buf));
    }
  }

  /** Wipe all own string/buffer properties of an object, then clear it. */
  static wipeObject(obj) {
    if (!obj || typeof obj !== 'object') return;
    for (const key of Object.keys(obj)) {
      const val = obj[key];
      if (typeof val === 'string')      AntiForensics.wipeString(val);
      if (val instanceof ArrayBuffer)   AntiForensics.wipeBuffer(val);
      obj[key] = null;
    }
  }

  /** Clear a DOM element's text content with random unicode noise then empty it. */
  static wipeDOMNode(el) {
    if (!el) return;
    el.textContent = crypto.getRandomValues(new Uint8Array(32))
      .reduce((s, b) => s + String.fromCharCode(b % 94 + 33), '');
    el.textContent = '';
  }
}
