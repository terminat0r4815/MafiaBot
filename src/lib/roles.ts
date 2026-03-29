import { RoleDef } from './types';

// ═══════════════════════════════════════════════════════════════════════
// ROLE REGISTRY
// ═══════════════════════════════════════════════════════════════════════
// To add a new role:
//   1. Create a RoleDef object below (copy an existing one as template)
//   2. Add it to the ROLES record at the bottom
//   3. If it uses a new ActionType, add the type to types.ts and
//      handle it in server.js resolveNight()
//   4. That's it — the UI and engine read from this data automatically
// ═══════════════════════════════════════════════════════════════════════

// ── Town Roles ──────────────────────────────────────────────────────────

const Townsperson: RoleDef = {
  name: 'Townsperson',
  alignment: 'Town',
  description: 'A regular member of the town. Use your wits and your vote to root out the Mafia.',
  ability: 'None — vote during the day to find the Mafia.',
  nightAction: null,
  winCondition: 'team',
  category: 'base',
  tags: ['basic'],
};

const Doctor: RoleDef = {
  name: 'Doctor',
  alignment: 'Town',
  description: 'The town physician. Each night, choose someone to save — but you can\'t protect yourself two nights in a row.',
  ability: 'Protect one player per night from being killed.',
  nightAction: {
    type: 'protect',
    priority: 40,
    verb: 'Protect',
    prompt: 'Choose a player to protect tonight.',
    blockable: true,
    redirectable: true,
    selfTargetable: true,
    selfTargetCooldown: 1,
  },
  winCondition: 'team',
  category: 'base',
  tags: ['protective'],
};

const Detective: RoleDef = {
  name: 'Detective',
  alignment: 'Town',
  description: 'A keen investigator. Each night, investigate one player to learn if they are Town, Mafia, or Independent.',
  ability: 'Investigate one player per night to learn their alignment.',
  nightAction: {
    type: 'investigate',
    priority: 30,
    verb: 'Investigate',
    prompt: 'Choose a player to investigate tonight.',
    blockable: true,
    redirectable: true,
    investigationType: 'alignment',
  },
  winCondition: 'team',
  category: 'base',
  tags: ['investigative'],
};

const Vigilante: RoleDef = {
  name: 'Vigilante',
  alignment: 'Town',
  description: 'A lone wolf on the side of justice. You can kill at night, but be careful — you might hit a fellow townsperson.',
  ability: 'Kill one player per night.',
  nightAction: {
    type: 'kill',
    priority: 50,
    verb: 'Shoot',
    prompt: 'Choose a player to shoot tonight.',
    blockable: true,
    redirectable: true,
  },
  winCondition: 'team',
  category: 'extended',
  tags: ['killing'],
};

const Escort: RoleDef = {
  name: 'Escort',
  alignment: 'Town',
  description: 'A charming distraction. Each night, choose a player to visit — they\'ll be too busy to use their ability.',
  ability: 'Role-block one player per night, preventing their action.',
  nightAction: {
    type: 'roleblock',
    priority: 10,
    verb: 'Role-block',
    prompt: 'Choose a player to role-block tonight.',
    blockable: false,
    redirectable: true,
  },
  winCondition: 'team',
  category: 'extended',
  tags: ['support'],
};

const Bodyguard: RoleDef = {
  name: 'Bodyguard',
  alignment: 'Town',
  description: 'A loyal protector. Guard someone each night — if they\'re attacked, you\'ll die in their place and take the attacker with you.',
  ability: 'Guard one player per night. If attacked, you and the attacker both die.',
  nightAction: {
    type: 'guard',
    priority: 40,
    verb: 'Guard',
    prompt: 'Choose a player to guard tonight.',
    blockable: true,
    redirectable: true,
    selfTargetable: false,
  },
  winCondition: 'team',
  category: 'extended',
  tags: ['protective', 'killing'],
};

const Tracker: RoleDef = {
  name: 'Tracker',
  alignment: 'Town',
  description: 'A skilled shadow. Follow someone each night to learn who they visited.',
  ability: 'Track one player per night to learn who they targeted.',
  nightAction: {
    type: 'track',
    priority: 30,
    verb: 'Track',
    prompt: 'Choose a player to follow tonight.',
    blockable: true,
    redirectable: true,
  },
  winCondition: 'team',
  category: 'extended',
  tags: ['investigative'],
};

const Lookout: RoleDef = {
  name: 'Lookout',
  alignment: 'Town',
  description: 'A watchful sentinel. Stake out a player\'s home to see who visits them at night.',
  ability: 'Watch one player per night to see who visited them.',
  nightAction: {
    type: 'lookout',
    priority: 30,
    verb: 'Watch',
    prompt: 'Choose a player to watch tonight.',
    blockable: true,
    redirectable: true,
  },
  winCondition: 'team',
  category: 'extended',
  tags: ['investigative'],
};

