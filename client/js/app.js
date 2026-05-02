/**
 * app.js — Main Orchestrator
 * Wires all modules together. Runs only on chat.html.
 */
import { CryptoEngine }      from './core/crypto.js';
import { SignalingClient }   from './core/signaling.js';
import { WebRTCManager }     from './core/webrtc.js';
import { MemoryStore }       from './core/memory-store.js';
import { SelfDestruct }      from './features/self-destruct.js';
import { FileTransfer }      from './features/file-transfer.js';
import { MarkdownParser, MarkdownToolbar } from './features/markdown.js';
import { EmojiBar }          from './features/emoji.js';
import { MessageSearch }     from './features/search.js';
import { SensitiveBlur }     from './features/sensitive-blur.js';
import { ClipboardManager }  from './features/clipboard.js';
import { ScreenBlur }        from './features/screen-blur.js';
import { PanicButton }       from './emergency/panic.js';
import { SessionTimeout }    from './emergency/session-timeout.js';
import { FingerprintDisplay }from './ui/fingerprint.js';
import { ReadReceipts }      from './ui/receipts.js';
import { TypingIndicator }   from './ui/typing.js';
import { NotificationManager }from './ui/notifications.js';

// ── Session data from join page ──────────────────────────────────────────────
const session = JSON.parse(sessionStorage.getItem('rv_session') || 'null');
if (!session) { window.location.replace('/'); }

const { roomId, isInitiator, peerId } = session;

// ── Module instances ─────────────────────────────────────────────────────────
const crypto_  = new CryptoEngine();
const signaling = new SignalingClient();
const webrtc    = new WebRTCManager();
const store     = new MemoryStore();
const selfDestruct   = new SelfDestruct(expireMsg);
const fileTransfer   = new FileTransfer();
const search         = new MessageSearch();
const clipboard      = new ClipboardManager();
const screenBlur     = new ScreenBlur();
const panic          = new PanicButton();
const sessionTimeout = new SessionTimeout();
const fingerprint    = new FingerprintDisplay();
const typing         = new TypingIndicator();
const notifications  = new NotificationManager();

// ── DOM refs ─────────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);
const msgContainer   = $('messages-container');
const msgInput       = $('msg-input');
const sendBtn        = $('send-btn');
const panicBtn       = $('panic-btn');
const fileInput      = $('file-input');
const typingEl       = $('typing-indicator');
const statusEl       = $('conn-status');
const fpContainer    = $('fingerprint-container');
const blurOverlay    = $('blur-overlay');
const searchInput    = $('search-input');
const mdToolbar      = $('md-toolbar');
const emojiBar       = $('emoji-bar');
const timerSelect    = $('timer-select');
const limitSelect    = $('limit-select');
const timeoutSelect  = $('timeout-select');
const screenBlurSelect = $('screen-blur-select');

// ── Typing indicator ──────────────────────────────────────────────────────────
let selectedTimer = 0; // seconds

// ── Initialise ────────────────────────────────────────────────────────────────
async function init() {
  setStatus('connecting', '⟳ Connecting…');
  SensitiveBlur.installRevealHandler();

  // Mount UI widgets
  fingerprint.mount(fpContainer);
  fingerprint.setVerifying();
  MarkdownToolbar.mount(mdToolbar, msgInput);
  EmojiBar.mount(emojiBar, msgInput);
  typing.init(webrtc, typingEl);
  screenBlur.init(blurOverlay, 60);
  panic.init(store, webrtc, () => sessionStorage.clear());
  panic.bindButton(panicBtn);
  sessionTimeout.init(onSessionExpire);
  sessionTimeout.start(900); // default 15 min
  search.init(store, renderMessages);
  search.bindInput(searchInput);
  notifications.requestPermission();

  // File transfer
  fileTransfer.init(webrtc, store, onFileComplete, onFileProgress);

  // Message limit
  store.setLimit(50, (id) => removeMsgFromDOM(id));

  // Crypto init
  const myPublicKey = await crypto_.init();

  // Connect to signaling — REGISTER handlers BEFORE joining the room
  // so no events are missed due to a race condition.
  const serverUrl = window.location.origin;
  await signaling.connect(serverUrl);

  // ── WebRTC role assignment ─────────────────────────────────────────────
  // Role is determined by live join order in chat.html — NOT by the stale
  // isInitiator flag from session storage (which caused the double-startWebRTC bug).
  //
  // Rule: whoever joins the signaling room SECOND sends the WebRTC offer.
  //
  // room-joined { peerCount: 2 } → we joined second → send offer (initiator)
  // peer-joined                  → we joined first, other peer just joined
  //                                → we wait for offer (answerer)
  let webrtcStarted = false;

  signaling.on('room-joined', ({ peerCount }) => {
    if (webrtcStarted) return;
    if (peerCount === 2) {
      // Other peer was already in the room → we are the offer-sender
      webrtcStarted = true;
      startWebRTC(myPublicKey, true);
    }
    // peerCount === 1: we joined first — wait for peer-joined below
  });

  signaling.on('peer-joined', () => {
    if (webrtcStarted) return;
    // We were first in the room; peer just arrived → we are the answerer
    webrtcStarted = true;
    startWebRTC(myPublicKey, false);
  });

  signaling.on('peer-left',  () => onPeerLeft());
  signaling.on('room-full',  () => setStatus('error', '✗ Room full'));

  // NOW join the room — handlers are already registered above
  signaling.joinRoom(roomId);


  // Settings controls
  timerSelect?.addEventListener('change',     e => selectedTimer = SelfDestruct.parseTimer(e.target.value));
  limitSelect?.addEventListener('change',     e => store.setLimit(+e.target.value, id => removeMsgFromDOM(id)));
  timeoutSelect?.addEventListener('change',   e => sessionTimeout.setDuration(+e.target.value));
  screenBlurSelect?.addEventListener('change',e => screenBlur.setIdleTimeout(+e.target.value));

  // Send on Enter (Shift+Enter = newline)
  msgInput.addEventListener('keydown', e => {
    typing.onInput();
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  });
  sendBtn.addEventListener('click', sendMessage);
  fileInput.addEventListener('change', () => sendFile(fileInput.files[0]));

  // beforeunload wipe
  window.addEventListener('beforeunload', () => { store.wipeAll(); sessionStorage.clear(); });
}

