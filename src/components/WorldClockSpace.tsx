import { useEffect, useMemo, useRef, useState } from 'react';
import { Globe, Moon, Plus, RotateCcw, Search, Sun, X } from 'lucide-react';
import {
  DEFAULT_INDIA_CLOCK,
  filterWorldClockCatalog,
  formatClockSnapshot,
  MAX_CLOCK_SLOTS,
  type WorldClockCity,
} from '../utils/worldClockHelpers';

interface WorldClockSpaceProps {
  clocks: WorldClockCity[];
  nowMs: number;
  memberName?: string;
  variant?: 'desktop' | 'mobile';
  onAddClock: (city: WorldClockCity) => void;
  onRemoveClock: (timeZone: string) => void;
  onResetDefault: () => void;
}

export function WorldClockSpace({
  clocks,
  nowMs,
  memberName,
  variant = 'desktop',
  onAddClock,
  onRemoveClock,
  onResetDefault,
}: WorldClockSpaceProps) {
  const [open, setOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const snapshots = useMemo(
    () => clocks.map((clock) => formatClockSnapshot(clock, nowMs)),
    [clocks, nowMs],
  );

  const availableCities = useMemo(
    () =>
      filterWorldClockCatalog(
        cityQuery,
        clocks.map((c) => c.timeZone),
      ),
    [cityQuery, clocks],
  );

  const canAddMore = clocks.length < MAX_CLOCK_SLOTS;
  const hasIndiaPinned = clocks.some(
    (c) => c.timeZone === DEFAULT_INDIA_CLOCK.timeZone,
  );
  const firstName = memberName?.trim().split(/\s+/)[0] || 'You';

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open && canAddMore) {
      window.setTimeout(() => searchInputRef.current?.focus(), 20);
    }
    if (!open) {
      setCityQuery('');
    }
  }, [open, canAddMore]);

  const primarySnapshot = snapshots[0];

  return (
    <div ref={containerRef} className="relative shrink-0">
      {variant === 'mobile' ? (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label="Open Clock Space"
          data-testid="world-clock-trigger-mobile"
          className="inline-flex h-8 items-center gap-1.5 rounded border border-[#46503B] bg-[#2B3224] px-2 text-[11px] text-[#FAF9F5] hover:bg-[#414B37] transition-colors duration-150 whitespace-nowrap cursor-pointer"
        >
          {primarySnapshot?.isDaytime ? (
            <Sun
              className="h-3.5 w-3.5 shrink-0 text-[#E88A5B]"
              aria-hidden="true"
            />
          ) : (
            <Moon
              className="h-3.5 w-3.5 shrink-0 text-[#C7CEBD]"
              aria-hidden="true"
            />
          )}
          <span className="font-mono font-medium tabular-nums">
            {primarySnapshot?.timeShort}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label="Open Clock Space"
          data-testid="world-clock-trigger"
          title="Open your personal Clock Space (up to 3 world clocks)"
          className={`flex h-8 items-center rounded border bg-white text-xs transition-colors duration-150 whitespace-nowrap cursor-pointer ${
            open
              ? 'border-[#343C2C] text-[#1F241D]'
              : 'border-[#D5D2C6] text-[#343C2C] hover:border-[#343C2C]'
          }`}
        >
          <span className="flex items-center divide-x divide-[#E2E0D6]">
            {snapshots.map((snap) => (
              <span
                key={snap.clock.timeZone}
                data-testid={`topbar-clock-${snap.clock.id}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1"
              >
                {snap.isDaytime ? (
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
                <span className="text-[11px] font-medium text-[#6E7667]">
                  {snap.clock.shortCode}
                </span>
                <span className="font-mono text-xs font-medium tabular-nums text-[#1F241D]">
                  {snap.timeShort}
                </span>
              </span>
            ))}
          </span>

          {canAddMore && (
            <span
              aria-hidden="true"
              className="flex h-full items-center border-l border-[#E2E0D6] px-2 text-[#8D985D]"
            >
              <Plus className="h-3 w-3" />
            </span>
          )}
        </button>
      )}

      {/* Personal World Clock Space Popover */}
      {open && (
        <div
          role="dialog"
          aria-label="My Clock Space"
          data-testid="world-clock-popover"
          className="fixed right-3 top-13 z-50 w-[356px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-md border border-[#D5D2C6] bg-white text-[#1F241D] shadow-xl md:absolute md:right-0 md:top-full md:mt-2"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#E2E0D6] bg-[#FAF9F5] px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Globe
                  className="h-3.5 w-3.5 shrink-0 text-[#5D6B42]"
                  aria-hidden="true"
                />
                <h2 className="text-xs font-semibold text-[#1F241D]">
                  My Clock Space
                </h2>
                <span
                  data-testid="clock-slot-count"
                  className="font-mono text-[11px] tabular-nums text-[#6E7667]"
                >
                  {clocks.length} / {MAX_CLOCK_SLOTS}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#6E7667]">
                Personal to {firstName} · Live AM/PM world time
              </p>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close Clock Space"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-[#6E7667] hover:bg-[#EFECE2] hover:text-[#1F241D] transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Pinned Clocks (1 to 3) */}
          <ul
            aria-label="Pinned clocks"
            className="divide-y divide-[#E2E0D6] px-4"
          >
            {snapshots.map((snap) => (
              <li
                key={snap.clock.timeZone}
                data-testid={`clock-row-${snap.clock.id}`}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    title={`${snap.phaseLabel} in ${snap.clock.city}`}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded border ${
                      snap.isDaytime
                        ? 'border-[#E88A5B]/35 bg-[#FAF9F5] text-[#C65C3B]'
                        : 'border-[#5D6B42]/25 bg-[#F4F5F0] text-[#343C2C]'
                    }`}
                  >
                    {snap.isDaytime ? (
                      <Sun className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Moon className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-[#1F241D]">
                        {snap.clock.city}
                      </span>
                      <span className="font-mono text-[10px] text-[#6E7667]">
                        {snap.clock.shortCode}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#6E7667]">
                      <span>{snap.phaseLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{snap.offsetVsIndia}</span>
                      <span aria-hidden="true">·</span>
                      <span>{snap.dateLabel}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#1F241D]">
                    {snap.timeWithSeconds}
                  </span>

                  {clocks.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveClock(snap.clock.timeZone)}
                      aria-label={`Remove ${snap.clock.city} clock`}
                      title={`Remove ${snap.clock.city}`}
                      className="flex h-6 w-6 items-center justify-center rounded text-[#8E9587] hover:bg-[#F5E9D5] hover:text-[#A83C20] transition-colors cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {/* Add City Picker (when < 3 clocks) */}
          <div className="border-t border-[#E2E0D6] bg-[#FAF9F5]/65 px-4 py-3">
            {canAddMore ? (
              <div>
                <label
                  htmlFor="world-clock-city-search"
                  className="block text-[11px] font-medium text-[#343C2C]"
                >
                  Add world clock ({MAX_CLOCK_SLOTS - clocks.length}{' '}
                  {MAX_CLOCK_SLOTS - clocks.length === 1 ? 'slot' : 'slots'}{' '}
                  left)
                </label>

                <div className="relative mt-1.5">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E9587]"
                    aria-hidden="true"
                  />
                  <input
                    ref={searchInputRef}
                    id="world-clock-city-search"
                    type="search"
                    value={cityQuery}
                    onChange={(event) => setCityQuery(event.target.value)}
                    placeholder="Search city or country (e.g. London, New York)..."
                    className="w-full rounded border border-[#D5D2C6] bg-white py-1.5 pl-8 pr-3 text-xs text-[#1F241D] placeholder:text-[#8E9587] focus:border-[#C65C3B] focus:outline-none focus:ring-1 focus:ring-[#C65C3B]"
                  />
                </div>

                <ul
                  aria-label="Available world cities"
                  className="workspace-scroll mt-2 max-h-40 divide-y divide-[#ECEAE2] overflow-y-auto rounded border border-[#E2E0D6] bg-white"
                >
                  {availableCities.length === 0 ? (
                    <li className="px-3 py-3 text-xs text-[#6E7667]">
                      No matching cities found.
                    </li>
                  ) : (
                    availableCities.map((city) => {
                      const preview = formatClockSnapshot(city, nowMs);
                      return (
                        <li key={city.timeZone}>
                          <button
                            type="button"
                            onClick={() => {
                              onAddClock(city);
                              setCityQuery('');
                            }}
                            aria-label={`Add ${city.city} clock`}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-[#FAF9F5] transition-colors cursor-pointer"
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              {preview.isDaytime ? (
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
                              <span className="truncate font-medium text-[#1F241D]">
                                {city.city}
                              </span>
                              <span className="truncate text-[11px] text-[#6E7667]">
                                {city.country}
                              </span>
                            </span>
                            <span className="flex items-center gap-2 shrink-0">
                              <span className="font-mono text-[11px] tabular-nums text-[#565E50]">
                                {preview.timeShort}
                              </span>
                              <Plus
                                className="h-3.5 w-3.5 text-[#C65C3B]"
                                aria-hidden="true"
                              />
                            </span>
                          </button>
                        </li>
                      );
                    })
                  )}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-[#565E50]">
                Maximum of {MAX_CLOCK_SLOTS} clocks reached. Remove a clock
                above to add another city.
              </p>
            )}
          </div>

          {/* Footer: India reminder alignment note + reset */}
          <div className="flex items-center justify-between gap-2 border-t border-[#E2E0D6] bg-white px-4 py-2.5 text-[11px] text-[#6E7667]">
            <span>Reminders align to India time (IST).</span>
            {(!hasIndiaPinned || clocks.length > 1) && (
              <button
                type="button"
                onClick={onResetDefault}
                className="inline-flex items-center gap-1 font-medium text-[#5D6B42] hover:text-[#1F241D] transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>{hasIndiaPinned ? 'Reset' : 'Pin India'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
