const express = require('express');
const http = require('http');
const next = require('next');
const { Server } = require('socket.io');
const Anthropic = require('@anthropic-ai/sdk');

const dev = process.env.NODE_ENV !== 'production';
const PORT = process.env.PORT || 3000;

const app = next({ dev });
const handle = app.getRequestHandler();

// ── Role data (mirrored from src/lib) ──────────────────────────────────────

const ROLES = {
  Townsperson: { alignment: 'Town', hasNightAction: false },
  Mafia: { alignment: 'Mafia', hasNightAction: true },
  Doctor: { alignment: 'Town', hasNightAction: true },
  Detective: { alignment: 'Town', hasNightAction: true },
  Godfather: { alignment: 'Mafia', hasNightAction: true },
  Vigilante: { alignment: 'Town', hasNightAction: true },
  Jester: { alignment: 'Independent', hasNightAction: false },
  Escort: { alignment: 'Town', hasNightAction: true },
  'Serial Killer': { alignment: 'Independent', hasNightAction: true },
  Witch: { alignment: 'Independent', hasNightAction: true },
};

// ── In-memory rooms ────────────────────────────────────────────────────────

const rooms = new Map();

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? generateCode() : code;
}

function createRoom(hostSocketId, narratorConfig) {
  const code = generateCode();
  const room = {
    code,
    hostSocketId,
    phase: 'lobby',
    players: new Map(),
    rolePool: [],
    narratorConfig: narratorConfig || {
      drama: 50, humor: 30, verbosity: 50, violence: 30, customNote: '',
    },
    mafiaVotes: new Map(),
    nightActions: new Map(),
    readyPlayers: new Set(),
    votes: new Map(),
    lockedVotes: new Set(),
    history: [],
    gameLog: [],
    ttsEnabled: false,
    narratorVoice: 'en-US-GuyNeural',
    mafiaChat: [],
    witchUsed: false,
    lastDoctorSelfProtect: null,
  };
  rooms.set(code, room);
  return room;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function getAlivePlayers(room) {
  return [...room.players.values()].filter(p => p.alive);
}

function getAlivePlayerNames(room) {
  return getAlivePlayers(room).map(p => p.name);
}

function getPlayerByName(room, name) {
  return [...room.players.values()].find(p => p.name === name) || null;
}

function getMafiaPlayers(room) {
  return [...room.players.values()].filter(
    p => p.alive && (p.role === 'Mafia' || p.role === 'Godfather')
  );
}

function lobbyPayload(room) {
  return {
    players: [...room.players.values()].map(p => ({ name: p.name, connected: p.connected })),
    rolePool: room.rolePool,
    narratorConfig: room.narratorConfig,
    ttsEnabled: room.ttsEnabled,
    narratorVoice: room.narratorVoice,
  };
}

function rolePoolTotal(pool) {
  return pool.reduce((s, r) => s + r.count, 0);
}

function rolePoolSummary(pool) {
  return pool.filter(r => r.count > 0).map(r => `${r.count} ${r.role}`).join(', ');
}

// ── Role Assignment ────────────────────────────────────────────────────────

function assignRoles(room) {
  const roles = [];
  for (const entry of room.rolePool) {
    for (let i = 0; i < entry.count; i++) roles.push(entry.role);
  }
  // Shuffle (Fisher-Yates)
  for (let i = roles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }
  const players = [...room.players.values()];
  players.forEach((p, idx) => { p.role = roles[idx]; });
}

// ── Night Resolution ───────────────────────────────────────────────────────

function resolveNight(room) {
  const results = { deaths: [], protectedPlayer: null, investigations: [], events: [] };
  const alive = getAlivePlayers(room);
  const actions = new Map(room.nightActions);

  // 1. Escort role-blocks
  let blockedPlayers = new Set();
  for (const [playerName, action] of actions) {
    const player = getPlayerByName(room, playerName);
    if (player && player.role === 'Escort' && action.action === 'roleblock') {
      blockedPlayers.add(action.target);
      results.events.push(`${playerName} (Escort) role-blocked ${action.target}.`);
    }
  }

  // 2. Witch redirect (once per game)
  let redirects = new Map();
  if (!room.witchUsed) {
    for (const [playerName, action] of actions) {
      const player = getPlayerByName(room, playerName);
      if (player && player.role === 'Witch' && action.action === 'redirect' && !blockedPlayers.has(playerName)) {
        if (action.target && action.redirectTarget) {
          redirects.set(action.target, action.redirectTarget);
          room.witchUsed = true;
          results.events.push(`${playerName} (Witch) redirected ${action.target}'s action to ${action.redirectTarget}.`);
        }
      }
    }
  }

  function getEffectiveTarget(playerName, originalTarget) {
    return redirects.has(playerName) ? redirects.get(playerName) : originalTarget;
  }

  // 3. Detective investigates
  for (const [playerName, action] of actions) {
    const player = getPlayerByName(room, playerName);
    if (player && player.role === 'Detective' && action.action === 'investigate' && !blockedPlayers.has(playerName)) {
      const effectiveTarget = getEffectiveTarget(playerName, action.target);
      const target = getPlayerByName(room, effectiveTarget);
      if (target && target.alive) {
        let result = ROLES[target.role]?.alignment || 'Town';
        if (target.role === 'Godfather') result = 'Town';
        if (target.role === 'Serial Killer') result = 'Mafia';
        results.investigations.push({ player: effectiveTarget, result });
        results.events.push(`${playerName} (Detective) investigated ${effectiveTarget}: ${result}.`);
      }
    }
  }

  // 4. Doctor protects
  let protectedName = null;
  for (const [playerName, action] of actions) {
    const player = getPlayerByName(room, playerName);
    if (player && player.role === 'Doctor' && action.action === 'protect' && !blockedPlayers.has(playerName)) {
      const effectiveTarget = getEffectiveTarget(playerName, action.target);
      // Can't self-protect two nights in a row
      if (effectiveTarget === playerName && room.lastDoctorSelfProtect === playerName) {
        results.events.push(`${playerName} (Doctor) tried to self-protect but couldn't (consecutive).`);
      } else {
        protectedName = effectiveTarget;
        results.protectedPlayer = effectiveTarget;
        if (effectiveTarget === playerName) room.lastDoctorSelfProtect = playerName;
        else room.lastDoctorSelfProtect = null;
        results.events.push(`${playerName} (Doctor) protected ${effectiveTarget}.`);
      }
    }
  }

  // 5. Mafia kill (majority vote)
  const mafiaVoteCounts = new Map();
  for (const [, target] of room.mafiaVotes) {
    mafiaVoteCounts.set(target, (mafiaVoteCounts.get(target) || 0) + 1);
  }
  let mafiaTarget = null;
  let maxVotes = 0;
  const ties = [];
  for (const [target, count] of mafiaVoteCounts) {
    if (count > maxVotes) { maxVotes = count; mafiaTarget = target; ties.length = 0; ties.push(target); }
    else if (count === maxVotes) { ties.push(target); }
  }
  if (ties.length > 1) mafiaTarget = ties[Math.floor(Math.random() * ties.length)];

  // Check if any mafia member is blocked
  const mafiaBlocked = getMafiaPlayers(room).every(p => blockedPlayers.has(p.name));
  if (mafiaBlocked) {
    mafiaTarget = null;
    results.events.push('Mafia was role-blocked and couldn\'t kill anyone.');
  }

  // 6. Vigilante kills
  let vigiTarget = null;
  for (const [playerName, action] of actions) {
    const player = getPlayerByName(room, playerName);
    if (player && player.role === 'Vigilante' && action.action === 'shoot' && !blockedPlayers.has(playerName)) {
      vigiTarget = getEffectiveTarget(playerName, action.target);
      results.events.push(`${playerName} (Vigilante) shot at ${vigiTarget}.`);
    }
  }

  // 7. Serial Killer kills
  let skTarget = null;
  for (const [playerName, action] of actions) {
    const player = getPlayerByName(room, playerName);
    if (player && player.role === 'Serial Killer' && action.action === 'kill' && !blockedPlayers.has(playerName)) {
      skTarget = getEffectiveTarget(playerName, action.target);
      results.events.push(`${playerName} (Serial Killer) attacked ${skTarget}.`);
    }
  }

  // 8. Apply protections and determine deaths
  const killTargets = new Set();
  if (mafiaTarget) killTargets.add(mafiaTarget);
  if (vigiTarget) killTargets.add(vigiTarget);
  if (skTarget) killTargets.add(skTarget);

  for (const target of killTargets) {
    if (target === protectedName) {
      results.events.push(`${target} was saved by the Doctor!`);
    } else {
      const targetPlayer = getPlayerByName(room, target);
      if (targetPlayer && targetPlayer.alive) {
        targetPlayer.alive = false;
        results.deaths.push(target);
      }
    }
  }

  // Clear night state
  room.mafiaVotes.clear();
  room.nightActions.clear();
  room.readyPlayers.clear();

  return results;
}

// ── Day Vote Resolution ────────────────────────────────────────────────────

function resolveDayVote(room) {
  const voteCounts = new Map();
  for (const [, target] of room.votes) {
    voteCounts.set(target, (voteCounts.get(target) || 0) + 1);
  }

  let maxVotes = 0;
  let lynchTarget = null;
  const ties = [];
  for (const [target, count] of voteCounts) {
    if (count > maxVotes) { maxVotes = count; lynchTarget = target; ties.length = 0; ties.push(target); }
    else if (count === maxVotes) { ties.push(target); }
  }

  const aliveCount = getAlivePlayers(room).length;
  const majority = Math.floor(aliveCount / 2) + 1;

  // Majority required for lynch, skip wins ties or if no majority
  if (ties.length > 1 || maxVotes < majority || lynchTarget === 'skip') {
    return { lynched: null, role: null, jesterWin: false };
  }

  const player = getPlayerByName(room, lynchTarget);
  if (player) {
    player.alive = false;
    const jesterWin = player.role === 'Jester';
    return { lynched: lynchTarget, role: player.role, jesterWin };
  }

  return { lynched: null, role: null, jesterWin: false };
}

// ── Win Condition Check ────────────────────────────────────────────────────

function checkWinCondition(room) {
  const alive = getAlivePlayers(room);
  const mafia = alive.filter(p => ROLES[p.role]?.alignment === 'Mafia');
  const town = alive.filter(p => ROLES[p.role]?.alignment === 'Town');
  const sk = alive.filter(p => p.role === 'Serial Killer');

  if (mafia.length === 0 && sk.length === 0) return 'Town';
  if (mafia.length >= town.length + sk.length) return 'Mafia';
  if (sk.length > 0 && alive.length === 1 && sk.length === 1) return 'Serial Killer';

  return null;
}

// ── Claude Narration ───────────────────────────────────────────────────────

let anthropic = null;
try {
  if (process.env.ANTHROPIC_API_KEY) {
    anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
} catch (e) {
  console.warn('Anthropic SDK not available, narration will be disabled');
}

async function generateNarration(room, eventDescription) {
  if (!anthropic) return eventDescription;

  const config = room.narratorConfig;
  const systemPrompt = `You are the narrator for a game of Mafia. Your job is to narrate game events with dramatic flair. You do NOT decide game outcomes — those are provided to you. You simply describe what happened in an engaging way.

Style settings:
- Drama: ${config.drama}/100
- Humor: ${config.humor}/100
- Verbosity: ${config.verbosity}/100
- Violence: ${config.violence}/100

${config.customNote ? `Host instructions: ${config.customNote}` : ''}

Current alive players: ${getAlivePlayerNames(room).join(', ')}
Roles in play: ${rolePoolSummary(room.rolePool)}

Keep your narration concise — a few sentences to a short paragraph. Do not use markdown formatting.`;

  room.history.push({ role: 'user', content: `Narrate the following game event:\n${eventDescription}` });

  try {
    const model = process.env.MODEL || 'claude-sonnet-4-20250514';
    const response = await anthropic.messages.create({
      model,
      max_tokens: 500,
      system: systemPrompt,
      messages: room.history.slice(-10),
    });

    const text = response.content[0]?.text || eventDescription;
    room.history.push({ role: 'assistant', content: text });
    return text;
  } catch (err) {
    console.error('Claude API error:', err.message);
    return eventDescription;
  }
}

// ── TTS ────────────────────────────────────────────────────────────────────

async function synthesizeTTS(text, voice) {
  try {
    const { EdgeTTS } = await import('@andresaya/edge-tts');
    const tts = new EdgeTTS();
    const cleanText = text.replace(/[*_#`~]/g, '');
    await tts.synthesize(cleanText, voice || 'en-US-GuyNeural', {
      pitch: '+0Hz', rate: '+0%', volume: '+0%',
      outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
    });
    return tts.toBase64();
  } catch (err) {
    console.error('TTS error:', err.message);
    return null;
  }
}

async function narrateWithTTS(io, room, narrativeText) {
  let audio = null;
  if (room.ttsEnabled) {
    audio = await synthesizeTTS(narrativeText, room.narratorVoice);
  }
  io.to(room.code).emit('narration', { text: narrativeText, audio });
}

// ── Socket Handlers ────────────────────────────────────────────────────────

app.prepare().then(() => {
  const server = express();
  const httpServer = http.createServer(server);
  const io = new Server(httpServer, { cors: { origin: '*' } });

  // ── Socket.io ──

  io.on('connection', (socket) => {
    let currentRoom = null;
    let currentPlayerName = null;

    // ── Create Room ──
    socket.on('create-room', (data) => {
      const room = createRoom(socket.id, data?.narratorConfig);
      currentRoom = room.code;
      socket.join(room.code);
      socket.emit('room-created', { code: room.code });
    });

    // ── Join Room ──
    socket.on('join-room', ({ code, playerName }) => {
      const room = rooms.get(code?.toUpperCase());
      if (!room) return socket.emit('error', { message: 'Room not found' });
      if (room.phase !== 'lobby') {
        // Check if reconnecting
        const existing = [...room.players.values()].find(p => p.name === playerName);
        if (!existing) return socket.emit('error', { message: 'Game already in progress' });
        existing.id = socket.id;
        existing.connected = true;
        currentRoom = code.toUpperCase();
        currentPlayerName = playerName;
        socket.join(room.code);
        socket.emit('rejoin-state', {
          phase: room.phase,
          yourRole: existing.role,
          yourAlignment: ROLES[existing.role]?.alignment,
          yourAbility: getAbilityText(existing.role),
          alivePlayers: getAlivePlayerNames(room),
          roles: room.rolePool,
          alive: existing.alive,
        });
        io.to(room.code).emit('lobby-update', lobbyPayload(room));
        return;
      }
      if (room.players.size >= 20) return socket.emit('error', { message: 'Room is full' });
      if ([...room.players.values()].some(p => p.name === playerName)) {
        return socket.emit('error', { message: 'Name already taken' });
      }

      room.players.set(socket.id, {
        id: socket.id,
        name: playerName,
        role: '',
        alive: true,
        connected: true,
      });
      currentRoom = code.toUpperCase();
      currentPlayerName = playerName;
      socket.join(room.code);
      socket.emit('joined-room', { code: room.code, playerName });
      io.to(room.code).emit('lobby-update', lobbyPayload(room));
    });

    // ── Rejoin Room ──
    socket.on('rejoin-room', ({ code, playerName }) => {
      const room = rooms.get(code?.toUpperCase());
      if (!room) return socket.emit('error', { message: 'Room not found' });
      const player = [...room.players.values()].find(p => p.name === playerName);
      if (!player) return socket.emit('error', { message: 'Player not found' });
      player.id = socket.id;
      player.connected = true;
      room.players.delete([...room.players.entries()].find(([, v]) => v.name === playerName)?.[0]);
      room.players.set(socket.id, player);
      currentRoom = code.toUpperCase();
      currentPlayerName = playerName;
      socket.join(room.code);
      socket.emit('rejoin-state', {
        phase: room.phase,
        yourRole: player.role,
        yourAlignment: ROLES[player.role]?.alignment,
        yourAbility: getAbilityText(player.role),
        alivePlayers: getAlivePlayerNames(room),
        roles: room.rolePool,
        alive: player.alive,
      });
      io.to(room.code).emit('lobby-update', lobbyPayload(room));
    });

    // ── Update Role Pool ──
    socket.on('update-role-pool', ({ rolePool }) => {
      const room = rooms.get(currentRoom);
      if (!room || socket.id !== room.hostSocketId) return;
      room.rolePool = rolePool;
      io.to(room.code).emit('lobby-update', lobbyPayload(room));
    });

    // ── Update Narrator Config ──
    socket.on('update-narrator-config', ({ narratorConfig }) => {
      const room = rooms.get(currentRoom);
      if (!room || socket.id !== room.hostSocketId) return;
      room.narratorConfig = { ...room.narratorConfig, ...narratorConfig };
      io.to(room.code).emit('lobby-update', lobbyPayload(room));
    });

    // ── Update TTS ──
    socket.on('update-tts', ({ ttsEnabled, narratorVoice }) => {
      const room = rooms.get(currentRoom);
      if (!room || socket.id !== room.hostSocketId) return;
      if (ttsEnabled !== undefined) room.ttsEnabled = ttsEnabled;
      if (narratorVoice !== undefined) room.narratorVoice = narratorVoice;
      io.to(room.code).emit('lobby-update', lobbyPayload(room));
    });

    // ── Start Game ──
    socket.on('start-game', async () => {
      const room = rooms.get(currentRoom);
      if (!room || socket.id !== room.hostSocketId) return;
      if (room.players.size < 3) return socket.emit('error', { message: 'Need at least 3 players' });
      if (rolePoolTotal(room.rolePool) !== room.players.size) {
        return socket.emit('error', { message: 'Role count must equal player count' });
      }

      assignRoles(room);
      room.phase = 'role_reveal';

      // Send each player their role privately
      for (const [sid, player] of room.players) {
        io.to(sid).emit('game-start', {
          roles: room.rolePool,
          yourRole: player.role,
          yourAlignment: ROLES[player.role]?.alignment || 'Town',
          yourAbility: getAbilityText(player.role),
          alivePlayers: getAlivePlayerNames(room),
        });
        // Tell mafia who their partners are
        if (ROLES[player.role]?.alignment === 'Mafia') {
          const partners = getMafiaPlayers(room).filter(p => p.name !== player.name).map(p => p.name);
          io.to(sid).emit('mafia-partners', { partners });
        }
      }

      room.gameLog.push('Game started. Roles assigned.');

      // Generate narration for game start
      const narration = await generateNarration(room,
        `The game begins with ${room.players.size} players. Roles in play: ${rolePoolSummary(room.rolePool)}. Set the scene and build suspense.`
      );
      await narrateWithTTS(io, room, narration);

      // Auto-advance to night after a delay
      setTimeout(() => {
        if (room.phase === 'role_reveal') {
          startNight(io, room);
        }
      }, 15000);
    });

    // ── Ready Up ──
    socket.on('ready-up', () => {
      const room = rooms.get(currentRoom);
      if (!room || !currentPlayerName) return;
      room.readyPlayers.add(currentPlayerName);
      const aliveCount = getAlivePlayers(room).length;
      io.to(room.code).emit('ready-count', { ready: room.readyPlayers.size, total: aliveCount });

      // Auto-advance when all ready
      if (room.readyPlayers.size >= aliveCount) {
        if (room.phase === 'role_reveal') startNight(io, room);
        else if (room.phase === 'day_discuss') startDayVote(io, room);
      }
    });

    socket.on('unready', () => {
      const room = rooms.get(currentRoom);
      if (!room || !currentPlayerName) return;
      room.readyPlayers.delete(currentPlayerName);
      const aliveCount = getAlivePlayers(room).length;
      io.to(room.code).emit('ready-count', { ready: room.readyPlayers.size, total: aliveCount });
    });

    // ── Night Actions ──
    socket.on('submit-night-action', ({ action, target, redirectTarget }) => {
      const room = rooms.get(currentRoom);
      if (!room || room.phase !== 'night' || !currentPlayerName) return;
      const player = getPlayerByName(room, currentPlayerName);
      if (!player || !player.alive) return;

      if (player.role === 'Mafia' || player.role === 'Godfather') {
        room.mafiaVotes.set(currentPlayerName, target);
        // Notify mafia of vote
        const mafiaPlayers = getMafiaPlayers(room);
        const voteStatus = Object.fromEntries(room.mafiaVotes);
        mafiaPlayers.forEach(mp => io.to(mp.id).emit('mafia-vote-update', voteStatus));
      } else {
        room.nightActions.set(currentPlayerName, { action, target, redirectTarget });
      }

      room.readyPlayers.add(currentPlayerName);
      const playersWithActions = getAlivePlayers(room).filter(
        p => ROLES[p.role]?.hasNightAction
      );
      io.to(room.code).emit('ready-count', { ready: room.readyPlayers.size, total: playersWithActions.length });

      if (room.readyPlayers.size >= playersWithActions.length) {
        resolveAndAdvanceNight(io, room);
      }
    });

    // ── Mafia Chat ──
    socket.on('mafia-chat', ({ message }) => {
      const room = rooms.get(currentRoom);
      if (!room || room.phase !== 'night' || !currentPlayerName) return;
      const player = getPlayerByName(room, currentPlayerName);
      if (!player || ROLES[player.role]?.alignment !== 'Mafia') return;
      const msg = { from: currentPlayerName, message, timestamp: Date.now() };
      room.mafiaChat.push(msg);
      getMafiaPlayers(room).forEach(mp => io.to(mp.id).emit('mafia-chat-msg', msg));
    });

    // ── Day Voting ──
    socket.on('submit-vote', ({ target }) => {
      const room = rooms.get(currentRoom);
      if (!room || room.phase !== 'day_vote' || !currentPlayerName) return;
      const player = getPlayerByName(room, currentPlayerName);
      if (!player || !player.alive) return;
      if (room.lockedVotes.has(currentPlayerName)) return;
      room.votes.set(currentPlayerName, target);
      broadcastVoteStatus(io, room);
    });

    socket.on('lock-vote', () => {
      const room = rooms.get(currentRoom);
      if (!room || room.phase !== 'day_vote' || !currentPlayerName) return;
      if (!room.votes.has(currentPlayerName)) return;
      room.lockedVotes.add(currentPlayerName);
      broadcastVoteStatus(io, room);

      const aliveCount = getAlivePlayers(room).length;
      if (room.lockedVotes.size >= aliveCount) {
        resolveAndAdvanceDay(io, room);
      }
    });

    socket.on('unlock-vote', () => {
      const room = rooms.get(currentRoom);
      if (!room || room.phase !== 'day_vote' || !currentPlayerName) return;
      room.lockedVotes.delete(currentPlayerName);
      broadcastVoteStatus(io, room);
    });

    // ── Force Advance (host) ──
    socket.on('force-advance', () => {
      const room = rooms.get(currentRoom);
      if (!room || socket.id !== room.hostSocketId) return;
      if (room.phase === 'role_reveal') startNight(io, room);
      else if (room.phase === 'night') resolveAndAdvanceNight(io, room);
      else if (room.phase === 'day_discuss') startDayVote(io, room);
      else if (room.phase === 'day_vote') resolveAndAdvanceDay(io, room);
    });

    // ── Disconnect ──
    socket.on('disconnect', () => {
      if (!currentRoom) return;
      const room = rooms.get(currentRoom);
      if (!room) return;
      const player = room.players.get(socket.id);
      if (player) player.connected = false;
      io.to(room.code).emit('lobby-update', lobbyPayload(room));

      // Clean up empty rooms
      const connectedCount = [...room.players.values()].filter(p => p.connected).length;
      if (connectedCount === 0 && room.phase === 'lobby') {
        rooms.delete(currentRoom);
      }
    });
  });

  // ── Phase Transitions ──

  function startNight(io, room) {
    room.phase = 'night';
    room.readyPlayers.clear();
    room.mafiaVotes.clear();
    room.nightActions.clear();
    room.mafiaChat = [];

    io.to(room.code).emit('phase-change', {
      phase: 'night',
      alivePlayers: getAlivePlayerNames(room),
    });
    room.gameLog.push('Night falls.');
  }

  async function resolveAndAdvanceNight(io, room) {
    const results = resolveNight(room);

    const deathDescriptions = results.deaths.length > 0
      ? results.deaths.map(d => {
        const p = getPlayerByName(room, d) || [...room.players.values()].find(pl => pl.name === d);
        return `${d} was killed (they were a ${p?.role || 'unknown'})`;
      }).join('. ')
      : 'No one died during the night';

    const eventDesc = [
      'The night is over.',
      deathDescriptions + '.',
      results.protectedPlayer ? `The Doctor successfully saved someone.` : '',
      results.events.filter(e => !e.includes('Detective')).join(' '),
    ].filter(Boolean).join(' ');

    room.gameLog.push(eventDesc);

    const narration = await generateNarration(room, eventDesc);

    // Send night results
    io.to(room.code).emit('night-narration', {
      text: narration,
      audio: room.ttsEnabled ? await synthesizeTTS(narration, room.narratorVoice) : null,
      deaths: results.deaths,
    });

    // Send investigation results privately
    for (const inv of results.investigations) {
      const detective = [...room.players.values()].find(p => p.role === 'Detective' && p.alive);
      if (detective) {
        io.to(detective.id).emit('investigation-result', inv);
      }
    }

    // Check win condition
    const winner = checkWinCondition(room);
    if (winner) {
      endGame(io, room, winner);
      return;
    }

    // Move to day discussion
    room.phase = 'day_discuss';
    room.readyPlayers.clear();
    io.to(room.code).emit('phase-change', {
      phase: 'day_discuss',
      alivePlayers: getAlivePlayerNames(room),
    });
  }

  function startDayVote(io, room) {
    room.phase = 'day_vote';
    room.votes.clear();
    room.lockedVotes.clear();
    io.to(room.code).emit('phase-change', {
      phase: 'day_vote',
      alivePlayers: getAlivePlayerNames(room),
    });
  }

  function broadcastVoteStatus(io, room) {
    const aliveCount = getAlivePlayers(room).length;
    const votes = Object.fromEntries(room.votes);
    io.to(room.code).emit('vote-status', {
      votes,
      locked: room.lockedVotes.size,
      total: aliveCount,
    });
  }

  async function resolveAndAdvanceDay(io, room) {
    const result = resolveDayVote(room);

    let eventDesc;
    if (result.lynched) {
      eventDesc = `The town has spoken. ${result.lynched} was lynched. They were a ${result.role}.`;
      if (result.jesterWin) eventDesc += ` The Jester has achieved their goal!`;
    } else {
      eventDesc = 'The town could not reach a consensus. No one was lynched.';
    }

    room.gameLog.push(eventDesc);
    const narration = await generateNarration(room, eventDesc);

    io.to(room.code).emit('day-narration', {
      text: narration,
      audio: room.ttsEnabled ? await synthesizeTTS(narration, room.narratorVoice) : null,
      lynched: result.lynched,
      lynchedRole: result.role,
    });

    // Check Jester win
    if (result.jesterWin) {
      endGame(io, room, 'Jester');
      return;
    }

    // Check win condition
    const winner = checkWinCondition(room);
    if (winner) {
      endGame(io, room, winner);
      return;
    }

    // Clear day state and start night
    room.votes.clear();
    room.lockedVotes.clear();
    room.readyPlayers.clear();

    setTimeout(() => startNight(io, room), 3000);
  }

  async function endGame(io, room, winner) {
    room.phase = 'game_over';
    const allRoles = [...room.players.values()].map(p => ({
      name: p.name,
      role: p.role,
      alive: p.alive,
    }));

    const eventDesc = `Game over! ${winner} wins! Final roles: ${allRoles.map(p => `${p.name} was ${p.role} (${p.alive ? 'alive' : 'dead'})`).join(', ')}.`;
    room.gameLog.push(eventDesc);

    const narration = await generateNarration(room, eventDesc);

    io.to(room.code).emit('game-over', { winner, roles: allRoles });
    await narrateWithTTS(io, room, narration);
  }

  // ── Next.js handler ──

  server.all('*', (req, res) => handle(req, res));

  httpServer.listen(PORT, () => {
    console.log(`> MafiaBot running on http://localhost:${PORT}`);
  });
});

// ── Utility ──

function getAbilityText(role) {
  const abilities = {
    Townsperson: 'No special ability. Vote during the day to find the Mafia.',
    Mafia: 'Vote with your partners to kill one player each night.',
    Doctor: 'Protect one player per night from being killed. Cannot self-protect two nights in a row.',
    Detective: 'Investigate one player per night to learn their alignment (Town/Mafia/Independent).',
    Godfather: 'Mafia leader. Vote to kill at night. You appear as "Town" to the Detective.',
    Vigilante: 'Kill one player per night. Be careful — you might hit a fellow townsperson.',
    Jester: 'You win if you get lynched during the day. Act suspicious!',
    Escort: 'Role-block one player per night, preventing their night action.',
    'Serial Killer': 'Kill one player per night independently. You appear as "Mafia" to the Detective.',
    Witch: 'Once per game, redirect a player\'s night action to a different target.',
  };
  return abilities[role] || 'Unknown role.';
}
