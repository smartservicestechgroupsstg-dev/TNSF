import { handleStore } from '../../../store/server.js';

export function onRequest({ request, env }) {
  return handleStore(request, env);
}
