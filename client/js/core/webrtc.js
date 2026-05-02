/**
 * webrtc.js
 * WebRTC DataChannel manager.
 * Handles offer/answer flow, ICE, and the DataChannel for P2P messaging.
 */
export class WebRTCManager {
  #pc        = null;
  #channel   = null;
  #handlers  = {};
  #roomId    = null;
  #signaling = null;

  static #ICE = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];

  /**
   * @param {string} roomId
   * @param {boolean} isInitiator - true for the peer who created the room
   * @param {SignalingClient} signaling
   */
  async init(roomId, isInitiator, signaling) {
    this.#roomId    = roomId;
    this.#signaling = signaling;
    this.#pc        = new RTCPeerConnection({ iceServers: WebRTCManager.#ICE });

    // ICE candidate relay
    this.#pc.onicecandidate = ({ candidate }) => {
      if (candidate) signaling.sendIce(roomId, candidate);
    };

    this.#pc.onconnectionstatechange = () => {
      this.#fire('state', this.#pc.connectionState);
    };

    // Wire signaling events to WebRTC handlers
    signaling.on('offer',  sdp       => this.#handleOffer(sdp));
    signaling.on('answer', sdp       => this.#handleAnswer(sdp));
    signaling.on('ice',    candidate => this.#pc.addIceCandidate(candidate));

    if (isInitiator) {
      this.#channel = this.#pc.createDataChannel('chat', { ordered: true });
      this.#bindChannel(this.#channel);
      const offer = await this.#pc.createOffer();
      await this.#pc.setLocalDescription(offer);
      signaling.sendOffer(roomId, this.#pc.localDescription);
    } else {
      this.#pc.ondatachannel = ({ channel }) => {
        this.#channel = channel;
        this.#bindChannel(channel);
      };
    }
  }

  /** Send a JSON-serialisable message over the DataChannel. */
  send(payload) {
    if (this.#channel?.readyState === 'open') {
      this.#channel.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  /** Send a raw ArrayBuffer (for file chunks). */
  sendBinary(buffer) {
    if (this.#channel?.readyState === 'open') {
      this.#channel.send(buffer);
      return true;
    }
    return false;
  }

  on(event, handler) { this.#handlers[event] = handler; }

  close() {
    this.#channel?.close();
    this.#pc?.close();
  }

  // ── Private ────────────────────────────────────────────────────────────

  #bindChannel(ch) {
    ch.onopen    = ()  => this.#fire('open');
    ch.onclose   = ()  => this.#fire('close');
    ch.onerror   = (e) => this.#fire('error', e);
    ch.onmessage = ({ data }) => {
      if (data instanceof ArrayBuffer) {
        this.#fire('binary', data);
      } else {
        try { this.#fire('message', JSON.parse(data)); }
        catch { /* ignore malformed */ }
      }
    };
  }

  async #handleOffer(sdp) {
    await this.#pc.setRemoteDescription(new RTCSessionDescription(sdp));
    const answer = await this.#pc.createAnswer();
    await this.#pc.setLocalDescription(answer);
    this.#signaling.sendAnswer(this.#roomId, this.#pc.localDescription);
  }

  async #handleAnswer(sdp) {
    await this.#pc.setRemoteDescription(new RTCSessionDescription(sdp));
  }

  #fire(event, data) { this.#handlers[event]?.(data); }
}
