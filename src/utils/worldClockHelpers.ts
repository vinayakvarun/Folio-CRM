export const INDIA_TIMEZONE = 'Asia/Kolkata';
export const MAX_CLOCK_SLOTS = 3;
export const CLOCK_SPACE_STORAGE_PREFIX = 'folio_clock_space_v1:';

export interface WorldClockCity {
  id: string;
  city: string;
  shortCode: string;
  country: string;
  timeZone: string;
}

export interface ClockDisplaySnapshot {
  clock: WorldClockCity;
  /** Compact AM/PM time without seconds, e.g. "11:42 PM" */
  timeShort: string;
  /** Full AM/PM time with seconds, e.g. "11:42:08 PM" */
  timeWithSeconds: string;
  /** Short local date, e.g. "Sat, Dec 5" */
  dateLabel: string;
  /** Local 24-hour hour (0-23) used for day/evening classification */
  hour24: number;
  /** True between 06:00 and 17:59 local time (Sun); false 18:00-05:59 (Moon) */
  isDaytime: boolean;
  /** Human-readable phase label ("Day" or "Evening" / "Night") */
  phaseLabel: 'Day' | 'Evening' | 'Night';
  /** Relative offset compared to India Standard Time, e.g. "IST", "-5.5h", "+3.5h" */
  offsetVsIndia: string;
}

export const WORLD_CLOCK_CATALOG: WorldClockCity[] = [
  {
    id: 'asia-kolkata',
    city: 'India',
    shortCode: 'IND',
    country: 'India (IST)',
    timeZone: 'Asia/Kolkata',
  },
  {
    id: 'europe-london',
    city: 'London',
    shortCode: 'LON',
    country: 'United Kingdom',
    timeZone: 'Europe/London',
  },
  {
    id: 'america-new-york',
    city: 'New York',
    shortCode: 'NYC',
    country: 'United States (ET)',
    timeZone: 'America/New_York',
  },
  {
    id: 'america-los-angeles',
    city: 'Los Angeles',
    shortCode: 'LAX',
    country: 'United States (PT)',
    timeZone: 'America/Los_Angeles',
  },
  {
    id: 'america-chicago',
    city: 'Chicago',
    shortCode: 'CHI',
    country: 'United States (CT)',
    timeZone: 'America/Chicago',
  },
  {
    id: 'america-toronto',
    city: 'Toronto',
    shortCode: 'TOR',
    country: 'Canada',
    timeZone: 'America/Toronto',
  },
  {
    id: 'america-vancouver',
    city: 'Vancouver',
    shortCode: 'YVR',
    country: 'Canada',
    timeZone: 'America/Vancouver',
  },
  {
    id: 'asia-dubai',
    city: 'Dubai',
    shortCode: 'DXB',
    country: 'United Arab Emirates',
    timeZone: 'Asia/Dubai',
  },
  {
    id: 'asia-riyadh',
    city: 'Riyadh',
    shortCode: 'RUH',
    country: 'Saudi Arabia',
    timeZone: 'Asia/Riyadh',
  },
  {
    id: 'asia-singapore',
    city: 'Singapore',
    shortCode: 'SGP',
    country: 'Singapore',
    timeZone: 'Asia/Singapore',
  },
  {
    id: 'asia-tokyo',
    city: 'Tokyo',
    shortCode: 'TYO',
    country: 'Japan',
    timeZone: 'Asia/Tokyo',
  },
  {
    id: 'asia-seoul',
    city: 'Seoul',
    shortCode: 'SEL',
    country: 'South Korea',
    timeZone: 'Asia/Seoul',
  },
  {
    id: 'asia-hong-kong',
    city: 'Hong Kong',
    shortCode: 'HKG',
    country: 'Hong Kong',
    timeZone: 'Asia/Hong_Kong',
  },
  {
    id: 'asia-bangkok',
    city: 'Bangkok',
    shortCode: 'BKK',
    country: 'Thailand',
    timeZone: 'Asia/Bangkok',
  },
  {
    id: 'asia-manila',
    city: 'Manila',
    shortCode: 'MNL',
    country: 'Philippines',
    timeZone: 'Asia/Manila',
  },
  {
    id: 'australia-sydney',
    city: 'Sydney',
    shortCode: 'SYD',
    country: 'Australia',
    timeZone: 'Australia/Sydney',
  },
  {
    id: 'australia-melbourne',
    city: 'Melbourne',
    shortCode: 'MEL',
    country: 'Australia',
    timeZone: 'Australia/Melbourne',
  },
  {
    id: 'pacific-auckland',
    city: 'Auckland',
    shortCode: 'AKL',
    country: 'New Zealand',
    timeZone: 'Pacific/Auckland',
  },
  {
    id: 'europe-paris',
    city: 'Paris',
    shortCode: 'PAR',
    country: 'France',
    timeZone: 'Europe/Paris',
  },
  {
    id: 'europe-berlin',
    city: 'Berlin',
    shortCode: 'BER',
    country: 'Germany',
    timeZone: 'Europe/Berlin',
  },
  {
    id: 'europe-amsterdam',
    city: 'Amsterdam',
    shortCode: 'AMS',
    country: 'Netherlands',
    timeZone: 'Europe/Amsterdam',
  },
  {
    id: 'europe-zurich',
    city: 'Zurich',
    shortCode: 'ZRH',
    country: 'Switzerland',
    timeZone: 'Europe/Zurich',
  },
  {
    id: 'europe-dublin',
    city: 'Dublin',
    shortCode: 'DUB',
    country: 'Ireland',
    timeZone: 'Europe/Dublin',
  },
  {
    id: 'europe-madrid',
    city: 'Madrid',
    shortCode: 'MAD',
    country: 'Spain',
    timeZone: 'Europe/Madrid',
  },
  {
    id: 'europe-stockholm',
    city: 'Stockholm',
    shortCode: 'STO',
    country: 'Sweden',
    timeZone: 'Europe/Stockholm',
  },
  {
    id: 'europe-istanbul',
    city: 'Istanbul',
    shortCode: 'IST',
    country: 'Turkey',
    timeZone: 'Europe/Istanbul',
  },
  {
    id: 'africa-johannesburg',
    city: 'Johannesburg',
    shortCode: 'JNB',
    country: 'South Africa',
    timeZone: 'Africa/Johannesburg',
  },
  {
    id: 'america-sao-paulo',
    city: 'São Paulo',
    shortCode: 'SAO',
    country: 'Brazil',
    timeZone: 'America/Sao_Paulo',
  },
  {
    id: 'america-mexico-city',
    city: 'Mexico City',
    shortCode: 'MEX',
    country: 'Mexico',
    timeZone: 'America/Mexico_City',
  },
];

