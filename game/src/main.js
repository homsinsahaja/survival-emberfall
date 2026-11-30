// Emberfall Vale — the entry point: the frame loop, the title / play /
// game-over / victory screens, mouse placement of builds, and the ?shot=
// screenshot scenes. The rules live in world.js, the drawing in render.js.
import { DAY_LENGTH, VIEW } from './config.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { Renderer, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { autopilotInput, stageShot } from './autopilot.js';
import { createWorld, PHASE_LOST, PHASE_WON, resetWorld, stepWorld } from './world.js';

const STEP = 1 / 60;
const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') ?? '1', 10) || 1;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sounds = new SoundBank();
input.onFirstGesture = () => sounds.unlock();

let world = createWorld(seed);
let screen = SCREEN_TITLE;
let lastTime = performance.now();
let accumulator = 0;
let fireSoundOn = false;
let windSoundOn = false;

function resize() {
  renderer.resize();
  renderer.updateCamera(world);
}
window.addEventListener('resize', resize);
resize();

function applyFrame(frame) {
  if (frame.mute) {
    const muted = sounds.toggleMute();
    document.title = muted ? 'Emberfall Vale (muted)' : 'Emberfall Vale';
  }
  if (screen === SCREEN_TITLE) {
    if (frame.start || frame.clicked) {
      sounds.unlock();
      screen = SCREEN_PLAY;
    }
    return;
  }
  if (screen === SCREEN_OVER || screen === SCREEN_WIN) {
    if (frame.restart) {
      resetWorld(world);
      screen = SCREEN_PLAY;
    }
    return;
  }
  // Playing.
  const stepInput = {
    move: frame.move,
    gather: frame.gather,
    eat: frame.eat,
    shout: frame.shout,
    selectBuild: frame.selectBuild,
    placeAt: null,
  };
  if (frame.clicked) {
    if (world.selectedBuild || frame.selectBuild) {
      stepInput.selectBuild = frame.selectBuild ?? world.selectedBuild;
      stepInput.placeAt = frame.mouseWorld;
    } else {
      // A click near a resource gathers it; anywhere else just walks there.
      const dx = frame.mouseWorld.x - world.player.x;
      const dy = frame.mouseWorld.y - world.player.y;
      if (Math.hypot(dx, dy) < 90) stepInput.gather = true;
    }
  }
  if (frame.place) {
    stepInput.selectBuild = frame.selectBuild ?? world.selectedBuild;
    stepInput.placeAt = { x: world.player.x, y: world.player.y - 40 };
  }
  stepWorld(world, STEP, stepInput, sounds);
  if (world.phase === PHASE_WON) {
    screen = SCREEN_WIN;
    sounds.stopFire();
    sounds.stopWind();
    fireSoundOn = false;
    windSoundOn = false;
  } else if (world.phase === PHASE_LOST) {
    screen = SCREEN_OVER;
    sounds.stopFire();
    sounds.stopWind();
    fireSoundOn = false;
    windSoundOn = false;
  }
}

function updateAmbientSounds() {
  const nearFire = world.builds.some(
    (b) => b.kind === 'campfire' && Math.hypot(b.x - world.player.x, b.y - world.player.y) < 260,
  );
  if (nearFire && !fireSoundOn && screen === SCREEN_PLAY) {
    sounds.startFire();
    fireSoundOn = true;
  } else if (!nearFire && fireSoundOn) {
    sounds.stopFire();
    fireSoundOn = false;
  }
  if (world.storm.active && !windSoundOn && screen === SCREEN_PLAY) {
    sounds.startWind();
    windSoundOn = true;
  } else if (!world.storm.active && windSoundOn) {
    sounds.stopWind();
    windSoundOn = false;
  }
}

function frame(now) {
  const elapsed = Math.min(0.25, (now - lastTime) / 1000);
  lastTime = now;
  accumulator += elapsed;
  while (accumulator >= STEP) {
    accumulator -= STEP;
    applyFrame(input.frame(renderer.camera));
  }
  renderer.updateCamera(world);
  renderer.draw(world, screen, world.time);
  updateAmbientSounds();
  requestAnimationFrame(frame);
}

// A handle for play-tests and debugging: the live world, the screen and the
// autopilot, all reachable from the console without changing the game.
window.__game = {
  get world() {
    return world;
  },
  get screen() {
    return screen;
  },
  start() {
    screen = SCREEN_PLAY;
  },
  autopilot: () => autopilotInput(world),
  version: 'emberfall-vale-1.0',
};

if (shot) {
  // Screenshot mode: stage the scene deterministically, draw one frame and stop.
  const staged = stageShot(shot, seed);
  world = staged.world;
  screen = staged.screen;
  renderer.updateCamera(world);
  renderer.draw(world, screen, world.time);
  // Let the compositor present the drawn frame before signalling readiness,
  // so a screenshot captures the game and not the page background.
  requestAnimationFrame(() => {
    window.__shotReady = true;
  });
} else {
  requestAnimationFrame(frame);
}
