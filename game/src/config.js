// Sepakbola Merdeka — tuning and team constants. One place for every number
// the rules and the renderer agree on, so a tweak here moves the whole game.
export const STEP = 1 / 60;
export const HALF_SECONDS = 60; // real seconds per half; the clock shows 90 match minutes
export const MATCH_SECONDS = HALF_SECONDS * 2;

export const PITCH = {
  width: 1050,
  height: 680,
  goalWidth: 180, // mouth, in pitch units
  goalDepth: 44,
  postRadius: 5,
};
// Where the pitch sits on the 1280x800 canvas (stands fill the rest).
export const VIEW = { width: 1280, height: 800, ox: 115, oy: 60 };

export const TEAMS = [
  {
    key: 'home',
    name: 'GARUDA',
    full: 'Garuda Merah',
    color: '#e5342e',
    dark: '#8f1d18',
    trim: '#ffd23e',
    attack: 1, // attacks the right-hand goal
    names: ['Bima', 'Agus', 'Rizky', 'Dewa', 'Putra'],
  },
  {
    key: 'away',
    name: 'KOMODO',
    full: 'Komodo Biru',
    color: '#2563eb',
    dark: '#173a7d',
    trim: '#ffffff',
    attack: -1, // attacks the left-hand goal
    names: ['Made', 'Kadek', 'Jaya', 'Wayan', 'Gede'],
  },
];

// Formation spots for a team attacking in `attack` direction, as fractions of
// the pitch half. GK, two defenders, a midfielder, a striker.
export const FORMATION = [
  { role: 'GK', x: -0.47, y: 0 },
  { role: 'DF', x: -0.29, y: -0.27 },
  { role: 'DF', x: -0.29, y: 0.27 },
  { role: 'MF', x: -0.06, y: 0 },
  { role: 'FW', x: 0.16, y: 0 },
];

export const TUNE = {
  playerRadius: 13,
  ballRadius: 9,
  walkSpeed: 225,
  sprintSpeed: 312,
  carryFactor: 0.95, // dribbling is nearly as fast as running free
  tiredFactor: 0.72, // below 25 stamina
  accel: 11, // velocity lerp rate per second
  sprintDrain: 26, // stamina per second
  staminaRegenMove: 9,
  staminaRegenIdle: 15,
  tiredBelow: 25,
  passSpeed: 480,
  trapRadius: 26,
  shotMinSpeed: 700,
  shotPowerSpeed: 500,
  shotChargeSeconds: 0.9,
  gkSaveSpeed: 600, // a ball faster than this only the keeper can stop
  tackleRange: 30,
  tackleLungeSeconds: 0.18,
  tackleLungeSpeed: 520,
  tackleCooldown: 1.3,
  tackleDownSeconds: 0.45,
  ballFriction: 1.1, // exponential damping per second on a free ball
  ballGravity: 1400, // for the shot's little rise and fall
  goalCelebrateSeconds: 2.8,
  kickoffSeconds: 0.9,
  halftimeSeconds: 3.5,
};

export const SCREENS = {
  TITLE: 'title',
  PLAY: 'play',
  PAUSED: 'paused',
  FULLTIME: 'fulltime',
};
