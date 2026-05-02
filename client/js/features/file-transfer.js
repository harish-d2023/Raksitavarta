/**
 * file-transfer.js
 * P2P chunked file transfer over WebRTC DataChannel.
 * Chunk size: 64 KB. Max file size: 10 MB.
 */
import { ExifStrip } from './exif-strip.js';

const CHUNK_SIZE = 64 * 1024; // 64 KB
const MAX_SIZE   = 10 * 1024 * 1024; // 10 MB

export class FileTransfer {
  #webrtc       = null;
  #store        = null;
  #incoming     = new Map(); // fileId → { meta, chunks, received }
  #onComplete   = null;
  #onProgress   = null;

  /**
   * @param {WebRTCManager} webrtc
   * @param {MemoryStore} store
   * @param {Function} onComplete(fileId, url, meta)
   * @param {Function} onProgress(fileId, pct)
   */
  init(webrtc, store, onComplete, onProgress) {
    this.#webrtc     = webrtc;
    this.#store      = store;
    this.#onComplete = onComplete;
    this.#onProgress = onProgress;
  }

  /** Send a file to the peer. */
  async send(file) {
    if (file.size > MAX_SIZE) throw new Error('File exceeds 10 MB limit');

    // Strip EXIF from images
    const cleaned   = await ExifStrip.strip(file);
    const fileId    = crypto.randomUUID();
    const buf       = await cleaned.arrayBuffer();
    const total     = Math.ceil(buf.byteLength / CHUNK_SIZE);

    // Send metadata header first
    this.#webrtc.send({
      type: 'file-meta',
      fileId, total,
      name:     file.name,
      mimeType: file.type,
      size:     cleaned.size
    });

    // Send chunks
    for (let i = 0; i < total; i++) {
      const chunk = buf.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      // Prefix each binary chunk with a small JSON header (12-byte padded)
      const header    = JSON.stringify({ fileId, index: i });
      const headerBuf = new TextEncoder().encode(header.padEnd(512));
      const combined  = new Uint8Array(headerBuf.byteLength + chunk.byteLength);
      combined.set(new Uint8Array(headerBuf), 0);
      combined.set(new Uint8Array(chunk), headerBuf.byteLength);
      this.#webrtc.sendBinary(combined.buffer);

      this.#onProgress?.(fileId, Math.round(((i + 1) / total) * 100));
      // Small yield to avoid blocking
      await new Promise(r => setTimeout(r, 0));
    }
    return fileId;
  }

  /** Handle incoming file-meta control message. */
  handleMeta(meta) {
    this.#incoming.set(meta.fileId, {
      meta,
      chunks:   new Array(meta.total),
      received: 0
    });
  }

  /** Handle incoming binary chunk (ArrayBuffer). */
  handleBinary(buf) {
    const headerBuf = buf.slice(0, 512);
    const header    = JSON.parse(new TextDecoder().decode(headerBuf).trim());
    const { fileId, index } = header;
    const state = this.#incoming.get(fileId);
    if (!state) return;

    state.chunks[index] = buf.slice(512);
    state.received++;

    const pct = Math.round((state.received / state.meta.total) * 100);
    this.#onProgress?.(fileId, pct);

    if (state.received === state.meta.total) {
      const blob = new Blob(state.chunks, { type: state.meta.mimeType });
      const url  = this.#store.addFile(fileId, blob);
      this.#incoming.delete(fileId);
      this.#onComplete?.(fileId, url, state.meta);
    }
  }
}
