# Rakṣitavārtā — Secure P2P Web Chat

> *Rakṣitavārtā* (रक्षितवार्ता) — Sanskrit for "Protected Message"

A **truly serverless, peer-to-peer, zero-knowledge** web chat application. Messages never touch a server. No database. No disk writes. When the tab closes, everything vanishes.

---

## Architecture Overview

### The Core Shift: Server-Centric → Pure P2P

The original plan stored encrypted messages on a server. This revision eliminates that entirely. The only server is a **lightweight signaling relay** used solely to bootstrap the WebRTC handshake (SDP/ICE exchange). It never sees message content.

```
┌────────────────────────────────────────────────────────────┐
│                    PEER A (Browser)                        │
│  ┌──────────────┐  ┌─────────────┐  ┌──────────────────┐  │
│  │   UI Layer   │  │ Crypto Layer│  │  Memory Store    │  │
│  │  (HTML/CSS/  │◄─┤ (WebCrypto) │  │ (RAM only, zero  │  │
│  │     JS)      │  │ AES-GCM +   │  │  disk writes)    │  │
│  └──────┬───────┘  │ ECDH/DTLS   │  └──────────────────┘  │
│         │          └─────────────┘                        │
└─────────┼──────────────────────────────────────────────────┘
          │ WebRTC DataChannel (DTLS encrypted)
          │ (Direct P2P — NO server in this path)
┌─────────┼──────────────────────────────────────────────────┐
│         │          PEER B (Browser)                        │
│  ┌──────┴───────┐  ┌─────────────┐  ┌──────────────────┐  │
│  │   UI Layer   │  │ Crypto Layer│  │  Memory Store    │  │
│  │  (HTML/CSS/  │◄─┤ (WebCrypto) │  │ (RAM only, zero  │  │
│  │     JS)      │  │ AES-GCM +   │  │  disk writes)    │  │
│  └──────────────┘  │ ECDH/DTLS   │  └──────────────────┘  │
│                    └─────────────┘                        │
└────────────────────────────────────────────────────────────┘
          ▲
          │ Only for WebRTC handshake (SDP/ICE)
          │ NEVER sees messages
┌─────────┴──────────────────────────────────────────────────┐
│               SIGNALING SERVER (Node.js)                   │
│   Socket.io relay — exchanges SDP offers/answers only      │
│   No message storage. No user accounts. No logging.        │
└────────────────────────────────────────────────────────────┘
```

### Connection Flow
```
1. Peer A generates ephemeral Peer ID (random UUID per session)
2. Peer A shares room code with Peer B (out-of-band: copy/paste)
3. Both connect to signaling server to exchange WebRTC SDP/ICE
4. WebRTC DataChannel established (DTLS encrypted P2P tunnel)
5. Application-layer ECDH key exchange over the DataChannel
6. All messages use AES-GCM on top of DTLS — double encrypted
7. Signaling server connection dropped after handshake
```

---

## Tech Stack

| Layer | Technology | Reason |
|---|---|---|
| P2P Transport | **WebRTC DataChannel** | True P2P, browser-native, DTLS encrypted |
| Signaling | **Socket.io** (server-side only for SDP relay) | Minimal footprint relay |
| Crypto | **Web Crypto API** (ECDH + AES-GCM) | Native, no third-party crypto |
| Storage | **JS `Map` / `Array` in memory only** | Zero disk traces |
| Styling | **Vanilla CSS** (glassmorphism, dark mode) | Full control |
| File Transfer | **WebRTC DataChannel** (chunked) | P2P, no upload to server |
| EXIF Stripping | **piexifjs** (client-side) | Strips metadata before transfer |
| Signaling Server | **Node.js + Express + Socket.io** | Ultra-lightweight |

---

## Project Structure

