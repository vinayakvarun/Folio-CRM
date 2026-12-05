import type { Client, ClientReminder } from '../types/crm';
import { INDIA_TIMEZONE } from './worldClockHelpers';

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
 * Combines HTML `<input type="date">` (`YYYY-MM-DD`) and
 * `<input type="time">` (`HH:MM`) in India Standard Time (`Asia/Kolkata`, UTC+05:30)
 * into a valid UTC ISO-8601 timestamp so reminders align exactly with India time.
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
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return null;
  }

  // Validate calendar date (rejects e.g. Feb 30)
  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const constructed = new Date(`${cleanDate}T${hh}:${mm}:${ss}+05:30`);
  if (Number.isNaN(constructed.getTime())) {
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

  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone: INDIA_TIMEZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);

  return `${formatted} IST`;
}

/**
 * Formats a Date into default India Standard Time HTML input values (`YYYY-MM-DD` and `HH:MM`).
 */
export function formatDateTimeInputDefaults(date: Date): {
  date: string;
  time: string;
} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: INDIA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const hour = map.hour === '24' ? '00' : map.hour ?? '00';
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    time: `${hour}:${map.minute ?? '00'}`,
  };
}
