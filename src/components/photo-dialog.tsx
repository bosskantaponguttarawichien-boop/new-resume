"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  firstCrop,
  MAX_ZOOM,
  moveCrop,
  PHOTO_PIXELS,
  zoomCrop,
  zoomOf,
  type Crop,
  type Photo,
} from "@/lib/photo";

/** Below this, the photo looks blurred on paper. */
const SHARP_PIXELS = 300;

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-0.05, 0],
  ArrowRight: [0.05, 0],
  ArrowUp: [0, -0.05],
  ArrowDown: [0, 0.05],
};

type Picked = { image: HTMLImageElement; width: number; height: number };

async function read(file: File): Promise<Picked> {
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
  } catch (error) {
    URL.revokeObjectURL(image.src);
    throw error;
  }
  return { image, width: image.naturalWidth, height: image.naturalHeight };
}

/** Drawing it again also leaves out what cameras add to a file, such as the place. */
function draw({ image }: Picked, { x, y, side }: Crop) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PHOTO_PIXELS;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "white";
  context.fillRect(0, 0, PHOTO_PIXELS, PHOTO_PIXELS);
  context.imageSmoothingQuality = "high";
  context.drawImage(image, x, y, side, side, 0, 0, PHOTO_PIXELS, PHOTO_PIXELS);
  return canvas.toDataURL("image/jpeg", 0.85);
}

async function send(photo: Photo): Promise<string | null> {
  try {
    const response = await fetch("/api/photo", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ photo }),
    });
    if (response.ok) return null;
    const answer = await response.json().catch(() => null);
    return answer?.error ?? `server ตอบ ${response.status}`;
  } catch {
    return "เชื่อมต่อไม่ได้ กรุณาตรวจอินเทอร์เน็ต";
  }
}

