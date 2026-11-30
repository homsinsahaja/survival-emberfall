// Emberfall Vale — the world and its rules: the day/night clock, the warden's
// health and hunger, gathering, building, wolves, storms and the win/lose
// conditions. This file holds no drawing and no input handling; it only steps
// a plain state object forward, so the same code drives live play, the
// screenshot autopilot and headless tests.
import {
  BUILD,
  DAY_LENGTH,
  DAYLIGHT,
  DAYS_TO_WIN,
  EAT_BERRY,
  NODES,
  DAWN_REGROW,
  PLAYER,
  STORM,
  WOLF,
  WORLD,
} from './config.js';
import { int, mulberry32, range } from './random.js';

export const PHASE_PLAYING = 'playing';
export const PHASE_WON = 'won';
export const PHASE_LOST = 'lost';

/** How bright the vale is, 1 at noon down to 0 in the deep night. */
export function daylightFactor(timeOfDay) {
  const fade = 8;
  if (timeOfDay < DAYLIGHT - fade) return 1;
  if (timeOfDay < DAYLIGHT) return 1 - (timeOfDay - (DAYLIGHT - fade)) / fade;
  if (timeOfDay < DAY_LENGTH - fade) return 0;
  return (timeOfDay - (DAY_LENGTH - fade)) / fade;
}

export function isNight(timeOfDay) {
  return timeOfDay >= DAYLIGHT;
}

function scatterNodes(rng, kind, count, taken) {
  const nodes = [];
  let guard = 0;
  while (nodes.length < count && guard < count * 40) {
    guard += 1;
    const x = range(rng, 90, WORLD.width - 90);
    const y = range(rng, 90, WORLD.height - 90);
    // Keep the spawn clearing open and the nodes spread out.
    if (Math.hypot(x - WORLD.width / 2, y - WORLD.height / 2) < 150) continue;
    if (taken.some((p) => Math.hypot(p.x - x, p.y - y) < 110)) continue;
    const node = { id: `${kind}-${nodes.length}`, kind, x, y, hits: NODES[kind].hits };
    nodes.push(node);
    taken.push(node);
  }
  return nodes;
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const taken = [];
  const world = {
    seed,
    rng,
    time: 0,
    day: 1,
    phase: PHASE_PLAYING,
    player: {
      x: WORLD.width / 2,
      y: WORLD.height / 2,
      health: PLAYER.maxHealth,
      hunger: PLAYER.maxHunger,
      wood: 0,
      stone: 0,
      berries: 0,
      gatherCooldown: 0,
      shoutCooldown: 0,
      hurtAt: -99,
      moving: false,
      facing: 1,
    },
    nodes: [
      ...scatterNodes(rng, 'tree', NODES.tree.count, taken),
      ...scatterNodes(rng, 'bush', NODES.bush.count, taken),
      ...scatterNodes(rng, 'rock', NODES.rock.count, taken),
    ],
    builds: [],
    wolves: [],
    wolvesSpawnedTonight: false,
    storm: { active: false, endsAt: 0, startsAt: -1, rolledForDay: 0 },
    rain: [],
    stats: { gathered: 0, built: 0, eaten: 0, scared: 0, bites: 0, daysSurvived: 0 },
    messages: [],
    selectedBuild: null,
    // A short-lived marker the renderer draws where the last pickup happened.
    lastPickup: null,
    lastPickupAt: -99,
    shoutAt: -99,
  };
  rollStorm(world);
  return world;
}

