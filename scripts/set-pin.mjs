// Sets the PIN for this computer, or with --vercel for the deployed app.
// The PIN itself is never stored or printed, only its hash.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import bcrypt from "bcryptjs";

if (!stdin.isTTY) {
  console.error("Run this in a terminal.");
  process.exit(1);
}

const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
const prompt = createInterface({ input: stdin, output: silent, terminal: true });
const ask = async (label) => {
  stdout.write(label);
  const answer = await prompt.question("");
  stdout.write("\n");
  return answer.trim();
};

const pin = await ask("PIN ใหม่ (ตัวเลข 8 หลักขึ้นไป พิมพ์แล้วจะไม่แสดง): ");
if (!/^\d{8,64}$/.test(pin)) {
  console.error("PIN ต้องเป็นตัวเลข 8 หลักขึ้นไป");
  process.exit(1);
}
if ((await ask("พิมพ์ PIN อีกครั้ง: ")) !== pin) {
  console.error("PIN สองครั้งไม่ตรงกัน");
  process.exit(1);
}
prompt.close();

const values = {
  PIN_HASH: Buffer.from(bcrypt.hashSync(pin, 12)).toString("base64"),
  SESSION_SECRET: randomBytes(32).toString("base64"),
};

if (process.argv.includes("--vercel")) {
  for (const [name, value] of Object.entries(values)) {
    const args = ["dlx", "vercel", "env", "add", name];
    args.push("--environment", "production", "--sensitive", "--force", "--yes");
    const { status } = spawnSync("pnpm", args, { input: value, stdio: ["pipe", "inherit", "inherit"] });
    if (status !== 0) process.exit(status ?? 1);
  }
  console.log("ตั้ง PIN บน Vercel แล้ว มีผลหลัง deploy ครั้งถัดไป");
} else {
  const file = ".env.local";
  const kept = (existsSync(file) ? readFileSync(file, "utf8") : "")
    .split("\n")
    .filter((line) => line && !/^(PIN_HASH|SESSION_SECRET)=/.test(line));
  const lines = Object.entries(values).map(([name, value]) => `${name}=${value}`);
  writeFileSync(file, [...kept, ...lines, ""].join("\n"), { mode: 0o600 });
  console.log("ตั้ง PIN สำหรับเครื่องนี้แล้ว (.env.local)");
}
