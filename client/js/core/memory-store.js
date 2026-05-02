/**
 * memory-store.js
 * In-memory message store. NEVER writes to disk, localStorage, or IndexedDB.
 * All data lives in JS heap only. Anti-forensic overwrite on delete.
 */
export class MemoryStore {
  #messages   = new Map(); // msgId → message object
  #files      = new Map(); // fileId → { blob, url }
  #objectUrls = new Set();
  #limit      = Infinity;
  #onOverflow = null;

  setLimit(n, onOverflow) {
    this.#limit      = n;
    this.#onOverflow = onOverflow;
  }

  add(msg) {
    this.#messages.set(msg.id, { ...msg });
    // Enforce message limit — wipe oldest
    if (this.#messages.size > this.#limit) {
      const oldest = this.#messages.keys().next().value;
      this.#onOverflow?.(oldest);
      this.delete(oldest);
    }
    return msg.id;
  }

  get(id)   { return this.#messages.get(id); }
  has(id)   { return this.#messages.has(id); }

  getAll()  {
    return Array.from(this.#messages.values())
      .sort((a, b) => a.timestamp - b.timestamp);
  }

  updateStatus(id, status) {
    const msg = this.#messages.get(id);
    if (msg) { msg.status = status; this.#messages.set(id, msg); }
  }

  /** Anti-forensic delete: overwrite buffer before GC can claim it */
  delete(id) {
    const msg = this.#messages.get(id);
    if (!msg) return false;
    if (msg.rawBuffer instanceof ArrayBuffer) {
      crypto.getRandomValues(new Uint8Array(msg.rawBuffer));
    }
    this.#messages.delete(id);
    return true;
  }

  addFile(fileId, blob) {
    const url = URL.createObjectURL(blob);
    this.#files.set(fileId, { blob, url });
    this.#objectUrls.add(url);
    return url;
  }

  getFile(fileId) { return this.#files.get(fileId); }

  /** Nuclear wipe — called on panic, tab close, session timeout */
  wipeAll() {
    this.#messages.forEach((msg) => {
      if (msg.rawBuffer instanceof ArrayBuffer) {
        crypto.getRandomValues(new Uint8Array(msg.rawBuffer));
      }
    });
    this.#messages.clear();
    this.#objectUrls.forEach(url => URL.revokeObjectURL(url));
    this.#files.clear();
    this.#objectUrls.clear();
  }

  get size() { return this.#messages.size; }
}
