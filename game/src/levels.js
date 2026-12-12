// The five groves of the labyrinth. Each is harder for a stated reason:
// a bigger maze, more loops to get turned around in, more gloom-wisps
// hunting the lantern, and oil that burns a little faster.
export const LEVELS = [
  {
    name: 'I · The Outer Hedge', cols: 13, rows: 10, braid: 0.06, wisps: 0,
    oil: 100, burn: 0.55, flasks: 3, shards: 6, chalks: 6, flares: 2,
    note: 'Find the brass key, then the glowing gate.',
  },
  {
    name: 'II · Wisp Hollow', cols: 16, rows: 12, braid: 0.10, wisps: 1,
    oil: 100, burn: 0.60, flasks: 4, shards: 8, chalks: 6, flares: 2,
    note: 'A gloom-wisp drifts here. Its touch drinks your oil.',
  },
  {
    name: 'III · The Turning Rows', cols: 19, rows: 14, braid: 0.16, wisps: 2,
    oil: 100, burn: 0.65, flasks: 5, shards: 10, chalks: 7, flares: 3,
    note: 'Loops everywhere. Chalk your turns (C) or walk in circles.',
  },
  {
    name: 'IV · Thornlight Deep', cols: 22, rows: 16, braid: 0.20, wisps: 3,
    oil: 100, burn: 0.70, flasks: 6, shards: 12, chalks: 8, flares: 3,
    note: 'Flares (F) burn the fog off your map and scatter wisps.',
  },
  {
    name: 'V · The Ember Heart', cols: 25, rows: 18, braid: 0.24, wisps: 4,
    oil: 110, burn: 0.75, flasks: 7, shards: 14, chalks: 9, flares: 4,
    note: 'The last gate. Carry the ember home.',
  },
];