const Veteran: RoleDef = {
  name: 'Veteran',
  alignment: 'Town',
  description: 'A battle-hardened survivor. Go on alert to kill anyone who visits you — but you only have 3 alerts.',
  ability: 'Go on alert (3 times). Kill anyone who visits you that night.',
  nightAction: {
    type: 'alert',
    priority: 50,
    verb: 'Go on Alert',
    prompt: 'Go on alert? Anyone who visits you tonight will die.',
    blockable: false,
    redirectable: false,
    targetRequired: false,
    usesPerGame: 3,
  },
  immunities: ['roleblock'],
  winCondition: 'team',
  category: 'extended',
  tags: ['killing'],
  unique: true,
};

// ── Mafia Roles ─────────────────────────────────────────────────────────

const Mafia: RoleDef = {
  name: 'Mafia',
  alignment: 'Mafia',
  description: 'A member of the Mafia. Collaborate with your partners to eliminate the town under cover of darkness.',
  ability: 'Vote with your partners to kill one player each night.',
  nightAction: {
    type: 'kill',
    priority: 50,
    verb: 'Kill',
    prompt: 'Choose a player to eliminate tonight.',
    blockable: true,
    redirectable: true,
    mafiaShared: true,
  },
  winCondition: 'team',
  category: 'base',
  tags: ['killing'],
};

const Godfather: RoleDef = {
  name: 'Godfather',
  alignment: 'Mafia',
  description: 'The leader of the Mafia. You appear innocent to investigations, making you the perfect deceiver.',
  ability: 'Vote to kill at night. Appears as "Town" to the Detective.',
  nightAction: {
    type: 'kill',
    priority: 50,
    verb: 'Kill',
    prompt: 'Choose a player to eliminate tonight.',
    blockable: true,
    redirectable: true,
    mafiaShared: true,
  },
  appearsAs: 'Town',
  winCondition: 'team',
  category: 'extended',
  tags: ['killing'],
  unique: true,
};

const Consort: RoleDef = {
  name: 'Consort',
  alignment: 'Mafia',
  description: 'The Mafia\'s distraction specialist. Role-block a player each night to prevent their ability.',
  ability: 'Role-block one player per night, preventing their night action.',
  nightAction: {
    type: 'roleblock',
    priority: 10,
    verb: 'Distract',
    prompt: 'Choose a player to distract tonight.',
    blockable: false,
    redirectable: true,
  },
  winCondition: 'team',
  category: 'extended',
  tags: ['support'],
};

const Consigliere: RoleDef = {
  name: 'Consigliere',
  alignment: 'Mafia',
  description: 'The Mafia\'s informant. Investigate a player to learn their exact role — more precise than the Detective.',
  ability: 'Investigate one player per night to learn their exact role.',
  nightAction: {
    type: 'investigate',
    priority: 30,
    verb: 'Investigate',
    prompt: 'Choose a player to investigate tonight.',
    blockable: true,
    redirectable: true,
    investigationType: 'exactRole',
  },
  winCondition: 'team',
  category: 'extended',
  tags: ['investigative'],
};

const Janitor: RoleDef = {
  name: 'Janitor',
  alignment: 'Mafia',
  description: 'The Mafia\'s cleaner. Target someone — if they die tonight, their role is hidden from the town.',
  ability: 'Clean a dead player\'s role, hiding it from the town (3 uses).',
  nightAction: {
    type: 'clean',
    priority: 60,
    verb: 'Clean',
    prompt: 'Choose a player to clean if they die tonight.',
    blockable: true,
    redirectable: false,
    usesPerGame: 3,
  },
  winCondition: 'team',
  category: 'extended',
  tags: ['support'],
};

const Framer: RoleDef = {
  name: 'Framer',
  alignment: 'Mafia',
  description: 'The Mafia\'s deceiver. Frame a player each night so they appear guilty to investigators.',
  ability: 'Frame one player per night, making them appear as Mafia to the Detective.',
  nightAction: {
    type: 'frame',
    priority: 25,
    verb: 'Frame',
    prompt: 'Choose a player to frame tonight.',
    blockable: true,
    redirectable: true,
  },
  winCondition: 'team',
  category: 'extended',
  tags: ['deception'],
};

// ── Independent Roles ───────────────────────────────────────────────────

const Jester: RoleDef = {
  name: 'Jester',
  alignment: 'Independent',
  description: 'The fool who craves the spotlight. Your only goal is to get yourself lynched. Act suspicious!',
  ability: 'Wins if lynched during the day.',
  nightAction: null,
  winCondition: 'lynched',
  category: 'extended',
  tags: ['chaos'],
};