export const DEFAULT_INDIA_CLOCK: WorldClockCity = WORLD_CLOCK_CATALOG[0];

export function getDefaultClockSpace(): WorldClockCity[] {
  return [DEFAULT_INDIA_CLOCK];
}

export function getClockSpaceStorageKey(userId: string): string {
  return `${CLOCK_SPACE_STORAGE_PREFIX}${userId}`;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

/**
 * Sanitizes and clamps a member's saved clock-space to 1..MAX_CLOCK_SLOTS valid,
 * deduplicated cities. Falls back to India (IST) if empty or malformed.
 */
export function sanitizeClockSpace(raw: unknown): WorldClockCity[] {
  if (!Array.isArray(raw)) {
    return getDefaultClockSpace();
  }

  const seenTimeZones = new Set<string>();
  const valid: WorldClockCity[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<WorldClockCity>;
    const tz =
      typeof candidate.timeZone === 'string' ? candidate.timeZone.trim() : '';
    if (!tz || seenTimeZones.has(tz) || !isValidTimeZone(tz)) continue;

    const catalogMatch = WORLD_CLOCK_CATALOG.find((c) => c.timeZone === tz);
    if (catalogMatch) {
      valid.push(catalogMatch);
    } else if (
      typeof candidate.city === 'string' &&
      candidate.city.trim().length > 0
    ) {
      const city = candidate.city.trim();
      const shortCode =
        typeof candidate.shortCode === 'string' && candidate.shortCode.trim()
          ? candidate.shortCode.trim().toUpperCase().slice(0, 4)
          : city.slice(0, 3).toUpperCase();
      valid.push({
        id:
          typeof candidate.id === 'string' && candidate.id.trim()
            ? candidate.id.trim()
            : tz.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        city,
        shortCode,
        country:
          typeof candidate.country === 'string' && candidate.country.trim()
            ? candidate.country.trim()
            : tz,
        timeZone: tz,
      });
    } else {
      continue;
    }

    seenTimeZones.add(tz);
    if (valid.length >= MAX_CLOCK_SLOTS) break;
  }

  return valid.length > 0 ? valid : getDefaultClockSpace();
}

export function addClockToSpace(
  current: readonly WorldClockCity[],
  city: WorldClockCity,
): WorldClockCity[] {
  if (current.length >= MAX_CLOCK_SLOTS) {
    return [...current];
  }
  if (current.some((item) => item.timeZone === city.timeZone)) {
    return [...current];
  }
  return [...current, city];
}

export function removeClockFromSpace(
  current: readonly WorldClockCity[],
  timeZone: string,
): WorldClockCity[] {
  if (current.length <= 1) {
    return [...current];
  }
  const filtered = current.filter((item) => item.timeZone !== timeZone);
  return filtered.length > 0 ? filtered : [...current];
}

export function filterWorldClockCatalog(
  query: string,
  excludeTimeZones: readonly string[] = [],
): WorldClockCity[] {
  const excluded = new Set(excludeTimeZones);
  const needle = query.trim().toLowerCase();

  return WORLD_CLOCK_CATALOG.filter((entry) => {
    if (excluded.has(entry.timeZone)) return false;
    if (!needle) return true;
    return (
      entry.city.toLowerCase().includes(needle) ||
      entry.country.toLowerCase().includes(needle) ||
      entry.shortCode.toLowerCase().includes(needle) ||
      entry.timeZone.toLowerCase().includes(needle)
    );
  });
}

/**
 * Classifies local 24-hour time into Daytime (Sun: 06:00-17:59) vs Evening/Night (Moon: 18:00-05:59).
 */
export function classifyDayPhase(hour24: number): {
  isDaytime: boolean;
  phaseLabel: 'Day' | 'Evening' | 'Night';
} {
  const normalized = ((hour24 % 24) + 24) % 24;
  if (normalized >= 6 && normalized < 18) {
    return { isDaytime: true, phaseLabel: 'Day' };
  }
  if (normalized >= 18 && normalized < 21) {
    return { isDaytime: false, phaseLabel: 'Evening' };
  }
  return { isDaytime: false, phaseLabel: 'Night' };
}

function getTimeZoneOffsetMinutes(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }

  const asUtcMs = Date.UTC(
    map.year,
    (map.month ?? 1) - 1,
    map.day ?? 1,
    map.hour ?? 0,
    map.minute ?? 0,
    map.second ?? 0,
  );
  return Math.round((asUtcMs - date.getTime()) / 60_000);
}

