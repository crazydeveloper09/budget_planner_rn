import { createDecipheriv, createHash, pbkdf2Sync } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

export function decrypt(key: Buffer, nonce: Buffer, packed: Buffer) {
  if (nonce.length !== 12 || packed.length <= 16) throw new Error("Niepoprawny format szyfrogramu.");
  const cipher = createDecipheriv("aes-256-gcm", key, nonce);
  cipher.setAuthTag(packed.subarray(-16));
  return Buffer.concat([cipher.update(packed.subarray(0, -16)), cipher.final()]);
}

export async function readPassword(prompt = "Hasło do Budget Plannera: ") {
  if (!process.stdin.isTTY) {
    process.stdin.setEncoding("utf8");
    let password = "";
    for await (const chunk of process.stdin) password += chunk;
    return password.replace(/\r?\n$/, "");
  }
  const silentOutput = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const terminal = createInterface({ input: process.stdin, output: silentOutput, terminal: true, historySize: 0 });
  process.stderr.write(prompt);
  try {
    const controller = new AbortController();
    terminal.once("SIGINT", () => controller.abort());
    return await terminal.question("", { signal: controller.signal });
  } finally {
    terminal.close();
    process.stderr.write("\n");
  }
}

export function unwrapBudgetKey(password: string, wrap: { salt: string; wrappedDek: string }) {
  const packed = Buffer.from(wrap.wrappedDek, "hex");
  const kek = pbkdf2Sync(password, Buffer.from(wrap.salt, "hex"), 120_000, 32, "sha256");
  return decrypt(kek, packed.subarray(0, 12), packed.subarray(12));
}

export function snapshotHash(nonce: Buffer, ciphertext: Buffer) {
  return createHash("sha256").update(nonce).update(ciphertext).digest("hex");
}
