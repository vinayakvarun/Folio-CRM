import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addClockToSpace,
  classifyDayPhase,
  DEFAULT_INDIA_CLOCK,
  filterWorldClockCatalog,
  formatClockSnapshot,
  getDefaultClockSpace,
  loadMemberClockSpace,
  MAX_CLOCK_SLOTS,
  removeClockFromSpace,
  sanitizeClockSpace,
  saveMemberClockSpace,
  WORLD_CLOCK_CATALOG,
} from './worldClockHelpers';
import { createMemoryStorage } from '../services/dataService';

test('default clock space starts with India (Asia/Kolkata) and enforces 3-clock cap', () => {
  const initial = getDefaultClockSpace();
  assert.equal(initial.length, 1);
  assert.equal(initial[0].timeZone, 'Asia/Kolkata');

  const london = WORLD_CLOCK_CATALOG.find((c) => c.timeZone === 'Europe/London')!;
  const nyc = WORLD_CLOCK_CATALOG.find((c) => c.timeZone === 'America/New_York')!;
  const tokyo = WORLD_CLOCK_CATALOG.find((c) => c.timeZone === 'Asia/Tokyo')!;

  const withLondon = addClockToSpace(initial, london);
  assert.equal(withLondon.length, 2);

  // Duplicate city is ignored
  const duplicateLondon = addClockToSpace(withLondon, london);
  assert.equal(duplicateLondon.length, 2);

  const withNyc = addClockToSpace(withLondon, nyc);
  assert.equal(withNyc.length, MAX_CLOCK_SLOTS);

  // 4th clock is blocked cleanly at MAX_CLOCK_SLOTS (3)
  const overCap = addClockToSpace(withNyc, tokyo);
  assert.equal(overCap.length, MAX_CLOCK_SLOTS);
  assert.equal(
    overCap.some((c) => c.timeZone === 'Asia/Tokyo'),
    false,
  );

  // Removing a clock frees a slot, but never empties the last clock
  const afterRemove = removeClockFromSpace(withNyc, 'Europe/London');
  assert.equal(afterRemove.length, 2);
  const single = removeClockFromSpace(afterRemove, 'America/New_York');
  assert.equal(single.length, 1);
  const stillSingle = removeClockFromSpace(single, 'Asia/Kolkata');
  assert.equal(stillSingle.length, 1);
});

test('classifyDayPhase maps daytime hours (06-17) to Sun and evening/night (18-05) to Moon', () => {
  assert.deepEqual(classifyDayPhase(6), { isDaytime: true, phaseLabel: 'Day' });
  assert.deepEqual(classifyDayPhase(14), { isDaytime: true, phaseLabel: 'Day' });
  assert.deepEqual(classifyDayPhase(17), { isDaytime: true, phaseLabel: 'Day' });
  assert.deepEqual(classifyDayPhase(18), {
    isDaytime: false,
    phaseLabel: 'Evening',
  });
  assert.deepEqual(classifyDayPhase(20), {
    isDaytime: false,
    phaseLabel: 'Evening',
  });
  assert.deepEqual(classifyDayPhase(22), {
    isDaytime: false,
    phaseLabel: 'Night',
  });
  assert.deepEqual(classifyDayPhase(2), {
    isDaytime: false,
    phaseLabel: 'Night',
  });
});

test('formatClockSnapshot formats real AM-PM time for India and global cities accurately', () => {
  // 2026-12-05T13:15:30.000Z
  // India (UTC+5:30) => 6:45:30 PM (Evening -> Moon)
  // London (UTC+0 in Dec) => 1:15:30 PM (Day -> Sun)
  // New York (UTC-5 in Dec) => 8:15:30 AM (Day -> Sun)
  const fixedMs = Date.parse('2026-12-05T13:15:30.000Z');

  const indiaSnap = formatClockSnapshot(DEFAULT_INDIA_CLOCK, fixedMs);
  assert.equal(indiaSnap.timeShort, '6:45 PM');
  assert.equal(indiaSnap.timeWithSeconds, '6:45:30 PM');
  assert.equal(indiaSnap.hour24, 18);
  assert.equal(indiaSnap.isDaytime, false);
  assert.equal(indiaSnap.phaseLabel, 'Evening');
  assert.equal(indiaSnap.offsetVsIndia, 'IST');

  const london = WORLD_CLOCK_CATALOG.find((c) => c.timeZone === 'Europe/London')!;
  const londonSnap = formatClockSnapshot(london, fixedMs);
  assert.equal(londonSnap.timeShort, '1:15 PM');
  assert.equal(londonSnap.isDaytime, true);
  assert.equal(londonSnap.offsetVsIndia, '-5.5h vs IST');

  const nyc = WORLD_CLOCK_CATALOG.find((c) => c.timeZone === 'America/New_York')!;
  const nycSnap = formatClockSnapshot(nyc, fixedMs);
  assert.equal(nycSnap.timeShort, '8:15 AM');
  assert.equal(nycSnap.isDaytime, true);
  assert.equal(nycSnap.offsetVsIndia, '-10.5h vs IST');
});

test('per-member clock-space storage isolates each team member independently', () => {
  const storage = createMemoryStorage();
  const london = WORLD_CLOCK_CATALOG.find((c) => c.timeZone === 'Europe/London')!;
  const tokyo = WORLD_CLOCK_CATALOG.find((c) => c.timeZone === 'Asia/Tokyo')!;

  saveMemberClockSpace('member-a', [DEFAULT_INDIA_CLOCK, london, tokyo], storage);

  const memberAClocks = loadMemberClockSpace('member-a', storage);
  assert.deepEqual(
    memberAClocks.map((c) => c.timeZone),
    ['Asia/Kolkata', 'Europe/London', 'Asia/Tokyo'],
  );

  // Member B still gets their own independent India default
  const memberBClocks = loadMemberClockSpace('member-b', storage);
  assert.deepEqual(
    memberBClocks.map((c) => c.timeZone),
    ['Asia/Kolkata'],
  );

  // Sanitize drops invalid zones and caps at 3
  const sanitized = sanitizeClockSpace([
    { timeZone: 'Invalid/Zone', city: 'Bad' },
    DEFAULT_INDIA_CLOCK,
    london,
    tokyo,
    WORLD_CLOCK_CATALOG.find((c) => c.timeZone === 'America/New_York')!,
  ]);
  assert.equal(sanitized.length, 3);
});

test('filterWorldClockCatalog excludes already pinned cities and matches city/country/code', () => {
  const results = filterWorldClockCatalog('united', ['America/New_York']);
  assert.ok(results.some((c) => c.timeZone === 'Europe/London'));
  assert.ok(results.some((c) => c.timeZone === 'America/Los_Angeles'));
  assert.equal(
    results.some((c) => c.timeZone === 'America/New_York'),
    false,
  );
});
