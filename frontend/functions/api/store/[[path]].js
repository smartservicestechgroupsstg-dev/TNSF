import { handleStore } from '../../../store/server.js';

export function onRequest({ request }) {
  return handleStore(request);
}
