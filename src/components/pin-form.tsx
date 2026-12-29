"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** The shortest PIN that scripts/set-pin.mjs accepts. */
const MIN_LENGTH = 8;
const MAX_LENGTH = 64;
/** How long the PIN was the last time this device was unlocked, to open without a button. */
const LENGTH_KEY = "pin-length";

const noSubscribe = () => () => {};
const knownLength = () => Number(window.localStorage.getItem(LENGTH_KEY)) || 0;

const KEY_CLASS =
  "grid size-18 touch-manipulation select-none place-items-center rounded-full text-[#172a3a] transition-colors duration-75";

export function PinForm() {
  // The ref has the PIN between two quick presses, before React has drawn the first.
  const typed = useRef("");
  const sending = useRef(false);
  const [length, setLength] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const expected = useSyncExternalStore(noSubscribe, knownLength, () => 0);

  const change = useCallback((pin: string) => {
    typed.current = pin;
    setLength(pin.length);
  }, []);

  const unlock = useCallback(async () => {
    const pin = typed.current;
    if (!pin || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    let message = "เชื่อมต่อไม่ได้ กรุณาตรวจอินเทอร์เน็ต";
    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (response.ok) {
        window.localStorage.setItem(LENGTH_KEY, String(pin.length));
        return window.location.reload();
      }
      // The PIN may have changed, and be longer now.
      if (response.status === 401) window.localStorage.removeItem(LENGTH_KEY);
      // The Vercel Firewall answers 429 without a JSON body.
      const body = await response.json().catch(() => null);
      message =
        body?.error ??
        (response.status === 429
          ? "ลองบ่อยเกินไป กรุณารอ 10 นาทีแล้วลองใหม่"
          : "เข้าไม่ได้ กรุณาลองใหม่");
    } catch {}
    navigator.vibrate?.(200);
    change("");
    setError(message);
    sending.current = false;
    setBusy(false);
  }, [change]);

  const press = useCallback(
    (digit: string) => {
      if (sending.current || typed.current.length >= MAX_LENGTH) return;
      setError("");
      change(typed.current + digit);
      if (typed.current.length === knownLength()) void unlock();
    },
    [change, unlock],
  );

  const erase = useCallback(() => {
    if (!sending.current) change(typed.current.slice(0, -1));
  }, [change]);

  useEffect(() => {
    // On a computer, the PIN can also be typed.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^[0-9]$/.test(event.key)) press(event.key);
      else if (event.key === "Backspace") erase();
      // Enter on a key that was reached with Tab presses that key.
      else if (event.key === "Enter" && !(event.target instanceof HTMLButtonElement)) void unlock();
      else return;
      if (event.key === "Backspace") event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [press, erase, unlock]);

  const digitKey = (digit: string) => (
    <button
      key={digit}
      type="button"
      onClick={() => press(digit)}
      className={`${KEY_CLASS} bg-[#eef2f5] text-3xl hover:bg-[#e1e8ed] active:bg-[#c3d0d9]`}
    >
      {digit}
    </button>
  );

  return (
    <main className="grid min-h-dvh place-items-center bg-white px-6 py-8 [@media(max-height:620px)]:py-3">
      <section aria-labelledby="pin-title" className="flex flex-col items-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG needs no resizing */}
        <img src="/icon.svg" alt="" width={64} height={64} />
        <h1 id="pin-title" className="mt-5 text-xl font-bold text-[#172a3a]">
          ใส่ PIN
        </h1>

        <div
          key={error}
          data-filled={length}
          className={`mt-6 flex max-w-64 flex-wrap justify-center gap-4 ${error ? "pin-shake" : ""} ${busy ? "animate-pulse" : ""}`}
        >
          {Array.from({ length: Math.max(expected || MIN_LENGTH, length) }, (_, i) => (
            <span
              key={i}
              className={`size-3.5 rounded-full border-2 ${i < length ? "border-[#172a3a] bg-[#172a3a]" : "border-[#8295a2]"}`}
            />
          ))}
        </div>
        <p className="sr-only" aria-live="polite">
          {busy ? "กำลังตรวจ" : length > 0 ? `ใส่แล้ว ${length} หลัก` : ""}
        </p>
        <p id="pin-error" role="alert" className="min-h-12 max-w-72 pt-4 text-center text-sm text-[#a3261f]">
          {error}
        </p>

        <div
          // Keeps the focus off the keys, so that Enter on the keyboard opens.
          onMouseDown={(event) => event.preventDefault()}
          className="mt-2 grid grid-cols-3 gap-x-6 gap-y-4"
        >
          {[..."123456789"].map(digitKey)}
          <button
            type="button"
            disabled={length === 0 || busy}
            onClick={() => void unlock()}
            className={`${KEY_CLASS} bg-[#172a3a] font-bold text-white hover:bg-[#274f68] disabled:invisible`}
          >
            เปิด
          </button>
          {digitKey("0")}
          <button
            type="button"
            aria-label="ลบ"
            disabled={length === 0 || busy}
            onClick={erase}
            className={`${KEY_CLASS} hover:bg-[#eef2f5] active:bg-[#c3d0d9] disabled:invisible`}
          >
            <svg aria-hidden viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8.500 5H20a1.500 1.500 0 0 1 1.500 1.500v11A1.500 1.500 0 0 1 20 19H8.500L2.500 12z" />
              <path d="M11.500 9.500l5 5M16.500 9.500l-5 5" />
            </svg>
          </button>
        </div>
      </section>
    </main>
  );
}
