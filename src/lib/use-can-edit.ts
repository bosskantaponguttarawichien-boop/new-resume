import { useSyncExternalStore } from "react";

const CAN_EDIT = "(hover: hover) and (pointer: fine) and (min-width: 900px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(CAN_EDIT);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export const supportsDesktopEditor = () => window.matchMedia(CAN_EDIT).matches;

/** Whether this device has a mouse and room for the editor. */
export const useCanEdit = () =>
  useSyncExternalStore(
    subscribe,
    supportsDesktopEditor,
    () => false,
  );
