// config.js — every constant the race is tuned by: the two circuits, the
// eight racers, the items, and the feel of a kart. No logic lives here, so
// balancing the game is editing this one file.

export const LAPS = 3;
export const TRACK_WIDTH = 204;
export const WORLD = { w: 2600, h: 1700 };

// Two hand-drawn circuits. `points` are the control points of a closed
// spline (the racing surface is stroked around it); `shortcut` joins two
// fractions of the lap with a dirt cut the brave can take; `palette` paints
// the whole scene so the two tracks read as different places.
export const TRACKS = [
  {
    id: 'lantern-loop',
    name: 'Lantern Loop',
    place: 'Night Market · Festival Row',
    blurb: 'Lanterns, food stalls, one rude hairpin — and a dirt cut for the brave.',
    points: [
      [920, 1310], [1420, 1280], [1860, 1140], [2160, 880], [2080, 580],
      [1760, 400], [1410, 520], [1140, 330], [790, 290], [480, 470],
      [640, 770], [370, 960], [430, 1240],
    ],
    shortcut: { from: 0.52, to: 0.76 },
    pads: [0.1, 0.44, 0.7],
    boxes: [0.07, 0.19, 0.38, 0.58, 0.82],
    palette: {
      sky: ['#141b3d', '#232a55'], ground: '#1d4a38', groundAlt: '#256048',
      infield: '#2a6b4a', road: '#3c4157', roadEdge: '#f4ead2',
      kerbA: '#e2492f', kerbB: '#f7f2df', dirt: '#8a6844',
      tree: '#14532d', treeTop: '#2e7d4f', stall: '#b45309', roof: '#dc2626',
      glow: '#ffb454', banner: '#7c2d12', water: '#1e3a5f',
    },
  },
  {
    id: 'harbor-hairpin',
    name: 'Harbor Hairpin',
    place: 'Dawn Docks · Crane Yard',
    blurb: 'Salt air, stacked crates and a quay-side sweeper. Mind the ink.',
    points: [
      [880, 1240], [1380, 1120], [1720, 1300], [2140, 1080], [2200, 720],
      [1880, 470], [1500, 640], [1180, 420], [820, 560], [520, 360],
      [330, 660], [560, 920], [400, 1180],
    ],
    shortcut: { from: 0.5, to: 0.74 },
    pads: [0.07, 0.37, 0.67],
    boxes: [0.06, 0.17, 0.4, 0.6, 0.84],
    palette: {
      sky: ['#2b3a67', '#c96f4a'], ground: '#37505e', groundAlt: '#40606e',
      infield: '#4a6b5e', road: '#454a55', roadEdge: '#fde68a',
      kerbA: '#0ea5e9', kerbB: '#f8fafc', dirt: '#97795a',
      tree: '#1c4532', treeTop: '#35705a', stall: '#7c4a21', roof: '#0e7490',
      glow: '#fcd34d', banner: '#164e63', water: '#155e75',
    },
  },
];

// The grid: you are Pip, in the coral kart at the back. Rivals have a skill
// (top speed and nerve), a colour you can spot at a glance, and a home town
// for the results board.
export const RACERS = [
  { name: 'You · Pip', short: 'PIP', color: '#ff5a3c', trim: '#ffd166', helmet: '#fff7e0', skill: 1, player: true },
  { name: 'Momo', short: 'MOMO', color: '#22c55e', trim: '#ecfccb', helmet: '#14532d', skill: 0.985 },
  { name: 'Sable', short: 'SABLE', color: '#8b5cf6', trim: '#ede9fe', helmet: '#2e1065', skill: 0.975 },
  { name: 'Bram', short: 'BRAM', color: '#0ea5e9', trim: '#e0f2fe', helmet: '#082f49', skill: 0.965 },
  { name: 'Yuki', short: 'YUKI', color: '#f8fafc', trim: '#38bdf8', helmet: '#e2e8f0', skill: 0.955 },
  { name: 'Odo', short: 'ODO', color: '#f59e0b', trim: '#451a03', helmet: '#fef3c7', skill: 0.945 },
  { name: 'Fern', short: 'FERN', color: '#14b8a6', trim: '#042f2e', helmet: '#ccfbf1', skill: 0.935 },
  { name: 'Rook', short: 'ROOK', color: '#334155', trim: '#f43f5e', helmet: '#0f172a', skill: 0.925 },
];

// Items come out of the glowing crates. The roulette is weighted by race
// position: leaders mostly draw defence, the back of the pack draws rockets
// and lanterns, so a race is never settled until the line.
export const ITEMS = {
  lantern: { name: 'Lantern Boost', icon: '🏮', color: '#ffb454', blurb: 'A burst of festival fire. Hold on.' },
  triple: { name: 'Triple Lantern', icon: '🏮🏮🏮', color: '#ff8a3c', blurb: 'Three boosts, chained at your word.' },
  bubble: { name: 'Bubble Shield', icon: '🫧', color: '#7dd3fc', blurb: 'One hit pops the bubble, not you.' },
  ink: { name: 'Ink Blot', icon: '🖋️', color: '#312e81', blurb: 'Drop it behind you. Someone will find it.' },
  rocket: { name: 'Starfruit Rocket', icon: '🚀', color: '#f43f5e', blurb: 'Homes on the kart ahead. Spin city.' },
};

// Kart feel, in pixels and seconds. Drift is the heart of it: hold Shift
// through a corner, the kart slides wide with sparks, and releasing after
// the sparks turn gold pays out a boost — blue is quick, gold is quicker.
export const KART = {
  radius: 21,
  accel: 430,
  brake: 620,
  reverseMax: 150,
  topSpeed: 545,
  boostSpeed: 790,
  offroadSpeed: 235,
  dirtSpeed: 400,
  grip: 7.5,
  driftGrip: 2.1,
  steerRate: 2.55,
  driftSteerBonus: 1.35,
  drag: 0.55,
  spinTime: 1.25,
};

export const DIFFICULTIES = [
  { id: 'stroll', name: 'Sunday Stroll', ai: 0.9, blurb: 'Gentle rivals, learn the lines' },
  { id: 'festival', name: 'Festival Cup', ai: 1, blurb: 'The race as it was meant to be' },
  { id: 'midnight', name: 'Midnight Final', ai: 1.06, blurb: 'Rivals with something to prove' },
];
