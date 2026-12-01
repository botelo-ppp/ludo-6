// Ludo 6 — servidor de salas online (sem dependências). Rode: node server.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Core = require('./public/core.js');

const PORT = process.env.PORT || 3000;
const PUB = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
const EMOTES = ['😂', '😡', '👏', '😭', '🔥', '👋'];
const BOT_NAMES = ['Bia', 'Zeca', 'Luna', 'Tico', 'Nina', 'Duda'];
const TURN_MS = 20000;
const rooms = new Map();

const rid = (n) => crypto.randomBytes(n).toString('hex');
function newCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += abc[crypto.randomInt(abc.length)];
    if (!rooms.has(c)) return c;
  }
}
const cleanName = (s) => (String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 12)) || 'Jogador';

function sse(res, obj) { try { res.write(`data: ${JSON.stringify(obj)}\n\n`); } catch (e) { /* conexão caiu */ } }
function bc(room, obj) { for (const p of room.players) for (const r of p.conns) sse(r, obj); }

function lobbyView(room) {
  const lay = Core.LAYOUTS[Math.max(2, room.players.length)];
  return {
    code: room.code, hostId: room.hostId, pieces: room.pieces, started: room.started, over: room.over,
    players: room.players.map((p, i) => ({ id: p.id, name: p.name, bot: p.bot, online: p.bot || p.conns.size > 0, seat: room.started ? p.seat : lay[i] })),
  };
}
function snapView(room) {
  return {
    game: room.engine.game.snapshot(), pieces: room.pieces, turnMs: TURN_MS,
    players: room.players.map((p) => ({ id: p.id, seat: p.seat, name: p.name, bot: p.bot })),
  };
}
function mkPlayer(name, bot) {
  return { id: rid(4), token: rid(12), name, bot: !!bot, conns: new Set(), seat: -1, left: false, dropTimer: null, lastEmote: 0 };
}
function startRoom(room) {
  const lay = Core.LAYOUTS[room.players.length];
  room.players.forEach((p, i) => { p.seat = lay[i]; });
  room.started = true; room.over = false;
  room.engine = new Core.Engine({
    players: room.players.map((p) => ({ seat: p.seat, bot: p.bot, away: !p.bot && p.conns.size === 0 })),
    pieces: room.pieces, turnMs: TURN_MS,
    emit: (ev) => { if (ev.t === 'over') room.over = true; bc(room, { k: 'ev', ev }); },
  });
  bc(room, { k: 'start', lobby: lobbyView(room), snap: snapView(room) });
  room.engine.start();
}
function dropRoom(room) {
  if (room.engine) room.engine.stop();
  for (const p of room.players) for (const r of p.conns) { try { r.end(); } catch (e) { /* */ } }
  rooms.delete(room.code);
}
function removePlayer(room, p) {
  clearTimeout(p.dropTimer);
  if (room.started && !room.over) {
    p.left = true;
    room.engine.setAway(p.seat, true);
  } else {
    room.players = room.players.filter((x) => x !== p);
  }
  for (const r of p.conns) { try { r.end(); } catch (e) { /* */ } }
  p.conns.clear();
  const humans = room.players.filter((x) => !x.bot && !x.left);
  if (!humans.length) return dropRoom(room);
  if (room.hostId === p.id) room.hostId = humans[0].id;
  bc(room, { k: 'lobby', lobby: lobbyView(room) });
}

function body(req) {
  return new Promise((ok, no) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > 4096) { no(new Error('grande')); req.destroy(); } });
    req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch (e) { no(e); } });
    req.on('error', no);
  });
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function auth(o) {
  const room = rooms.get(String(o.room || '').toUpperCase());
  const p = room && room.players.find((x) => x.id === o.pid && x.token === o.token && !x.left);
  return p ? { room, p } : null;
}

