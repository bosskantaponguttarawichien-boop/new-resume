"use client";

import { useState, type FormEvent } from "react";

export function PinForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const pin = new FormData(form).get("pin");
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (response.ok) return window.location.reload();
      // The Vercel Firewall answers 429 without a JSON body.
      const body = await response.json().catch(() => null);
      setError(
        body?.error ??
          (response.status === 429
            ? "ลองบ่อยเกินไป กรุณารอ 10 นาทีแล้วลองใหม่"
            : "เข้าไม่ได้ กรุณาลองใหม่"),
      );
      form.reset();
    } catch {
      setError("เชื่อมต่อไม่ได้ กรุณาตรวจอินเทอร์เน็ต");
    }
    setBusy(false);
  }

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <form
        onSubmit={unlock}
        className="w-full max-w-xs rounded-xl bg-white p-6 shadow-[0_4px_24px_rgb(23_42_58/0.12)]"
      >
        <label htmlFor="pin" className="block text-lg font-bold text-[#172a3a]">
          ใส่ PIN เพื่อเปิด Resume
        </label>
        <input
          id="pin"
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          required
          maxLength={64}
          autoFocus
          aria-describedby="pin-error"
          className="mt-4 w-full rounded-md border border-[#8295a2] px-3 py-3 text-center text-xl tracking-[0.3em]"
        />
        <p id="pin-error" role="alert" className="min-h-6 pt-2 text-sm text-[#a3261f]">
          {error}
        </p>
        <button
          type="submit"
          disabled={busy}
          className="mt-2 w-full rounded-md bg-[#172a3a] px-4 py-3 font-bold text-white hover:bg-[#274f68] disabled:opacity-50"
        >
          {busy ? "กำลังตรวจ…" : "เปิด"}
        </button>
      </form>
    </main>
  );
}
