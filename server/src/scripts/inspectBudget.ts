import { decrypt, readPassword, snapshotHash, unwrapBudgetKey } from "./budgetRecoveryCrypto.js";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { Household } from "../models/Household.js";
import { Receipt } from "../models/Receipt.js";
import { User } from "../models/User.js";

dotenv.config({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

async function main() {
  const [id, login, option, ...extra] = process.argv.slice(2);
  if (!mongoose.isObjectIdOrHexString(id) || extra.length || (option !== undefined && option !== "--receipts")) {
    throw new Error("Użycie: npm run budgets:inspect -- <id-budżetu> [login] [--receipts]");
  }
  const uri = process.env.MONGODB_URI || process.env.MONGO_URL;
  if (!uri) throw new Error("Ustaw MONGODB_URI albo MONGO_URL.");
  await mongoose.connect(uri, { autoCreate: false, autoIndex: false });
  const household = await Household.findById(id).select("name accountType entries e2e").lean();
  if (!household) throw new Error("Nie znaleziono budżetu.");

  const metadata = { id, name: household.name, accountType: household.accountType };
  const envelope = household.e2e;
  if (!envelope?.ciphertext) {
    const entries = household.entries.map(entry => ({
      date: entry.entryDate, type: entry.entryKind, name: entry.title,
      category: entry.category, amount: entry.amount, ownerName: entry.ownerName,
      regular: entry.isRegular,
    }));
    console.log(JSON.stringify({ budget: metadata, encrypted: false, entryCount: entries.length, entries }, null, 2));
    return;
  }

  if (!login) {
    throw new Error("Dla zaszyfrowanego budżetu podaj login jako drugi argument.");
  }
  if (envelope.version !== 1) throw new Error("Nieobsługiwana wersja szyfrowania budżetu.");
  const user = await User.findOne({ usernameLower: login.trim().toLowerCase() }).select("_id").lean();
  const wrap = user && envelope.wraps?.find(item => item.kind === "user" && String(item.userId) === String(user._id));
  if (!wrap) throw new Error("W tym budżecie nie ma zapisanego klucza dla podanego loginu. Sprawdź drugi uprawniony login.");

  const password = await readPassword();
  if (!password) throw new Error("Nie podano hasła. Uruchom polecenie bez potoku w Terminalu, aby zobaczyć monit.");
  let dek: Buffer;
  try {
    dek = unwrapBudgetKey(password, wrap);
  } catch {
    throw new Error("Nie udało się otworzyć klucza budżetu. Sprawdź hasło dla tego loginu i tej kopii bazy.");
  }

  if (option === "--receipts") {
    const stored = Receipt.find({ householdId: household._id, deleted: { $ne: true } })
      .select("receiptId nonce ciphertext").lean().cursor();
    const receipts = [];
    for await (const receipt of stored) {
      let status = "nie można odszyfrować";
      try {
        const bytes = decrypt(dek, Buffer.from(receipt.nonce, "hex"), Buffer.from(receipt.ciphertext, "hex"));
        const payload = JSON.parse(bytes.toString("utf8"));
        status = typeof payload?.image === "string" && payload.image.length > 0 ? "zdjęcie dostępne" : "brak zdjęcia";
      } catch {
        // Keep inspecting the remaining receipts.
      }
      receipts.push({ id: receipt.receiptId, status });
    }
    console.log(JSON.stringify({ budget: metadata, receipts }, null, 2));
    return;
  }

  const nonce = Buffer.from(envelope.nonce, "hex");
  const ciphertext = Buffer.from(envelope.ciphertext, "hex");
  let plain: { profile?: { name?: string; accountType?: string; currency?: string }; entries?: unknown };
  try {
    plain = JSON.parse(decrypt(dek, nonce, ciphertext).toString("utf8"));
  } catch {
    throw new Error("Hasło otworzyło klucz, ale ten klucz nie odczytuje zapisu budżetu. Sprawdź drugi login lub wcześniejszą kopię.");
  }
  if (!Array.isArray(plain?.entries)) throw new Error("Odszyfrowany zapis nie zawiera listy wpisów.");
  console.log(JSON.stringify({
    budget: metadata,
    encrypted: true,
    snapshotHash: snapshotHash(nonce, ciphertext),
    snapshotProfile: plain.profile && {
      name: plain.profile.name, accountType: plain.profile.accountType, currency: plain.profile.currency,
    },
    entryCount: plain.entries.length,
    entries: plain.entries,
  }, null, 2));
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error && error.name === "Error" ? error.message : "Odczyt budżetu nie powiódł się.");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
