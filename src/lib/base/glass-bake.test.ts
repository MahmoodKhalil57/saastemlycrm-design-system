import { describe, expect, it } from "vite-plus/test";
import { bakedFilterMarkup, mapImageSvg, mapPixels } from "./glass-bake.ts";

describe("glass-bake", () => {
  it("draws the map at device pixels covering the element", () => {
    expect(mapPixels({ width: 56, height: 714.5, scale: 2 })).toEqual({ width: 112, height: 1429 });
    expect(mapPixels({ width: 10.2, height: 3, scale: 1.5 })).toEqual({ width: 16, height: 5 });
  });

  it("filters a rect the element's size in a view of whole device pixels", () => {
    const svg = mapImageSvg("<feFlood/>", { width: 10.2, height: 3, scale: 1.5 });
    expect(svg).toContain('width="16" height="5" viewBox="0 0 10.666666666666666 3.3333333333333335"');
    expect(svg).toContain('<rect width="10.2" height="3" filter="url(#map)"/>');
    expect(svg).toContain("<feFlood/></filter>");
  });

  it("places the map over the same user-space area it was drawn for", () => {
    const filter = bakedFilterMarkup("id", "blob:x", "<feDisplacementMap/>", { width: 10.2, height: 3, scale: 1.5 });
    expect(filter).toContain(
      '<feImage href="blob:x" x="0" y="0" width="10.666666666666666" height="3.3333333333333335"',
    );
    expect(filter).toContain('result="baked-map"/><feDisplacementMap/></filter>');
  });
});
