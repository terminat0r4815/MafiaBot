import { NarratorConfig, RolePoolEntry } from './types';

export const DEFAULT_NARRATOR_CONFIG: NarratorConfig = {
  drama: 50,
  humor: 30,
  verbosity: 50,
  violence: 30,
  customNote: '',
};

export const NARRATOR_VOICES = [
  { id: 'en-US-GuyNeural', name: 'Guy (US Male)' },
  { id: 'en-US-JennyNeural', name: 'Jenny (US Female)' },
  { id: 'en-GB-RyanNeural', name: 'Ryan (UK Male)' },
  { id: 'en-GB-SoniaNeural', name: 'Sonia (UK Female)' },
  { id: 'en-AU-WilliamNeural', name: 'William (AU Male)' },
  { id: 'en-US-AriaNeural', name: 'Aria (US Female)' },
];

export function getDefaultRolePool(playerCount: number): RolePoolEntry[] {
  if (playerCount <= 4) {
    return [
      { role: 'Mafia', count: 1 },
      { role: 'Townsperson', count: Math.max(playerCount - 1, 1) },
    ];
  }
  if (playerCount <= 6) {
    const specials = playerCount >= 6 ? 2 : 1;
    const pool: RolePoolEntry[] = [
      { role: 'Mafia', count: 1 },
      { role: 'Doctor', count: 1 },
    ];
    if (specials >= 2) pool.push({ role: 'Detective', count: 1 });
    const assigned = pool.reduce((s, r) => s + r.count, 0);
    if (playerCount - assigned > 0) {
      pool.push({ role: 'Townsperson', count: playerCount - assigned });
    }
    return pool;
  }
  if (playerCount <= 9) {
    const pool: RolePoolEntry[] = [
      { role: 'Mafia', count: 2 },
      { role: 'Doctor', count: 1 },
      { role: 'Detective', count: 1 },
    ];
    if (playerCount >= 8) pool.push({ role: 'Vigilante', count: 1 });
    const assigned = pool.reduce((s, r) => s + r.count, 0);
    if (playerCount - assigned > 0) {
      pool.push({ role: 'Townsperson', count: playerCount - assigned });
    }
    return pool;
  }
  if (playerCount <= 12) {
    const pool: RolePoolEntry[] = [
      { role: 'Mafia', count: 2 },
      { role: 'Godfather', count: 1 },
      { role: 'Doctor', count: 1 },
      { role: 'Detective', count: 1 },
      { role: 'Vigilante', count: 1 },
      { role: 'Jester', count: 1 },
    ];
    const assigned = pool.reduce((s, r) => s + r.count, 0);
    if (playerCount - assigned > 0) {
      pool.push({ role: 'Townsperson', count: playerCount - assigned });
    }
    return pool;
  }
  // 13+
  const pool: RolePoolEntry[] = [
    { role: 'Mafia', count: 3 },
    { role: 'Godfather', count: 1 },
    { role: 'Doctor', count: 1 },
    { role: 'Detective', count: 1 },
    { role: 'Vigilante', count: 1 },
    { role: 'Escort', count: 1 },
    { role: 'Jester', count: 1 },
    { role: 'Serial Killer', count: 1 },
    { role: 'Witch', count: 1 },
  ];
  const assigned = pool.reduce((s, r) => s + r.count, 0);
  if (playerCount - assigned > 0) {
    pool.push({ role: 'Townsperson', count: playerCount - assigned });
  }
  return pool;
}
