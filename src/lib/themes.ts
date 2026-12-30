import { z } from "zod";
import { layoutSchema } from "./resume";

export const THEMES = {
  plain: "เรียบ",
  timeline: "เส้นเวลา",
  classic: "คลาสสิก",
  block: "บล็อกสี",
  capsule: "แคปซูล",
  mono: "ขาวดำ",
  tiles: "โมเสก",
};
export type ThemeName = keyof typeof THEMES;
/** The themes with two columns. The plain one is the page that the editor shows. */
export type ColumnTheme = Exclude<ThemeName, "plain">;

export const THEME_NAMES = Object.keys(THEMES) as ThemeName[];

/** Shared by both languages. */
export const settingsSchema = z.object({ theme: z.enum(THEME_NAMES), layout: layoutSchema.optional() });
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = { theme: "plain" };
