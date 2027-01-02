import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionTiming } from '../src/sessionTime.js';

test('explicit end times can extend past midnight in India', () => {
  const scheduledAt = '2027-01-02T18:00:00Z';
  const endsAt = '2027-01-02T19:00:00.000Z';
  for (const fields of [{ endsAt }, { description: 'Ends at: ' + endsAt }]) {
    const session = sessionTiming({ scheduledAt, ...fields });
    assert.equal(session.expires, Date.parse(endsAt));
    assert.equal(session.explicit, true);
  }
});

test('legacy sessions expire at the next IST midnight, independent of browser time zone', () => {
  const before = sessionTiming({ scheduledAt: '2027-01-02T18:29:59Z' });
  const after = sessionTiming({ scheduledAt: '2027-01-02T18:30:00Z' });
  assert.equal(before.expires, Date.parse('2027-01-02T18:30:00Z'));
  assert.equal(after.expires, Date.parse('2027-01-03T18:30:00Z'));
  assert.equal(before.explicit, false);
});
