"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { refreshOffline } from "./offline";
import { LANGS } from "./resume";
import type { Settings, ThemeName } from "./themes";

/** Trying out a few themes in a row then saves only the last one. */
const SAVE_AFTER_MS = 1000;

/** The chosen theme. It shows at once and is saved a moment later, for every device. */
export function useTheme(settings: Settings) {
  const [theme, setTheme] = useState(settings.theme);
  const [failed, setFailed] = useState(false);
  const unsaved = useRef<ThemeName | null>(null);
  const sending = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const send = useCallback(async (chosen: ThemeName) => {
    const response = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: chosen } satisfies Settings),
      // Lets the request finish when the page is being closed.
      keepalive: true,
    }).catch(() => null);
    if (!response?.ok) unsaved.current ??= chosen;
    setFailed(!response?.ok);
    if (response?.ok) LANGS.forEach((lang) => void refreshOffline(lang));
    sending.current = null;
  }, []);

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    // One at a time, so that the last choice is also the last to arrive.
    await sending.current;
    const chosen = unsaved.current;
    if (!chosen) return;
    unsaved.current = null;
    sending.current = send(chosen);
    await sending.current;
  }, [send]);

  const isPending = useCallback(() => unsaved.current !== null || sending.current !== null, []);

  const choose = useCallback(
    (next: ThemeName) => {
      setTheme(next);
      unsaved.current = next;
      clearTimeout(timer.current);
      timer.current = setTimeout(save, SAVE_AFTER_MS);
    },
    [save],
  );

  useEffect(() => {
    const onLeave = () => void save();
    window.addEventListener("pagehide", onLeave);
    window.addEventListener("online", onLeave);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("pagehide", onLeave);
      window.removeEventListener("online", onLeave);
    };
  }, [save]);

  return { theme, choose, failed, save, isPending };
}
