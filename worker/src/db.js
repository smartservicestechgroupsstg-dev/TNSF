import pg from 'pg';
import { currentContext, runWithContext } from './context.js';

const { Client } = pg;

export function connectionString(env = {}) {
  return env?.HYPERDRIVE?.connectionString || env?.DATABASE_URL || process.env.DATABASE_URL || '';
}

// One Client per request. Hyperdrive pools the underlying connections to PostgreSQL (Neon).
export async function withDatabase(env, fn) {
  const conn = connectionString(env);
  if (!conn) {
    throw new Error('Database binding is not configured. Bind HYPERDRIVE or set DATABASE_URL.');
  }
  const client = new Client({
    connectionString: conn,
    connectionTimeoutMillis: 5000,
    statement_timeout: 30000,
    query_timeout: 30000,
    application_name: 'tnsf-worker',
  });
  let connected = false;
  try {
    await client.connect();
    connected = true;
    return await runWithContext({ env, client }, fn);
  } finally {
    if (connected) await client.end().catch(() => {});
  }
}

export function currentClient() {
  const client = currentContext()?.client;
  if (!client) throw new Error('Database client is not available in this context.');
  return client;
}

export function query(text, params = []) {
  return currentClient().query(text, params);
}

// The original Express routes use `pool.connect()` only to run BEGIN/COMMIT/ROLLBACK blocks.
// Every Worker request already owns a dedicated Client, so the pool facade reuses that Client
// and `release()` is a no-op because the request wrapper closes the connection.
export const pool = {
  connect: async () => {
    const client = currentClient();
    return {
      query: (text, params) => client.query(text, params),
      release: () => {},
    };
  },
  query: (text, params) => query(text, params),
};

export async function checkDatabaseConnection() {
  const result = await query('SELECT NOW() AS current_time, current_database() AS database');
  return result.rows[0];
}
