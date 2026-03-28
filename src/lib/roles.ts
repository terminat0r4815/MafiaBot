import { RoleDefinition } from './types';

export const ROLES: Record<string, RoleDefinition> = {
  Townsperson: {
    name: 'Townsperson',
    alignment: 'Town',
    ability: 'None',
    description: 'A regular member of the town. Use your wits and your vote to root out the Mafia.',
    hasNightAction: false,
  },
  Mafia: {
    name: 'Mafia',
    alignment: 'Mafia',
    ability: 'Vote to kill one player each night.',
    description: 'A member of the Mafia. Collaborate with your partners to eliminate the town under cover of darkness.',
    hasNightAction: true,
    actionVerb: 'Kill',
    actionDescription: 'Choose a player to eliminate tonight.',
  },
  Doctor: {
    name: 'Doctor',
    alignment: 'Town',
    ability: 'Protect one player per night from being killed.',
    description: 'The town physician. Each night, choose someone to save — but you can\'t protect yourself two nights in a row.',
    hasNightAction: true,
    actionVerb: 'Protect',
    actionDescription: 'Choose a player to protect tonight.',
  },
  Detective: {
    name: 'Detective',
    alignment: 'Town',
    ability: 'Investigate one player per night to learn their alignment.',
    description: 'A keen investigator. Each night, investigate one player to learn if they are Town, Mafia, or Independent.',
    hasNightAction: true,
    actionVerb: 'Investigate',
    actionDescription: 'Choose a player to investigate tonight.',
  },
  Godfather: {
    name: 'Godfather',
    alignment: 'Mafia',
    ability: 'Vote to kill at night. Appears as "Town" to the Detective.',
    description: 'The leader of the Mafia. You appear innocent to investigations, making you the perfect deceiver.',
    hasNightAction: true,
    actionVerb: 'Kill',
    actionDescription: 'Choose a player to eliminate tonight.',
  },
  Vigilante: {
    name: 'Vigilante',
    alignment: 'Town',
    ability: 'Kill one player per night.',
    description: 'A lone wolf on the side of justice. You can kill at night, but be careful — you might hit a fellow townsperson.',
    hasNightAction: true,
    actionVerb: 'Shoot',
    actionDescription: 'Choose a player to shoot tonight.',
  },
  Jester: {
    name: 'Jester',
    alignment: 'Independent',
    ability: 'Wins if lynched during the day.',
    description: 'The fool who craves the spotlight. Your only goal is to get yourself lynched. Act suspicious!',
    hasNightAction: false,
  },
  Escort: {
    name: 'Escort',
    alignment: 'Town',
    ability: 'Role-block one player per night, preventing their action.',
    description: 'A charming distraction. Each night, choose a player to visit — they\'ll be too busy to use their ability.',
    hasNightAction: true,
    actionVerb: 'Role-block',
    actionDescription: 'Choose a player to role-block tonight.',
  },
  'Serial Killer': {
    name: 'Serial Killer',
    alignment: 'Independent',
    ability: 'Kill one player per night. Appears as "Mafia" to Detective.',
    description: 'A lone predator. You kill independently each night and win by being the last one standing.',
    hasNightAction: true,
    actionVerb: 'Kill',
    actionDescription: 'Choose a player to kill tonight.',
  },
  Witch: {
    name: 'Witch',
    alignment: 'Independent',
    ability: 'Once per game, redirect a player\'s action to a different target.',
    description: 'A cunning manipulator. You have one chance to redirect someone\'s night action to a target of your choosing.',
    hasNightAction: true,
    actionVerb: 'Redirect',
    actionDescription: 'Choose a player to redirect, then choose their new target.',
  },
};

export const BASE_ROLES = ['Townsperson', 'Mafia', 'Doctor', 'Detective'];
export const EXTENDED_ROLES = ['Godfather', 'Vigilante', 'Jester', 'Escort', 'Serial Killer', 'Witch'];
export const ALL_ROLES = [...BASE_ROLES, ...EXTENDED_ROLES];
