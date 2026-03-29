const express = require('express');
const http = require('http');
const next = require('next');
const { Server } = require('socket.io');
const Anthropic = require('@anthropic-ai/sdk');

const dev = process.env.NODE_ENV !== 'production';
const PORT = process.env.PORT || 3000;

const app = next({ dev });
const handle = app.getRequestHandler();

// ═══════════════════════════════════════════════════════════════════════
// ROLE REGISTRY  (mirrors src/lib/roles.ts — keep in sync)
// ═══════════════════════════════════════════════════════════════════════
// Adding a new role = add an entry here + in src/lib/roles.ts.
// The engine reads nightAction.type, priority, blockable, etc.
// No switch/case on role names anywhere in game logic.
// ═══════════════════════════════════════════════════════════════════════

const ROLES = {
  // ── Town ──
  Townsperson: {
    alignment: 'Town', nightAction: null, winCondition: 'team',
  },
  Doctor: {
    alignment: 'Town', winCondition: 'team',
    nightAction: {
      type: 'protect', priority: 40, blockable: true, redirectable: true,
      selfTargetable: true, selfTargetCooldown: 1,
    },
  },
  Detective: {
    alignment: 'Town', winCondition: 'team',
    nightAction: {
      type: 'investigate', priority: 30, blockable: true, redirectable: true,
      investigationType: 'alignment',
    },
  },
  Vigilante: {
    alignment: 'Town', winCondition: 'team',
    nightAction: {
      type: 'kill', priority: 50, blockable: true, redirectable: true,
    },
  },
  Escort: {
    alignment: 'Town', winCondition: 'team',
    nightAction: {
      type: 'roleblock', priority: 10, blockable: false, redirectable: true,
    },
  },
  Bodyguard: {
    alignment: 'Town', winCondition: 'team',
    nightAction: {
      type: 'guard', priority: 40, blockable: true, redirectable: true,
      selfTargetable: false,
    },
  },
  Tracker: {
    alignment: 'Town', winCondition: 'team',
    nightAction: {
      type: 'track', priority: 30, blockable: true, redirectable: true,
    },
  },
  Lookout: {
    alignment: 'Town', winCondition: 'team',
    nightAction: {
      type: 'lookout', priority: 30, blockable: true, redirectable: true,
    },
  },
  Veteran: {
    alignment: 'Town', winCondition: 'team',
    immunities: ['roleblock'],
    nightAction: {
      type: 'alert', priority: 50, blockable: false, redirectable: false,
      targetRequired: false, usesPerGame: 3,
    },
  },

  // ── Mafia ──
  Mafia: {
    alignment: 'Mafia', winCondition: 'team',
    nightAction: {
      type: 'kill', priority: 50, blockable: true, redirectable: true,
      mafiaShared: true,
    },
  },
  Godfather: {
    alignment: 'Mafia', appearsAs: 'Town', winCondition: 'team',
    nightAction: {
      type: 'kill', priority: 50, blockable: true, redirectable: true,
      mafiaShared: true,
    },
  },
  Consort: {
    alignment: 'Mafia', winCondition: 'team',
    nightAction: {
      type: 'roleblock', priority: 10, blockable: false, redirectable: true,
    },
  },
  Consigliere: {
    alignment: 'Mafia', winCondition: 'team',
    nightAction: {
      type: 'investigate', priority: 30, blockable: true, redirectable: true,
      investigationType: 'exactRole',
    },
  },
  Janitor: {
    alignment: 'Mafia', winCondition: 'team',
    nightAction: {
      type: 'clean', priority: 60, blockable: true, redirectable: false,
      usesPerGame: 3,
    },
  },
  Framer: {
    alignment: 'Mafia', winCondition: 'team',
    nightAction: {
      type: 'frame', priority: 25, blockable: true, redirectable: true,
    },
  },

  // ── Independent ──
  Jester: {
    alignment: 'Independent', nightAction: null, winCondition: 'lynched',
  },
  'Serial Killer': {
    alignment: 'Independent', appearsAs: 'Mafia', winCondition: 'lastStanding',
    immunities: ['roleblock'],
    nightAction: {
      type: 'kill', priority: 50, blockable: false, redirectable: true,
    },
  },
  Witch: {
    alignment: 'Independent', winCondition: 'survive',
    nightAction: {
      type: 'redirect', priority: 20, blockable: true, redirectable: false,
      needsSecondTarget: true, usesPerGame: 1,
    },
  },
  Arsonist: {
    alignment: 'Independent', winCondition: 'lastStanding',
    immunities: ['roleblock'],
    nightAction: {
      type: 'douse', priority: 50, blockable: true, redirectable: true,
      selfTargetable: true,
    },
  },
  Survivor: {
    alignment: 'Independent', winCondition: 'survive',
    nightAction: {
      type: 'vest', priority: 40, blockable: false, redirectable: false,
      targetRequired: false, usesPerGame: 4,
    },
  },
  Executioner: {
    alignment: 'Independent', nightAction: null, winCondition: 'targetLynched',
  },
};

