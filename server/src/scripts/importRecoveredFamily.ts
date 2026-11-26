import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { Household } from "../models/Household.js";
import { User } from "../models/User.js";
import { decrypt, readPassword, snapshotHash, unwrapBudgetKey } from "./budgetRecoveryCrypto.js";

dotenv.config({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

const owners = new Map([["1/1813", "Martyna"], ["1/1814", "Maciej"], ["2/1865", "Martyna"]]);

type RecoveredEntry = {
  date: string; type: "expense" | "income"; name: string; category: string; amount: number;
  regular: boolean; localMemberId: number;
  source: { profileId: number };
};

async function main() {
  const [id, login, inputFile, option, expectedHash, ...extra] = process.argv.slice(2);
  if (!mongoose.isObjectIdOrHexString(id) || !login || !inputFile || extra.length ||
    (option !== undefined && (option !== "--apply" || !/^[a-f0-9]{64}$/.test(expectedHash ?? "")))) {
    throw new Error("Użycie: budgets:import-recovered -- <id> <login właściciela> <plik JSON> [--apply <hash>]");
  }
  const file = await readFile(inputFile);
  const recovered: RecoveredEntry[] = JSON.parse(file.toString("utf8"));
  if (!Array.isArray(recovered) || recovered.length !== 61) throw new Error("Oczekiwano pliku z 61 odzyskanymi wpisami.");
  const entries = recovered.map(row => {
    const ownerName = row.localMemberId === 0 ? null : owners.get(`${row.source?.profileId}/${row.localMemberId}`);
    if (ownerName === undefined || !/^2026-\d{2}-\d{2}$/.test(row.date) ||
      (row.type !== "income" && row.type !== "expense") || !Number.isFinite(row.amount) ||
      typeof row.name !== "string" || typeof row.category !== "string" || typeof row.regular !== "boolean") {
      throw new Error("Odzyskany wpis ma niepoprawne pola lub nieznane przypisanie.");
    }
    return { date: row.date, type: row.type, name: row.name, category: row.category, amount: row.amount,
      regular: false, ownerName };
  });
  if (new Set(entries.map(row => JSON.stringify([row.date,row.type,row.name,row.category,row.amount]))).size !== entries.length) {
    throw new Error("Plik zawiera zduplikowane wpisy.");
  }

  const uri = process.env.MONGODB_URI || process.env.MONGO_URL;
  if (!uri) throw new Error("Ustaw MONGODB_URI albo MONGO_URL.");
  await mongoose.connect(uri, { autoCreate: false, autoIndex: false });
  const owner = await User.findOne({ usernameLower: login.trim().toLowerCase(), role: "owner" }).select("_id").lean();
  const budget = owner && await Household.findOne({ _id: id, ownerId: owner._id, accountType: "family" }).lean();
  const envelope = budget?.e2e;
  if (!budget || !owner || !envelope?.ciphertext || envelope.version !== 1) {
    throw new Error("Nie znaleziono zaszyfrowanego budżetu rodzinnego tego właściciela.");
  }
  const wrap = envelope.wraps?.find(item => item.kind === "user" && String(item.userId) === String(owner._id));
  if (!wrap) throw new Error("Brak klucza właściciela.");
  const password = await readPassword();
  if (!password) throw new Error("Podaj hasło właściciela budżetu.");
  let key: Buffer;
  let current;
  const nonce = Buffer.from(envelope.nonce, "hex");
  const ciphertext = Buffer.from(envelope.ciphertext, "hex");
  try {
    key = unwrapBudgetKey(password, wrap);
    current = JSON.parse(decrypt(key, nonce, ciphertext).toString("utf8"));
  } catch {
    throw new Error("Nie można odszyfrować bieżącej migawki hasłem właściciela.");
  }
  // This is a one-time repair of the verified test snapshot.
  const currentHash = snapshotHash(nonce, ciphertext);
  if (current.profile?.accountType !== "personal" || current.profile?.name !== "Test" || current.entries?.length !== 2 ||
    currentHash !== "9a036194fe773c8e465b9ff260991d5792cb5d2c37e66479310f64bfc82f7019") {
    throw new Error("Migawka docelowa różni się od sprawdzonego zapisu testowego. Import został zatrzymany.");
  }

  const people = budget.people.map(person => ({
    name: person.name, role: person.role, dailySaldo: person.dailySaldo, salary: person.salary,
  }));
  for (const name of new Set(owners.values())) {
    if (!people.some(person => person.name === name)) people.push({ name, role: "family", dailySaldo: null, salary: null });
  }
  for (const name of new Set(owners.values())) {
    if (people.filter(person => person.name === name && person.role === "family").length !== 1) {
      throw new Error("Przypisanie w chmurze jest niejednoznaczne.");
    }
  }
  const payload = {
    profile: { name: budget.name, accountType: "family", currency: "PLN", dailySaldo: budget.dailySaldo },
    people,
    entries: entries.map(row => ({
      ...row,
      ownerIndex: row.ownerName === null ? undefined : people.findIndex(person => person.name === row.ownerName),
    })),
  };
  const confirmationHash = createHash("sha256").update(id).update(currentHash).update(JSON.stringify(payload)).digest("hex");
  console.log(JSON.stringify({
    budgetId: id, currency: "PLN", entries: entries.length, replacedTestEntries: current.entries.length,
    assignments: { shared: entries.filter(row => !row.ownerName).length,
      Martyna: entries.filter(row => row.ownerName === "Martyna").length,
      Maciej: entries.filter(row => row.ownerName === "Maciej").length },
    confirmationHash,
  }, null, 2));
  if (option !== "--apply") return;
  if (expectedHash !== confirmationHash) throw new Error("Nieaktualny hash potwierdzenia.");
  const nextNonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nextNonce);
  const nextCiphertext = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final(), cipher.getAuthTag()]);
  const result = await Household.collection.updateOne(
    { _id: budget._id, ownerId: owner._id, accountType: "family", updatedAt: budget.updatedAt,
      "e2e.nonce": envelope.nonce, "e2e.ciphertext": envelope.ciphertext, "e2e.wraps": envelope.wraps },
    { $set: { "e2e.nonce": nextNonce.toString("hex"), "e2e.ciphertext": nextCiphertext.toString("hex"), updatedAt: new Date() } },
  );
  if (result.modifiedCount !== 1) throw new Error("Budżet zmienił się od odczytu. Uruchom ponownie podgląd.");
  console.log("Zaimportowano 61 rodzinnych wpisów.");
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error && error.name === "Error" ? error.message : "Import nie powiódł się.");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
