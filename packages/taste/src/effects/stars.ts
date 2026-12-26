// Stars: they come out one after the other, twinkle, and go again, and now and then one shoots across.

import { between, oneOf, type Effect, type Stage } from "../air.ts";

interface Star {
  x: number;
  y: number;
  readonly size: number;
  readonly light: string;
  readonly dark: string;
  /** How long it shows and how long it has, in seconds. */
  readonly lasts: number;
  time: number;
  /** Where a shooting star or a thrown one goes, in pixels a second; a star in the sky stays. */
  readonly right: number;
  down: number;
  readonly shoots: boolean;
}

/** One star in so many shoots. */
const RARE = 18;

export function stars(light: readonly string[], dark: readonly string[]): Effect<Star> {
  const star = (x: number, y: number): Star => ({
    x,
    y,
    size: 3 + 9 * Math.random() ** 2.2,
    light: oneOf(light),
    dark: oneOf(dark),
    lasts: between(1.2, 3.2),
    time: 0,
    right: 0,
    down: 0,
    shoots: false,
  });
  const shooting = ({ width, height }: Stage): Star => {
    const right = (Math.random() < 0.5 ? -1 : 1) * between(520, 760);
    return {
      ...star(right > 0 ? between(0, width * 0.5) : between(width * 0.5, width), between(0, height * 0.4)),
      size: between(2, 3),
      lasts: between(0.7, 1.1),
      right,
      down: Math.abs(right) * between(0.32, 0.5),
      shoots: true,
    };
  };
  return {
    many: 110,
    born: (stage, anywhere) => ({
      ...(Math.random() * RARE < 1 ? shooting(stage) : star(between(0, stage.width), between(0, stage.height))),
      // At the start they come out one after the other.
      time: anywhere ? -between(0, 1.6) : 0,
    }),
    thrown: (x, y, { width }) => ({
      ...star(x, y),
      size: between(4, 8),
      lasts: between(1, 1.6),
      right: (x / width - 0.5) * 220 + between(-40, 40),
      down: -between(140, 330),
    }),
    draw(star, pen, { dark: night }, seconds) {
      star.time += seconds;
      if (star.time <= 0) return true;
      const at = star.time / star.lasts;
      if (at >= 1) return false;
      star.x += star.right * seconds;
      star.y += star.down * seconds;
      if (star.down < 0) star.down *= Math.exp(-1.6 * seconds);
      const color = night ? star.dark : star.light;
      pen.save();
      pen.translate(star.x, star.y);
      if (star.shoots) {
        const speed = Math.hypot(star.right, star.down);
        const tail = Math.min(150, speed * star.time);
        const [x, y] = [(-star.right / speed) * tail, (-star.down / speed) * tail];
        const fade = pen.createLinearGradient(0, 0, x, y);
        fade.addColorStop(0, color);
        fade.addColorStop(1, color.replace(/(?: \/ [\d.]+)?\)$/, " / 0)"));
        pen.globalAlpha = Math.min(1, (1 - at) * 2.5);
        pen.strokeStyle = fade;
        pen.lineWidth = star.size * 0.7;
        pen.lineCap = "round";
        pen.beginPath();
        pen.moveTo(0, 0);
        pen.lineTo(x, y);
        pen.stroke();
      }
      // In and out once, with a quick shimmer on the way.
      const shine = Math.sin(at * Math.PI) * (0.82 + 0.18 * Math.sin(star.time * 9));
      const size = star.size * (star.shoots ? 1.6 : 0.4 + 0.6 * shine);
      const waist = size * 0.16;
      pen.globalAlpha = star.shoots ? pen.globalAlpha : shine;
      pen.fillStyle = color;
      pen.beginPath();
      pen.moveTo(0, -size);
      pen.quadraticCurveTo(waist, -waist, size * 0.8, 0);
      pen.quadraticCurveTo(waist, waist, 0, size);
      pen.quadraticCurveTo(-waist, waist, -size * 0.8, 0);
      pen.quadraticCurveTo(-waist, -waist, 0, -size);
      pen.fill();
      pen.restore();
      return true;
    },
  };
}