```
rakshitavarta/
├── server/                          # Signaling server ONLY
│   ├── index.js                     # Express + Socket.io signaling relay
│   └── package.json
│
└── client/                          # Pure frontend, no build step needed
    ├── index.html                   # Entry: room join / peer connect UI
    ├── chat.html                    # Main chat interface
    ├── css/
    │   ├── main.css                 # Design tokens, global styles
    │   ├── chat.css                 # Chat layout, bubbles, animations
    │   ├── markdown.css             # Rendered markdown styles
    │   └── emergency.css           # Panic overlay, blur effects
    └── js/
        ├── core/
        │   ├── crypto.js            # ECDH + AES-GCM engine
        │   ├── webrtc.js            # WebRTC DataChannel manager
        │   ├── signaling.js         # Signaling server client
        │   └── memory-store.js      # In-memory message store (no disk)
        ├── features/
        │   ├── self-destruct.js     # Message timers (5s/30s/1m/5m)
        │   ├── file-transfer.js     # P2P chunked file transfer (64KB)
        │   ├── exif-strip.js        # EXIF metadata removal
        │   ├── markdown.js          # Markdown parser + 16 format buttons
        │   ├── emoji.js             # 15 quick-emoji buttons
        │   ├── search.js            # Real-time message search
        │   ├── sensitive-blur.js    # Auto-detect passwords/SSN/CC blur
        │   ├── clipboard.js         # Copy protection (10s auto-clear)
        │   ├── screen-blur.js       # Tab-switch / idle screen blur
        │   └── anti-forensics.js   # Memory overwrite on delete
        ├── emergency/
        │   ├── panic.js             # Panic button + Ctrl+Shift+X handler
        │   └── session-timeout.js  # Inactivity auto-disconnect
        ├── ui/
        │   ├── fingerprint.js       # 4-emoji MITM fingerprint display
        │   ├── receipts.js          # Read receipt checkmarks
        │   ├── typing.js            # Typing indicator
        │   └── notifications.js    # Web Notifications API
        └── app.js                   # Main orchestrator
```

---

## Feature Breakdown

### 🔒 Privacy & Security

| Feature | Implementation Detail |
|---|---|
| **Direct P2P** | WebRTC DataChannel — messages routed peer-to-peer, never via server |
| **Memory-only storage** | All messages stored in a JS `Map` object; never written to `localStorage`, `sessionStorage`, `IndexedDB`, or cookies |
| **Ephemeral identity** | `crypto.randomUUID()` generates a new Peer ID on every page load — no accounts, no registration |
| **Auto-clear on close** | `window.addEventListener('beforeunload')` triggers memory wipe and `RTCPeerConnection.close()` |
| **Connection fingerprint** | SHA-256 hash of the shared ECDH public key, mapped to 4 emoji — displayed to both peers to visually confirm no MITM |
| **Sensitive content blur** | Regex patterns for passwords (e.g. `password: ...`), SSN (`\d{3}-\d{2}-\d{4}`), credit cards (`\d{4}[\s-]\d{4}...`) — matched text auto-blurred with click-to-reveal |
| **Metadata stripping** | `piexifjs` removes all EXIF data from images client-side before P2P transfer |
| **Anti-forensics** | On message delete, `Uint8Array` buffer overwritten with random bytes before dereferencing (`crypto.getRandomValues()` overwrite) |

---

### 💬 Messaging

| Feature | Implementation Detail |
|---|---|
| **Self-destructing messages** | Sender sets timer (5s / 30s / 1m / 5m / never). Timer metadata sent with message. Receiver's client auto-deletes + triggers anti-forensic wipe |
| **Delete for both** | P2P control message `{type: 'delete', id: msgId}` sent to peer; both clients remove from memory |
| **Read receipts** | Single ✓ = delivered to DataChannel. Double ✓✓ = peer's `message` event fired. Blue ✓✓ = peer's tab was active |
| **Typing indicators** | Debounced `{type: 'typing', state: true/false}` P2P control messages |
| **Markdown support** | 16 toolbar buttons: Bold, Italic, Underline, Strikethrough, Code, Code Block, H1–H3, Bullet List, Numbered List, Quote, Link, Horizontal Rule, Spoiler, Table. Rendered via lightweight custom parser |
| **Quick emojis** | 15 one-click emoji buttons in toolbar: 😂❤️😍🔥👍😭🙏😊🤔💀🤣✨😅👏🎉 |
| **Message search** | Real-time `input` event filtering against in-memory store; matching substrings highlighted with `<mark>` |
| **Copy protection** | After `navigator.clipboard.writeText()`, a 10-second timeout calls `navigator.clipboard.writeText('')` to clear clipboard |

---

### 📁 File Sharing

| Feature | Implementation Detail |
|---|---|
| **P2P transfer up to 10MB** | Files split into 64KB `ArrayBuffer` chunks, sent over WebRTC DataChannel sequentially |
| **Chunked transfer** | `{type:'file-chunk', id, index, total, data}` protocol; receiver reassembles with `Blob` constructor |
| **Progress bar** | `(chunksReceived / total) * 100` drives a CSS `width` transition on a `<progress>` element |
| **Image preview** | On reassembly, `URL.createObjectURL(blob)` renders inline `<img>` in message bubble |
| **EXIF stripping** | `piexifjs` called on `FileReader.readAsArrayBuffer` result before chunking begins |

---

### 🚨 Emergency Features

