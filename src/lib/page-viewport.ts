import type { Viewport } from "next";
import { hasSession } from "./session";

/** The bar at the top of a phone matches what is below it: the header, or the PIN screen. */
export async function pageViewport(): Promise<Viewport> {
  return { themeColor: (await hasSession()) ? "#172a3a" : "#ffffff" };
}
