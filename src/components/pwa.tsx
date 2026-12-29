"use client";

import { useEffect, useSyncExternalStore } from "react";
import { listenForInstall } from "@/lib/install";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Sets up the installed app, and says when there is no internet. */
export function Pwa() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );

  useEffect(() => {
    // Not while developing: kept files would hide changes.
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(console.error);
    }
    return listenForInstall();
  }, []);

  return (
    <p
      aria-live="polite"
      className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-20 pb-[env(safe-area-inset-bottom)] text-center text-sm text-white empty:hidden bg-[#172a3a]"
    >
      {online ? null : <span className="block px-4 py-2">ออฟไลน์อยู่ กำลังแสดงฉบับที่เก็บไว้ในเครื่องนี้</span>}
    </p>
  );
}
