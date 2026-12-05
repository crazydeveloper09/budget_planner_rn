export const shoppingSchema = `
  CREATE UNIQUE INDEX IF NOT EXISTS ux_entries_shopping_source
    ON entries(user_id, shopping_session_id) WHERE shopping_session_id IS NOT NULL;

  CREATE TABLE IF NOT EXISTS shopping_voids (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    session_id TEXT NOT NULL, PRIMARY KEY(user_id, session_id)
  );

  CREATE TABLE IF NOT EXISTS shopping_lists (
    id TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    currency TEXT NOT NULL, name TEXT NOT NULL, planned_date TEXT, budget_minor INTEGER,
    status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'completed', 'archived')),
    items TEXT NOT NULL DEFAULT '[]', PRIMARY KEY(user_id, id)
  );
  CREATE INDEX IF NOT EXISTS ix_shopping_lists_status ON shopping_lists(user_id, status);

  CREATE TABLE IF NOT EXISTS shopping_sessions (
    id TEXT NOT NULL, user_id INTEGER NOT NULL, list_id TEXT NOT NULL,
    store TEXT NOT NULL, category TEXT NOT NULL, day TEXT NOT NULL, store_group TEXT,
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK(status IN ('in_progress', 'recorded', 'cancelled', 'voided')),
    cart TEXT NOT NULL DEFAULT '[]', adjustment_minor INTEGER NOT NULL DEFAULT 0,
    final_minor INTEGER, PRIMARY KEY(user_id, id),
    FOREIGN KEY(user_id, list_id) REFERENCES shopping_lists(user_id, id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS ix_shopping_sessions_day ON shopping_sessions(user_id, status, day);
`;
