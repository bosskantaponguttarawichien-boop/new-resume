"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { MAX_BACKUP_BYTES, parseBackup, type Backup } from "@/lib/backup";
import { THEMES } from "@/lib/themes";

async function answerOf(response: Response) {
  const answer = await response.json().catch(() => null);
  return answer?.error ?? `server ตอบ ${response.status}`;
}

const OFFLINE = "เชื่อมต่อไม่ได้ กรุณาตรวจอินเทอร์เน็ต";

/** The day here, not in UTC, as 2026-12-31. */
const today = () => new Date().toLocaleDateString("sv-SE");

function download(text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  link.download = `resume-backup-${today()}.json`;
  link.click();
  // Some browsers only start reading the file a moment later.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Saves everything to a file, and brings it back from one. */
export function BackupDialog({
  saveFirst,
  onRestored,
  onClose,
}: {
  /** Resolves to whether the server has every change made here. */
  saveFirst: () => Promise<boolean>;
  onRestored: () => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => dialogRef.current!.showModal(), []);

  /** Runs one step at a time. A step returns what went wrong, or null. */
  async function run(step: () => Promise<string | null>) {
    setBusy(true);
    setError("");
    setMessage("");
    const problem = await step().catch(() => OFFLINE);
    setBusy(false);
    if (problem) setError(problem);
  }

  const make = () =>
    run(async () => {
      if (!(await saveFirst())) {
        return "มีส่วนที่ยังบันทึกขึ้นเว็บไม่ได้ กรุณาบันทึกทั้งสองภาษาก่อนแล้วสำรองใหม่";
      }
      const response = await fetch("/api/backup");
      if (!response.ok) return answerOf(response);
      download(JSON.stringify(await response.json(), null, 2));
      setMessage("สร้างไฟล์สำรองแล้ว อยู่ในโฟลเดอร์ดาวน์โหลด");
      return null;
    });

  const restore = () =>
    run(async () => {
      const response = await fetch("/api/backup", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(backup),
      });
      if (!response.ok) return answerOf(response);
      onRestored();
      return null;
    });

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setMessage("");
    setError("");
    const read = file.size <= MAX_BACKUP_BYTES ? parseBackup(await file.text()) : null;
    setBackup(read);
    if (!read) setError("ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอปนี้ หรือไฟล์เสีย");
    // Choosing the same file again has to count as a change.
    input.value = "";
  }

  const quiet = "min-h-11 rounded-md border border-[#8295a2] px-4 hover:bg-[#eef2f5] disabled:opacity-50";
  const strong =
    "min-h-11 rounded-md bg-[#172a3a] px-4 font-bold text-white hover:bg-[#274f68] disabled:opacity-50";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="backup-title"
      onClose={onClose}
      onCancel={(event) => busy && event.preventDefault()}
      className="no-print m-auto w-[min(24rem,calc(100vw-2rem))] rounded-xl p-5 text-sm text-[#172a3a] backdrop:bg-[#172a3a]/60"
    >
      <h2 id="backup-title" className="text-lg font-bold">
        สำรองข้อมูล
      </h2>
      <input
        ref={inputRef}
        type="file"
        // Some phones do not know .json files, and would not let them be chosen.
        accept=".json,application/json,text/plain,application/octet-stream"
        aria-label="ไฟล์สำรอง"
        onChange={(event) => void pick(event)}
        className="sr-only"
        tabIndex={-1}
      />

      {backup ? (
        <>
          <p className="mt-3 font-bold">ใช้ไฟล์นี้แทนข้อมูลตอนนี้ทั้งหมดไหม</p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-[#355a70]">สำรองเมื่อ</dt>
            <dd>
              {new Date(backup.savedAt).toLocaleString("th-TH", {
                dateStyle: "long",
                timeStyle: "short",
              })}
            </dd>
            <dt className="text-[#355a70]">ชื่อ</dt>
            <dd>{backup.resumes.th.name || "-"}</dd>
            <dt className="text-[#355a70]">ธีม</dt>
            <dd>{THEMES[backup.settings.theme]}</dd>
            <dt className="text-[#355a70]">รูป</dt>
            <dd>{backup.photo ? "มี" : "ไม่มี"}</dd>
          </dl>
          <p className="mt-3 rounded-md bg-[#fff3d6] p-3 text-[#4a3510]">
            resume ทั้งสองภาษา ธีม และรูปที่ใช้อยู่จะถูกแทนที่ และย้อนกลับไม่ได้
            ถ้ายังไม่ได้สำรองฉบับตอนนี้ ให้สำรองก่อน
          </p>
        </>
      ) : (
        <>
          <p className="mt-3">
            ได้ไฟล์เดียวที่มี resume ทั้งสองภาษา ธีม และรูป ใช้กู้คืนได้ถ้าข้อมูลหายหรือแก้ผิด
          </p>
          <p className="mt-2 rounded-md bg-[#fff3d6] p-3 text-[#4a3510]">
            ไฟล์นี้เปิดดูได้โดยไม่ต้องใส่ PIN กรุณาเก็บไว้ในที่ส่วนตัว
          </p>
        </>
      )}

      <p role="status" className="empty:hidden pt-3">
        {message}
      </p>
      <p role="alert" className="empty:hidden pt-3 text-[#a3261f]">
        {error}
      </p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" disabled={busy} onClick={() => dialogRef.current!.close()} className={quiet}>
          {backup ? "ยกเลิก" : "ปิด"}
        </button>
        {!backup && (
          <button type="button" disabled={busy} onClick={() => inputRef.current!.click()} className={quiet}>
            กู้คืนจากไฟล์
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => void make()} className={backup ? quiet : strong}>
          {backup ? "สำรองฉบับตอนนี้" : "สร้างไฟล์สำรอง"}
        </button>
        {backup && (
          <button type="button" disabled={busy} onClick={() => void restore()} className={strong}>
            {busy ? "รอสักครู่…" : "แทนที่ทั้งหมด"}
          </button>
        )}
      </div>
    </dialog>
  );
}
