import test from 'node:test';
import assert from 'node:assert/strict';
import {
  combineDateAndTimeToIso,
  computeSnoozeIso,
  findDueRemindersForUser,
  formatDateTimeInputDefaults,
  formatReminderDateTime,
  shouldUserHearReminder,
  validateReminderFields,
} from './reminderHelpers';
import {
  createLocalStorageDataService,
  createMemoryStorage,
} from '../services/dataService';
import { createJingleLoopController } from './jinglePlayer';
import type { Client, ClientReminder } from '../types/crm';

const SAMPLE_CLIENT: Client = {
  id: 'client-1',
  name: 'Northstar Architecture',
  status: 'Active',
  industry: 'Design',
  primaryContactName: 'Clara Vance',
  contactEmail: 'clara@northstar.example',
  tags: [],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const DUE_REMINDER: ClientReminder = {
  id: 'rem-1',
  clientId: 'client-1',
  title: 'Send Q4 proposal',
  note: 'Include timeline appendix',
  remindAt: '2026-12-05T15:00:00.000Z',
  completed: false,
  createdBy: 'user-member',
  createdByName: 'Elena Rostova',
  createdAt: '2026-12-05T14:00:00.000Z',
  updatedAt: '2026-12-05T14:00:00.000Z',
};

test('validateReminderFields requires title, date, and time and aligns with India time (IST)', () => {
  const missingAll = validateReminderFields('', '', '');
  assert.ok(missingAll.title);
  assert.ok(missingAll.date);
  assert.ok(missingAll.time);

  const missingTime = validateReminderFields('Call client', '2026-12-06', '');
  assert.equal(missingTime.title, undefined);
  assert.equal(missingTime.date, undefined);
  assert.ok(missingTime.time);

  const valid = validateReminderFields('Call client', '2026-12-06', '14:30');
  assert.deepEqual(valid, {});
  // 2:30 PM IST (UTC+05:30) === 09:00:00.000Z
  const iso = combineDateAndTimeToIso('2026-12-06', '14:30');
  assert.equal(iso, '2026-12-06T09:00:00.000Z');
  assert.match(formatReminderDateTime(iso!), /2:30 PM IST$/);

  const defaults = formatDateTimeInputDefaults(
    new Date('2026-12-06T09:00:00.000Z'),
  );
  assert.deepEqual(defaults, { date: '2026-12-06', time: '14:30' });
});

test('shouldUserHearReminder alerts ONLY assigned team members when due', () => {
  const nowAfterDue = Date.parse('2026-12-05T15:00:05.000Z');
  const nowBeforeDue = Date.parse('2026-12-05T14:59:59.000Z');

  // Assigned user hears jingle when due
  assert.equal(
    shouldUserHearReminder({
      userId: 'user-assigned',
      assignedMemberIds: ['user-assigned', 'user-admin'],
      reminder: DUE_REMINDER,
      nowMs: nowAfterDue,
      acknowledgedIds: new Set(),
    }),
    true,
  );

  // Unassigned user MUST NOT hear jingle or see popup
  assert.equal(
    shouldUserHearReminder({
      userId: 'user-unassigned',
      assignedMemberIds: ['user-assigned', 'user-admin'],
      reminder: DUE_REMINDER,
      nowMs: nowAfterDue,
      acknowledgedIds: new Set(),
    }),
    false,
  );

  // Nobody hears jingle if no team members are assigned to the client
  assert.equal(
    shouldUserHearReminder({
      userId: 'user-admin',
      assignedMemberIds: [],
      reminder: DUE_REMINDER,
      nowMs: nowAfterDue,
      acknowledgedIds: new Set(),
    }),
    false,
  );

  // Assigned user does not hear jingle before scheduled time
  assert.equal(
    shouldUserHearReminder({
      userId: 'user-assigned',
      assignedMemberIds: ['user-assigned'],
      reminder: DUE_REMINDER,
      nowMs: nowBeforeDue,
      acknowledgedIds: new Set(),
    }),
    false,
  );

  // Completed or acknowledged reminders do not alert again
  assert.equal(
    shouldUserHearReminder({
      userId: 'user-assigned',
      assignedMemberIds: ['user-assigned'],
      reminder: { ...DUE_REMINDER, completed: true },
      nowMs: nowAfterDue,
      acknowledgedIds: new Set(),
    }),
    false,
  );

  assert.equal(
    shouldUserHearReminder({
      userId: 'user-assigned',
      assignedMemberIds: ['user-assigned'],
      reminder: DUE_REMINDER,
      nowMs: nowAfterDue,
      acknowledgedIds: new Set(['rem-1']),
    }),
    false,
  );
});

test('findDueRemindersForUser returns alerts strictly scoped to assigned clients', () => {
  const nowMs = Date.parse('2026-12-05T15:05:00.000Z');
  const assignedResult = findDueRemindersForUser({
    userId: 'user-assigned',
    clients: [SAMPLE_CLIENT],
    reminders: [DUE_REMINDER],
    assignmentsByClient: { 'client-1': ['user-assigned'] },
    nowMs,
    acknowledgedIds: new Set(),
  });
  assert.equal(assignedResult.length, 1);
  assert.equal(assignedResult[0].reminder.id, 'rem-1');

  const unassignedResult = findDueRemindersForUser({
    userId: 'user-other',
    clients: [SAMPLE_CLIENT],
    reminders: [DUE_REMINDER],
    assignmentsByClient: { 'client-1': ['user-assigned'] },
    nowMs,
    acknowledgedIds: new Set(),
  });
  assert.equal(unassignedResult.length, 0);
});

test('computeSnoozeIso advances reminder time cleanly', () => {
  const base = Date.parse('2026-12-05T15:00:00.000Z');
  assert.equal(computeSnoozeIso(base, 5), '2026-12-05T15:05:00.000Z');
  assert.equal(computeSnoozeIso(base, 15), '2026-12-05T15:15:00.000Z');
});

test('local dataService enforces admin-only client assignments, company name persistence, and reminder CRUD', async () => {
  const service = createLocalStorageDataService(createMemoryStorage());

  // Company name persistence
  await service.updateCompanyName('Varun Digital Studio');
  assert.deepEqual(await service.getWorkspaceSettings(), {
    companyName: 'Varun Digital Studio',
  });

  // Create client as regular member
  service.setCurrentUser?.({
    id: 'member-1',
    fullName: 'Elena Rostova',
    email: 'elena@example.com',
    role: 'member',
  });

  const client = await service.createClient({
    name: 'Apex Labs',
    status: 'Active',
    industry: 'Biotech',
    primaryContactName: 'Sam',
    contactEmail: 'sam@apex.example',
    tags: [],
  });

  // Member cannot assign team members
  await assert.rejects(
    () => service.setClientAssignments(client.id, ['member-1']),
    /Only administrators/i,
  );

  // Member CAN create reminders
  const reminder = await service.createReminder(client.id, {
    title: 'Check contract signature',
    note: 'Ask about addendum',
    remindAt: '2026-12-06T16:00:00.000Z',
  });
  assert.equal(reminder.title, 'Check contract signature');

  // Admin CAN assign team members
  service.setCurrentUser?.({
    id: 'admin-1',
    fullName: 'Vinayak Varun',
    email: 'vinayak@example.com',
    role: 'admin',
  });
  const assigned = await service.setClientAssignments(client.id, [
    'member-1',
    'admin-1',
  ]);
  assert.deepEqual(assigned, ['member-1', 'admin-1']);

  const allAssignments = await service.listAllClientAssignments();
  assert.deepEqual(allAssignments[client.id], ['member-1', 'admin-1']);
});

test('createJingleLoopController plays immediately, loops continuously, and stops cleanly on acknowledgement', () => {
  let playCount = 0;
  let stopCount = 0;
  const timerState: { cb: (() => void) | null; cleared: boolean } = {
    cb: null,
    cleared: false,
  };

  const controller = createJingleLoopController({
    playOnce: () => {
      playCount += 1;
    },
    stopAudio: () => {
      stopCount += 1;
    },
    intervalMs: 2800,
    timers: {
      setInterval: (fn) => {
        timerState.cb = fn;
        return 42 as unknown as ReturnType<typeof setInterval>;
      },
      clearInterval: () => {
        timerState.cleared = true;
        timerState.cb = null;
      },
    },
  });

  assert.equal(controller.isActive(), false);

  // Starting plays once immediately and schedules repeating interval
  controller.start();
  assert.equal(controller.isActive(), true);
  assert.equal(playCount, 1);
  assert.ok(timerState.cb);

  // Duplicate start() while already looping is a no-op
  controller.start();
  assert.equal(playCount, 1);

  // Each loop tick replays the jingle continuously
  timerState.cb();
  timerState.cb();
  assert.equal(playCount, 3);

  // Stopping clears the loop and silences active audio immediately
  controller.stop();
  assert.equal(controller.isActive(), false);
  assert.equal(timerState.cleared, true);
  assert.equal(stopCount, 1);
});
