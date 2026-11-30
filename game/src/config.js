// Emberfall Vale — tuning constants. One place for every number the rules use,
// so balancing the day/night rhythm, the hunger drain and the wolf threat is a
// single-file edit instead of a hunt through the simulation.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 1760, height: 1240 };

// A full day is 120 seconds of play: 75 s of daylight, 45 s of night.
export const DAY_LENGTH = 120;
export const DAYLIGHT = 75;
export const DAYS_TO_WIN = 3;

export const PLAYER = {
  radius: 16,
  speed: 178,
  maxHealth: 100,
  maxHunger: 100,
  // Hunger falls from full to empty in about two and a half minutes.
  hungerDrain: 100 / 150,
  // Starving hurts: 2 health a second while hunger sits at zero.
  starveDamage: 2,
  // Well fed and unhurt for a while, the warden slowly recovers.
  regenDelay: 5,
  regenRate: 1.2,
  gatherRange: 78,
  gatherCooldown: 0.34,
  biteCooldown: 1.0,
};

export const WOLF = {
  radius: 15,
  // A wolf is slower than a sprinting warden, so running away works — barely.
  speed: 132,
  biteDamage: 9,
  biteRange: 34,
  biteCooldown: 1.1,
  // Wolves will not step inside a lit campfire's ward.
  fireWard: 150,
  // A wall holds a wolf back until it is chewed through.
  wallDamage: 6,
  wallAttackCooldown: 1.0,
  // Wolves melt away at dawn.
  despawnAtDawn: true,
};

export const BUILD = {
  campfire: { wood: 5, stone: 3, radius: 26, lightRadius: 210, name: 'Campfire' },
  wall: { wood: 4, stone: 0, radius: 22, hp: 40, name: 'Palisade' },
  // A build must land on clear ground near the warden.
  maxPlaceDistance: 150,
  minSpacing: 64,
};

export const EAT_BERRY = { hunger: 30, health: 3 };

// How many of each resource the vale starts with, and how many fresh ones
// sprout at each dawn.
export const NODES = {
  tree: { count: 15, hits: 3, yield: 'wood' },
  bush: { count: 11, hits: 3, yield: 'berries' },
  rock: { count: 9, hits: 3, yield: 'stone' },
};
export const DAWN_REGROW = { tree: 3, bush: 3, rock: 2 };

// A storm rolls in on roughly one day in three and lasts half a minute.
export const STORM = { chancePerDay: 0.35, minSeconds: 22, maxSeconds: 38, slow: 0.88 };

export const KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  gather: ['KeyE', 'Space'],
  eat: ['KeyQ'],
  buildCampfire: ['Digit1'],
  buildWall: ['Digit2'],
  place: ['KeyB'],
  cancel: ['Escape'],
  start: ['Enter'],
  restart: ['KeyR'],
  mute: ['KeyM'],
};
