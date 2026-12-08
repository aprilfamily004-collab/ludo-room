/* Ludo Rooms — game server: rooms, standard-rules Ludo, emoji relay, WebRTC voice signaling */
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const Ludo = require('./game.js');

const PORT = process.env.PORT || 3000;
const DISCONNECT_TURN_MS = 8000;
const EMOJIS = new Set(['😂', '🎉', '👏', '😡', '😱', '👍', '💤', '🔥', '🎲', '❤️', '😅', '🏆']);
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I/O/0/1

function cleanName(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, 16);
}

function createApp() {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server);
  const rooms = new Map();

  app.use(express.static(path.join(__dirname, 'public')));
  // shared rules engine: same file the server uses, served to the browser too
  app.get('/game.js', (req, res) => res.type('application/javascript').sendFile(path.join(__dirname, 'game.js')));
  app.get('/health', (req, res) => res.json({ ok: true, rooms: rooms.size }));

  function makeCode() {
    let c = '';
    for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    return rooms.has(c) ? makeCode() : c;
  }
  const seatOf = (room, id) => room.seats.find(s => s.id === id);

  function push(room) {
    const seats = room.seats.map(s => ({
      id: s.id, name: s.name, color: s.color, connected: s.connected
    }));
    io.to(room.code).emit('room:state', {
      code: room.code, hostId: room.hostId, seats, game: room.game, srvNow: Date.now()
    });
  }

  function removeSocketFromRoom(socket) {
    const code = socket.data.code;
    if (!code) return;
    const room = rooms.get(code);
    socket.leave(code);
    socket.data.code = null;
    if (!room) return;

    const seat = seatOf(room, socket.id);
    const playing = room.game && room.game.phase === 'playing';
    socket.to(code).emit('peer:leave', { id: socket.id });

    if (playing && seat) {
      // hold the seat so the player can rejoin; shorten their turn timer
      seat.connected = false;
      const g = room.game;
      const cur = g.order[g.turnIdx];
      if (cur === seat.color && g.deadline > Date.now() + DISCONNECT_TURN_MS) {
        g.deadline = Date.now() + DISCONNECT_TURN_MS;
      }
      // free the room when nobody is left
      if (!room.seats.some(s => s.connected)) { rooms.delete(code); return; }
      if (room.hostId === socket.id) {
        const next = room.seats.find(s => s.connected);
        if (next) room.hostId = next.id;
      }
      push(room);
      return;
    }

    // lobby / game-over: drop the seat entirely
    if (seat) room.seats = room.seats.filter(s => s !== seat);
    if (!room.seats.length) { rooms.delete(code); return; }
    if (room.hostId === socket.id) room.hostId = room.seats[0].id;
    push(room);
  }

  io.on('connection', (socket) => {
    socket.on('room:create', (payload, cb) => {
      cb = typeof cb === 'function' ? cb : () => {};
      const name = cleanName(payload && payload.name);
      if (!name) return cb({ ok: false, error: 'Enter your name first' });
      removeSocketFromRoom(socket);
      const code = makeCode();
      const room = {
        code,
        hostId: socket.id,
        seats: [{ id: socket.id, name, color: Ludo.COLORS[0], connected: true }],
        game: null
      };
      rooms.set(code, room);
      socket.join(code);
      socket.data.code = code;
      cb({ ok: true, code, color: Ludo.COLORS[0] });
      push(room);
    });

    socket.on('room:join', (payload, cb) => {
      cb = typeof cb === 'function' ? cb : () => {};
      const name = cleanName(payload && payload.name);
      const code = String((payload && payload.code) || '').trim().toUpperCase();
      if (!name) return cb({ ok: false, error: 'Enter your name first' });
      if (code.length !== 4) return cb({ ok: false, error: 'Room code must be 4 letters' });
      const room = rooms.get(code);
      if (!room) return cb({ ok: false, error: 'Room not found' });

      const existing = room.seats.find(s => s.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        if (existing.connected && existing.id !== socket.id) {
          return cb({ ok: false, error: 'That name is already in this room' });
        }
        // reclaim a disconnected seat (mid-game rejoin), or re-affirm this socket's seat
        if (existing.id !== socket.id) {
          removeSocketFromRoom(socket); // leave any other room first
          existing.id = socket.id;
          existing.connected = true;
          socket.join(code);
          socket.data.code = code;
          socket.to(code).emit('peer:join', { id: socket.id, name: existing.name, color: existing.color });
          cb({ ok: true, code, color: existing.color, reclaimed: true });
          push(room);
          return;
        }
        socket.join(code);
        socket.data.code = code;
        cb({ ok: true, code, color: existing.color });
        push(room);
        return;
      }

      const inLobby = !room.game || room.game.phase === 'over';
      if (!inLobby) return cb({ ok: false, error: 'Game already in progress' });
      if (room.seats.length >= 6) return cb({ ok: false, error: 'Room is full (6 players)' });

      removeSocketFromRoom(socket); // leave any previous room
      const color = Ludo.COLORS[room.seats.length];
      const seat = { id: socket.id, name, color, connected: true };
      room.seats.push(seat);
      socket.join(code);
      socket.data.code = code;
      socket.to(code).emit('peer:join', { id: socket.id, name, color });
      cb({ ok: true, code, color });
      push(room);
    });

    socket.on('room:start', (cb) => {
      cb = typeof cb === 'function' ? cb : () => {};
      const room = rooms.get(socket.data.code);
      if (!room) return cb({ ok: false, error: 'Not in a room' });
      if (room.hostId !== socket.id) return cb({ ok: false, error: 'Only the host can start' });
      if (room.game && room.game.phase === 'playing') return cb({ ok: false, error: 'Already playing' });
      if (room.seats.length < 2) return cb({ ok: false, error: 'Need at least 2 players' });
      room.game = Ludo.createGame(room.seats);
      push(room);
      cb({ ok: true });
    });

    socket.on('room:again', (cb) => {
      cb = typeof cb === 'function' ? cb : () => {};
      const room = rooms.get(socket.data.code);
      if (!room) return cb({ ok: false, error: 'Not in a room' });
      if (room.hostId !== socket.id) return cb({ ok: false, error: 'Only the host can restart' });
      room.game = null;
      push(room);
      cb({ ok: true });
    });

    socket.on('game:roll', (cb) => {
      cb = typeof cb === 'function' ? cb : () => {};
      const room = rooms.get(socket.data.code);
      if (!room || !room.game) return cb({ ok: false, error: 'Not playing' });
      const seat = seatOf(room, socket.id);
      if (!seat) return cb({ ok: false, error: 'Not in this game' });
      const res = Ludo.applyRoll(room.game, seat.color);
      if (res.error) return cb({ ok: false, error: res.error });
      push(room);
      cb({ ok: true, dice: res.dice, legal: res.legal, forfeit: !!res.forfeit, passed: !!res.passed, extra: !!res.extra });
    });

    socket.on('game:move', (payload, cb) => {
      cb = typeof cb === 'function' ? cb : () => {};
      const room = rooms.get(socket.data.code);
      if (!room || !room.game) return cb({ ok: false, error: 'Not playing' });
      const seat = seatOf(room, socket.id);
      if (!seat) return cb({ ok: false, error: 'Not in this game' });
      const pawn = payload && payload.pawn;
      if (!Number.isInteger(pawn)) return cb({ ok: false, error: 'Bad pawn' });
      const res = Ludo.applyMove(room.game, seat.color, pawn);
      if (res.error) return cb({ ok: false, error: res.error });
      push(room);
      cb({ ok: true, captured: res.captured, won: !!res.won });
    });

    socket.on('emoji', (payload) => {
      const code = socket.data.code;
      if (!code) return;
      const e = payload && payload.e;
      if (typeof e !== 'string' || !EMOJIS.has(e)) return;
      socket.to(code).emit('emoji', { e, from: socket.id });
    });

    // ---- WebRTC voice signaling (relay only) ----
    for (const ev of ['rtc:offer', 'rtc:answer', 'rtc:ice']) {
      socket.on(ev, (data) => {
        if (!data || typeof data.to !== 'string') return;
        const msg = { from: socket.id };
        if (ev === 'rtc:ice') msg.candidate = data.candidate;
        else msg.sdp = data.sdp;
        io.to(data.to).emit(ev, msg);
      });
    }

    socket.on('room:leave', () => removeSocketFromRoom(socket));
    socket.on('disconnect', () => removeSocketFromRoom(socket));
  });

  // turn timer: auto-roll / auto-move so a stall never freezes the room
  const ticker = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      const g = room.game;
      if (!g || g.phase !== 'playing' || now < g.deadline) continue;
      const color = g.order[g.turnIdx];
      if (g.awaiting === 'roll') {
        Ludo.applyRoll(g, color);
      } else if (g.awaiting === 'move') {
        const legal = Ludo.legalPawns(g, color, g.dice);
        if (legal.length) Ludo.applyMove(g, color, Ludo.chooseAutoMove(g, color, legal));
        else { g.deadline = now + 1000; } // safety, should not happen
      }
      push(room);
    }
  }, 500);

  server.on('close', () => clearInterval(ticker));
  return { app, server, io, rooms };
}

if (require.main === module) {
  const { server } = createApp();
  server.listen(PORT, () => console.log(`🎲 Ludo Rooms running on http://localhost:${PORT}`));
}

module.exports = { createApp };
