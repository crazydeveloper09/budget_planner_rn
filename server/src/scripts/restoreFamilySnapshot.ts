import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { Household, type HouseholdDoc } from "../models/Household.js";
import { User, type UserDoc } from "../models/User.js";
import { decrypt, readPassword, snapshotHash, unwrapBudgetKey } from "./budgetRecoveryCrypto.js";

dotenv.config({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

async function openSnapshot(household: HouseholdDoc, userId: string, password: string, source: "backup" | "target") {
  const label = source === "backup" ? "Kopia zapasowa" : "Baza docelowa";
  const snapshot = household.e2e;
  if (snapshot?.version !== 1 || !snapshot.ciphertext) throw new Error(`${label} — brak obsługiwanej zaszyfrowanej migawki.`);
  const wrap = snapshot.wraps?.find(item => item.kind === "user" && String(item.userId) === userId);
  if (!wrap) throw new Error(`${label} — brak zapisanego klucza dla loginu właściciela.`);

  const tryUnwrap = (secret: string) => {
    try {
      return unwrapBudgetKey(secret, wrap);
    } catch {
      return null;
    }
  };
  let key = tryUnwrap(password);
  if (!key && source === "backup" && process.stdin.isTTY) {
    const olderPassword = await readPassword("Kopia zapasowa — podaj poprzednie hasło właściciela (Enter, aby przerwać): ");
    if (olderPassword) key = tryUnwrap(olderPassword);
  }
  if (!key) throw new Error(`${label} — hasło nie otworzyło zapisanego klucza właściciela.`);

  const nonce = Buffer.from(snapshot.nonce, "hex");
  const ciphertext = Buffer.from(snapshot.ciphertext, "hex");
  let plaintext: Buffer;
  try {
    plaintext = decrypt(key, nonce, ciphertext);
  } catch {
    throw new Error(`${label} — hasło otworzyło klucz, ale klucz nie pasuje do migawki budżetu.`);
  }
  let data;
  try {
    data = JSON.parse(plaintext.toString("utf8"));
  } catch {
    throw new Error(`${label} — odszyfrowana migawka nie zawiera poprawnego JSON.`);
  }
  if (!Array.isArray(data?.entries) || !data.profile?.accountType) {
    throw new Error(`${label} — odszyfrowana migawka nie zawiera profilu i listy wpisów.`);
  }
  return { snapshot, key, hash: snapshotHash(nonce, ciphertext), data };
}

async function main() {
  const [id, login, option, expectedHash, ...extra] = process.argv.slice(2);
  if (!mongoose.isObjectIdOrHexString(id) || !login || extra.length ||
    (option !== undefined && (option !== "--apply" || !/^[a-f0-9]{64}$/.test(expectedHash ?? "")))) {
    throw new Error("Użycie: npm run budgets:restore-family -- <id-budżetu> <login-właściciela> [--apply <hash-z-podglądu>]");
  }
  const targetUri = process.env.MONGODB_URI || process.env.MONGO_URL;
  const backupUri = process.env.BUDGET_BACKUP_MONGODB_URI;
  if (!targetUri || !backupUri) throw new Error("Ustaw MONGODB_URI i BUDGET_BACKUP_MONGODB_URI.");

  const target = await mongoose.createConnection(targetUri, { autoCreate: false, autoIndex: false }).asPromise();
  const backup = await mongoose.createConnection(backupUri, { autoCreate: false, autoIndex: false }).asPromise();
  const targetBudgets = target.model<HouseholdDoc>("Household", Household.schema);
  const backupBudgets = backup.model<HouseholdDoc>("Household", Household.schema);
  const users = target.model<UserDoc>("User", User.schema);
  const [current, source, owner] = await Promise.all([
    targetBudgets.findById(id).lean(),
    backupBudgets.findById(id).lean(),
    users.findOne({ usernameLower: login.trim().toLowerCase(), role: "owner" }).select("_id").lean(),
  ]);
  if (!current || !source || current.accountType !== "family" || source.accountType !== "family" || !owner ||
    String(current.ownerId) !== String(owner._id) || String(source.ownerId) !== String(owner._id)) {
    throw new Error("Obie bazy muszą zawierać ten sam rodzinny budżet wskazanego właściciela.");
  }

  const password = await readPassword();
  if (!password) throw new Error("Podaj hasło właściciela.");
  const userId = String(owner._id);
  const to = await openSnapshot(current, userId, password, "target");
  const from = await openSnapshot(source, userId, password, "backup");
  if (from.data.profile.accountType !== "family") throw new Error("Migawka w kopii nie jest rodzinna.");
  if (to.data.profile.accountType === "family") throw new Error("Bieżąca migawka jest już rodzinna. Skrypt jej nie zastąpi.");
  if (!from.key.equals(to.key)) throw new Error("Migawki używają różnych kluczy. Automatyczne przywrócenie zostało przerwane.");

  const confirmationHash = snapshotHash(Buffer.from(to.hash, "hex"), Buffer.from(from.hash, "hex"));
  console.log(JSON.stringify({
    id,
    current: { type: to.data.profile.accountType, entries: to.data.entries.length, hash: to.hash },
    backup: { type: from.data.profile.accountType, entries: from.data.entries.length, hash: from.hash },
    confirmationHash,
  }, null, 2));
  if (option !== "--apply") return;
  if (expectedHash !== confirmationHash) {
    throw new Error("Nieaktualny hash potwierdzenia. Uruchom ponownie podgląd.");
  }

  const result = await targetBudgets.collection.updateOne(
    { _id: current._id, ownerId: owner._id, accountType: "family", "e2e.version": to.snapshot.version,
      "e2e.nonce": to.snapshot.nonce, "e2e.ciphertext": to.snapshot.ciphertext, "e2e.wraps": current.e2e?.wraps },
    { $set: { "e2e.version": from.snapshot.version, "e2e.nonce": from.snapshot.nonce,
      "e2e.ciphertext": from.snapshot.ciphertext, updatedAt: new Date() } },
  );
  if (result.modifiedCount !== 1) throw new Error("Docelowy budżet zmienił się od odczytu. Uruchom ponownie podgląd.");
  console.log("Przywrócono rodzinną migawkę.");
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error && error.name === "Error" ? error.message : "Operacja odzyskiwania nie powiodła się.");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
