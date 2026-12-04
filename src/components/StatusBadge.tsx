import type { ClientStatus, DocumentStatus } from '../types/crm';

interface StatusBadgeProps {
  status: ClientStatus | DocumentStatus;
}

const STATUS_STYLES: Record<ClientStatus | DocumentStatus, string> = {
  Active: 'bg-[#5D6B42]/15 text-[#343C2C] border-[#5D6B42]/35',
  Onboarding: 'bg-[#F5E9D5] text-[#8E3B21] border-[#C65C3B]/35',
  Archived: 'bg-[#EAE8DF] text-[#565E50] border-[#D2CFC2]',
  Draft: 'bg-[#EAE8DF] text-[#565E50] border-[#D2CFC2]',
  'In Review': 'bg-[#F5E9D5] text-[#8E3B21] border-[#C65C3B]/35',
  Final: 'bg-[#5D6B42]/15 text-[#343C2C] border-[#5D6B42]/35',
};

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-sm border whitespace-nowrap shrink-0 ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}
