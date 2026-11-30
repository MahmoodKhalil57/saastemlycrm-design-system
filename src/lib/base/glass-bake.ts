import { WorkQueue } from "./work-queue.ts";

const SVG = "http://www.w3.org/2000/svg";

export interface MapSize {
  width: number;
  height: number;
  scale: number;
}

export function mapPixels(size: MapSize): { width: number; height: number } {
  return { width: Math.ceil(size.width * size.scale), height: Math.ceil(size.height * size.scale) };
}

export function mapImageSvg(primitives: string, size: MapSize): string {
  const pixels = mapPixels(size);
  const view = `0 0 ${pixels.width / size.scale} ${pixels.height / size.scale}`;
  return (
    `<svg xmlns="${SVG}" width="${pixels.width}" height="${pixels.height}" viewBox="${view}">` +
    `<filter id="map" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">${primitives}</filter>` +
    `<rect width="${size.width}" height="${size.height}" filter="url(#map)"/></svg>`
  );
}

export function bakedFilterMarkup(id: string, href: string, displacement: string, size: MapSize): string {
  const pixels = mapPixels(size);
  return (
    `<filter xmlns="${SVG}" id="${id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">` +
    `<feImage href="${href}" x="0" y="0" width="${pixels.width / size.scale}" height="${pixels.height / size.scale}" preserveAspectRatio="none" result="baked-map"/>` +
    displacement +
    `</filter>`
  );
}

const queue = new WorkQueue<string>({ consumers: 1 });
const baked = new Map<string, Promise<string | null>>();
let defs: SVGSVGElement | null = null;
let count = 0;

function host(): SVGSVGElement {
  if (defs?.isConnected) return defs;
  defs = document.createElementNS(SVG, "svg");
  defs.setAttribute("aria-hidden", "true");
  defs.setAttribute("width", "0");
  defs.setAttribute("height", "0");
  defs.style.position = "absolute";
  document.body.append(defs);
  return defs;
}

async function render(source: SVGFilterElement, size: MapSize): Promise<string | null> {
  const last = source.lastElementChild;
  if (last?.localName !== "feDisplacementMap" || typeof OffscreenCanvas === "undefined") return null;
  const primitives = [...source.children]
    .slice(0, -1)
    .map((node) => node.outerHTML)
    .join("");
  const image = new Image();
  image.src = "data:image/svg+xml," + encodeURIComponent(mapImageSvg(primitives, size));
  await image.decode();
  const pixels = mapPixels(size);
  const canvas = new OffscreenCanvas(pixels.width, pixels.height);
  canvas.getContext("2d")!.drawImage(image, 0, 0, pixels.width, pixels.height);
  const href = URL.createObjectURL(await canvas.convertToBlob({ type: "image/png" }));
  const displacement = last.cloneNode() as Element;
  displacement.setAttribute("in2", "baked-map");
  const id = `baked-${source.id}-${++count}`;
  const filter = new DOMParser().parseFromString(
    bakedFilterMarkup(id, href, displacement.outerHTML, size),
    "image/svg+xml",
  ).documentElement;
  host().append(document.importNode(filter, true));
  return id;
}

export function bakeDisplacement(sourceId: string, size: MapSize): Promise<string | null> {
  const key = `${sourceId}:${size.width}x${size.height}@${size.scale}`;
  let id = baked.get(key);
  if (!id) {
    id = new Promise<string | null>((done) => {
      void queue
        .push(key, async () => {
          const source = document.getElementById(sourceId);
          done(source instanceof SVGFilterElement ? await render(source, size) : null);
        })
        .catch(() => done(null));
    });
    baked.set(key, id);
  }
  return id;
}