function act(room, p, a) {
  const host = room.hostId === p.id;
  room.last = Date.now();
  switch (a.t) {
    case 'addBot':
      if (host && !room.started && room.players.length < 6) {
        const used = room.players.map((x) => x.name);
        const nm = BOT_NAMES.find((n) => !used.includes(n)) || 'Bot';
        room.players.push(mkPlayer(nm, true));
        bc(room, { k: 'lobby', lobby: lobbyView(room) });
      }
      break;
    case 'rmBot':
      if (host && !room.started) {
        room.players = room.players.filter((x) => !(x.bot && x.id === a.id));
        bc(room, { k: 'lobby', lobby: lobbyView(room) });
      }
      break;
    case 'pieces':
      if (host && !room.started) { room.pieces = [2, 3, 4].includes(a.n) ? a.n : 2; bc(room, { k: 'lobby', lobby: lobbyView(room) }); }
      break;
    case 'start':
      if (host && !room.started && room.players.length >= 2) startRoom(room);
      break;
    case 'rematch':
      if (host && room.started && room.over) {
        room.engine.stop(); room.engine = null; room.started = false; room.over = false;
        room.players = room.players.filter((x) => !x.left);
        bc(room, { k: 'lobby', lobby: lobbyView(room) });
      }
      break;
    case 'leave': removePlayer(room, p); break;
    case 'roll': case 'move':
      if (room.started && !room.over) room.engine.act(p.seat, a);
      break;
    case 'emote':
      if (room.started && EMOTES.includes(a.e) && Date.now() - p.lastEmote > 700) { p.lastEmote = Date.now(); bc(room, { k: 'emote', seat: p.seat, e: a.e }); }
      break;
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/ping') return json(res, 200, { ok: true });

    if (url.pathname === '/api/create' && req.method === 'POST') {
      const b = await body(req);
      if (rooms.size > 2000) return json(res, 503, { error: 'Servidor cheio, tente depois.' });
      const p = mkPlayer(cleanName(b.name));
      const room = { code: newCode(), hostId: p.id, players: [p], pieces: 2, started: false, over: false, engine: null, last: Date.now() };
      rooms.set(room.code, room);
      return json(res, 200, { room: room.code, pid: p.id, token: p.token });
    }
    if (url.pathname === '/api/join' && req.method === 'POST') {
      const b = await body(req);
      const room = rooms.get(String(b.room || '').toUpperCase().trim());
      if (!room) return json(res, 404, { error: 'Sala não encontrada.' });
      if (room.started) return json(res, 409, { error: 'A partida já começou.' });
      if (room.players.length >= 6) return json(res, 409, { error: 'Sala cheia (6 jogadores).' });
      const p = mkPlayer(cleanName(b.name));
      room.players.push(p); room.last = Date.now();
      bc(room, { k: 'lobby', lobby: lobbyView(room) });
      return json(res, 200, { room: room.code, pid: p.id, token: p.token });
    }
    if (url.pathname === '/api/act' && req.method === 'POST') {
      const b = await body(req);
      const a = auth(b);
      if (!a) return json(res, 404, { error: 'Sessão inválida.' });
      act(a.room, a.p, b.a || {});
      return json(res, 200, { ok: true });
    }
    if (url.pathname === '/api/events') {
      const a = auth({ room: url.searchParams.get('room'), pid: url.searchParams.get('pid'), token: url.searchParams.get('token') });
      if (!a) { res.writeHead(404); return res.end(); }
      const { room, p } = a;
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 1500\n\n');
      clearTimeout(p.dropTimer);
      p.conns.add(res); room.last = Date.now();
      if (room.started) {
        room.engine.setAway(p.seat, false);
        sse(res, { k: 'sync', lobby: lobbyView(room), snap: snapView(room) });
      }
      bc(room, { k: 'lobby', lobby: lobbyView(room) });
      req.on('close', () => {
        p.conns.delete(res);
        if (p.conns.size || p.left || !rooms.has(room.code)) return;
        clearTimeout(p.dropTimer);
        if (room.started && !room.over) {
          p.dropTimer = setTimeout(() => { if (!p.conns.size && room.engine) { room.engine.setAway(p.seat, true); bc(room, { k: 'lobby', lobby: lobbyView(room) }); } }, 4000);
        } else {
          p.dropTimer = setTimeout(() => { if (!p.conns.size && rooms.has(room.code)) removePlayer(room, p); }, 25000);
        }
        bc(room, { k: 'lobby', lobby: lobbyView(room) });
      });
      return;
    }
    if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'não existe' });

    // arquivos estáticos
    let f = decodeURIComponent(url.pathname);
    if (f === '/') f = '/index.html';
    const file = path.normalize(path.join(PUB, f));
    if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end('404'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
  } catch (e) {
    json(res, 400, { error: 'Pedido inválido.' });
  }
});

// mantém conexões vivas e limpa salas abandonadas
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    let conns = 0;
    for (const p of room.players) for (const r of p.conns) { conns++; try { r.write(': ping\n\n'); } catch (e) { /* */ } }
    if (!conns && now - room.last > 10 * 60 * 1000) dropRoom(room);
    else if (now - room.last > 3 * 60 * 60 * 1000) dropRoom(room);
  }
}, 20000);

server.listen(PORT, () => console.log(`Ludo 6 rodando em http://localhost:${PORT}`));
