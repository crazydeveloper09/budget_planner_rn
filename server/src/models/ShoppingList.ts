import { Schema, model } from "mongoose";

const schema = new Schema({
  householdId: { type: Schema.Types.ObjectId, required: true },
  listId: { type: String, required: true },
  revision: { type: String, required: true },
  deleted: { type: Boolean, required: true },
  nonce: { type: String, required: true },
  ciphertext: { type: String, required: true },
});

schema.index({ householdId: 1, listId: 1 }, { unique: true });

export const ShoppingList = model("ShoppingList", schema);
