import { AsyncLocalStorage } from 'node:async_hooks';

// Per-request storage: the Hyperdrive-backed pg Client plus the Worker env bindings (R2, vars, ...).
const requestStorage = new AsyncLocalStorage();

export function runWithContext(context, fn) {
  return requestStorage.run(context, fn);
}

export function currentContext() {
  return requestStorage.getStore() || null;
}

export function currentEnv() {
  return requestStorage.getStore()?.env || {};
}
