import type { Client, ClientReminder } from '../types/crm';

export interface ReminderValidationErrors {
  title?: string;
  date?: string;
  time?: string;
}

export interface DueReminderAlert {
  reminder: ClientReminder;
  client: Client;
}

/**
 * Combines local HTML `<input type="date">` (`YYYY-MM-DD`) and
 * `<input type="time">` (`HH:MM`) into a valid ISO-8601 timestamp.
 */
export function combineDateAndTimeToIso(
  dateStr: string,
  timeStr: string,
): string | null {
  const cleanDate = dateStr.trim();
  const cleanTime = timeStr.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return null;
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(cleanTime)) return null;

  const [year, month, day] = cleanDate.split('-').map(Number);
  const timeParts = cleanTime.split(':').map(Number);
  const hours = timeParts[0];
  const minutes = timeParts[1];
  const seconds = timeParts[2] ?? 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }

  const constructed = new Date(year, month - 1, day, hours, minutes, seconds, 0);
  if (
    Number.isNaN(constructed.getTime()) ||
    constructed.getFullYear() !== year ||
    constructed.getMonth() !== month - 1 ||
    constructed.getDate() !== day
  ) {
    return null;
  }

  return constructed.toISOString();
}

/**
 * Validates that a reminder includes a non-empty title plus both date and time.
 */
export function validateReminderFields(
  title: string,
  dateStr: string,
  timeStr: string,
): ReminderValidationErrors {
  const errors: ReminderValidationErrors = {};
  if (!title.trim()) {
    errors.title = 'Reminder title is required.';
  }
  if (!dateStr.trim()) {
    errors.date = 'Date is required.';
  }
  if (!timeStr.trim()) {
    errors.time = 'Time is required.';
  }
  if (!errors.date && !errors.time && !combineDateAndTimeToIso(dateStr, timeStr)) {
    errors.date = 'Enter a valid date and time.';
  }
  return errors;
}

/**
 * Determines whether the currently signed-in user should hear the jingle and
 * see the in-screen popup for a given reminder.
 *
 * Strictly enforces Admin client-to-team assignment: ONLY team members
 * explicitly assigned to the reminder's client will be alerted.
 */
export function shouldUserHearReminder(params: {
  userId: string | null | undefined;
  assignedMemberIds: readonly string[];
  reminder: ClientReminder;
  nowMs: number;
  acknowledgedIds: ReadonlySet<string>;
}): boolean {
  const { userId, assignedMemberIds, reminder, nowMs, acknowledgedIds } = params;

  if (!userId) return false;
  if (reminder.completed) return false;
  if (acknowledgedIds.has(reminder.id)) return false;

  // Strictly only assigned team members hear the jingle / see the popup
  if (!assignedMemberIds.includes(userId)) {
    return false;
  }

  const dueMs = Date.parse(reminder.remindAt);
  if (Number.isNaN(dueMs)) return false;

  return dueMs <= nowMs;
}

/**
 * Finds all due reminders that should alert the current user, sorted earliest first.
 */
export function findDueRemindersForUser(params: {
  userId: string | null | undefined;
  clients: readonly Client[];
  reminders: readonly ClientReminder[];
  assignmentsByClient: Readonly<Record<string, readonly string[]>>;
  nowMs: number;
  acknowledgedIds: ReadonlySet<string>;
}): DueReminderAlert[] {
  const {
    userId,
    clients,
    reminders,
    assignmentsByClient,
    nowMs,
    acknowledgedIds,
  } = params;

  if (!userId) return [];

  const clientsById = new Map<string, Client>();
  for (const client of clients) {
    clientsById.set(client.id, client);
  }

  const due: DueReminderAlert[] = [];
  for (const reminder of reminders) {
    const client = clientsById.get(reminder.clientId);
    if (!client) continue;
    const assignedIds = assignmentsByClient[client.id] ?? [];

    if (
      shouldUserHearReminder({
        userId,
        assignedMemberIds: assignedIds,
        reminder,
        nowMs,
        acknowledgedIds,
      })
    ) {
      due.push({ reminder, client });
    }
  }

  return due.sort((a, b) => a.reminder.remindAt.localeCompare(b.reminder.remindAt));
}

export function computeSnoozeIso(fromMs: number, minutes: number): string {
  const safeMinutes = Math.max(1, minutes);
  return new Date(fromMs + safeMinutes * 60_000).toISOString();
}

export function isReminderOverdue(
  reminder: ClientReminder,
  nowMs: number,
): boolean {
  if (reminder.completed) return false;
  const dueMs = Date.parse(reminder.remindAt);
  return !Number.isNaN(dueMs) && dueMs <= nowMs;
}

export function formatReminderDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Invalid time';

  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

/**
 * Formats a Date into default local HTML input values (`YYYY-MM-DD` and `HH:MM`).
 */
export function formatDateTimeInputDefaults(date: Date): {
  date: string;
  time: string;
} {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return {
    date: `${yyyy}-${mm}-${dd}`,
    time: `${hh}:${min}`,
  };
}
