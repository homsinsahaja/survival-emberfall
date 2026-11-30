// Emberfall Vale — the autopilot that plays the real rules forward for the
// screenshot scenes, and the scene stager behind ?shot=title|day|night|win.
// It only calls the same stepWorld() a player drives, so every screenshot is
// a frame of a genuine game, not a posed mock-up.
import { BUILD, DAYLIGHT, DAY_LENGTH, PLAYER } from './config.js';
import { createWorld, isNight, PHASE_LOST, PHASE_WON, stepWorld } from './world.js';

const STEP = 1 / 30;

/** Steer the warden toward a point, as a move vector in [-1, 1]. */
function steer(world, tx, ty) {
  const dx = tx - world.player.x;
  const dy = ty - world.player.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 6) return { x: 0, y: 0 };
  return { x: dx / distance, y: dy / distance };
}

function nearestOf(world, kinds) {
  const { player } = world;
  let best = null;
  let bestDistance = Infinity;
  for (const node of world.nodes) {
    if (!kinds.includes(node.kind)) continue;
    const distance = Math.hypot(node.x - player.x, node.y - player.y);
    if (distance < bestDistance) {
      best = node;
      bestDistance = distance;
    }
  }
  return best;
}

function nearestWolf(world) {
  const { player } = world;
  let best = null;
  let bestDistance = Infinity;
  for (const wolf of world.wolves) {
    const distance = Math.hypot(wolf.x - player.x, wolf.y - player.y);
    if (distance < bestDistance) {
      best = wolf;
      bestDistance = distance;
    }
  }
  return { wolf: best, distance: bestDistance };
}

function campfireOf(world) {
  return world.builds.find((b) => b.kind === 'campfire') ?? null;
}

/** One frame of autopilot decisions, in the same input shape a human produces. */
export function autopilotInput(world) {
  const { player } = world;
  const input = { move: { x: 0, y: 0 }, gather: false, eat: false, shout: false };
  const timeOfDay = world.time % DAY_LENGTH;
  const night = isNight(timeOfDay);
  const fire = campfireOf(world);

  if (player.hunger < 45 && player.berries > 0) input.eat = true;

  const near = nearestWolf(world);
  if (near.wolf && near.distance < 95 && player.shoutCooldown <= 0) input.shout = true;

  if (night) {
    if (fire) {
      // Stand inside the fire's ward; a wolf cannot reach the warden there.
      const distance = Math.hypot(fire.x - player.x, fire.y - player.y);
      if (distance > 70) input.move = steer(world, fire.x, fire.y);
      return input;
    }
    // No fire: run from the nearest wolf, or hold the centre if none is close.
    if (near.wolf && near.distance < 260) {
      const dx = player.x - near.wolf.x;
      const dy = player.y - near.wolf.y;
      const length = Math.hypot(dx, dy) || 1;
      input.move = { x: dx / length, y: dy / length };
    }
    return input;
  }

  // Daylight: gather what the night will need, then keep the pantry full.
  if (!fire && player.wood >= BUILD.campfire.wood && player.stone >= BUILD.campfire.stone) {
    input.selectBuild = 'campfire';
    input.placeAt = { x: player.x, y: player.y };
    return input;
  }
  let target = null;
  if (!fire && player.wood < BUILD.campfire.wood + 2) target = nearestOf(world, ['tree']);
  else if (!fire && player.stone < BUILD.campfire.stone) target = nearestOf(world, ['rock']);
  else if (player.berries < 4) target = nearestOf(world, ['bush']);
  else if (player.wood < 12) target = nearestOf(world, ['tree']);
  if (!target) target = nearestOf(world, ['bush', 'tree', 'rock']);
  if (!target) return input;
  const distance = Math.hypot(target.x - player.x, target.y - player.y);
  if (distance < PLAYER.gatherRange - 12) input.gather = true;
  else input.move = steer(world, target.x, target.y);
  return input;
}

/** Run the autopilot for `seconds` of game time. */
export function runAutopilot(world, seconds, sounds = null) {
  const steps = Math.ceil(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.phase !== 'playing') break;
    stepWorld(world, STEP, autopilotInput(world), sounds);
  }
  return world;
}

/**
 * Stage a screenshot scene from a fresh world. Returns { world, screen }.
 * The win scene tries seeds in order until the autopilot genuinely survives
 * three nights — the victory frame is earned by the same rules as a player.
 */
export function stageShot(name, seed) {
  if (name === 'title') {
    const world = createWorld(seed);
    runAutopilot(world, 4);
    return { world, screen: 'title' };
  }
  if (name === 'night') {
    const world = createWorld(seed);
    runAutopilot(world, DAYLIGHT + 18);
    return { world, screen: 'play' };
  }
  if (name === 'win') {
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const world = createWorld(seed + attempt);
      runAutopilot(world, DAY_LENGTH * 3 + 2);
      if (world.phase === PHASE_WON) return { world, screen: 'win' };
    }
    // Fallback: the best-surviving attempt, shown mid-day-3.
    const world = createWorld(seed);
    runAutopilot(world, DAY_LENGTH * 2 + 40);
    return { world, screen: 'play' };
  }
  // 'day' and anything else: mid-morning of the first day, gathering.
  const world = createWorld(seed);
  runAutopilot(world, 38);
  return { world, screen: 'play' };
}

export { PHASE_LOST, PHASE_WON };
