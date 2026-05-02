/**
 * Rakṣitavārtā — Signaling Server (HTTPS)
 *
 * Why HTTPS? Browsers block the Web Crypto API (crypto.subtle) and WebRTC
 * on any non-localhost HTTP page. Phones accessing via LAN IP need HTTPS.
 *
 * A self-signed TLS certificate is auto-generated on first run and saved to
 * disk so it persists across restarts. The certificate's SAN includes all
 * local network IPs detected at startup.
 */

const express    = require('express');
const https      = require('https');
const { Server } = require('socket.io');
const path       = require('path');
const fs         = require('fs');
const os         = require('os');
const selfsigned = require('selfsigned');

const app = express();
app.use(express.static(path.join(__dirname, '../client')));

// ── Detect all local IPv4 addresses ──────────────────────────────────────────
function getLocalIPs() {
  const result = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list) {
      if (!net.internal && net.family === 'IPv4') result.push(net.address);
    }
  }
  return result;
}

// ── TLS certificate: generate once, reuse across restarts ────────────────────
const CERT_FILE = path.join(__dirname, 'tls-cert.pem');
const KEY_FILE  = path.join(__dirname, 'tls-key.pem');
let tls;

async function init() {
  if (fs.existsSync(CERT_FILE) && fs.existsSync(KEY_FILE)) {
    tls = { cert: fs.readFileSync(CERT_FILE), key: fs.readFileSync(KEY_FILE) };
    console.log('[TLS] Loaded existing certificate');
    startServer(tls);
  } else {
    console.log('[TLS] Generating self-signed certificate (first run)…');
    const ips      = ['127.0.0.1', ...getLocalIPs()];
    const altNames = [
      { type: 2, value: 'localhost' },      // DNS SAN
      ...ips.map(ip => ({ type: 7, ip }))   // IP SANs
    ];
    
    try {
      const pems = await selfsigned.generate(
        [{ name: 'commonName', value: 'localhost' }],
        { keySize: 2048, days: 3650, algorithm: 'sha256', extensions: [{ name: 'subjectAltName', altNames }] }
      );
      
      fs.writeFileSync(CERT_FILE, pems.cert);
      fs.writeFileSync(KEY_FILE,  pems.private);
      tls = { cert: pems.cert, key: pems.private };
      console.log('[TLS] Certificate saved (valid 10 years)');
      startServer(tls);
    } catch (err) {
      console.error('[TLS] Error generating cert:', err);
      process.exit(1);
    }
  }
}

init();

function startServer(tlsConfig) {
  const server = https.createServer(tlsConfig, app);
  const io     = new Server(server, { cors: { origin: '*', methods: ['GET', 'POST'] } });

// ── Room registry (in-memory, no persistence) ─────────────────────────────────
const rooms = new Map();

io.on('connection', (socket) => {

  socket.on('join-room', (roomId) => {
    if (typeof roomId !== 'string' || roomId.length > 32) return;

    const room = rooms.get(roomId) ?? new Set();
    if (room.size >= 2) { socket.emit('room-full'); return; }

    room.add(socket.id);
    rooms.set(roomId, room);
    socket.join(roomId);
    socket.data.roomId = roomId;

    // Confirm join with peer count so client knows its WebRTC role
    socket.emit('room-joined', { roomId, peerCount: room.size });

    // Signal the first peer that the second has arrived
    if (room.size === 2) socket.to(roomId).emit('peer-joined');
  });

  // WebRTC signaling relay — never reads content
  socket.on('offer',  ({ room, sdp })       => socket.to(room).emit('offer',  { sdp }));
  socket.on('answer', ({ room, sdp })       => socket.to(room).emit('answer', { sdp }));
  socket.on('ice',    ({ room, candidate }) => socket.to(room).emit('ice',    { candidate }));

  socket.on('disconnect', () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (room) {
      room.delete(socket.id);
      if (room.size === 0) rooms.delete(roomId);
      else io.to(roomId).emit('peer-left');
    }
  });
});

// ── Listen on all interfaces ──────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalIPs();
  console.log(`\n🔒 Rakṣitavārtā — Secure Signaling Server`);
  console.log(`\n   💻 Laptop : https://localhost:${PORT}`);
  ips.forEach(ip => console.log(`   📱 Phone  : https://${ip}:${PORT}`));
  console.log(`\n   ⚠️  First time on phone:`);
  console.log(`      Open the URL above → tap "Advanced" → "Proceed" to accept the cert`);
  console.log(`\n   Zero message storage — pure relay only\n`);
});
}
