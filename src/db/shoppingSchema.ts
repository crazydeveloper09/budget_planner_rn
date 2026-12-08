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

const revision = `printf('%016d', MAX(CAST(substr(revision, 1, 16) AS INTEGER) + 1,
  CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))) || hex(randomblob(8))`;

export const shoppingRevisionTriggers = `
  CREATE TRIGGER IF NOT EXISTS shopping_revision_new_list AFTER INSERT ON shopping_lists BEGIN
    UPDATE shopping_lists SET revision = ${revision} WHERE user_id = NEW.user_id AND id = NEW.id;
  END;
  CREATE TRIGGER IF NOT EXISTS shopping_revision_update_list
    AFTER UPDATE OF name, planned_date, budget_minor, status, items, deleted ON shopping_lists BEGIN
    UPDATE shopping_lists SET revision = ${revision} WHERE user_id = NEW.user_id AND id = NEW.id;
  END;
  CREATE TRIGGER IF NOT EXISTS shopping_revision_new_session AFTER INSERT ON shopping_sessions BEGIN
    UPDATE shopping_lists SET revision = ${revision} WHERE user_id = NEW.user_id AND id = NEW.list_id;
  END;
  CREATE TRIGGER IF NOT EXISTS shopping_revision_update_session AFTER UPDATE ON shopping_sessions BEGIN
    UPDATE shopping_lists SET revision = ${revision} WHERE user_id = NEW.user_id AND id = NEW.list_id;
  END;
  UPDATE shopping_lists SET revision = ${revision} WHERE revision = '';
`;
