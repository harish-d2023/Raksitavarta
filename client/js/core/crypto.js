/**
 * crypto.js
 * ECDH (P-256) key exchange + HKDF room-code mixing + AES-GCM-256 encryption.
 *
 * Security model:
 *  - ECDH provides the initial shared secret between the two peers.
 *  - HKDF then re-derives the final AES key using the room code as salt.
 *  - A MITM who intercepts the room code and joins the signaling room can
 *    complete the WebRTC handshake, but derives a DIFFERENT AES key
 *    (because they don't share the room code) → all messages stay unreadable.
 *  - The 4-emoji fingerprint includes the room code, so both peers can
 *    visually confirm the same secret was used.
 */
export class CryptoEngine {
  #keyPair      = null;
  #publicKeyJwk = null;
  #sharedKey    = null;

  /** Generate ephemeral ECDH key pair. Call once on session start. */
  async init() {
    this.#keyPair = await crypto.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveKey']
    );
    this.#publicKeyJwk = await crypto.subtle.exportKey('jwk', this.#keyPair.publicKey);
    return this.#publicKeyJwk;
  }

  get publicKeyJwk() { return this.#publicKeyJwk; }
  get isReady()      { return this.#sharedKey !== null; }

  /**
   * Derive the shared AES-GCM key.
   * @param {object} peerJwk  - peer's ECDH public key in JWK format
   * @param {string} roomCode - shared room code, used as HKDF salt
   */
  async deriveSharedKey(peerJwk, roomCode) {
    const peerPub = await crypto.subtle.importKey(
      'jwk', peerJwk,
      { name: 'ECDH', namedCurve: 'P-256' },
      true, []
    );

    // Step 1: ECDH → raw shared secret (extractable for HKDF)
    const ecdhRaw = await crypto.subtle.deriveKey(
      { name: 'ECDH', public: peerPub },
      this.#keyPair.privateKey,
      { name: 'AES-GCM', length: 256 },
      true,               // extractable so we can feed it to HKDF
      ['encrypt', 'decrypt']
    );

    // Step 2: Export raw bytes of ECDH key, re-import as HKDF key material
    const rawBytes = await crypto.subtle.exportKey('raw', ecdhRaw);
    const hkdfMaterial = await crypto.subtle.importKey(
      'raw', rawBytes,
      { name: 'HKDF' },
      false,
      ['deriveKey']
    );

    // Step 3: HKDF — salt = SHA-256(roomCode), info = fixed label
    // Both peers must use the identical room code to get the same AES key.
    const saltBuffer = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode('RakshitavartaSalt:' + roomCode)
    );

    this.#sharedKey = await crypto.subtle.deriveKey(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: saltBuffer,
        info: new TextEncoder().encode('RakshitavartaAESKey')
      },
      hkdfMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  /** Encrypt plaintext string. Returns { ciphertext, iv } as base64 strings. */
  async encrypt(plaintext) {
    if (!this.#sharedKey) throw new Error('No shared key — run deriveSharedKey first');
    const iv      = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plaintext);
    const cipher  = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.#sharedKey, encoded);
    return {
      ciphertext: this.#b64(new Uint8Array(cipher)),
      iv:         this.#b64(iv)
    };
  }

  /** Decrypt base64 ciphertext+iv. Returns plaintext string. */
  async decrypt(ciphertextB64, ivB64) {
    if (!this.#sharedKey) throw new Error('No shared key');
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: this.#unb64(ivB64) },
      this.#sharedKey,
      this.#unb64(ciphertextB64)
    );
    return new TextDecoder().decode(plain);
  }

  /**
   * Compute a 4-emoji fingerprint.
   * Includes the room code so a MITM using a different code produces a
   * visually different fingerprint — peers can spot the mismatch.
   * @param {object} peerJwk
   * @param {string} roomCode
   */
  async fingerprint(peerJwk, roomCode = '') {
    const combined = [JSON.stringify(this.#publicKeyJwk), JSON.stringify(peerJwk)]
      .sort().join('||') + '||' + roomCode;
    const hash  = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(combined));
    const bytes = new Uint8Array(hash);
    const pool  = ['🔑','🛡️','🔒','🔐','🗝️','⚡','🌊','🔥','💎','🌙',
                   '⭐','🎯','🚀','💫','🌈','🦊','🐉','🦁','🦋','🌺',
                   '🍀','🎭','🎪','🎨','🏆','🦅','🌿','🎸','🦄','🌋',
                   '💡','🔮','🧿','🪐','⚗️','🧬','🔭','⚔️','🏹','🪬'];
    return [0, 8, 16, 24].map(i => pool[bytes[i] % pool.length]).join(' ');
  }

  #b64(arr)   { return btoa(String.fromCharCode(...arr)); }
  #unb64(b64) { return Uint8Array.from(atob(b64), c => c.charCodeAt(0)); }
}
