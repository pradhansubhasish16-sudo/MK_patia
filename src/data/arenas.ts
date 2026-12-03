export type ArenaId =
  | 'patia_arena'
  | 'aunty_dokan'
  | 'chandaka_jungle'
  | 'jhumka_dam'
  | 'boys_room'
  | 'patia_bar';

export type ArenaSelectChoice = ArenaId | 'random';

export interface ArenaConfig {
  id: ArenaId;
  name: string;
  subtitle: string;
  badge: string;
}

export const ARENAS: ArenaConfig[] = [
  {
    id: 'patia_arena',
    name: 'Patia Arena',
    subtitle: 'Stone Temple Courtyard · KIIT Square',
    badge: 'TEMPLE ARENA',
  },
  {
    id: 'aunty_dokan',
    name: 'Aunty Dokan',
    subtitle: 'Evening Chai-Sutta Street Stall',
    badge: 'CHAI TAPRI',
  },
  {
    id: 'boys_room',
    name: 'The Room',
    subtitle: 'Boys Hostel · RGB Desk & Ceiling Fan',
    badge: 'HOSTEL ROOM',
  },
  {
    id: 'chandaka_jungle',
    name: 'Chandaka Jungle',
    subtitle: 'Misty Twilight Forest Trail',
    badge: 'ELEPHANT ZONE',
  },
  {
    id: 'patia_bar',
    name: 'Patia Bar & Lounge',
    subtitle: 'Neon Nightclub & Backlit Bar',
    badge: 'NIGHT LOUNGE',
  },
  {
    id: 'jhumka_dam',
    name: 'Jhumka Dam',
    subtitle: 'Concrete Dam & Sunset Lake',
    badge: 'SUNSET DAM',
  },
];

export const TOWER_STAGE_ARENAS: ArenaId[] = [
  'aunty_dokan',
  'boys_room',
  'chandaka_jungle',
  'patia_arena',
];

export function getArenaConfig(id: ArenaId): ArenaConfig {
  return ARENAS.find((a) => a.id === id) ?? ARENAS[0];
}

export function getTowerArenaId(stageIndex: number): ArenaId {
  return TOWER_STAGE_ARENAS[stageIndex] ?? 'patia_arena';
}

export function resolveArenaChoice(choice: ArenaSelectChoice): ArenaId {
  if (choice === 'random') {
    return ARENAS[Math.floor(Math.random() * ARENAS.length)].id;
  }
  return choice;
}