export function resetWorld(world) {
  const fresh = createWorld(world.seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
}

function rollStorm(world) {
  const { rng } = world;
  if (rng() < STORM.chancePerDay) {
    const start = range(rng, 10, DAYLIGHT - STORM.maxSeconds - 5);
    world.storm.startsAt = start;
    world.storm.endsAt = start + range(rng, STORM.minSeconds, STORM.maxSeconds);
  } else {
    world.storm.startsAt = -1;
    world.storm.endsAt = 0;
  }
  world.storm.rolledForDay = world.day;
}

function note(world, text) {
  world.messages.unshift({ text, at: world.time });
  if (world.messages.length > 4) world.messages.length = 4;
}

function nearestNode(world, maxDistance) {
  const { player } = world;
  let best = null;
  let bestDistance = maxDistance;
  for (const node of world.nodes) {
    const distance = Math.hypot(node.x - player.x, node.y - player.y);
    if (distance < bestDistance) {
      best = node;
      bestDistance = distance;
    }
  }
  return best;
}

function tryGather(world, sounds) {
  const { player } = world;
  if (player.gatherCooldown > 0) return;
  const node = nearestNode(world, PLAYER.gatherRange);
  if (!node) return;
  player.gatherCooldown = PLAYER.gatherCooldown;
  node.hits -= 1;
  const resource = NODES[node.kind].yield;
  player[resource] += 1;
  world.stats.gathered += 1;
  world.lastPickup = { x: node.x, y: node.y, kind: resource };
  world.lastPickupAt = world.time;
  if (sounds) sounds.chop();
  if (node.hits <= 0) {
    world.nodes = world.nodes.filter((n) => n !== node);
    note(world, node.kind === 'tree' ? 'Felled a pine — +1 wood' : node.kind === 'bush' ? 'Picked berries — +1 berries' : 'Cracked a rock — +1 stone');
  }
}

function tryEat(world, sounds) {
  const { player } = world;
  if (player.berries <= 0) return;
  if (player.hunger >= PLAYER.maxHunger && player.health >= PLAYER.maxHealth) return;
  player.berries -= 1;
  player.hunger = Math.min(PLAYER.maxHunger, player.hunger + EAT_BERRY.hunger);
  player.health = Math.min(PLAYER.maxHealth, player.health + EAT_BERRY.health);
  world.stats.eaten += 1;
  note(world, 'Ate wildberries — hunger restored');
  if (sounds) sounds.eat();
}

function tryShout(world, sounds) {
  const { player } = world;
  if (player.shoutCooldown > 0) return;
  player.shoutCooldown = 2;
  world.shoutAt = world.time;
  let scared = 0;
  for (const wolf of world.wolves) {
    if (Math.hypot(wolf.x - player.x, wolf.y - player.y) < 120) {
      wolf.fleeUntil = world.time + 3;
      scared += 1;
    }
  }
  if (scared > 0) {
    world.stats.scared += scared;
    note(world, scared === 1 ? 'Shouted — the wolf backed off!' : `Shouted — ${scared} wolves backed off!`);
  }
  if (sounds) sounds.noise({ duration: 0.25, volume: 0.3, filterFrom: 800, filterTo: 250 });
}

function tryBuild(world, kind, x, y, sounds) {
  const { player } = world;
  const spec = BUILD[kind];
  if (!spec) return false;
  if (player.wood < spec.wood || player.stone < spec.stone) {
    note(world, `Need ${spec.wood} wood${spec.stone ? ` and ${spec.stone} stone` : ''} for a ${spec.name}`);
    return false;
  }
  if (Math.hypot(x - player.x, y - player.y) > BUILD.maxPlaceDistance) {
    note(world, 'Too far away to build there');
    return false;
  }
  if (x < 50 || x > WORLD.width - 50 || y < 50 || y > WORLD.height - 50) {
    note(world, 'Cannot build at the edge of the vale');
    return false;
  }
  for (const build of world.builds) {
    if (Math.hypot(build.x - x, build.y - y) < BUILD.minSpacing) {
      note(world, 'Too close to another build');
      return false;
    }
  }
  for (const node of world.nodes) {
    if (Math.hypot(node.x - x, node.y - y) < 60) {
      note(world, 'Something already grows there');
      return false;
    }
  }
  player.wood -= spec.wood;
  player.stone -= spec.stone;
  world.builds.push({ kind, x, y, hp: spec.hp ?? Infinity });
  world.stats.built += 1;
  world.selectedBuild = null;
  note(world, kind === 'campfire' ? 'Campfire lit — wolves will keep their distance' : 'Palisade raised — it will hold the wolves back');
  if (sounds) sounds.build();
  return true;
}

function spawnWolves(world, sounds) {
  const count = 1 + world.day;
  for (let i = 0; i < count; i += 1) {
    const edge = int(world.rng, 0, 3);
    const along = range(world.rng, 80, 1);
    let x;
    let y;
    if (edge === 0) {
      x = along * WORLD.width;
      y = 80;
    } else if (edge === 1) {
      x = along * WORLD.width;
      y = WORLD.height - 80;
    } else if (edge === 2) {
      x = 80;
      y = along * WORLD.height;
    } else {
      x = WORLD.width - 80;
      y = along * WORLD.height;
    }
    if (Math.hypot(x - world.player.x, y - world.player.y) < 420) {
      x = WORLD.width - x;
      y = WORLD.height - y;
    }
    world.wolves.push({
      x,
      y,
      biteCooldown: 0,
      wallCooldown: 0,
      fleeUntil: -1,
      growled: false,
      phase: world.rng() * Math.PI * 2,
    });
  }
  world.wolvesSpawnedTonight = true;
  note(world, `Night ${world.day} — wolves are prowling the vale…`);
  if (sounds) sounds.growl();
}

function nearestCampfire(world, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const build of world.builds) {
    if (build.kind !== 'campfire') continue;
    const distance = Math.hypot(build.x - x, build.y - y);
    if (distance < bestDistance) {
      best = build;
      bestDistance = distance;
    }
  }
  return { build: best, distance: bestDistance };
}

