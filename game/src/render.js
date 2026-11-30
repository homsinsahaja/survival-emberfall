// Emberfall Vale — all canvas drawing: the vale itself (grass, trees, rocks,
// water and weather), the warden, the wolves, the campfire glow, the day/night
// darkness, the HUD and the title / game-over / victory screens. One file, one
// job: turn a world state into a readable frame.
import { BUILD, DAY_LENGTH, DAYLIGHT, DAYS_TO_WIN, PLAYER, VIEW, WOLF, WORLD } from './config.js';
import { daylightFactor, isNight } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const SKY_DAY = '#8ec9e8';
const SKY_NIGHT = '#0b1026';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** A pre-rendered grass tile so the ground has texture without per-frame cost. */
function makeGroundTile(rng) {
  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const ctx = tile.getContext('2d');
  ctx.fillStyle = '#5d8a4a';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i += 1) {
    const shade = rng() < 0.5 ? '#547e42' : '#679654';
    ctx.fillStyle = shade;
    const x = Math.floor(rng() * 256);
    const y = Math.floor(rng() * 256);
    ctx.fillRect(x, y, 3 + Math.floor(rng() * 4), 2 + Math.floor(rng() * 3));
  }
  for (let i = 0; i < 40; i += 1) {
    ctx.strokeStyle = 'rgba(46, 90, 38, 0.55)';
    ctx.lineWidth = 1.5;
    const x = rng() * 256;
    const y = rng() * 256;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 3, y - 7);
    ctx.stroke();
  }
  return tile;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.groundTile = null;
    // A deterministic tile: the same seed every load, so screenshots match.
    let seed = 20261130;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    this.groundTile = makeGroundTile(rng);
    this.pattern = this.ctx.createPattern(this.groundTile, 'repeat');
    this.camera = { x: 0, y: 0 };
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = VIEW.width * dpr;
    this.canvas.height = VIEW.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  updateCamera(world) {
    const { player } = world;
    this.camera.x = clamp(player.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
    this.camera.y = clamp(player.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);
  }

  draw(world, screen, time) {
    const { ctx } = this;
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    if (screen === SCREEN_TITLE) {
      this.drawWorld(world, time, true);
      this.drawTitle(world);
      return;
    }
    this.drawWorld(world, time, false);
    this.drawHud(world);
    if (screen === SCREEN_OVER) this.drawEnd(world, false);
    if (screen === SCREEN_WIN) this.drawEnd(world, true);
  }

  drawWorld(world, time, dimmed) {
    const { ctx, camera } = this;
    const timeOfDay = world.time % DAY_LENGTH;
    const daylight = daylightFactor(timeOfDay);
    const night = isNight(timeOfDay);

    // Ground.
    ctx.save();
    ctx.translate(-camera.x, -camera.y);
    ctx.fillStyle = this.pattern;
    ctx.fillRect(camera.x, camera.y, VIEW.width, VIEW.height);
    // The vale's pond, south-west, and a dirt clearing at the spawn.
    this.drawPond(ctx);
    ctx.fillStyle = 'rgba(120, 90, 50, 0.35)';
    ctx.beginPath();
    ctx.ellipse(WORLD.width / 2, WORLD.height / 2, 120, 90, 0, 0, Math.PI * 2);
    ctx.fill();
    // World edge: a ring of dark pines hems the vale in.
    ctx.strokeStyle = '#2c4a26';
    ctx.lineWidth = 34;
    ctx.strokeRect(8, 8, WORLD.width - 16, WORLD.height - 16);

    this.drawNodes(ctx, world, time);
    this.drawBuilds(ctx, world, time);
    this.drawWolves(ctx, world, time);
    this.drawPlayer(ctx, world, time);
    this.drawRain(ctx, world);
    ctx.restore();

    // Day/night wash over everything, then the campfires punch holes of light in it.
    const darkness = dimmed ? 0.3 : (1 - daylight) * 0.72;
    if (darkness > 0.01) {
      ctx.fillStyle = `rgba(6, 8, 30, ${darkness.toFixed(3)})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    if (night || dimmed) this.drawFirelight(ctx, world, time);
    if (night) this.drawStars(ctx, time);
    if (dimmed) {
      ctx.fillStyle = 'rgba(4, 6, 18, 0.28)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  drawPond(ctx) {
    ctx.fillStyle = '#4d8fb5';
    ctx.beginPath();
    ctx.ellipse(240, WORLD.height - 260, 150, 95, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.ellipse(220, WORLD.height - 280, 90, 40, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c9b183';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(240, WORLD.height - 260, 150, 95, 0.3, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawNodes(ctx, world, time) {
    for (const node of world.nodes) {
      if (node.kind === 'tree') {
        ctx.fillStyle = '#6b4a2b';
        ctx.fillRect(node.x - 5, node.y - 4, 10, 26);
        const sway = Math.sin(time * 0.9 + node.x * 0.05) * 2;
        ctx.fillStyle = node.hits === 3 ? '#2f6b2f' : node.hits === 2 ? '#3a7d33' : '#4a8f3c';
        ctx.beginPath();
        ctx.arc(node.x + sway, node.y - 22, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#357a2e';
        ctx.beginPath();
        ctx.arc(node.x - 12 + sway, node.y - 12, 16, 0, Math.PI * 2);
        ctx.arc(node.x + 13 + sway, node.y - 12, 16, 0, Math.PI * 2);
        ctx.fill();
      } else if (node.kind === 'bush') {
        ctx.fillStyle = '#2e6b2e';
        ctx.beginPath();
        ctx.arc(node.x, node.y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c0392b';
        for (let i = 0; i < node.hits + 2; i += 1) {
          const angle = (i / 5) * Math.PI * 2 + node.x;
          ctx.beginPath();
          ctx.arc(node.x + Math.cos(angle) * 11, node.y + Math.sin(angle) * 9, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#8d8d94';
        ctx.beginPath();
        ctx.moveTo(node.x - 20, node.y + 10);
        ctx.lineTo(node.x - 8, node.y - 16);
        ctx.lineTo(node.x + 12, node.y - 12);
        ctx.lineTo(node.x + 20, node.y + 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#a9a9b0';
        ctx.beginPath();
        ctx.moveTo(node.x - 8, node.y - 16);
        ctx.lineTo(node.x + 12, node.y - 12);
        ctx.lineTo(node.x + 4, node.y + 2);
        ctx.closePath();
        ctx.fill();
      }
      // Remaining hits read as small pips under the node.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (let i = 0; i < node.hits; i += 1) {
        ctx.fillRect(node.x - 12 + i * 9, node.y + 24, 6, 4);
      }
    }
  }

  drawBuilds(ctx, world, time) {
    for (const build of world.builds) {
      if (build.kind === 'campfire') {
        ctx.fillStyle = '#7a7a80';
        for (let i = 0; i < 7; i += 1) {
          const angle = (i / 7) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(build.x + Math.cos(angle) * 16, build.y + Math.sin(angle) * 16, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#5a3a22';
        ctx.fillRect(build.x - 14, build.y - 4, 28, 6);
        ctx.fillRect(build.x - 14, build.y + 2, 28, 6);
        const flicker = Math.sin(time * 11 + build.x) * 3 + Math.sin(time * 23) * 2;
        ctx.fillStyle = '#ff9d2e';
        ctx.beginPath();
        ctx.moveTo(build.x - 10, build.y + 2);
        ctx.quadraticCurveTo(build.x - 12, build.y - 22 + flicker, build.x, build.y - 30 + flicker);
        ctx.quadraticCurveTo(build.x + 12, build.y - 22 + flicker, build.x + 10, build.y + 2);
        ctx.fill();
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath();
        ctx.moveTo(build.x - 5, build.y + 2);
        ctx.quadraticCurveTo(build.x - 6, build.y - 12 + flicker, build.x, build.y - 17 + flicker);
        ctx.quadraticCurveTo(build.x + 6, build.y - 12 + flicker, build.x + 5, build.y + 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#8a6a42';
        for (let i = -2; i <= 2; i += 1) {
          ctx.beginPath();
          ctx.arc(build.x + i * 11, build.y - 6, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#6b4f30';
          ctx.fillRect(build.x + i * 11 - 2, build.y - 22, 4, 18);
          ctx.fillStyle = '#8a6a42';
        }
        ctx.fillStyle = '#6b4f30';
        ctx.fillRect(build.x - 28, build.y - 14, 56, 5);
        // Damage shows as a cracked, darkening palisade.
        if (build.hp < BUILD.wall.hp) {
          ctx.fillStyle = `rgba(30, 16, 8, ${(1 - build.hp / BUILD.wall.hp) * 0.6})`;
          ctx.fillRect(build.x - 28, build.y - 22, 56, 26);
        }
      }
    }
  }

  drawWolves(ctx, world, time) {
    for (const wolf of world.wolves) {
      const bob = Math.sin(time * 8 + wolf.phase) * 2;
      ctx.fillStyle = '#7d8392';
      ctx.beginPath();
      ctx.ellipse(wolf.x, wolf.y + bob, 20, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      // Head, ears and snout, facing the warden.
      const angle = Math.atan2(world.player.y - wolf.y, world.player.x - wolf.x);
      const hx = wolf.x + Math.cos(angle) * 18;
      const hy = wolf.y + Math.sin(angle) * 10 + bob;
      ctx.beginPath();
      ctx.arc(hx, hy, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(hx - 5, hy - 7);
      ctx.lineTo(hx - 2, hy - 14);
      ctx.lineTo(hx + 1, hy - 7);
      ctx.moveTo(hx + 4, hy - 7);
      ctx.lineTo(hx + 7, hy - 14);
      ctx.lineTo(hx + 9, hy - 6);
      ctx.fill();
      // Eyes glow at night.
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath();
      ctx.arc(hx + Math.cos(angle - 0.4) * 5, hy + Math.sin(angle - 0.4) * 5 - 1, 1.8, 0, Math.PI * 2);
      ctx.arc(hx + Math.cos(angle + 0.4) * 5, hy + Math.sin(angle + 0.4) * 5 - 1, 1.8, 0, Math.PI * 2);
      ctx.fill();
      // A fleeing wolf shows a pale tail flag.
      if (world.time < wolf.fleeUntil) {
        ctx.strokeStyle = '#e8e8e8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(wolf.x - Math.cos(angle) * 18, wolf.y + bob);
        ctx.lineTo(wolf.x - Math.cos(angle) * 30, wolf.y + bob - 8);
        ctx.stroke();
      }
    }
  }

  drawPlayer(ctx, world, time) {
    const { player } = world;
    const walk = player.moving ? Math.sin(time * 12) * 3 : 0;
    const recentlyHurt = world.time - player.hurtAt < 0.25;
    // A soft lantern glow around the warden at night.
    ctx.save();
    ctx.globalAlpha = 0.5;
    const glow = ctx.createRadialGradient(player.x, player.y, 8, player.x, player.y, 90);
    glow.addColorStop(0, 'rgba(255, 210, 110, 0.35)');
    glow.addColorStop(1, 'rgba(255, 210, 110, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 90, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Cloak, hood and the ember lantern.
    ctx.fillStyle = recentlyHurt ? '#c0392b' : '#7a4a21';
    ctx.beginPath();
    ctx.moveTo(player.x - 13, player.y + 14);
    ctx.quadraticCurveTo(player.x - 15, player.y - 6, player.x, player.y - 12);
    ctx.quadraticCurveTo(player.x + 15, player.y - 6, player.x + 13, player.y + 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.arc(player.x, player.y - 10, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2d5a0';
    ctx.beginPath();
    ctx.arc(player.x + player.facing * 3, player.y - 10, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(player.x + player.facing * 14, player.y + 6 + walk, 4, 0, Math.PI * 2);
    ctx.fill();
    // The selected build's ghost, where it would land.
    if (world.selectedBuild) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(player.x, player.y - 40, BUILD[world.selectedBuild].radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // A floating "+1 wood" style marker on the last pickup.
    if (world.lastPickup && world.time - world.lastPickupAt < 1) {
      const age = world.time - world.lastPickupAt;
      ctx.fillStyle = `rgba(255, 255, 255, ${1 - age})`;
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`+1 ${world.lastPickup.kind}`, world.lastPickup.x, world.lastPickup.y - 30 - age * 24);
    }
    // A shout ring.
    if (world.time - world.shoutAt < 0.5) {
      const age = (world.time - world.shoutAt) / 0.5;
      ctx.strokeStyle = `rgba(255, 255, 255, ${1 - age})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y, 20 + age * 100, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawRain(ctx, world) {
    if (!world.storm.active) return;
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const drop of world.rain) {
      const sx = drop.x - this.camera.x;
      const sy = drop.y - this.camera.y;
      if (sx < -20 || sx > VIEW.width + 20 || sy < -20 || sy > VIEW.height + 20) continue;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 3, sy + 14);
    }
    ctx.stroke();
  }

  drawFirelight(ctx, world, time) {
    for (const build of world.builds) {
      if (build.kind !== 'campfire') continue;
      const sx = build.x - this.camera.x;
      const sy = build.y - this.camera.y;
      const flicker = 200 + Math.sin(time * 9) * 14 + Math.sin(time * 17) * 8;
      const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, flicker);
      glow.addColorStop(0, 'rgba(255, 170, 60, 0.34)');
      glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, flicker, 0, Math.PI * 2);
      ctx.fill();
      // The ward ring, so the player can see where wolves will not go.
      ctx.strokeStyle = 'rgba(255, 190, 90, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(sx, sy, WOLF.fireWard, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  drawStars(ctx, time) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    for (let i = 0; i < 60; i += 1) {
      const x = ((i * 173.31) % VIEW.width + VIEW.width) % VIEW.width;
      const y = ((i * 97.13) % 260 + 20) % 260;
      const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.5 + i));
      ctx.globalAlpha = twinkle * 0.8;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  drawHud(world) {
    const { ctx } = this;
    const { player } = world;
    const timeOfDay = world.time % DAY_LENGTH;
    const night = isNight(timeOfDay);

    // Top bar: day, clock, objective.
    ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, 64);
    ctx.fillStyle = '#f5e9c8';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Day ${Math.min(world.day, DAYS_TO_WIN)} of ${DAYS_TO_WIN}`, 18, 28);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#cdd7e4';
    const clockLabel = night
      ? `Night — dawn in ${Math.ceil(DAY_LENGTH - timeOfDay)}s`
      : `Daylight — night in ${Math.ceil(DAYLIGHT - timeOfDay)}s`;
    ctx.fillText(clockLabel, 18, 50);
    // Sun / moon dial.
    const dialX = 250;
    const dialY = 32;
    ctx.strokeStyle = '#f5e9c8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 16, 0, Math.PI * 2);
    ctx.stroke();
    const dialAngle = (timeOfDay / DAY_LENGTH) * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = night ? '#e8e8f2' : '#ffd23e';
    ctx.beginPath();
    ctx.arc(dialX + Math.cos(dialAngle) * 16, dialY + Math.sin(dialAngle) * 16, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5e9c8';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Survive until dawn of Day ${DAYS_TO_WIN + 1}`, VIEW.width - 18, 28);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = world.storm.active ? '#9fc4e8' : '#cdd7e4';
    ctx.fillText(
      world.storm.active ? 'Storm — you move a little slower' : night ? 'Wolves prowl at night — stay by the fire' : 'Gather wood, stone and berries before dark',
      VIEW.width - 18,
      50,
    );

    // Health and hunger bars, bottom left.
    this.drawBar(18, VIEW.height - 86, 240, 18, player.health / PLAYER.maxHealth, '#c0392b', 'Health');
    this.drawBar(18, VIEW.height - 56, 240, 18, player.hunger / PLAYER.maxHunger, '#d98e1f', 'Hunger');
    ctx.fillStyle = '#f5e9c8';
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Q — eat berries', 18, VIEW.height - 24);

    // Inventory, bottom right. Icons are drawn shapes, never emoji, so the
    // HUD reads the same in every browser, including headless ones.
    const slots = [
      { label: 'Wood', value: player.wood, kind: 'wood' },
      { label: 'Stone', value: player.stone, kind: 'stone' },
      { label: 'Berries', value: player.berries, kind: 'berries' },
    ];
    ctx.font = 'bold 16px sans-serif';
    let x = VIEW.width - 18;
    ctx.textAlign = 'right';
    for (const slot of slots) {
      ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
      const w = 128;
      ctx.fillRect(x - w, VIEW.height - 92, w, 34);
      this.drawResourceIcon(x - w + 16, VIEW.height - 75, slot.kind);
      ctx.fillStyle = '#f5e9c8';
      ctx.fillText(`${slot.label} ${slot.value}`, x - 12, VIEW.height - 69);
      x -= w + 10;
    }
    // Build hints.
    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#cdd7e4';
    ctx.fillText('1 Campfire (5 wood, 3 stone)   2 Palisade (4 wood)   B place   F shout   E gather', VIEW.width - 18, VIEW.height - 24);

    // Recent messages, above the health bar.
    ctx.textAlign = 'left';
    ctx.font = '14px sans-serif';
    world.messages.slice(0, 3).forEach((message, i) => {
      const age = world.time - message.at;
      if (age > 5) return;
      ctx.fillStyle = `rgba(245, 233, 200, ${1 - age / 5})`;
      ctx.fillText(message.text, 18, VIEW.height - 128 - i * 20);
    });

    // Selected build chip.
    if (world.selectedBuild) {
      const spec = BUILD[world.selectedBuild];
      ctx.fillStyle = 'rgba(10, 14, 24, 0.8)';
      ctx.fillRect(VIEW.width / 2 - 150, VIEW.height - 40, 300, 26);
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Placing ${spec.name} — click near the warden or press B`, VIEW.width / 2, VIEW.height - 22);
    }
  }

  /** A tiny drawn icon for an inventory slot: a log, a stone, a berry cluster. */
  drawResourceIcon(x, y, kind) {
    const { ctx } = this;
    if (kind === 'wood') {
      ctx.fillStyle = '#8a6a42';
      ctx.fillRect(x - 9, y - 4, 18, 8);
      ctx.fillStyle = '#c9a06a';
      ctx.beginPath();
      ctx.arc(x + 9, y, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'stone') {
      ctx.fillStyle = '#9a9aa2';
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 6);
      ctx.lineTo(x, y - 8);
      ctx.lineTo(x + 8, y + 6);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#c0392b';
      ctx.beginPath();
      ctx.arc(x - 5, y + 2, 4, 0, Math.PI * 2);
      ctx.arc(x + 5, y + 2, 4, 0, Math.PI * 2);
      ctx.arc(x, y - 5, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawBar(x, y, width, height, fraction, color, label) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
    ctx.fillRect(x - 4, y - 4, width + 8, height + 8);
    ctx.fillStyle = '#2b2f38';
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width * clamp(fraction, 0, 1), height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${label} ${Math.ceil(fraction * 100)}`, x + 6, y + height - 4);
  }

  drawTitle(world) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(6, 10, 22, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('EMBERFALL VALE', VIEW.width / 2, 190);
    ctx.fillStyle = '#f5e9c8';
    ctx.font = 'italic 22px Georgia, serif';
    ctx.fillText('A warden. Three nights. One last ember.', VIEW.width / 2, 232);
    ctx.font = '17px sans-serif';
    ctx.fillStyle = '#e8e2cf';
    const lines = [
      'Gather wood, stone and wildberries by day. Raise a campfire before dark —',
      'its light is the only thing the wolves fear. Eat to stay strong.',
      'Survive until the dawn of Day 4 and the vale is yours.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 300 + i * 26));
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#cdd7e4';
    const controls = [
      'WASD / Arrows — move      E — gather      Q — eat berries',
      '1 — campfire (5 wood, 3 stone)      2 — palisade (4 wood)      B — place',
      'F — shout at wolves      Click — gather near / place a build      M — mute',
    ];
    controls.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 420 + i * 26));
    const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 350);
    ctx.fillStyle = `rgba(255, 210, 62, ${pulse})`;
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('Press ENTER or click to begin', VIEW.width / 2, 540);
    ctx.fillStyle = '#9aa5b5';
    ctx.font = '13px sans-serif';
    ctx.fillText('Original game — art, names and sounds made for this vale. No files are fetched; it plays offline.', VIEW.width / 2, 580);
  }

  drawEnd(world, won) {
    const { ctx } = this;
    ctx.fillStyle = won ? 'rgba(20, 40, 16, 0.72)' : 'rgba(30, 8, 10, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#ffd23e' : '#ff6b5e';
    ctx.font = 'bold 56px Georgia, serif';
    ctx.fillText(won ? 'THE VALE ENDURES' : 'THE VALE CLAIMS YOU', VIEW.width / 2, 250);
    ctx.fillStyle = '#f5e9c8';
    ctx.font = '20px Georgia, serif';
    ctx.fillText(
      won ? 'Dawn breaks on Day 4. The wolves are gone, the fire still burns.' : 'Night falls, and the ember gutters out.',
      VIEW.width / 2,
      296,
    );
    ctx.font = '17px sans-serif';
    ctx.fillStyle = '#e8e2cf';
    const { stats } = world;
    const lines = [
      `Nights survived: ${stats.daysSurvived} of ${DAYS_TO_WIN}`,
      `Gathered: ${stats.gathered} resources   •   Built: ${stats.built}   •   Berries eaten: ${stats.eaten}`,
      `Wolf bites taken: ${stats.bites}   •   Wolves scared off: ${stats.scared}`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 360 + i * 28));
    const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 350);
    ctx.fillStyle = `rgba(255, 210, 62, ${pulse})`;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Press R to play again', VIEW.width / 2, 500);
  }
}