// ── In-memory rooms ────────────────────────────────────────────────────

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
    // Night state
    mafiaVotes: new Map(),
    nightActions: new Map(),
    readyPlayers: new Set(),
    // Day state
    votes: new Map(),
    lockedVotes: new Set(),
    // Narration
    history: [],
    gameLog: [],
    ttsEnabled: false,
    narratorVoice: 'en-US-GuyNeural',
    mafiaChat: [],
    // Ability tracking (data-driven)
    abilityUses: new Map(),          // playerName → remaining uses
    selfTargetedLastNight: new Set(), // players who self-targeted last night
    dousedPlayers: new Map(),         // arsonistName → Set<targetName>
    executionerTargets: new Map(),    // executionerName → targetName
    nightNumber: 0,
  };
  rooms.set(code, room);
  return room;
}

// ── Helpers ────────────────────────────────────────────────────────────

function getAlivePlayers(room) {
  return [...room.players.values()].filter(p => p.alive);
}

function getAlivePlayerNames(room) {
  return getAlivePlayers(room).map(p => p.name);
}

function getPlayerByName(room, name) {
  return [...room.players.values()].find(p => p.name === name) || null;
}

function getMafiaKillers(room) {
  return [...room.players.values()].filter(
    p => p.alive && ROLES[p.role]?.nightAction?.mafiaShared
  );
}

