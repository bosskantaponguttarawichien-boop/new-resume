"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { refreshOffline } from "./offline";
import { sendJson } from "./request";
import { LANGS } from "./resume";
import type { Settings } from "./themes";

const SAVE_AFTER_MS = 1000;

/** Settings are shared by both resume languages and saved in the order they were changed. */
export function useResumeSettings(initial: Settings) {
  const [settings, setSettings] = useState(initial);
  const [failed, setFailed] = useState(false);
  const latest = useRef(initial);
  const unsaved = useRef<Settings | null>(null);
  const sending = useRef<Promise<void> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const save = useCallback(() => {
    clearTimeout(timer.current);
    if (sending.current) return sending.current;
    if (!unsaved.current) return Promise.resolve();

    sending.current = (async () => {
      while (unsaved.current) {
        const next = unsaved.current;
        unsaved.current = null;
        const response = await sendJson("PUT", "/api/settings", next, { keepalive: true }).catch(() => null);
        setFailed(!response?.ok);
        if (!response?.ok) {
          unsaved.current ??= next;
          return;
        }
        if (!unsaved.current) LANGS.forEach((lang) => void refreshOffline(lang));
      }
    })().finally(() => {
      sending.current = null;
    });
    return sending.current;
  }, []);

  const isPending = useCallback(() => unsaved.current !== null || sending.current !== null, []);

  const update = useCallback((patch: Partial<Settings>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    unsaved.current = next;
    setSettings(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(save, SAVE_AFTER_MS);
  }, [save]);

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

  return { settings, update, failed, save, isPending };
}
