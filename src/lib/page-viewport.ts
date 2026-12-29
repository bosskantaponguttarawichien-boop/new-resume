import type { Viewport } from "next";
import { hasSession } from "./session";

/**
 * The bar at the top of a phone matches what is below it: the header, or the PIN screen.
 * "cover" draws the page behind the bars of the phone, where the browser allows it. The
 * safe-* classes in globals.css then keep everything clear of them.
 */
export async function pageViewport(): Promise<Viewport> {
  return { viewportFit: "cover", themeColor: (await hasSession()) ? "#172a3a" : "#e9edf0" };
}
