# 🎲 Ludo Rooms

Play Ludo with friends online — create a room, share the 4-letter code, and play
**2 to 6 players** together with **voice chat** and **emoji reactions**.

## Features

- 🏠 **Rooms** — create a room, share the code, friends join from any device
- 📲 **WhatsApp invite** — one tap sends friends a chat message with the link + room code
- 👥 **2–6 players** — one board supports any count (seats are evenly spaced)
- 🎤 **Voice chat** — browser-to-browser WebRTC audio, per-player mute indicators
- 😂 **Emoji reactions** — float emojis over the board for everyone
- 🎲 **Standard rules** — roll a 6 to start, captures, blocks, exact roll to finish,
  three 6s = forfeit turn, first to get all 4 pawns home wins
- ⏱️ **Turn timer** — auto-roll/auto-move so nobody can stall the game
- 📱 Works on phones and desktops (modern browser required)

## Run locally

```bash
npm install
npm start          # → http://localhost:3000
```

Open the URL in multiple browser tabs (or on your phone via your computer's LAN IP)
to try it. Mic access works on `localhost` and HTTPS.

## Deploy to Render (free) — play from anywhere

1. Create a GitHub repository and push this folder:
   ```bash
   git init && git add -A && git commit -m "ludo rooms"
   # create a repo on github.com, then:
   git remote add origin https://github.com/<you>/ludo-rooms.git
   git push -u origin main
   ```
2. Go to [render.com](https://render.com) → **New → Web Service** → connect the repo.
3. Use these settings (a `render.yaml` is included, so most fields auto-fill):
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Plan:** Free
4. Deploy. Render gives you an HTTPS URL like `https://ludo-rooms.onrender.com` —
   share it with friends. They click **Create Room**, you tell them the 4-letter
   code, they **Join**, you **Start**. Done! 🎉

> Free Render instances sleep after inactivity; the first visit after a while takes
> ~30–50s to wake up. Upgrade to a paid instance if you want instant starts.

### Alternative: play from your own PC (ngrok / cloudflared)

```bash
npm start                       # terminal 1
npx ngrok http 3000             # terminal 2 — gives you a public https URL
```
Share the ngrok HTTPS URL. Game works while your PC is on.

## How to play

1. **Create Room** → you get a code (e.g. `K7QP`).
2. Tap **📲 Invite friends on WhatsApp** — it opens WhatsApp with a message
   containing the link and room code (*made by hi 🙃*) — just pick a chat and send.
3. Friends tap the link → enter their name + the code → **Join**.
4. Anyone can **🎤 turn on the mic** in the lobby; tap an emoji to react.
5. Host clicks **▶ Start Game**.
6. On your turn tap the dice; a pulsing pawn can be tapped to move
   (if there's only one legal move it plays automatically).
7. First player to bring all 4 pawns 🏠 home wins.

### Rules (standard)

| Rule | Detail |
|---|---|
| Start | Need a **6** to leave the yard; a 6 grants an extra roll |
| Three 6s | Three 6s in a row **forfeits** your turn |
| Capture | Landing on an opponent sends it back to their yard |
| Safe cells | ⭐ Every start & star cell — no captures there |
| Blocks | 2+ pawns of one color block everyone else from passing |
| Finish | **Exact roll** needed to reach the center |
| Win | First to get all 4 pawns home |

## Tests

```bash
npm test        # rules-engine unit tests + server integration smoke tests
```

## Tech

- **Server:** Node.js, Express, Socket.IO — authoritative game state, room codes,
  emoji relay, WebRTC signaling relay
- **Client:** vanilla JS + SVG board (no build step)
- **Voice:** WebRTC mesh (each browser connects to every other) with Google STUN;
  no media server needed for ≤6 players
- **Notes:** voice needs HTTPS (Render provides it). If two friends are behind very
  strict corporate NATs, audio may not connect without a TURN server — the game
  itself always works.

## Project layout

```
server.js        rooms, sockets, timers, static hosting
game.js          pure Ludo rules engine (shared by server & browser)
public/          index.html, style.css, client.js (UI, board, voice)
test/            node:test suites
render.yaml      Render deploy config
```