/** Picks, crops, replaces and removes the photo. */
export function PhotoDialog({
  photo,
  onSaved,
  onClose,
}: {
  photo: Photo;
  onSaved: (photo: Photo) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [picked, setPicked] = useState<Picked | null>(null);
  const [crop, setCrop] = useState<Crop>({ x: 0, y: 0, side: 1 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => dialogRef.current!.showModal(), []);
  useEffect(() => () => {
    if (picked) URL.revokeObjectURL(picked.image.src);
  }, [picked]);

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setError("");
    try {
      const next = await read(file);
      setCrop(firstCrop(next));
      setPicked(next);
    } catch {
      setError("เปิดรูปนี้ไม่ได้ กรุณาใช้ไฟล์ JPG หรือ PNG");
    }
    // Choosing the same file again has to count as a change.
    input.value = "";
  }

  async function save(next: Photo) {
    setBusy(true);
    setError("");
    const problem = await send(next);
    setBusy(false);
    if (problem) return setError(`บันทึกรูปไม่สำเร็จ (${problem})`);
    onSaved(next);
    dialogRef.current!.close();
  }

  function remove() {
    if (window.confirm("ลบรูปนี้เลยไหม ถ้าจะใช้อีกต้องเลือกไฟล์ใหม่")) void save(null);
  }

  /** One finger or the mouse moves the photo, two fingers also zoom it. */
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const known = pointers.current;
    const before = known.get(event.pointerId);
    if (!before || !picked) return;
    const now = { x: event.clientX, y: event.clientY };
    const other = [...known].find(([id]) => id !== event.pointerId)?.[1];
    known.set(event.pointerId, now);

    const width = frameRef.current!.clientWidth * known.size;
    const distance = (a: typeof now, b: typeof now) => Math.hypot(a.x - b.x, a.y - b.y);
    const spread = other ? distance(now, other) / (distance(before, other) || 1) : 1;
    setCrop((current) => {
      const moved = moveCrop(current, picked, (before.x - now.x) / width, (before.y - now.y) / width);
      return zoomCrop(moved, picked, zoomOf(moved, picked) * spread);
    });
  }

  const forget = (event: PointerEvent) => void pointers.current.delete(event.pointerId);

  function onKeyDown(event: KeyboardEvent) {
    const step = ARROWS[event.key];
    if (!step || !picked) return;
    event.preventDefault();
    setCrop((current) => moveCrop(current, picked, ...step));
  }

  const percent = (pixels: number) => `${(pixels / crop.side) * 100}%`;
  const quiet = "min-h-11 rounded-md border border-[#8295a2] px-4 hover:bg-[#eef2f5] disabled:opacity-50";
  const strong =
    "min-h-11 rounded-md bg-[#172a3a] px-4 font-bold text-white hover:bg-[#274f68] disabled:opacity-50";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="photo-title"
      onClose={onClose}
      onCancel={(event) => busy && event.preventDefault()}
      className="no-print m-auto w-[min(22rem,calc(100vw-2rem))] rounded-xl p-5 text-sm text-[#172a3a] backdrop:bg-[#172a3a]/60"
    >
      <h2 id="photo-title" className="text-lg font-bold">
        รูปใน resume
      </h2>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-label="ไฟล์รูป"
        onChange={(event) => void pick(event)}
        className="sr-only"
        tabIndex={-1}
      />

      {picked ? (
        <>
          <div
            ref={frameRef}
            role="group"
            tabIndex={0}
            aria-label="เลื่อนรูป ใช้ปุ่มลูกศรได้"
            onKeyDown={onKeyDown}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            }}
            onPointerMove={onPointerMove}
            onPointerUp={forget}
            onPointerCancel={forget}
            className="relative mx-auto mt-4 aspect-square w-full max-w-72 cursor-move touch-none select-none overflow-hidden rounded-md bg-[#e9edf0]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a file from this device */}
            <img
              src={picked.image.src}
              alt=""
              draggable={false}
              className="pointer-events-none absolute max-w-none"
              style={{
                width: percent(picked.width),
                height: percent(picked.height),
                left: percent(-crop.x),
                top: percent(-crop.y),
              }}
            />
            {/* Themes with a round photo cut off the corners. */}
            <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_9999px_rgb(255_255_255/0.45)] ring-2 ring-white" />
          </div>
          <label className="mt-4 flex items-center gap-3">
            ซูม
            <input
              type="range"
              min={1}
              max={MAX_ZOOM}
              step={0.01}
              value={zoomOf(crop, picked)}
              onChange={(event) => setCrop(zoomCrop(crop, picked, Number(event.target.value)))}
              className="h-11 flex-1 accent-[#172a3a]"
            />
          </label>
          <p className="text-[#355a70]">
            {crop.side < SHARP_PIXELS
              ? "ส่วนที่เลือกเล็กไป รูปอาจไม่ชัดตอนพิมพ์"
              : "ลากให้ใบหน้าอยู่กลางวงกลม บางธีมจะเห็นมุมหรือตัดข้างออก"}
          </p>
        </>
      ) : photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- it is a data URL
        <img src={photo} alt="รูปที่ใช้อยู่" className="mx-auto mt-4 size-48 rounded-full" />
      ) : (
        <p className="mt-3">เลือกรูปที่เห็นหน้าชัด แล้วครอบให้พอดีในขั้นต่อไป</p>
      )}

      <p role="alert" className="min-h-6 pt-2 text-[#a3261f]">
        {error}
      </p>
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        {photo && !picked && (
          <button type="button" disabled={busy} onClick={remove} className={`${quiet} mr-auto`}>
            ลบรูป
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => dialogRef.current!.close()}
          className={quiet}
        >
          ยกเลิก
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current!.click()}
          className={picked ? quiet : strong}
        >
          {picked || photo ? "เลือกรูปใหม่" : "เลือกรูป"}
        </button>
        {picked && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void save(draw(picked, crop))}
            className={strong}
          >
            {busy ? "กำลังบันทึก…" : "ใช้รูปนี้"}
          </button>
        )}
      </div>
    </dialog>
  );
}