| Feature | Implementation Detail |
|---|---|
| **Panic button** | Red `☠ PANIC` button + `Ctrl+Shift+X` hotkey → wipes all message memory, clears DOM, reloads page |
| **Message limit** | User-selectable cap (10 / 25 / 50 / 100 messages). When exceeded, oldest message is anti-forensically wiped before removal |
| **Session timeout** | User sets inactivity window (5m / 15m / 30m / 1h). `mousemove`/`keydown` reset timer. On timeout: DataChannel closed, memory wiped, page blanked |
| **Screen blur** | `document.addEventListener('visibilitychange')` + idle timer → CSS `filter: blur(20px)` overlay on chat. Click/return to focus clears blur |

---

## Signaling Server (Minimal)

The signaling server is **intentionally dumb** — it only relays WebRTC handshake data.

```js
// server/index.js — entire signaling logic
io.on('connection', (socket) => {
  socket.on('join-room', (roomId) => {
    socket.join(roomId);
    socket.to(roomId).emit('peer-joined');
  });
  socket.on('offer',  (data) => socket.to(data.room).emit('offer',  data.sdp));
  socket.on('answer', (data) => socket.to(data.room).emit('answer', data.sdp));
  socket.on('ice',    (data) => socket.to(data.room).emit('ice',    data.candidate));
  // No logging. No storage. No auth required.
});
```

**No user accounts. No message storage. No logs written to disk.**

---

## Memory Store Design

```js
// js/core/memory-store.js
class MemoryStore {
  #messages = new Map();   // msgId → { sender, ciphertext, timestamp, timer }
  #files    = new Map();   // fileId → Blob (in RAM only)

  add(msg)    { this.#messages.set(msg.id, msg); }
  delete(id)  {
    const msg = this.#messages.get(id);
    if (msg?.buffer) crypto.getRandomValues(new Uint8Array(msg.buffer)); // overwrite
    this.#messages.delete(id);
  }
  wipeAll()   {
    this.#messages.forEach((_, id) => this.delete(id));
    this.#files.forEach(blob => URL.revokeObjectURL(blob));
    this.#files.clear();
  }
}
```

---

## UI Design Direction

- **Theme**: Deep dark (`#0a0a0f`) with neon cyan (`#00f5ff`) and crimson (`#ff2d55`) accents
- **Style**: Heavy glassmorphism panels with `backdrop-filter: blur`
- **Typography**: `JetBrains Mono` for messages (terminal feel), `Inter` for UI chrome
- **Animations**: Message slide-in, self-destruct countdown ring, panic button pulse
- **Fingerprint widget**: 4-emoji grid displayed prominently in connection header

---

## Updated Development Phases

| Phase | Scope |
|---|---|
| **Phase 1** | Project scaffold, signaling server, WebRTC DataChannel P2P connection, room code join flow |
| **Phase 2** | Crypto engine (ECDH + AES-GCM), memory store, basic message send/receive, fingerprint widget |
| **Phase 3** | Self-destruct timers, delete-for-both, anti-forensics, read receipts, typing indicators |
| **Phase 4** | Markdown toolbar, emoji bar, message search, sensitive blur, copy protection, screen blur |
| **Phase 5** | P2P file transfer (chunked + EXIF strip), panic button, session timeout, message limit, polish + animations |

---

## Resolved Design Decisions

> All previous open questions are now answered by the feature spec:
> - ✅ **Message persistence**: None — memory-only, ephemeral by design
> - ✅ **Group chat**: Out of scope for v1 — WebRTC P2P is inherently 1-to-1; mesh group P2P is Phase 6+
> - ✅ **File sharing**: Yes — P2P chunked transfer up to 10MB with EXIF stripping
> - ✅ **Deployment**: Signaling server only (Node.js, deployable to Railway/Render); client is static HTML

---

## Verification Plan

### Functional Tests
- Open two browser tabs, connect via room code → confirm P2P DataChannel established
- Send message in Tab A → verify it arrives decrypted in Tab B
- Close Tab A → verify Tab B shows "peer disconnected" and memory is wiped
- Trigger panic (`Ctrl+Shift+X`) → verify all messages gone from DOM and memory

### Security Tests
- Intercept signaling server traffic → confirm zero message content visible
- Inspect `localStorage`, `sessionStorage`, `IndexedDB`, cookies after session → confirm zero data stored
- Send image with EXIF → verify EXIF absent in received file
- Paste SSN/CC pattern in message → verify auto-blur triggers

### Anti-Forensics Tests
- Delete a message → confirm memory overwrite ran (no plaintext recoverable from heap snapshot in DevTools)
- Close tab → confirm `beforeunload` wipe fired via DevTools breakpoint

