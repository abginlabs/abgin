// The seeds of a dandelion, which sail on every breath of air. On a dark page they are fireflies, which glow and fade.

import { between, type Effect } from "../air.ts";

interface Seed {
  x: number;
  y: number;
  readonly size: number;
  readonly pick: number;
  readonly drift: number;
  readonly fall: number;
  time: number;
  readonly pace: number;
  /** What a throw still gives it, sideways and up, in pixels a second. */
  aside: number;
  lift: number;
}

export function seeds(light: readonly string[], dark: readonly string[]): Effect<Seed> {
  const seed = (x: number, y: number): Seed => ({
    x,
    y,
    size: between(8, 14),
    pick: Math.random(),
    drift: between(14, 46),
    fall: between(16, 34),
    time: between(0, 9),
    pace: between(0.8, 1.7),
    aside: 0,
    lift: 0,
  });
  return {
    many: 30,
    born: ({ width, height }, anywhere) =>
      seed(between(-160, width), anywhere ? between(0, height) : between(-60, 0.5 * height)),
    thrown: (x, y, { width }) => ({
      ...seed(x, y),
      drift: between(-24, 24),
      fall: between(26, 60),
      aside: (x / width - 0.5) * 300 + between(-90, 90),
      lift: between(220, 520),
    }),
    draw(seed, pen, { width, height, dark: night }, seconds) {
      const slower = Math.exp(-2.4 * seconds);
      seed.time += seconds * seed.pace;
      const sway = Math.sin(seed.time * 1.3);
      seed.x += (seed.drift + seed.aside + sway * 16) * seconds;
      seed.y += (seed.fall - seed.lift + Math.cos(seed.time * 2.1) * 10) * seconds;
      seed.aside *= slower;
      seed.lift *= slower;
      const { size } = seed;
      const colors = night ? dark : light;
      const paint = colors[Math.floor(seed.pick * colors.length)] as string;
      pen.save();
      pen.translate(seed.x, seed.y);
      if (night) {
        const glow = pen.createRadialGradient(0, 0, 0, 0, 0, size);
        glow.addColorStop(0, paint);
        glow.addColorStop(0.18, paint);
        glow.addColorStop(0.3, paint.replace(")", " / 0.28)"));
        glow.addColorStop(1, paint.replace(")", " / 0)"));
        pen.globalAlpha = 0.25 + 0.75 * Math.max(0, Math.sin(seed.time * 2)) ** 2;
        pen.fillStyle = glow;
        pen.fillRect(-size, -size, size * 2, size * 2);
      } else {
        pen.rotate(sway * 0.35);
        pen.strokeStyle = pen.fillStyle = paint;
        pen.lineWidth = 0.8;
        pen.beginPath();
        pen.moveTo(0, size * 0.8);
        pen.lineTo(0, 0);
        for (let hair = -4; hair <= 4; hair++) {
          const turn = hair * 0.3;
          pen.moveTo(0, 0);
          pen.lineTo(Math.sin(turn) * size * 0.62, -Math.cos(turn) * size * 0.62);
        }
        pen.stroke();
        pen.beginPath();
        pen.ellipse(0, size * 0.95, 1.1, size * 0.18, 0, 0, 7);
        pen.fill();
      }
      pen.restore();
      return seed.y < height + 30 && seed.x < width + 60;
    },
  };
}
