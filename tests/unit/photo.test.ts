import { describe, expect, it } from "vitest";
import { firstCrop, MAX_ZOOM, moveCrop, photoSchema, zoomCrop, zoomOf } from "@/lib/photo";

const size = { width: 1200, height: 800 };

describe("cropping", () => {
  it("starts with the largest square", () => {
    expect(firstCrop(size)).toEqual({ x: 200, y: 0, side: 800 });
    expect(firstCrop({ width: 800, height: 1200 })).toEqual({ x: 0, y: 100, side: 800 });
  });

  it("zooms around the middle, and never past the limits", () => {
    const zoomed = zoomCrop(firstCrop(size), size, 2);
    expect(zoomed).toEqual({ x: 400, y: 200, side: 400 });
    expect(zoomOf(zoomed, size)).toBe(2);
    expect(zoomOf(zoomCrop(zoomed, size, 99), size)).toBe(MAX_ZOOM);
    expect(zoomCrop(zoomed, size, 0)).toEqual({ x: 200, y: 0, side: 800 });
  });

  it("never shows anything outside of the image", () => {
    const zoomed = zoomCrop(firstCrop(size), size, 2);
    expect(moveCrop(zoomed, size, 9, 9)).toEqual({ x: 800, y: 400, side: 400 });
    const corner = moveCrop(zoomed, size, -9, -9);
    expect(corner).toEqual({ x: 0, y: 0, side: 400 });
    expect(zoomCrop(corner, size, 1)).toEqual({ x: 0, y: 0, side: 800 });
  });

  it("only accepts JPEG data", () => {
    const ok = (photo: unknown) => photoSchema.safeParse({ photo }).success;
    expect(ok(null)).toBe(true);
    expect(ok("data:image/jpeg;base64,/9j/4AAQ")).toBe(true);
    expect(ok('data:image/jpeg;base64,/9j/4AAQ");x:url("http://a.example')).toBe(false);
    expect(ok("https://example.com/a.jpg")).toBe(false);
    expect(ok("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
  });
});
