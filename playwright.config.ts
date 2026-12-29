import { defineConfig } from "@playwright/test";
import bcrypt from "bcryptjs";
import { CONTENT_DIR, PORT, TEST_PIN } from "./tests/e2e/helpers";

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: `test-results/${PORT}`,
  // Tests change the same two resumes, so they take turns.
  workers: 1,
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome", serviceWorkers: "block" },
  webServer: {
    // E2E_NO_BUILD and E2E_PORT let several runs share one build at the same time.
    command: `${process.env.E2E_NO_BUILD ? "" : "pnpm build && "}pnpm start --port ${PORT}`,
    url: `http://localhost:${PORT}/th`,
    timeout: 180_000,
    env: {
      PIN_HASH: Buffer.from(bcrypt.hashSync(TEST_PIN, 4)).toString("base64"),
      SESSION_SECRET: "test-only-secret",
      // Never the real content, whatever is in .env.local.
      CONTENT_DIR,
      BLOB_STORE_ID: "",
      BLOB_READ_WRITE_TOKEN: "",
    },
    reuseExistingServer: false,
  },
});
