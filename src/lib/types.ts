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

export interface RoleDefinition {
  name: string;
  alignment: 'Town' | 'Mafia' | 'Independent';
  ability: string;
  description: string;
  hasNightAction: boolean;
  actionVerb?: string;
  actionDescription?: string;
}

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
