const WINDOW_MS = 10 * 60 * 1000;
export const MAX_ATTEMPTS = 5;

const attempts = new Map<string, { count: number; resetAt: number }>();

/**
 * Counts an attempt and says whether it may go ahead. Each server instance counts on its
 * own, so this only backs up the rate limit rule in the Vercel Firewall.
 */
export function takeAttempt(client: string, now = Date.now()): boolean {
  for (const [key, entry] of attempts) if (entry.resetAt <= now) attempts.delete(key);
  const entry = attempts.get(client) ?? { count: 0, resetAt: now + WINDOW_MS };
  entry.count++;
  attempts.set(client, entry);
  return entry.count <= MAX_ATTEMPTS;
}

export function clearAttempts(client: string) {
  attempts.delete(client);
}
