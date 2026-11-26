import dotenv from "dotenv";
import mongoose from "mongoose";
import { fileURLToPath } from "node:url";
import { Household } from "../models/Household.js";
import { Receipt } from "../models/Receipt.js";
import { User } from "../models/User.js";

dotenv.config({ path: fileURLToPath(new URL("../../.env", import.meta.url)) });

async function main() {
  const [username, option, budgetId, ...extra] = process.argv.slice(2);
  if (!username || extra.length || (option !== undefined && (option !== "--link-existing" || !mongoose.isObjectIdOrHexString(budgetId)))) {
    throw new Error("Użycie: npm run budgets:audit -- <login> [--link-existing <id-budżetu>]");
  }
  const uri = process.env.MONGODB_URI || process.env.MONGO_URL;
  if (!uri) throw new Error("Ustaw MONGODB_URI albo MONGO_URL.");

  await mongoose.connect(uri, { autoCreate: false, autoIndex: false });
  const user = await User.findOne({ usernameLower: username.trim().toLowerCase() })
    .select("_id role householdId").lean();
  if (!user) throw new Error("Nie znaleziono loginu.");

  const households = await Household.find({
    $or: [{ _id: user.householdId }, { ownerId: user._id }, { "people.linkedUserId": user._id }],
  }).select("_id name accountType ownerId additionalBudget updatedAt").lean();

  const sameType = (household: (typeof households)[number]) => households.filter(other =>
    other.accountType === household.accountType && String(other._id) !== String(household._id)
  );
  const canLink = (household: (typeof households)[number]) =>
    user.role === "owner" && user.householdId != null && String(household.ownerId) === String(user._id) &&
    String(household._id) !== String(user.householdId) && !household.additionalBudget && sameType(household).length === 0;

  if (option === "--link-existing") {
    const household = households.find(item => String(item._id) === budgetId.toLowerCase());
    if (!household || !canLink(household)) {
      throw new Error("Budżet nie kwalifikuje się do dopięcia. Sprawdź właściciela, typ oraz istniejące powiązania.");
    }
    // The server must already have created the unique partial index for linked budgets.
    const indexes = await Household.collection.indexes();
    if (!indexes.some(index => index.unique && index.key.ownerId === 1 && index.key.accountType === 1 &&
      Object.keys(index.key).length === 2 && index.partialFilterExpression?.additionalBudget === true)) {
      throw new Error("Brakuje indeksu powiązanych budżetów. Najpierw wdroż nową wersję serwera.");
    }
    const result = await Household.updateOne(
      { _id: household._id, ownerId: user._id, accountType: household.accountType, additionalBudget: { $ne: true } },
      { $set: { additionalBudget: true } },
      { timestamps: false },
    );
    if (!result.modifiedCount) throw new Error("Budżet zmienił się w trakcie operacji. Uruchom audyt ponownie.");
    household.additionalBudget = true;
  }

  const report = await Promise.all(households.map(async household => {
    const isPrimary = String(household._id) === String(user.householdId);
    const isOwner = String(household.ownerId) === String(user._id);
    const [encryptedSnapshot, visibleReceipts] = await Promise.all([
      Household.exists({ _id: household._id, "e2e.ciphertext": { $type: "string", $ne: "" } }),
      Receipt.countDocuments({ householdId: household._id, deleted: { $ne: true } }),
    ]);
    return {
      id: String(household._id),
      name: household.name,
      accountType: household.accountType,
      relationship: isPrimary ? "primary" : isOwner ? "owner" : "member",
      linked: isPrimary || (isOwner && Boolean(household.additionalBudget)),
      eligibleToLink: canLink(household),
      sameTypeBudgetIds: sameType(household).map(other => String(other._id)),
      encryptedSnapshot: Boolean(encryptedSnapshot),
      visibleReceipts,
      updatedAt: household.updatedAt,
    };
  }));
  console.log(JSON.stringify({
    role: user.role,
    primaryBudgetId: user.householdId ? String(user.householdId) : null,
    budgets: report,
  }, null, 2));
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error && !(error instanceof mongoose.mongo.MongoError) && error.name === "Error"
    ? error.message : "Operacja MongoDB nie powiodła się.");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
