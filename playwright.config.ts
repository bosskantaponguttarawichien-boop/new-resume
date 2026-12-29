import { defineConfig } from "@playwright/test";
import bcrypt from "bcryptjs";
import { TEST_PIN } from "./tests/e2e/helpers";

const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome" },
  webServer: {
    command: `pnpm build && pnpm start --port ${PORT}`,
    url: `http://localhost:${PORT}/th`,
    timeout: 180_000,
    env: {
      PIN_HASH: Buffer.from(bcrypt.hashSync(TEST_PIN, 4)).toString("base64"),
      SESSION_SECRET: "test-only-secret",
      // Always test against content/, whatever is in .env.local.
      BLOB_STORE_ID: "",
      BLOB_READ_WRITE_TOKEN: "",
    },
    reuseExistingServer: false,
  },
});