export function formatOffsetVsIndia(date: Date, timeZone: string): string {
  if (timeZone === INDIA_TIMEZONE) {
    return 'IST';
  }
  const indiaOffsetMin = getTimeZoneOffsetMinutes(date, INDIA_TIMEZONE);
  const targetOffsetMin = getTimeZoneOffsetMinutes(date, timeZone);
  const diffMin = targetOffsetMin - indiaOffsetMin;

  if (diffMin === 0) return 'Same as IST';

  const sign = diffMin > 0 ? '+' : '-';
  const absMin = Math.abs(diffMin);
  const hours = Math.floor(absMin / 60);
  const remMin = absMin % 60;

  if (remMin === 0) {
    return `${sign}${hours}h vs IST`;
  }
  if (remMin === 30) {
    return `${sign}${hours}.5h vs IST`;
  }
  return `${sign}${hours}h ${remMin}m vs IST`;
}

export function formatClockSnapshot(
  clock: WorldClockCity,
  nowMs: number,
): ClockDisplaySnapshot {
  const date = new Date(nowMs);

  const timeShort = new Intl.DateTimeFormat('en-US', {
    timeZone: clock.timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);

  const timeWithSeconds = new Intl.DateTimeFormat('en-US', {
    timeZone: clock.timeZone,
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);

  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: clock.timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date);

  const hourParts = new Intl.DateTimeFormat('en-US', {
    timeZone: clock.timeZone,
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hourPart = hourParts.find((part) => part.type === 'hour');
  const hour24 = hourPart ? Number(hourPart.value) % 24 : 0;

  const { isDaytime, phaseLabel } = classifyDayPhase(hour24);
  const offsetVsIndia = formatOffsetVsIndia(date, clock.timeZone);

  return {
    clock,
    timeShort,
    timeWithSeconds,
    dateLabel,
    hour24,
    isDaytime,
    phaseLabel,
    offsetVsIndia,
  };
}

export function loadMemberClockSpace(
  userId: string,
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof window !==
  'undefined'
    ? window.localStorage
    : null,
): WorldClockCity[] {
  if (!userId || !storage) {
    return getDefaultClockSpace();
  }
  try {
    const raw = storage.getItem(getClockSpaceStorageKey(userId));
    if (!raw) return getDefaultClockSpace();
    return sanitizeClockSpace(JSON.parse(raw));
  } catch {
    return getDefaultClockSpace();
  }
}

export function saveMemberClockSpace(
  userId: string,
  clocks: readonly WorldClockCity[],
  storage: Pick<Storage, 'setItem'> | null | undefined = typeof window !==
  'undefined'
    ? window.localStorage
    : null,
): WorldClockCity[] {
  const sanitized = sanitizeClockSpace(clocks);
  if (!userId || !storage) return sanitized;
  try {
    storage.setItem(
      getClockSpaceStorageKey(userId),
      JSON.stringify(sanitized),
    );
  } catch {
    // Ignore storage quota errors
  }
  return sanitized;
}
