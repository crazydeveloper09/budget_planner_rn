import { NewTransaction } from "./interfaces";
import { withDatabaseTransaction } from "./init";
import { addTransaction } from "./transactions";

export async function postPaymentDraft(profileId: number, draftId: string, input: NewTransaction) {
  return withDatabaseTransaction(async database => {
    await database.execAsync("CREATE TABLE IF NOT EXISTS imported_payment_drafts (id TEXT PRIMARY KEY NOT NULL)");
    const claim = await database.runAsync("INSERT OR IGNORE INTO imported_payment_drafts (id) VALUES (?)", [draftId]);
    return claim.changes ? addTransaction(profileId, input, database) : null;
  });
}