async function startWebRTC(myPublicKey, asInitiator) {
  await webrtc.init(roomId, asInitiator, signaling);
  webrtc.on('open',    () => onChannelOpen(myPublicKey));
  webrtc.on('close',   () => onPeerLeft());
  webrtc.on('message', msg => handleMessage(msg));
  webrtc.on('binary',  buf => fileTransfer.handleBinary(buf));
  webrtc.on('state',   s   => setStatus(s === 'connected' ? 'connected' : 'connecting', s));
}

// ── Channel ready ─────────────────────────────────────────────────────────────
async function onChannelOpen(myPublicKey) {
  setStatus('connected', '● Peer connected');
  // Exchange public keys for ECDH
  webrtc.send({ type: 'key-exchange', publicKey: myPublicKey });
}

// ── Incoming message router ───────────────────────────────────────────────────
async function handleMessage(msg) {
  switch (msg.type) {
    case 'key-exchange':
      await crypto_.deriveSharedKey(msg.publicKey, roomId);
      const fp = await crypto_.fingerprint(msg.publicKey, roomId);
      fingerprint.show(fp);
      // Acknowledge key exchange
      webrtc.send({ type: 'key-ack' });
      break;

    case 'key-ack':
      // Crypto handshake complete — enable input
      enableInput();
      break;

    case 'message':
      await receiveMessage(msg);
      break;

    case 'typing':
      typing.handlePeerTyping(msg.state);
      break;

    case 'receipt':
      ReadReceipts.update(msg.msgId, msg.status);
      store.updateStatus(msg.msgId, msg.status);
      break;

    case 'delete':
      deleteMessage(msg.msgId);
      break;

    case 'file-meta':
      fileTransfer.handleMeta(msg);
      showFileProgress(msg.fileId, msg.name);
      break;

    case 'destruct-start':
      selfDestruct.start(msg.msgId, msg.seconds);
      break;
  }
}

// ── Send message ──────────────────────────────────────────────────────────────
async function sendMessage() {
  const text = msgInput.value.trim();
  if (!text || !crypto_.isReady) return;

  typing.onSend();
  const msgId     = crypto.randomUUID();
  const encrypted = await crypto_.encrypt(text);
  const payload   = {
    type: 'message', id: msgId,
    encrypted, timer: selectedTimer,
    timestamp: Date.now()
  };

  webrtc.send(payload);

  // Store locally (plaintext for our own display)
  store.add({ id: msgId, plaintext: text, sender: 'me', timestamp: Date.now(), status: 'sent', timer: selectedTimer });
  appendMessage({ id: msgId, plaintext: text, sender: 'me', timestamp: Date.now(), timer: selectedTimer });

  if (selectedTimer > 0) selfDestruct.start(msgId, selectedTimer);
  msgInput.value = '';
}

// ── Receive message ───────────────────────────────────────────────────────────
async function receiveMessage(msg) {
  if (!crypto_.isReady) return;
  const plaintext = await crypto_.decrypt(msg.encrypted.ciphertext, msg.encrypted.iv);

  // Send delivered receipt
  webrtc.send({ type: 'receipt', msgId: msg.id, status: 'delivered' });

  store.add({ id: msg.id, plaintext, sender: 'peer', timestamp: msg.timestamp, status: 'delivered', timer: msg.timer });
  appendMessage({ id: msg.id, plaintext, sender: 'peer', timestamp: msg.timestamp, timer: msg.timer });

  if (msg.timer > 0) {
    selfDestruct.start(msg.id, msg.timer);
    webrtc.send({ type: 'destruct-start', msgId: msg.id, seconds: msg.timer });
  }

  // Mark as read if tab is visible
  if (document.visibilityState === 'visible') {
    webrtc.send({ type: 'receipt', msgId: msg.id, status: 'read' });
  }

  notifications.notify('New message', plaintext.slice(0, 60));
}