function getMafiaMembers(room) {
  return [...room.players.values()].filter(
    p => p.alive && ROLES[p.role]?.alignment === 'Mafia'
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

function getAbilityText(role) {
  const def = ROLES[role];
  if (!def) return 'Unknown role.';
  const na = def.nightAction;
  if (!na) return 'No special ability. Vote during the day.';

  // Build ability text from config
  const parts = [];
  if (na.mafiaShared) parts.push('Vote with your partners to kill one player each night.');
  else if (na.type === 'kill') parts.push('Kill one player per night.');
  else if (na.type === 'protect') parts.push('Protect one player per night from being killed.');
  else if (na.type === 'investigate') {
    parts.push(na.investigationType === 'exactRole'
      ? 'Investigate one player per night to learn their exact role.'
      : 'Investigate one player per night to learn their alignment.');
  }
  else if (na.type === 'roleblock') parts.push('Role-block one player per night, preventing their action.');
  else if (na.type === 'redirect') parts.push('Redirect a player\'s action to a different target.');
  else if (na.type === 'guard') parts.push('Guard one player. If attacked, you and the attacker die.');
  else if (na.type === 'track') parts.push('Follow a player to learn who they visited.');
  else if (na.type === 'lookout') parts.push('Watch a player to see who visited them.');
  else if (na.type === 'frame') parts.push('Frame a player to appear guilty to investigators.');
  else if (na.type === 'clean') parts.push('If your target dies tonight, their role is hidden.');
  else if (na.type === 'douse') parts.push('Douse a player, or ignite all doused players.');
  else if (na.type === 'alert') parts.push('Go on alert — kill anyone who visits you.');
  else if (na.type === 'vest') parts.push('Protect yourself from death tonight.');

  if (na.usesPerGame) parts.push(`(${na.usesPerGame} uses)`);
  if (na.selfTargetCooldown) parts.push('Cannot self-protect two nights in a row.');
  if (def.appearsAs) parts.push(`Appears as "${def.appearsAs}" to investigators.`);
  if (def.immunities?.includes('roleblock')) parts.push('Immune to role-blocks.');

  return parts.join(' ');
}

// ── Role Assignment ────────────────────────────────────────────────────

function assignRoles(room) {
  const roles = [];
  for (const entry of room.rolePool) {
    for (let i = 0; i < entry.count; i++) roles.push(entry.role);
  }
  // Fisher-Yates shuffle
  for (let i = roles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }
  const players = [...room.players.values()];
  players.forEach((p, idx) => { p.role = roles[idx]; });

  // Initialize ability use tracking
  room.abilityUses.clear();
  room.dousedPlayers.clear();
  room.executionerTargets.clear();
  room.selfTargetedLastNight.clear();
  room.nightNumber = 0;

  for (const p of players) {
    const def = ROLES[p.role];
    if (def?.nightAction?.usesPerGame) {
      room.abilityUses.set(p.name, def.nightAction.usesPerGame);
    }
    // Executioner: assign a random Town target
    if (def?.winCondition === 'targetLynched') {
      const townPlayers = players.filter(
        t => t.name !== p.name && ROLES[t.role]?.alignment === 'Town' && t.role !== 'Townsperson'
      );
      if (townPlayers.length > 0) {
        const target = townPlayers[Math.floor(Math.random() * townPlayers.length)];
        room.executionerTargets.set(p.name, target.name);
      } else {
        // No valid target — become Jester instead
        p.role = 'Jester';
      }
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════
// NIGHT RESOLUTION ENGINE
// ═══════════════════════════════════════════════════════════════════════
// Processes all night actions using role config data. The engine never
// checks role names — only nightAction.type, priority, and flags.
// To support a new ActionType: add a handler in the matching phase.
// ═══════════════════════════════════════════════════════════════════════

function resolveNight(room) {
  const results = {
    deaths: [],
    protectedPlayers: [],
    investigations: [],
    tracks: [],
    lookouts: [],
    events: [],
    cleanedRoles: new Set(),
  };

  // Collect all individual actions into a unified list
  const actions = [];
  for (const [playerName, actionData] of room.nightActions) {
    const player = getPlayerByName(room, playerName);
    if (!player || !player.alive) continue;
    const roleDef = ROLES[player.role];
    if (!roleDef?.nightAction) continue;
    actions.push({
      playerName,
      role: player.role,
      type: roleDef.nightAction.type,
      target: actionData.target,
      redirectTarget: actionData.redirectTarget,
    });
  }

  // ── Phase 1: Roleblocks (priority 10) ──
  const blocked = new Set();
  for (const action of actions) {
    const roleDef = ROLES[action.role];
    if (roleDef?.nightAction?.type !== 'roleblock') continue;
    blocked.add(action.target);
    results.events.push(`${action.playerName} (${action.role}) role-blocked ${action.target}.`);
  }

  // Filter out blocked actions (respect immunities)
  const activeActions = actions.filter(a => {
    if (!blocked.has(a.playerName)) return true;
    const def = ROLES[a.role];
    // Immune to roleblock?
    if (def?.immunities?.includes('roleblock')) return true;
    // Action not blockable?
    if (!def?.nightAction?.blockable) return true;
    results.events.push(`${a.playerName} (${a.role}) was role-blocked.`);
    return false;
  });

  // ── Phase 2: Redirects (priority 20) ──
  const redirectMap = new Map();
  for (const action of activeActions) {
    const roleDef = ROLES[action.role];
    if (roleDef?.nightAction?.type !== 'redirect') continue;
    if (!action.target || !action.redirectTarget) continue;
    // Check uses
    if (room.abilityUses.has(action.playerName) && room.abilityUses.get(action.playerName) <= 0) continue;
    redirectMap.set(action.target, action.redirectTarget);
    results.events.push(
      `${action.playerName} (${action.role}) redirected ${action.target}'s action to ${action.redirectTarget}.`
    );
  }

  function effectiveTarget(playerName, originalTarget) {
    return redirectMap.has(playerName) ? redirectMap.get(playerName) : originalTarget;
  }

  // ── Phase 3: Frames (priority 25) ──
  const framedPlayers = new Set();
  for (const action of activeActions) {
    if (ROLES[action.role]?.nightAction?.type !== 'frame') continue;
    const target = effectiveTarget(action.playerName, action.target);
    framedPlayers.add(target);
    results.events.push(`${action.playerName} (${action.role}) framed ${target}.`);
  }

  // ── Phase 4: Information gathering (priority 30) ──

  // Investigations
  for (const action of activeActions) {
    const roleDef = ROLES[action.role];
    if (roleDef?.nightAction?.type !== 'investigate') continue;
    const target = effectiveTarget(action.playerName, action.target);
    const targetPlayer = getPlayerByName(room, target);
    if (!targetPlayer || !targetPlayer.alive) continue;
    const targetDef = ROLES[targetPlayer.role];

    let result;
    if (roleDef.nightAction.investigationType === 'exactRole') {
      result = targetPlayer.role;
    } else {
      // Alignment investigation
      result = targetDef?.appearsAs || targetDef?.alignment || 'Town';
      if (framedPlayers.has(target)) result = 'Mafia';
    }
    results.investigations.push({
      investigator: action.playerName,
      player: target,
      result,
      type: roleDef.nightAction.investigationType || 'alignment',
    });
    results.events.push(`${action.playerName} (${action.role}) investigated ${target}: ${result}.`);
  }

  // Trackers — learn who target visited
  for (const action of activeActions) {
    if (ROLES[action.role]?.nightAction?.type !== 'track') continue;
    const target = effectiveTarget(action.playerName, action.target);
    const trackedAction = activeActions.find(a => a.playerName === target);
    const visited = trackedAction ? effectiveTarget(trackedAction.playerName, trackedAction.target) : null;
    // Also check mafia votes
    const mafiaVoteTarget = room.mafiaVotes.get(target);
    const finalVisited = visited || mafiaVoteTarget || null;
    results.tracks.push({ tracker: action.playerName, target, visited: finalVisited });
    results.events.push(
      `${action.playerName} (${action.role}) tracked ${target}: visited ${finalVisited || 'no one'}.`
    );
  }

  // Lookouts — learn who visited target
  for (const action of activeActions) {
    if (ROLES[action.role]?.nightAction?.type !== 'lookout') continue;
    const watchedPlayer = effectiveTarget(action.playerName, action.target);
    const visitors = activeActions
      .filter(a => a.playerName !== action.playerName && effectiveTarget(a.playerName, a.target) === watchedPlayer)
      .map(a => a.playerName);
    // Also check mafia voters who targeted this player
    for (const [voter, target] of room.mafiaVotes) {
      if (target === watchedPlayer && !visitors.includes(voter)) visitors.push(voter);
    }
    results.lookouts.push({ lookout: action.playerName, target: watchedPlayer, visitors });
    results.events.push(
      `${action.playerName} (${action.role}) watched ${watchedPlayer}: ${visitors.length > 0 ? visitors.join(', ') + ' visited.' : 'no visitors.'}`
    );
  }

  // ── Phase 5: Protections (priority 40) ──
  const protectedNames = new Set();
  const guardedMap = new Map(); // guardedTarget → guardianName

  for (const action of activeActions) {
    const roleDef = ROLES[action.role];
    const type = roleDef?.nightAction?.type;

    if (type === 'protect') {
      const target = effectiveTarget(action.playerName, action.target);
      // Self-target cooldown
      if (target === action.playerName && roleDef.nightAction.selfTargetCooldown) {
        if (room.selfTargetedLastNight.has(action.playerName)) {
          results.events.push(`${action.playerName} (${action.role}) couldn't self-protect (cooldown).`);
          continue;
        }
      }
      protectedNames.add(target);
      results.protectedPlayers.push(target);
      results.events.push(`${action.playerName} (${action.role}) protected ${target}.`);
    }

    if (type === 'guard') {
      const target = effectiveTarget(action.playerName, action.target);
      guardedMap.set(target, action.playerName);
      protectedNames.add(target);
      results.protectedPlayers.push(target);
      results.events.push(`${action.playerName} (${action.role}) is guarding ${target}.`);
    }

    if (type === 'vest') {
      protectedNames.add(action.playerName);
      results.protectedPlayers.push(action.playerName);
      results.events.push(`${action.playerName} (${action.role}) put on a vest.`);
    }
  }

  // ── Phase 6: Kills (priority 50) ──
  const killTargets = new Map(); // targetName → Set<attackerName>

  function addKill(target, attacker) {
    if (!killTargets.has(target)) killTargets.set(target, new Set());
    killTargets.get(target).add(attacker);
  }

  // 6a. Mafia shared kill (vote resolution)
  const mafiaTarget = resolveMafiaVote(room, blocked);
  if (mafiaTarget) {
    addKill(mafiaTarget, '__mafia__');
    results.events.push(`Mafia targeted ${mafiaTarget}.`);
  }

  // 6b. Individual kills (Vigilante, Serial Killer, etc.)
  for (const action of activeActions) {
    const roleDef = ROLES[action.role];
    if (roleDef?.nightAction?.type !== 'kill' || roleDef.nightAction.mafiaShared) continue;
    const target = effectiveTarget(action.playerName, action.target);
    addKill(target, action.playerName);
    results.events.push(`${action.playerName} (${action.role}) targeted ${target}.`);
  }

  // 6c. Veteran alert — kill all visitors
  for (const action of activeActions) {
    if (ROLES[action.role]?.nightAction?.type !== 'alert') continue;
    const vetName = action.playerName;
    // Find all visitors (actions targeting the Veteran)
    const visitors = activeActions
      .filter(a => a.playerName !== vetName && effectiveTarget(a.playerName, a.target) === vetName)
      .map(a => a.playerName);
    // Also check mafia voters targeting the Veteran
    for (const [voter, target] of room.mafiaVotes) {
      if (target === vetName && !visitors.includes(voter)) visitors.push(voter);
    }
    for (const visitor of visitors) {
      addKill(visitor, vetName);
      results.events.push(`${vetName} (Veteran) killed visitor ${visitor}.`);
    }
  }

  // 6d. Arsonist douse/ignite
  for (const action of activeActions) {
    const roleDef = ROLES[action.role];
    if (roleDef?.nightAction?.type !== 'douse') continue;

    if (action.target === action.playerName) {
      // Self-target = IGNITE all doused players
      const doused = room.dousedPlayers.get(action.playerName) || new Set();
      for (const target of doused) {
        const p = getPlayerByName(room, target);
        if (p && p.alive) {
          addKill(target, action.playerName);
          results.events.push(`${action.playerName} (Arsonist) ignited ${target}.`);
        }
      }
      doused.clear();
    } else {
      // Douse target
      const target = effectiveTarget(action.playerName, action.target);
      if (!room.dousedPlayers.has(action.playerName)) {
        room.dousedPlayers.set(action.playerName, new Set());
      }
      room.dousedPlayers.get(action.playerName).add(target);
      results.events.push(`${action.playerName} (Arsonist) doused ${target}.`);
    }
  }

  // ── Phase 7: Apply deaths ──
  for (const [target, attackers] of killTargets) {
    if (protectedNames.has(target)) {
      results.events.push(`${target} was saved!`);

      // Bodyguard: guardian dies, one attacker dies
      if (guardedMap.has(target)) {
        const guardian = guardedMap.get(target);
        const guardianPlayer = getPlayerByName(room, guardian);
        if (guardianPlayer && guardianPlayer.alive) {
          guardianPlayer.alive = false;
          results.deaths.push(guardian);
          results.events.push(`${guardian} (Bodyguard) died protecting ${target}.`);

          // Kill one attacker (not the abstract mafia — pick a mafia killer if mafia)
          const firstAttacker = [...attackers][0];
          if (firstAttacker && firstAttacker !== '__mafia__') {
            const attackerPlayer = getPlayerByName(room, firstAttacker);
            if (attackerPlayer && attackerPlayer.alive) {
              attackerPlayer.alive = false;
              results.deaths.push(firstAttacker);
              results.events.push(`${firstAttacker} was killed by the Bodyguard.`);
            }
          }
        }
      }
    } else {
      const targetPlayer = getPlayerByName(room, target);
      if (targetPlayer && targetPlayer.alive) {
        targetPlayer.alive = false;
        results.deaths.push(target);
      }
    }
  }

  // ── Phase 8: Janitor cleanup ──
  for (const action of activeActions) {
    if (ROLES[action.role]?.nightAction?.type !== 'clean') continue;
    const target = effectiveTarget(action.playerName, action.target);
    if (results.deaths.includes(target)) {
      results.cleanedRoles.add(target);
      results.events.push(`${action.playerName} (Janitor) cleaned ${target}'s role.`);
    }
  }

  // ── Update tracking state ──
  // Self-target tracking for cooldowns
  const selfTargetedThisNight = new Set();
  for (const action of activeActions) {
    const roleDef = ROLES[action.role];
    if (roleDef?.nightAction?.selfTargetCooldown) {
      const target = effectiveTarget(action.playerName, action.target);
      if (target === action.playerName) selfTargetedThisNight.add(action.playerName);
    }
  }
  room.selfTargetedLastNight = selfTargetedThisNight;

  // Executioner: if target dies at night, Executioner becomes Jester
  for (const [execName, targetName] of room.executionerTargets) {
    if (results.deaths.includes(targetName)) {
      const exec = getPlayerByName(room, execName);
      if (exec && exec.alive) {
        exec.role = 'Jester';
        results.events.push(`${execName}'s target died. They became a Jester.`);
      }
      room.executionerTargets.delete(execName);
    }
  }

  // Clear night state
  room.mafiaVotes.clear();
  room.nightActions.clear();
  room.readyPlayers.clear();
  room.nightNumber++;

  return results;
}

// ── Mafia vote resolution ──

function resolveMafiaVote(room, blocked) {
  // Check if all mafia killers are blocked
  const killers = getMafiaKillers(room);
  const allBlocked = killers.length > 0 && killers.every(p => blocked.has(p.name));
  if (allBlocked) return null;

  const voteCounts = new Map();
  for (const [, target] of room.mafiaVotes) {
    voteCounts.set(target, (voteCounts.get(target) || 0) + 1);
  }
  let maxVotes = 0;
  let mafiaTarget = null;
  const ties = [];
  for (const [target, count] of voteCounts) {
    if (count > maxVotes) { maxVotes = count; mafiaTarget = target; ties.length = 0; ties.push(target); }
    else if (count === maxVotes) { ties.push(target); }
  }
  if (ties.length > 1) mafiaTarget = ties[Math.floor(Math.random() * ties.length)];
  return mafiaTarget;
}

// ── Day Vote Resolution ────────────────────────────────────────────────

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

  if (ties.length > 1 || maxVotes < majority || lynchTarget === 'skip') {
    return { lynched: null, role: null, jesterWin: false, executionerWin: null };
  }

  const player = getPlayerByName(room, lynchTarget);
  if (player) {
    player.alive = false;
    const jesterWin = ROLES[player.role]?.winCondition === 'lynched';

    // Check if any Executioner wins
    let executionerWin = null;
    for (const [execName, targetName] of room.executionerTargets) {
      if (targetName === lynchTarget) {
        const exec = getPlayerByName(room, execName);
        if (exec && exec.alive) executionerWin = execName;
      }
    }

    return { lynched: lynchTarget, role: player.role, jesterWin, executionerWin };
  }

  return { lynched: null, role: null, jesterWin: false, executionerWin: null };
}

// ── Win Condition Check ────────────────────────────────────────────────

function checkWinCondition(room) {
  const alive = getAlivePlayers(room);
  const mafia = alive.filter(p => ROLES[p.role]?.alignment === 'Mafia');
  const town = alive.filter(p => ROLES[p.role]?.alignment === 'Town');
  const threats = alive.filter(p => {
    const wc = ROLES[p.role]?.winCondition;
    return wc === 'lastStanding'; // SK, Arsonist
  });

  // Town wins: all mafia and independent threats eliminated
  if (mafia.length === 0 && threats.length === 0) return 'Town';

  // Mafia wins: outnumber everyone else
  const nonMafia = alive.filter(p => ROLES[p.role]?.alignment !== 'Mafia');
  if (mafia.length >= nonMafia.length && mafia.length > 0) return 'Mafia';

  // Last-standing independents: if only one left
  if (alive.length === 1 && threats.length === 1) {
    return alive[0].role; // "Serial Killer" or "Arsonist"
  }

  return null;
}

// Survivors who are still alive at game end win alongside the main winner
function getSurvivors(room) {
  return [...room.players.values()].filter(
    p => p.alive && ROLES[p.role]?.winCondition === 'survive'
  ).map(p => p.name);
}

// ── Claude Narration ───────────────────────────────────────────────────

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

// ── TTS ────────────────────────────────────────────────────────────────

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

// ═══════════════════════════════════════════════════════════════════════
// SOCKET HANDLERS
// ═══════════════════════════════════════════════════════════════════════

app.prepare().then(() => {
  const server = express();
  const httpServer = http.createServer(server);
  const io = new Server(httpServer, { cors: { origin: '*' } });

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
        const existing = [...room.players.values()].find(p => p.name === playerName);
        if (!existing) return socket.emit('error', { message: 'Game already in progress' });
        existing.id = socket.id;
        existing.connected = true;
        currentRoom = code.toUpperCase();
        currentPlayerName = playerName;
        socket.join(room.code);

        const roleDef = ROLES[existing.role];
        socket.emit('rejoin-state', {
          phase: room.phase,
          yourRole: existing.role,
          yourAlignment: roleDef?.alignment,
          yourAbility: getAbilityText(existing.role),
          alivePlayers: getAlivePlayerNames(room),
          roles: room.rolePool,
          alive: existing.alive,
          executionerTarget: room.executionerTargets.get(playerName) || null,
          abilityUsesLeft: room.abilityUses.get(playerName) ?? null,
        });
        io.to(room.code).emit('lobby-update', lobbyPayload(room));
        return;
      }
      if (room.players.size >= 20) return socket.emit('error', { message: 'Room is full' });
      if ([...room.players.values()].some(p => p.name === playerName)) {
        return socket.emit('error', { message: 'Name already taken' });
      }

      room.players.set(socket.id, {
        id: socket.id, name: playerName, role: '', alive: true, connected: true,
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

      const roleDef = ROLES[player.role];
      socket.emit('rejoin-state', {
        phase: room.phase,
        yourRole: player.role,
        yourAlignment: roleDef?.alignment,
        yourAbility: getAbilityText(player.role),
        alivePlayers: getAlivePlayerNames(room),
        roles: room.rolePool,
        alive: player.alive,
        executionerTarget: room.executionerTargets.get(playerName) || null,
        abilityUsesLeft: room.abilityUses.get(playerName) ?? null,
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

      for (const [sid, player] of room.players) {
        const roleDef = ROLES[player.role];
        io.to(sid).emit('game-start', {
          roles: room.rolePool,
          yourRole: player.role,
          yourAlignment: roleDef?.alignment || 'Town',
          yourAbility: getAbilityText(player.role),
          alivePlayers: getAlivePlayerNames(room),
          executionerTarget: room.executionerTargets.get(player.name) || null,
          abilityUsesLeft: room.abilityUses.get(player.name) ?? null,
        });
        // Tell mafia members who their partners are
        if (roleDef?.alignment === 'Mafia') {
          const partners = getMafiaMembers(room)
            .filter(p => p.name !== player.name)
            .map(p => p.name);
          io.to(sid).emit('mafia-partners', { partners });
        }
      }

      room.gameLog.push('Game started. Roles assigned.');

      const narration = await generateNarration(room,
        `The game begins with ${room.players.size} players. Roles in play: ${rolePoolSummary(room.rolePool)}. Set the scene and build suspense.`
      );
      await narrateWithTTS(io, room, narration);

      setTimeout(() => {
        if (room.phase === 'role_reveal') startNight(io, room);
      }, 15000);
    });

    // ── Ready Up ──
    socket.on('ready-up', () => {
      const room = rooms.get(currentRoom);
      if (!room || !currentPlayerName) return;
      room.readyPlayers.add(currentPlayerName);
      const total = getReadyTotal(room);
      io.to(room.code).emit('ready-count', { ready: room.readyPlayers.size, total });

      if (room.readyPlayers.size >= total) {
        if (room.phase === 'role_reveal') startNight(io, room);
        else if (room.phase === 'day_discuss') startDayVote(io, room);
      }
    });

    socket.on('unready', () => {
      const room = rooms.get(currentRoom);
      if (!room || !currentPlayerName) return;
      room.readyPlayers.delete(currentPlayerName);
      const total = getReadyTotal(room);
      io.to(room.code).emit('ready-count', { ready: room.readyPlayers.size, total });
    });

    // ── Night Actions ──
    socket.on('submit-night-action', ({ action, target, redirectTarget }) => {
      const room = rooms.get(currentRoom);
      if (!room || room.phase !== 'night' || !currentPlayerName) return;
      const player = getPlayerByName(room, currentPlayerName);
      if (!player || !player.alive) return;

      const roleDef = ROLES[player.role];
      if (!roleDef?.nightAction) return;

      // Check ability uses
      if (room.abilityUses.has(currentPlayerName)) {
        const remaining = room.abilityUses.get(currentPlayerName);
        if (remaining <= 0) return; // No uses left
        room.abilityUses.set(currentPlayerName, remaining - 1);
        // Notify player of remaining uses
        socket.emit('ability-uses-update', { remaining: remaining - 1 });
      }

      if (roleDef.nightAction.mafiaShared) {
        // Mafia shared kill vote
        room.mafiaVotes.set(currentPlayerName, target);
        const mafiaPlayers = getMafiaMembers(room);
        const voteStatus = Object.fromEntries(room.mafiaVotes);
        mafiaPlayers.forEach(mp => io.to(mp.id).emit('mafia-vote-update', voteStatus));
      } else {
        room.nightActions.set(currentPlayerName, { action, target, redirectTarget });
      }

      room.readyPlayers.add(currentPlayerName);
      const playersWithActions = getAlivePlayers(room).filter(
        p => ROLES[p.role]?.nightAction !== null
      );
      io.to(room.code).emit('ready-count', {
        ready: room.readyPlayers.size,
        total: playersWithActions.length,
      });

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
      getMafiaMembers(room).forEach(mp => io.to(mp.id).emit('mafia-chat-msg', msg));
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

      const connectedCount = [...room.players.values()].filter(p => p.connected).length;
      if (connectedCount === 0 && room.phase === 'lobby') {
        rooms.delete(currentRoom);
      }
    });
  });

  // ── Helpers for phase logic ─────────────────────────────────────────

  function getReadyTotal(room) {
    if (room.phase === 'night') {
      // During night, only count players with night actions
      return getAlivePlayers(room).filter(p => ROLES[p.role]?.nightAction !== null).length;
    }
    return getAlivePlayers(room).length;
  }

  // ── Phase Transitions ──────────────────────────────────────────────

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

    // Broadcast correct ready count (only players with night actions)
    const actionPlayerCount = getAlivePlayers(room).filter(p => ROLES[p.role]?.nightAction !== null).length;
    io.to(room.code).emit('ready-count', { ready: 0, total: actionPlayerCount });

    // Send remaining ability uses to each player
    for (const [sid, player] of room.players) {
      if (room.abilityUses.has(player.name)) {
        io.to(sid).emit('ability-uses-update', {
          remaining: room.abilityUses.get(player.name),
        });
      }
    }

    room.gameLog.push('Night falls.');
  }

  async function resolveAndAdvanceNight(io, room) {
    const results = resolveNight(room);

    const deathDescriptions = results.deaths.length > 0
      ? results.deaths.map(d => {
        const p = getPlayerByName(room, d) || [...room.players.values()].find(pl => pl.name === d);
        const cleaned = results.cleanedRoles.has(d);
        return cleaned
          ? `${d} was killed (role hidden)`
          : `${d} was killed (they were a ${p?.role || 'unknown'})`;
      }).join('. ')
      : 'No one died during the night';

    const eventDesc = [
      'The night is over.',
      deathDescriptions + '.',
      results.protectedPlayers.length > 0 ? 'Someone was saved.' : '',
      results.events.filter(e =>
        !e.includes('investigated') && !e.includes('tracked') && !e.includes('watched')
      ).join(' '),
    ].filter(Boolean).join(' ');

    room.gameLog.push(eventDesc);

    const narration = await generateNarration(room, eventDesc);

    // Send night results to all
    io.to(room.code).emit('night-narration', {
      text: narration,
      audio: room.ttsEnabled ? await synthesizeTTS(narration, room.narratorVoice) : null,
      deaths: results.deaths,
      cleanedRoles: [...results.cleanedRoles],
    });

    // Send private results to investigators
    for (const inv of results.investigations) {
      const player = [...room.players.values()].find(p => p.name === inv.investigator && p.alive);
      if (player) {
        io.to(player.id).emit('investigation-result', {
          player: inv.player,
          result: inv.result,
          type: inv.type,
        });
      }
    }

    // Send private results to trackers
    for (const track of results.tracks) {
      const player = [...room.players.values()].find(p => p.name === track.tracker && p.alive);
      if (player) {
        io.to(player.id).emit('track-result', {
          target: track.target,
          visited: track.visited,
        });
      }
    }

    // Send private results to lookouts
    for (const look of results.lookouts) {
      const player = [...room.players.values()].find(p => p.name === look.lookout && p.alive);
      if (player) {
        io.to(player.id).emit('lookout-result', {
          target: look.target,
          visitors: look.visitors,
        });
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
    // Broadcast clean vote status so clients reset
    broadcastVoteStatus(io, room);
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
      if (result.executionerWin) eventDesc += ` ${result.executionerWin} (Executioner) has achieved their goal!`;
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

    // Check Executioner win
    if (result.executionerWin) {
      endGame(io, room, `Executioner (${result.executionerWin})`);
      return;
    }

    // Check win condition
    const winner = checkWinCondition(room);
    if (winner) {
      endGame(io, room, winner);
      return;
    }

    room.votes.clear();
    room.lockedVotes.clear();
    room.readyPlayers.clear();

    setTimeout(() => startNight(io, room), 3000);
  }

  async function endGame(io, room, winner) {
    room.phase = 'game_over';
    const survivors = getSurvivors(room);
    const allRoles = [...room.players.values()].map(p => ({
      name: p.name,
      role: p.role,
      alive: p.alive,
    }));

    const eventDesc = [
      `Game over! ${winner} wins!`,
      survivors.length > 0 ? `Survivors who also win: ${survivors.join(', ')}.` : '',
      `Final roles: ${allRoles.map(p => `${p.name} was ${p.role} (${p.alive ? 'alive' : 'dead'})`).join(', ')}.`,
    ].filter(Boolean).join(' ');

    room.gameLog.push(eventDesc);
    const narration = await generateNarration(room, eventDesc);

    io.to(room.code).emit('game-over', { winner, roles: allRoles, survivors });
    await narrateWithTTS(io, room, narration);
  }

  // ── Next.js handler ──

  server.all('*', (req, res) => handle(req, res));

  httpServer.listen(PORT, () => {
    console.log(`> MafiaBot running on http://localhost:${PORT}`);
  });
});