function updateWolves(world, dt, sounds) {
  const { player } = world;
  for (const wolf of world.wolves) {
    wolf.biteCooldown = Math.max(0, wolf.biteCooldown - dt);
    wolf.wallCooldown = Math.max(0, wolf.wallCooldown - dt);
    const distanceToPlayer = Math.hypot(player.x - wolf.x, player.y - wolf.y);
    const fire = nearestCampfire(world, wolf.x, wolf.y);
    let tx;
    let ty;
    let speed = WOLF.speed;
    if (world.time < wolf.fleeUntil) {
      // Fleeing: run straight away from the warden.
      tx = wolf.x + (wolf.x - player.x);
      ty = wolf.y + (wolf.y - player.y);
      speed = WOLF.speed * 1.25;
    } else if (fire.build && fire.distance < WOLF.fireWard) {
      // The fire's ward holds: circle it at a safe distance instead of charging in.
      const angle = Math.atan2(wolf.y - fire.build.y, wolf.x - fire.build.x);
      tx = fire.build.x + Math.cos(angle) * (WOLF.fireWard + 45);
      ty = fire.build.y + Math.sin(angle) * (WOLF.fireWard + 45);
      speed = WOLF.speed * 0.7;
    } else {
      tx = player.x;
      ty = player.y;
    }
    const dx = tx - wolf.x;
    const dy = ty - wolf.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 1) {
      wolf.x += (dx / distance) * speed * dt;
      wolf.y += (dy / distance) * speed * dt;
    }
    // Walls stop a wolf: it chews at the nearest one instead of walking through.
    for (const build of world.builds) {
      if (build.kind !== 'wall') continue;
      const wallDistance = Math.hypot(build.x - wolf.x, build.y - wolf.y);
      if (wallDistance < BUILD.wall.radius + WOLF.radius) {
        const push = BUILD.wall.radius + WOLF.radius - wallDistance;
        const nx = (wolf.x - build.x) / (wallDistance || 1);
        const ny = (wolf.y - build.y) / (wallDistance || 1);
        wolf.x += nx * push;
        wolf.y += ny * push;
        if (wolf.wallCooldown <= 0) {
          wolf.wallCooldown = WOLF.wallAttackCooldown;
          build.hp -= WOLF.wallDamage;
          if (sounds) sounds.noise({ duration: 0.1, volume: 0.2, filterFrom: 500, filterTo: 200 });
          if (build.hp <= 0) {
            world.builds = world.builds.filter((b) => b !== build);
            note(world, 'A palisade was torn down!');
          }
        }
      }
    }
    wolf.x = Math.max(30, Math.min(WORLD.width - 30, wolf.x));
    wolf.y = Math.max(30, Math.min(WORLD.height - 30, wolf.y));
    // A bite lands only up close, and only while the warden is outside the fire's ward.
    const playerFire = nearestCampfire(world, player.x, player.y);
    if (
      distanceToPlayer < WOLF.biteRange &&
      wolf.biteCooldown <= 0 &&
      world.time >= wolf.fleeUntil &&
      playerFire.distance > WOLF.fireWard
    ) {
      wolf.biteCooldown = WOLF.biteCooldown;
      player.health -= WOLF.biteDamage;
      player.hurtAt = world.time;
      world.stats.bites += 1;
      // The bite knocks the warden back.
      const nx = (player.x - wolf.x) / (distanceToPlayer || 1);
      const ny = (player.y - wolf.y) / (distanceToPlayer || 1);
      player.x = Math.max(30, Math.min(WORLD.width - 30, player.x + nx * 26));
      player.y = Math.max(30, Math.min(WORLD.height - 30, player.y + ny * 26));
      if (sounds) sounds.hurt();
    }
    if (!wolf.growled && distanceToPlayer < 260) {
      wolf.growled = true;
      if (sounds) sounds.growl();
    }
  }
}

