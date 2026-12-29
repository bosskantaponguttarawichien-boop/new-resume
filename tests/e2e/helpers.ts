import { expect, type BrowserContext } from "@playwright/test";

export const TEST_PIN = "13572468";

/** Sends the PIN as the given client, and returns the response status. */
export async function sendPin(context: BrowserContext, client: string, pin: string) {
  const response = await context.request.post("/api/session", {
    headers: { "x-forwarded-for": client },
    data: { pin },
  });
  return response.status();
}

export async function unlock(context: BrowserContext, client: string) {
  expect(await sendPin(context, client, TEST_PIN)).toBe(204);
}
