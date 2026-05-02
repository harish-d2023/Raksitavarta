/**
 * signaling.js
 * Thin wrapper around Socket.io for WebRTC signaling only.
 * No message content ever passes through this class.
 */
export class SignalingClient {
  #socket   = null;
  #handlers = {};

  /** Connect to signaling server. Returns this socket's ID. */
  connect(serverUrl) {
    return new Promise((resolve, reject) => {
      // io is loaded from /socket.io/socket.io.js served by the server
      this.#socket = window.io(serverUrl);
      this.#socket.on('connect',       ()         => resolve(this.#socket.id));
      this.#socket.on('connect_error', (err)      => reject(err));
      this.#socket.on('peer-joined',   ()         => this.#fire('peer-joined'));
      this.#socket.on('peer-left',     ()         => this.#fire('peer-left'));
      this.#socket.on('room-full',     ()         => this.#fire('room-full'));
      this.#socket.on('room-joined',   (data)     => this.#fire('room-joined', data));
      this.#socket.on('offer',  ({ sdp })         => this.#fire('offer',  sdp));
      this.#socket.on('answer', ({ sdp })         => this.#fire('answer', sdp));
      this.#socket.on('ice',    ({ candidate })   => this.#fire('ice',    candidate));
    });
  }

  joinRoom(roomId)              { this.#socket.emit('join-room', roomId); }
  sendOffer(room, sdp)          { this.#socket.emit('offer',  { room, sdp }); }
  sendAnswer(room, sdp)         { this.#socket.emit('answer', { room, sdp }); }
  sendIce(room, candidate)      { this.#socket.emit('ice',    { room, candidate }); }

  on(event, handler)            { this.#handlers[event] = handler; }
  #fire(event, data)            { this.#handlers[event]?.(data); }
  disconnect()                  { this.#socket?.disconnect(); }
}
