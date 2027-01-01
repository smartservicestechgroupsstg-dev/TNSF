-- Apply to a separate D1 database for each environment.
CREATE TABLE IF NOT EXISTS shop_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL,
  config TEXT NOT NULL,
  editor TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shop_orders (
  id TEXT PRIMARY KEY,
  member TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('test','live')),
  revision INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  lines TEXT NOT NULL,
  delivery TEXT NOT NULL,
  shipping INTEGER NOT NULL,
  paise INTEGER NOT NULL,
  gateway_id TEXT UNIQUE,
  payment_id TEXT UNIQUE,
  paid_at TEXT,
  dispatched_at TEXT
);
CREATE INDEX IF NOT EXISTS shop_orders_member ON shop_orders(member, mode, created_at);
CREATE INDEX IF NOT EXISTS shop_orders_paid ON shop_orders(mode, paid_at);
