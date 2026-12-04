// The six power-ups, shared by the 3D arena (capsule icons are drawn from the same path) and the UI
// (HUD chips, home legend). Icons are 24x24 stroked SVG paths. `seconds` 0 means instant.
export const POWERS = [
  { id: 'multi', color: '#93f1f7', seconds: 0, d: 'M3.4 15a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0M9.4 8a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0M15.4 15a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0-5.2 0' },
  { id: 'wide', color: '#9ae187', seconds: 12, d: 'M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4' },
  { id: 'slow', color: '#7fb2ff', seconds: 10, d: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l3 2' },
  { id: 'fire', color: '#ff8a3d', seconds: 7, d: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-5 1-8Z' },
  { id: 'guide', color: '#ffd166', seconds: 10, d: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2v4M12 18v4M2 12h4M18 12h4' },
  { id: 'life', color: '#ff5d73', seconds: 0, d: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z' },
] as const;
export type PowerId = typeof POWERS[number]['id'];
/** How often each one drops, relative to the others. */

export const GAME_MODES = ['story', 'endless', 'rush', 'zen'] as const;
export type GameMode = typeof GAME_MODES[number];
