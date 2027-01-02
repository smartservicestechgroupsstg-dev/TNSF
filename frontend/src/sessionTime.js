// Existing live APIs persist description but have no end-time column.
// Store a readable UTC timestamp so older deployments round-trip the end time.
export function sessionTiming(session) {
  const start = Date.parse(session.scheduledAt);
  const end = Date.parse(session.endsAt || session.description?.match(/^Ends at: (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)$/m)?.[1]);
  const explicit = end > start;
  const istOffset = 330 * 60000;
  const day = 86400000;
  const midnight = (Math.floor((start + istOffset) / day) + 1) * day - istOffset;
  return { ...session, start, expires: explicit ? end : midnight, explicit };
}