function updateRain(world, dt) {
  const storm = world.storm;
  const timeOfDay = world.time % DAY_LENGTH;
  const wasActive = storm.active;
  storm.active = storm.startsAt >= 0 && timeOfDay >= storm.startsAt && timeOfDay < storm.endsAt;
  if (storm.active && !wasActive) note(world, 'A storm rolls over the vale…');
  if (storm.active) {
    for (let i = 0; i < 3; i += 1) {
      world.rain.push({
        x: range(world.rng, 0, WORLD.width),
        y: range(world.rng, -40, WORLD.height),
        speed: range(world.rng, 520, 760),
      });
    }
  }
  for (const drop of world.rain) drop.y += drop.speed * dt;
  world.rain = world.rain.filter((drop) => drop.y < WORLD.height + 40);
  if (world.rain.length > 420) world.rain.length = 420;
}

function dawnRegrow(world) {
  for (const [kind, count] of Object.entries(DAWN_REGROW)) {
    const fresh = scatterNodes(world.rng, kind, count, world.nodes);
    world.nodes.push(...fresh);
  }
}

/**
 * Advance the world by `dt` seconds. `input` carries the frame's controls:
 * move {x, y} in [-1, 1], gather/eat/shout booleans, selectBuild ('campfire' |
 * 'wall' | null) and placeAt {x, y} | null. `sounds` may be null for headless runs.
 */
export function stepWorld(world, dt, input, sounds) {
  if (world.phase !== PHASE_PLAYING) return;
  const { player } = world;
  const timeOfDay = world.time % DAY_LENGTH;

  // The clock: a new day begins, the old night's wolves melt away.
  const nextTime = world.time + dt;
  const crossedDawn = Math.floor(nextTime / DAY_LENGTH) > Math.floor(world.time / DAY_LENGTH);
  world.time = nextTime;
  if (crossedDawn) {
    world.day += 1;
    world.wolves = [];
    world.wolvesSpawnedTonight = false;
    world.stats.daysSurvived = world.day - 1;
    dawnRegrow(world);
    rollStorm(world);
    if (world.day > DAYS_TO_WIN) {
      world.phase = PHASE_WON;
      if (sounds) sounds.win();
      return;
    }
    note(world, `Dawn of day ${world.day} — you survived the night`);
    if (sounds) sounds.dawn();
  }

  const newTimeOfDay = world.time % DAY_LENGTH;
  if (isNight(newTimeOfDay) && !world.wolvesSpawnedTonight) {
    spawnWolves(world, sounds);
    if (sounds) sounds.nightfall();
  }

  // Movement, slowed a little by storm rain.
  const stormSlow = world.storm.active ? STORM.slow : 1;
  const mx = input.move?.x ?? 0;
  const my = input.move?.y ?? 0;
  const length = Math.hypot(mx, my);
  player.moving = length > 0.05;
  if (player.moving) {
    const nx = mx / (length || 1);
    const ny = my / (length || 1);
    player.x = Math.max(30, Math.min(WORLD.width - 30, player.x + nx * PLAYER.speed * stormSlow * dt));
    player.y = Math.max(30, Math.min(WORLD.height - 30, player.y + ny * PLAYER.speed * stormSlow * dt));
    if (Math.abs(nx) > 0.2) player.facing = nx > 0 ? 1 : -1;
  }

  // Walls block the warden too.
  for (const build of world.builds) {
    if (build.kind !== 'wall') continue;
    const distance = Math.hypot(build.x - player.x, build.y - player.y);
    const min = BUILD.wall.radius + PLAYER.radius;
    if (distance < min && distance > 0) {
      player.x += ((player.x - build.x) / distance) * (min - distance);
      player.y += ((player.y - build.y) / distance) * (min - distance);
    }
  }

  player.gatherCooldown = Math.max(0, player.gatherCooldown - dt);
  player.shoutCooldown = Math.max(0, player.shoutCooldown - dt);

  if (input.selectBuild !== undefined) world.selectedBuild = input.selectBuild;
  if (input.gather) tryGather(world, sounds);
  if (input.eat) tryEat(world, sounds);
  if (input.shout) tryShout(world, sounds);
  if (input.placeAt && world.selectedBuild) {
    tryBuild(world, world.selectedBuild, input.placeAt.x, input.placeAt.y, sounds);
  }

  // Hunger drains, starvation bites, and a well-fed warden slowly recovers.
  player.hunger = Math.max(0, player.hunger - PLAYER.hungerDrain * dt);
  if (player.hunger <= 0) {
    player.health -= PLAYER.starveDamage * dt;
  } else if (player.hunger > 70 && world.time - player.hurtAt > PLAYER.regenDelay) {
    player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.regenRate * dt);
  }

  updateWolves(world, dt, sounds);
  updateRain(world, dt);

  if (player.health <= 0) {
    player.health = 0;
    world.phase = PHASE_LOST;
    if (sounds) sounds.lose();
  }
}
