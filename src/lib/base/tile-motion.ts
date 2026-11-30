import { cssTime } from "./css-time.ts";
import { motion } from "./motion-queue.ts";

export const SHRUNK = 0.92;
export const STAGGER_MS = 16;
export const MAX_STAGGER_MS = 64;

export function staggerOf(index: number): number {
  return Math.min(Math.max(0, index) * STAGGER_MS, MAX_STAGGER_MS);
}

export function shrinkFrames(reduce: boolean): Keyframe[] {
  return reduce
    ? [{ opacity: 1 }, { opacity: 0 }]
    : [
        { opacity: 1, scale: "1" },
        { opacity: 0, scale: String(SHRUNK) },
      ];
}

export function expandFrames(reduce: boolean): Keyframe[] {
  return reduce
    ? [{ opacity: 0 }, { opacity: 1 }]
    : [
        { opacity: 0, scale: String(SHRUNK) },
        { opacity: 1, scale: "1" },
      ];
}

export function tileRoot(tile: HTMLElement): HTMLElement {
  return tile.querySelector<HTMLElement>(":scope > [data-tile-root]") ?? tile;
}

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function shrinkOut(tiles: readonly HTMLElement[], options: { fadeOnly?: boolean } = {}): Animation[] {
  const reduce = reduced() || !!options.fadeOnly;
  const timing = {
    duration: cssTime(token("--duration-short3")),
    easing: token("--ease-emphasized-accelerate"),
    fill: "forwards" as const,
  };
  const animations = tiles.map((tile, i) =>
    tile.animate(shrinkFrames(reduce), { ...timing, delay: reduce ? 0 : staggerOf(i) }),
  );
  void motion.input(animations);
  return animations;
}

let frame: CSSNumberish | null = null;
let inFrame = 0;

export function expandIn(tile: HTMLElement): Animation {
  const now = document.timeline.currentTime;
  if (now !== frame) {
    frame = now;
    inFrame = 0;
  }
  const reduce = reduced();
  const animation = tile.animate(expandFrames(reduce), {
    duration: cssTime(token(reduce ? "--duration-short4" : "--duration-medium2")),
    easing: token("--ease-emphasized-decelerate"),
    delay: reduce ? 0 : staggerOf(inFrame++),
    fill: "backwards",
  });
  void motion.input([animation]);
  return animation;
}
