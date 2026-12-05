import { BellRing, Check, Clock, ExternalLink, Volume2, X } from 'lucide-react';
import { playReminderJingle } from '../utils/jinglePlayer';
import {
  formatReminderDateTime,
  type DueReminderAlert,
} from '../utils/reminderHelpers';
import { FolioLogo } from './FolioLogo';

interface ReminderAlertPopupProps {
  dueAlerts: DueReminderAlert[];
  onComplete: (reminderId: string) => Promise<void>;
  onSnooze: (reminderId: string, minutes: number) => Promise<void>;
  onDismiss: (reminderId: string) => void;
  onOpenClient: (clientId: string) => void;
}

export function ReminderAlertPopup({
  dueAlerts,
  onComplete,
  onSnooze,
  onDismiss,
  onOpenClient,
}: ReminderAlertPopupProps) {
  if (dueAlerts.length === 0) return null;

  const active = dueAlerts[0];
  const { reminder, client } = active;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#1F241D]/50 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="reminder-popup-title"
      data-testid="reminder-alert-popup"
    >
      <div className="w-full max-w-md overflow-hidden rounded-md border border-[#343C2C]/25 bg-white text-[#1F241D] shadow-xl">
        {/* Blood Orange & Olive Editorial Banner */}
        <div className="flex items-center justify-between border-b border-[#46503B] border-t-4 border-t-[#C65C3B] bg-[#343C2C] px-5 py-3.5 text-[#FAF9F5]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FolioLogo size={24} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <BellRing
                  className="h-3.5 w-3.5 shrink-0 text-[#E88A5B]"
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold tracking-tight text-[#FAF9F5]">
                  Client Reminder
                </span>
                {dueAlerts.length > 1 && (
                  <span className="font-mono text-[10px] tabular-nums text-[#E88A5B]">
                    · 1 of {dueAlerts.length}
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-[#C7CEBD]">
                {client.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onDismiss(reminder.id)}
            aria-label="Dismiss reminder alert"
            className="flex h-8 w-8 items-center justify-center rounded text-[#C7CEBD] hover:bg-[#414B37] hover:text-[#FAF9F5] transition-colors duration-150 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5">
          <h2
            id="reminder-popup-title"
            className="text-lg font-semibold leading-snug tracking-tight text-[#1F241D]"
          >
            {reminder.title}
          </h2>

          <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-[#565E50]">
            <span className="font-mono text-xs font-medium tabular-nums text-[#C65C3B]">
              {formatReminderDateTime(reminder.remindAt)}
            </span>
            {reminder.createdByName && (
              <>
                <span aria-hidden="true">·</span>
                <span>Scheduled by {reminder.createdByName}</span>
              </>
            )}
          </div>

          {reminder.note && (
            <p className="mt-3 rounded border border-[#E2E0D6] bg-[#FAF9F5] px-3.5 py-2.5 text-sm leading-relaxed text-[#343C2C]">
              {reminder.note}
            </p>
          )}

          {/* Secondary Utility Row */}
          <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => playReminderJingle()}
              className="inline-flex items-center gap-1.5 text-[#5D6B42] hover:text-[#343C2C] font-medium cursor-pointer"
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Replay jingle</span>
            </button>
            <span aria-hidden="true" className="text-[#D5D2C6]">
              ·
            </span>
            <button
              type="button"
              onClick={() => {
                onDismiss(reminder.id);
                onOpenClient(client.id);
              }}
              className="inline-flex items-center gap-1.5 text-[#5D6B42] hover:text-[#343C2C] font-medium cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open {client.name}</span>
            </button>
          </div>
        </div>

        {/* Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E0D6] bg-[#FAF9F5] px-5 py-3.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void onSnooze(reminder.id, 5)}
              className="inline-flex items-center gap-1 rounded border border-[#D5D2C6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#343C2C] hover:border-[#5D6B42] hover:bg-[#F5E9D5]/50 transition-colors duration-150 whitespace-nowrap cursor-pointer"
            >
              <Clock className="h-3 w-3 text-[#5D6B42]" aria-hidden="true" />
              <span>Snooze 5m</span>
            </button>
            <button
              type="button"
              onClick={() => void onSnooze(reminder.id, 15)}
              className="inline-flex items-center gap-1 rounded border border-[#D5D2C6] bg-white px-2.5 py-1.5 text-xs font-medium text-[#343C2C] hover:border-[#5D6B42] hover:bg-[#F5E9D5]/50 transition-colors duration-150 whitespace-nowrap cursor-pointer"
            >
              <span>15m</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onDismiss(reminder.id)}
              className="rounded border border-[#D5D2C6] bg-white px-3 py-1.5 text-xs font-medium text-[#565E50] hover:text-[#1F241D] transition-colors duration-150 whitespace-nowrap cursor-pointer"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={() => void onComplete(reminder.id)}
              className="inline-flex items-center gap-1.5 rounded bg-[#C65C3B] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#E88A5B] active:bg-[#B24F31] transition-colors duration-150 whitespace-nowrap cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mark Complete</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
