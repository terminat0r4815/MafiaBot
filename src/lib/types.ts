// ── Alignment & Factions ────────────────────────────────────────────────
export type Alignment = 'Town' | 'Mafia' | 'Independent';

// ── Night Action Types ──────────────────────────────────────────────────
// To add a new mechanic, add its action type here and handle it in
// server.js resolveNight(). Everything else is data-driven.
export type ActionType =
  | 'kill'        // Attempt to kill target
  | 'protect'     // Prevent target from dying tonight
  | 'investigate' // Learn info about target (alignment or exact role)
  | 'roleblock'   // Prevent target's night action
  | 'redirect'    // Change target's action to a different player
  | 'guard'       // Protect target; if attacked, guardian dies instead
  | 'track'       // Learn who target visited
  | 'lookout'     // Learn who visited target
  | 'frame'       // Make target appear guilty to investigators
  | 'clean'       // Hide the role of a player who dies tonight
  | 'douse'       // Mark target for arsonist ignite (self-target = ignite)
  | 'alert'       // Go on alert; kill anyone who visits you
  | 'vest'        // Protect yourself from death tonight
  ;

// ── Win Conditions ──────────────────────────────────────────────────────
export type WinCondition =
  | 'team'            // Win with your alignment's team
  | 'lastStanding'    // Win by being the last alive
  | 'lynched'         // Win by getting yourself lynched
  | 'targetLynched'   // Win when your assigned target is lynched
  | 'survive'         // Win by surviving to end of game (alongside any winner)
  ;

// ── Investigation Result Types ──────────────────────────────────────────
export type InvestResultType = 'alignment' | 'exactRole';

// ── Night Action Definition ─────────────────────────────────────────────
// Every role's ability is described entirely by this config.
// The server engine reads these fields to resolve the night — no
// role-name checks needed.
export interface NightActionDef {
  type: ActionType;
  priority: number;            // Resolution order (lower = earlier)
  verb: string;                // UI button text: "Kill", "Protect", etc.
  prompt: string;              // Instruction shown to the player
  blockable: boolean;          // Can Escort/Consort prevent this?
  redirectable: boolean;       // Can Witch redirect this?
  selfTargetable?: boolean;    // Can target yourself? (default: false)
  selfTargetCooldown?: number; // Can't self-target N nights in a row
  needsSecondTarget?: boolean; // e.g., Witch needs redirect destination
  usesPerGame?: number;        // undefined = unlimited
  mafiaShared?: boolean;       // Uses mafia vote system instead of individual target
  targetRequired?: boolean;    // false = no target selection (alert, vest). default: true
  investigationType?: InvestResultType; // For investigate actions only
}

// ── Role Definition ─────────────────────────────────────────────────────
// Adding a new role = adding one of these objects. No engine changes
// needed unless you introduce a new ActionType.
export interface RoleDef {
  name: string;
  alignment: Alignment;
  description: string;
  ability: string;
  nightAction: NightActionDef | null;
  appearsAs?: Alignment;       // What investigators see instead of real alignment
  winCondition: WinCondition;
  unique?: boolean;            // Max 1 per game
  immunities?: ActionType[];   // Immune to these action types
  tags?: string[];             // Filtering: 'killing', 'protective', 'investigative', etc.
  category?: 'base' | 'extended';
}

// ── Existing types (unchanged) ──────────────────────────────────────────

export interface NarratorConfig {
  drama: number;
  humor: number;
  verbosity: number;
  violence: number;
  customNote: string;
}

export interface RolePoolEntry {
  role: string;
  count: number;
}

export interface MafiaPlayer {
  id: string;
  name: string;
  role: string;
  alive: boolean;
  connected: boolean;
}

export type GamePhase =
  | 'lobby'
  | 'role_reveal'
  | 'night'
  | 'day_discuss'
  | 'day_vote'
  | 'game_over';

export interface LobbyUpdate {
  players: { name: string; connected: boolean }[];
  rolePool: RolePoolEntry[];
  narratorConfig: NarratorConfig;
  ttsEnabled: boolean;
  narratorVoice: string;
}

export interface GameStartPayload {
  roles: RolePoolEntry[];
  yourRole: string;
  yourAlignment: string;
  yourAbility: string;
  alivePlayers: string[];
}

export interface PhaseChangePayload {
  phase: GamePhase;
  alivePlayers: string[];
}

export interface NarrationPayload {
  text: string;
  audio: string | null;
}

export interface NightNarrationPayload extends NarrationPayload {
  deaths: string[];
  investigations?: { player: string; result: string }[];
}

export interface DayNarrationPayload extends NarrationPayload {
  lynched: string | null;
  lynchedRole?: string;
}

export interface VoteStatusPayload {
  votes: Record<string, string>;
  locked: number;
  total: number;
}

export interface ReadyCountPayload {
  ready: number;
  total: number;
}

export interface GameOverPayload {
  winner: string;
  roles: { name: string; role: string; alive: boolean }[];
}

export interface MafiaChatMessage {
  from: string;
  message: string;
  timestamp: number;
}
