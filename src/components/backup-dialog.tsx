"use client";

import { useRef, useState } from "react";
import { MAX_BACKUP_BYTES, parseBackup, type Backup } from "@/lib/backup";
import { OFFLINE, problemOf, readJson, sendJson } from "@/lib/request";
import { THEMES } from "@/lib/themes";
import { Dialog, DialogButton, FileInput } from "./dialog";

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
      if (!response.ok) return problemOf(response, await readJson(response));
      download(JSON.stringify(await response.json(), null, 2));
      setMessage("สร้างไฟล์สำรองแล้ว อยู่ในโฟลเดอร์ดาวน์โหลด");
      return null;
    });

  const restore = () =>
    run(async () => {
      const response = await sendJson("PUT", "/api/backup", backup);
      if (!response.ok) return problemOf(response, await readJson(response));
      onRestored();
      return null;
    });

  async function pick(file: File) {
    setMessage("");
    setError("");
    const read = file.size <= MAX_BACKUP_BYTES ? parseBackup(await file.text()) : null;
    setBackup(read);
    if (!read) setError("ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอปนี้ หรือไฟล์เสีย");
  }

  return (
    <Dialog
      ref={dialogRef}
      title="สำรองข้อมูล"
      busy={busy}
      onClose={onClose}
      className="w-[min(24rem,calc(100vw-2rem))]"
    >
      <FileInput
        ref={inputRef}
        label="ไฟล์สำรอง"
        // Some phones do not know .json files, and would not let them be chosen.
        accept=".json,application/json,text/plain,application/octet-stream"
        onPick={(file) => void pick(file)}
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
        <DialogButton disabled={busy} onClick={() => dialogRef.current!.close()}>
          {backup ? "ยกเลิก" : "ปิด"}
        </DialogButton>
        {!backup && (
          <DialogButton disabled={busy} onClick={() => inputRef.current!.click()}>
            กู้คืนจากไฟล์
          </DialogButton>
        )}
        <DialogButton disabled={busy} onClick={() => void make()} strong={!backup}>
          {backup ? "สำรองฉบับตอนนี้" : "สร้างไฟล์สำรอง"}
        </DialogButton>
        {backup && (
          <DialogButton disabled={busy} onClick={() => void restore()} strong>
            {busy ? "รอสักครู่…" : "แทนที่ทั้งหมด"}
          </DialogButton>
        )}
      </div>
    </Dialog>
  );
}
