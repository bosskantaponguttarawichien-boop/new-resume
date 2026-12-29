import { z } from "zod";

/** Sharp enough for the largest place a theme has for it, 62 mm high. */
export const PHOTO_PIXELS = 720;
const MAX_LENGTH = 600_000;

/**
 * The photo as a square JPEG inside a data URL. It then comes with the page itself, so it is
 * there offline, goes away when the device is locked, and has no address of its own.
 */
export const photoSchema = z.object({
  photo: z
    .string()
    .max(MAX_LENGTH)
    .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/)
    .nullable(),
});
export type Photo = z.infer<typeof photoSchema>["photo"];

type Size = { width: number; height: number };
/** A square part of an image, in pixels of that image. */
export type Crop = { x: number; y: number; side: number };

export const MAX_ZOOM = 5;

const clamp = (value: number, max: number) => Math.min(Math.max(0, value), max);

/** The largest square, from the middle, and a bit higher in tall images: faces are up there. */
export function firstCrop({ width, height }: Size): Crop {
  const side = Math.min(width, height);
  return { x: (width - side) / 2, y: (height - side) / 4, side };
}

/** Moves by a part of the visible square; 1 is its whole width. */
export function moveCrop(crop: Crop, size: Size, right: number, down: number): Crop {
  return {
    side: crop.side,
    x: clamp(crop.x + right * crop.side, size.width - crop.side),
    y: clamp(crop.y + down * crop.side, size.height - crop.side),
  };
}

/** Zooms around the middle of the visible square. */
export function zoomCrop(crop: Crop, size: Size, zoom: number): Crop {
  const side = Math.min(size.width, size.height) / Math.min(Math.max(1, zoom), MAX_ZOOM);
  const shift = (crop.side - side) / 2;
  return {
    side,
    x: clamp(crop.x + shift, size.width - side),
    y: clamp(crop.y + shift, size.height - side),
  };
}

export const zoomOf = (crop: Crop, size: Size) => Math.min(size.width, size.height) / crop.side;
