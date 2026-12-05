import { useState } from 'react';
import {
  Bell,
  CalendarClock,
  Check,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
  Users,
  Volume2,
} from 'lucide-react';
import type {
  ClientReminder,
  ClientReminderInput,
  UserProfile,
} from '../types/crm';
import { playReminderJingle, primeJingleAudio } from '../utils/jinglePlayer';
import {
  combineDateAndTimeToIso,
  formatDateTimeInputDefaults,
  formatReminderDateTime,
  isReminderOverdue,
  validateReminderFields,
  type ReminderValidationErrors,
} from '../utils/reminderHelpers';
import {
  DEFAULT_INDIA_CLOCK,
  formatClockSnapshot,
} from '../utils/worldClockHelpers';

interface ClientRemindersTabProps {
  clientName: string;
  reminders: ClientReminder[];
  assignedMembers: UserProfile[];
  isAdmin: boolean;
  nowMs: number;
  onCreateReminder: (input: ClientReminderInput) => Promise<void>;
  onToggleComplete: (reminderId: string, completed: boolean) => Promise<void>;
  onDeleteReminder: (reminderId: string) => Promise<void>;
  onOpenAssignTeam: () => void;
}

export function ClientRemindersTab({
  clientName,
  reminders,
  assignedMembers,
  isAdmin,
  nowMs,
  onCreateReminder,
  onToggleComplete,
  onDeleteReminder,
  onOpenAssignTeam,
}: ClientRemindersTabProps) {
  const defaultDateTime = formatDateTimeInputDefaults(
    new Date(Date.now() + 30 * 60_000),
  );
  const [title, setTitle] = useState('');
  const [dateStr, setDateStr] = useState(defaultDateTime.date);
  const [timeStr, setTimeStr] = useState(defaultDateTime.time);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<ReminderValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [jingleTested, setJingleTested] = useState(false);

  const indiaNow = formatClockSnapshot(DEFAULT_INDIA_CLOCK, nowMs);

  const activeReminders = reminders
    .filter((r) => !r.completed)
    .sort((a, b) => a.remindAt.localeCompare(b.remindAt));
  const completedReminders = reminders
    .filter((r) => r.completed)
    .sort((a, b) => b.remindAt.localeCompare(a.remindAt));

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    primeJingleAudio();
    setSubmitError(null);

    const validation = validateReminderFields(title, dateStr, timeStr);
    if (validation.title || validation.date || validation.time) {
      setErrors(validation);
      return;
    }

    const remindAt = combineDateAndTimeToIso(dateStr, timeStr);
    if (!remindAt) {
      setErrors({ date: 'Enter a valid date and time.' });
      return;
    }

    setErrors({});
    setCreating(true);
    try {
      await onCreateReminder({
        title: title.trim(),
        note: note.trim(),
        remindAt,
      });
      setTitle('');
      setNote('');
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to schedule reminder.',
      );
    } finally {
      setCreating(false);
    }
  };

  const handleTestJingle = () => {
    primeJingleAudio();
    playReminderJingle();
    setJingleTested(true);
    window.setTimeout(() => setJingleTested(false), 1800);
  };

  return (
    <section
      id="panel-reminders"
      role="tabpanel"
      aria-labelledby="tab-reminders"
      className="mx-auto max-w-5xl px-6 pt-7 sm:px-10"
    >
      {/* Assigned Alert Recipients Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E0D6] bg-white px-4 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <Users
            className="mt-0.5 h-4 w-4 shrink-0 text-[#5D6B42]"
            aria-hidden="true"
          />
          <div className="min-w-0 text-xs leading-relaxed">
            {assignedMembers.length > 0 ? (
              <p className="text-[#343C2C]">
                <span className="font-semibold text-[#1F241D]">
                  Jingle &amp; popup recipients:
                </span>{' '}
                {assignedMembers.map((member) => member.fullName).join(', ')}
              </p>
            ) : (
              <p className="text-[#565E50]">
                No team members are assigned to{' '}
                <strong className="font-medium text-[#1F241D]">
                  {clientName}
                </strong>{' '}
                yet.{' '}
                {isAdmin
                  ? 'Assign team members so they hear the jingle and receive popup alerts.'
                  : 'Ask an Admin to assign team members to receive jingle alerts.'}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleTestJingle}
            className="inline-flex items-center gap-1.5 rounded border border-[#D5D2C6] bg-[#FAF9F5] px-3 py-1.5 text-xs font-medium text-[#343C2C] hover:border-[#5D6B42] hover:bg-[#F5E9D5] transition-colors duration-150 whitespace-nowrap cursor-pointer"
          >
            <Volume2
              className="h-3.5 w-3.5 text-[#C65C3B]"
              aria-hidden="true"
            />
            <span>{jingleTested ? 'Playing chime...' : 'Test Jingle'}</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAssignTeam}
              className="inline-flex items-center gap-1.5 rounded border border-[#343C2C]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#1F241D] hover:border-[#343C2C] hover:bg-[#F5E9D5]/45 transition-colors duration-150 whitespace-nowrap cursor-pointer"
            >
              <Users className="h-3.5 w-3.5 text-[#5D6B42]" aria-hidden="true" />
              <span>Assign Team</span>
            </button>
          )}
        </div>
      </div>

      {/* Add Reminder Composer */}
      <form
        onSubmit={handleCreate}
        noValidate
        className="rounded-md border border-[#E2E0D6] bg-white p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="text-sm font-semibold text-[#1F241D]">
              Schedule Reminder
            </h2>
            <span className="text-xs text-[#6E7667]">
              Anyone on the team can set a reminder for {clientName}
            </span>
          </div>
          <div
            data-testid="reminders-india-clock"
            className="inline-flex items-center gap-1.5 text-xs text-[#565E50]"
            title="Reminders are scheduled in India Standard Time (IST)"
          >
            {indiaNow.isDaytime ? (
              <Sun
                className="h-3.5 w-3.5 shrink-0 text-[#C65C3B]"
                aria-hidden="true"
              />
            ) : (
              <Moon
                className="h-3.5 w-3.5 shrink-0 text-[#5D6B42]"
                aria-hidden="true"
              />
            )}
            <span className="text-[#565E50]">India</span>
            <span aria-hidden="true" className="text-[#D5D2C6]">
              ·
            </span>
            <span className="font-mono text-xs font-medium tabular-nums text-[#1F241D]">
              {indiaNow.timeShort}
            </span>
            <span className="font-mono text-[10px] text-[#6E7667]">IST</span>
          </div>
        </div>

        {submitError && (
          <div
            role="alert"
            className="mt-3 rounded border border-[#C65C3B]/40 bg-[#F5E9D5] px-3 py-2 text-xs text-[#8E3B21]"
          >
            {submitError}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <label
              htmlFor="reminder-title-input"
              className="block text-xs font-medium text-[#343C2C]"
            >
              Reminder Title <span className="text-[#C65C3B]">*</span>
            </label>
            <input
              id="reminder-title-input"
              type="text"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (errors.title) {
                  setErrors((prev) => ({ ...prev, title: undefined }));
                }
              }}
              placeholder="e.g., Send revised retainer proposal"
              aria-invalid={Boolean(errors.title)}
              className="mt-1.5 w-full rounded border border-[#D5D2C6] bg-white px-3 py-2 text-sm text-[#1F241D] placeholder:text-[#8E9587] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
            />
            {errors.title && (
              <p role="alert" className="mt-1 text-xs text-[#B24F31]">
                {errors.title}
              </p>
            )}
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="reminder-date-input"
              className="block text-xs font-medium text-[#343C2C]"
            >
              Date <span className="text-[#C65C3B]">*</span>
            </label>
            <input
              id="reminder-date-input"
              type="date"
              required
              value={dateStr}
              onChange={(event) => {
                setDateStr(event.target.value);
                if (errors.date) {
                  setErrors((prev) => ({ ...prev, date: undefined }));
                }
              }}
              aria-invalid={Boolean(errors.date)}
              className="mt-1.5 w-full rounded border border-[#D5D2C6] bg-white px-3 py-2 font-mono text-xs text-[#1F241D] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
            />
            {errors.date && (
              <p role="alert" className="mt-1 text-xs text-[#B24F31]">
                {errors.date}
              </p>
            )}
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="reminder-time-input"
              className="block text-xs font-medium text-[#343C2C]"
            >
              Time (IST) <span className="text-[#C65C3B]">*</span>
            </label>
            <input
              id="reminder-time-input"
              type="time"
              required
              value={timeStr}
              onChange={(event) => {
                setTimeStr(event.target.value);
                if (errors.time) {
                  setErrors((prev) => ({ ...prev, time: undefined }));
                }
              }}
              aria-invalid={Boolean(errors.time)}
              className="mt-1.5 w-full rounded border border-[#D5D2C6] bg-white px-3 py-2 font-mono text-xs text-[#1F241D] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
            />
            {errors.time && (
              <p role="alert" className="mt-1 text-xs text-[#B24F31]">
                {errors.time}
              </p>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor="reminder-note-input"
              className="block text-xs font-medium text-[#343C2C]"
            >
              Details (optional)
            </label>
            <input
              id="reminder-note-input"
              type="text"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Context, call link, or follow-up checklist..."
              className="mt-1.5 w-full rounded border border-[#D5D2C6] bg-white px-3 py-2 text-sm text-[#1F241D] placeholder:text-[#8E9587] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
            />
          </div>

          <button
            type="submit"
            disabled={creating}
            className="inline-flex h-[38px] items-center justify-center gap-1.5 rounded bg-[#C65C3B] px-4 text-xs font-medium text-white hover:bg-[#E88A5B] active:bg-[#B24F31] disabled:opacity-60 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{creating ? 'Scheduling...' : 'Add Reminder'}</span>
          </button>
        </div>
      </form>

      {/* Active & Upcoming Reminders List */}
      <div className="mt-7">
        <div className="flex items-center justify-between border-b border-[#E2E0D6] pb-2.5">
          <h3 className="text-xs font-semibold text-[#343C2C]">
            Upcoming &amp; Due Reminders
          </h3>
          <span className="font-mono text-[11px] tabular-nums text-[#6E7667]">
            {activeReminders.length}
          </span>
        </div>

        {activeReminders.length === 0 ? (
          <div className="py-10 text-left">
            <p className="text-sm font-medium text-[#343C2C]">
              No active reminders for {clientName}
            </p>
            <p className="mt-1 text-xs text-[#6E7667]">
              Set a date and time above. Assigned team members will automatically
              hear a chime and receive an in-screen popup when it hits.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#E2E0D6]">
            {activeReminders.map((reminder) => {
              const overdue = isReminderOverdue(reminder, nowMs);
              return (
                <li
                  key={reminder.id}
                  data-testid={`reminder-item-${reminder.id}`}
                  className="flex flex-wrap items-start justify-between gap-4 py-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CalendarClock
                        className={`h-4 w-4 shrink-0 ${
                          overdue ? 'text-[#C65C3B]' : 'text-[#5D6B42]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-semibold text-[#1F241D]">
                        {reminder.title}
                      </span>
                      {overdue && (
                        <span className="font-mono text-[11px] font-medium text-[#B24F31]">
                          · Due now
                        </span>
                      )}
                    </div>

                    {reminder.note && (
                      <p className="mt-1 pl-6 text-xs leading-relaxed text-[#565E50]">
                        {reminder.note}
                      </p>
                    )}

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 pl-6 text-xs text-[#6E7667]">
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          overdue ? 'font-medium text-[#B24F31]' : 'text-[#343C2C]'
                        }`}
                      >
                        {formatReminderDateTime(reminder.remindAt)}
                      </span>
                      {reminder.createdByName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Set by {reminder.createdByName}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void onToggleComplete(reminder.id, true)}
                      aria-label={`Mark "${reminder.title}" complete`}
                      className="inline-flex items-center gap-1 rounded border border-[#D5D2C6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#343C2C] hover:border-[#5D6B42] hover:bg-[#F5E9D5]/55 transition-colors duration-150 whitespace-nowrap cursor-pointer"
                    >
                      <Check
                        className="h-3.5 w-3.5 text-[#5D6B42]"
                        aria-hidden="true"
                      />
                      <span>Done</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeleteReminder(reminder.id)}
                      aria-label={`Delete reminder "${reminder.title}"`}
                      className="flex h-8 w-8 items-center justify-center rounded text-[#6E7667] hover:bg-[#F5E9D5] hover:text-[#A83C20] transition-colors duration-150 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Completed Reminders */}
      {completedReminders.length > 0 && (
        <div className="mt-8">
          <div className="flex items-center justify-between border-b border-[#E2E0D6] pb-2.5">
            <h3 className="text-xs font-semibold text-[#6E7667]">Completed</h3>
            <span className="font-mono text-[11px] tabular-nums text-[#6E7667]">
              {completedReminders.length}
            </span>
          </div>
          <ul className="divide-y divide-[#E2E0D6]">
            {completedReminders.map((reminder) => (
              <li
                key={reminder.id}
                className="flex flex-wrap items-center justify-between gap-4 py-3 opacity-75"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-[#565E50] line-through">
                    {reminder.title}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#6E7667]">
                    {formatReminderDateTime(reminder.remindAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onToggleComplete(reminder.id, false)}
                    aria-label={`Reopen reminder "${reminder.title}"`}
                    className="inline-flex items-center gap-1 rounded border border-[#D5D2C6] bg-white px-2.5 py-1 text-xs text-[#565E50] hover:text-[#1F241D] transition-colors duration-150 whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reopen</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteReminder(reminder.id)}
                    aria-label={`Delete completed reminder "${reminder.title}"`}
                    className="flex h-7 w-7 items-center justify-center rounded text-[#6E7667] hover:bg-[#F5E9D5] hover:text-[#A83C20] transition-colors duration-150 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