// ── Send file ─────────────────────────────────────────────────────────────────
async function sendFile(file) {
  if (!file || !crypto_.isReady) return;
  if (file.size > 10 * 1024 * 1024) { alert('File exceeds 10 MB limit'); return; }
  try {
    const fileId = await fileTransfer.send(file);
    showFileProgress(fileId, file.name, true);
  } catch (e) { alert(e.message); }
  fileInput.value = '';
}

function onFileComplete(fileId, url, meta) {
  const el = $(`file-progress-${fileId}`);
  if (!el) return;
  if (meta.mimeType.startsWith('image/')) {
    el.outerHTML = `<img src="${url}" class="file-preview" alt="${meta.name}" loading="lazy">`;
  } else {
    el.innerHTML = `<a class="file-link" href="${url}" download="${meta.name}">📎 ${meta.name}</a>`;
    el.querySelector('progress')?.remove();
  }
}

function onFileProgress(fileId, pct) {
  const bar = $(`fp-bar-${fileId}`);
  if (bar) bar.value = pct;
}

function showFileProgress(fileId, name, isSender = false) {
  const bubble = document.createElement('div');
  bubble.className = `msg-bubble ${isSender ? 'me' : 'peer'}`;
  bubble.id = `file-progress-${fileId}`;
  bubble.innerHTML = `
    <span class="file-name">📎 ${name}</span>
    <progress id="fp-bar-${fileId}" value="0" max="100"></progress>
  `;
  msgContainer.appendChild(bubble);
  msgContainer.scrollTop = msgContainer.scrollHeight;
}

// ── Render helpers ────────────────────────────────────────────────────────────
function appendMessage({ id, plaintext, sender, timestamp, timer }) {
  const bubble = document.createElement('div');
  bubble.className = `msg-bubble ${sender}`;
  bubble.id        = `msg-${id}`;

  const rendered   = MarkdownParser.render(plaintext);
  const timeStr    = new Date(timestamp).toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });

  bubble.innerHTML = `
    <div class="msg-text">${rendered}</div>
    <div class="msg-meta">
      <span class="msg-time">${timeStr}</span>
      ${timer ? `<span class="sd-badge" id="sd-ring-${id}" title="Self-destructs in ${timer}s">⏱</span>` : ''}
      ${sender === 'me' ? ReadReceipts.html(id) : ''}
      <button class="msg-delete-btn" title="Delete" onclick="window.__deleteMsg('${id}')">✕</button>
      <button class="msg-copy-btn" title="Copy" onclick="window.__copyMsg('${id}')">⎘</button>
    </div>
  `;

  // Apply sensitive blur
  SensitiveBlur.process(bubble.querySelector('.msg-text'));
  msgContainer.appendChild(bubble);
  msgContainer.scrollTop = msgContainer.scrollHeight;
}

function renderMessages(messages, query = '') {
  msgContainer.innerHTML = '';
  messages.forEach(m => {
    m = { ...m, plaintext: query ? MessageSearch.highlight(m.plaintext, query) : m.plaintext };
    appendMessage(m);
  });
}

function removeMsgFromDOM(id) {
  document.getElementById(`msg-${id}`)?.remove();
}

function expireMsg(id) {
  removeMsgFromDOM(id);
  store.delete(id);
}

function deleteMessage(id) {
  removeMsgFromDOM(id);
  store.delete(id);
}

// ── Global handlers for inline onclick ───────────────────────────────────────
window.__deleteMsg = (id) => {
  webrtc.send({ type: 'delete', msgId: id });
  deleteMessage(id);
};
window.__copyMsg = (id) => {
  const msg = store.get(id);
  if (msg) clipboard.copy(msg.plaintext);
};

// ── Connection events ─────────────────────────────────────────────────────────
function onPeerLeft() {
  setStatus('disconnected', '○ Peer disconnected');
  disableInput();
  appendSystemMsg('Peer disconnected. Connection closed.');
}

function onSessionExpire() {
  store.wipeAll();
  webrtc.close();
  sessionStorage.clear();
  window.location.replace('/');
}

function enableInput()  { msgInput.disabled = false; sendBtn.disabled = false; msgInput.focus(); }
function disableInput() { msgInput.disabled = true;  sendBtn.disabled = true; }

function setStatus(cls, text) {
  if (!statusEl) return;
  statusEl.className   = `status-badge ${cls}`;
  statusEl.textContent = text;
}

function appendSystemMsg(text) {
  const el = document.createElement('div');
  el.className   = 'system-msg';
  el.textContent = text;
  msgContainer.appendChild(el);
  msgContainer.scrollTop = msgContainer.scrollHeight;
}

// ── Boot ──────────────────────────────────────────────────────────────────────
init().catch(err => {
  console.error('[App] Init failed:', err);
  setStatus('error', '✗ Connection failed');
});
