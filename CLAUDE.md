# MafiaBot

Real-time multiplayer Mafia webapp with AI narration (Claude) and TTS.

## Dev Commands

- `npm run dev` — Start dev server (Express + Next.js)
- `npm run build` — Build Next.js for production
- `npm start` — Start production server

## Architecture

- `server.js` — Single Express + Socket.io server handling rooms, game logic, Claude API, TTS
- `src/app/` — Next.js App Router pages (landing, host, play)
- `src/components/` — Shared React components
- `src/lib/` — Types, role definitions, constants

## Key Design Decisions

- Game logic is fully deterministic server-side; Claude only narrates events
- TTS is buffered (text + audio sent together, never streamed)
- State is in-memory only (no database)
- Socket.io handles all real-time communication
