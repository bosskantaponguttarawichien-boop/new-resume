/** Chrome and Edge announce that the app can be installed; Safari only has its own menu. */
type InstallEvent = Event & { prompt: () => Promise<unknown> };

let waiting: InstallEvent | null = null;
const listeners = new Set<() => void>();

function set(event: InstallEvent | null) {
  waiting = event;
  listeners.forEach((listener) => listener());
}

export function listenForInstall() {
  const onPrompt = (event: Event) => {
    event.preventDefault();
    set(event as InstallEvent);
  };
  const onInstalled = () => set(null);
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export const subscribeInstall = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const canInstall = () => waiting !== null;

export async function install() {
  const event = waiting;
  // The browser lets each announcement be used once.
  set(null);
  await event?.prompt();
}