const SerialKiller: RoleDef = {
  name: 'Serial Killer',
  alignment: 'Independent',
  description: 'A lone predator. You kill independently each night and win by being the last one standing.',
  ability: 'Kill one player per night. Appears as "Mafia" to the Detective.',
  nightAction: {
    type: 'kill',
    priority: 50,
    verb: 'Kill',
    prompt: 'Choose a player to kill tonight.',
    blockable: false,
    redirectable: true,
  },
  appearsAs: 'Mafia',
  immunities: ['roleblock'],
  winCondition: 'lastStanding',
  category: 'extended',
  tags: ['killing'],
  unique: true,
};

const Witch: RoleDef = {
  name: 'Witch',
  alignment: 'Independent',
  description: 'A cunning manipulator. You have one chance to redirect someone\'s night action to a target of your choosing.',
  ability: 'Once per game, redirect a player\'s action to a different target.',
  nightAction: {
    type: 'redirect',
    priority: 20,
    verb: 'Redirect',
    prompt: 'Choose a player to redirect, then choose their new target.',
    blockable: true,
    redirectable: false,
    needsSecondTarget: true,
    usesPerGame: 1,
  },
  winCondition: 'survive',
  category: 'extended',
  tags: ['chaos'],
};

const Arsonist: RoleDef = {
  name: 'Arsonist',
  alignment: 'Independent',
  description: 'A patient pyromaniac. Douse players each night, then ignite to kill them all at once.',
  ability: 'Douse a player each night, or select yourself to ignite all doused players.',
  nightAction: {
    type: 'douse',
    priority: 50,
    verb: 'Douse / Ignite',
    prompt: 'Choose a player to douse, or select yourself to ignite all doused players.',
    blockable: true,
    redirectable: true,
    selfTargetable: true,
  },
  immunities: ['roleblock'],
  winCondition: 'lastStanding',
  category: 'extended',
  tags: ['killing'],
  unique: true,
};

const Survivor: RoleDef = {
  name: 'Survivor',
  alignment: 'Independent',
  description: 'A cautious soul who just wants to live. Vest up at night to protect yourself (4 uses).',
  ability: 'Protect yourself from death tonight (4 uses). Win by surviving.',
  nightAction: {
    type: 'vest',
    priority: 40,
    verb: 'Put on Vest',
    prompt: 'Use a vest to protect yourself tonight?',
    blockable: false,
    redirectable: false,
    targetRequired: false,
    usesPerGame: 4,
  },
  winCondition: 'survive',
  category: 'extended',
  tags: ['basic'],
};

const Executioner: RoleDef = {
  name: 'Executioner',
  alignment: 'Independent',
  description: 'A vengeful schemer with an assigned target. Get them lynched by any means necessary.',
  ability: 'Win when your assigned target is lynched. If target dies at night, you become a Jester.',
  nightAction: null,
  winCondition: 'targetLynched',
  category: 'extended',
  tags: ['chaos'],
  unique: true,
};

// ═══════════════════════════════════════════════════════════════════════
// REGISTRY — add new roles here
// ═══════════════════════════════════════════════════════════════════════

export const ROLES: Record<string, RoleDef> = {
  // Town
  Townsperson,
  Doctor,
  Detective,
  Vigilante,
  Escort,
  Bodyguard,
  Tracker,
  Lookout,
  Veteran,
  // Mafia
  Mafia,
  Godfather,
  Consort,
  Consigliere,
  Janitor,
  Framer,
  // Independent
  Jester,
  'Serial Killer': SerialKiller,
  Witch,
  Arsonist,
  Survivor,
  Executioner,
};

// ── Organized exports for components ────────────────────────────────────

export const TOWN_ROLES = Object.values(ROLES)
  .filter(r => r.alignment === 'Town')
  .map(r => r.name);

export const MAFIA_ROLES = Object.values(ROLES)
  .filter(r => r.alignment === 'Mafia')
  .map(r => r.name);

export const INDEPENDENT_ROLES = Object.values(ROLES)
  .filter(r => r.alignment === 'Independent')
  .map(r => r.name);

// Ordered: Town → Mafia → Independent
export const ALL_ROLES = [...TOWN_ROLES, ...MAFIA_ROLES, ...INDEPENDENT_ROLES];

export const BASE_ROLES = Object.values(ROLES)
  .filter(r => r.category === 'base')
  .map(r => r.name);

export const EXTENDED_ROLES = Object.values(ROLES)
  .filter(r => r.category === 'extended')
  .map(r => r.name);
