export type HighlightColorKey = 'yellow' | 'orange' | 'blue';

export interface HighlightPreset {
  id: HighlightColorKey;
  label: string;
  ariaLabel: string;
  background: string;
  swatchBorder: string;
}

export const HIGHLIGHT_PALETTE: readonly HighlightPreset[] = [
  {
    id: 'yellow',
    label: 'Yellow',
    ariaLabel: 'Highlight yellow',
    background: '#FEF08A',
    swatchBorder: '#EAB308',
  },
  {
    id: 'orange',
    label: 'Orange',
    ariaLabel: 'Highlight orange',
    background: '#FED7AA',
    swatchBorder: '#EA8C42',
  },
  {
    id: 'blue',
    label: 'Blue',
    ariaLabel: 'Highlight blue',
    background: '#DBEAFE',
    swatchBorder: '#60A5FA',
  },
] as const;

const PRESET_BY_ID: Record<HighlightColorKey, HighlightPreset> = {
  yellow: HIGHLIGHT_PALETTE[0],
  orange: HIGHLIGHT_PALETTE[1],
  blue: HIGHLIGHT_PALETTE[2],
};

const RGB_TO_PRESET: Record<string, HighlightColorKey> = {
  'rgb(254, 240, 138)': 'yellow',
  'rgb(254, 215, 170)': 'orange',
  'rgb(219, 234, 254)': 'blue',
};

export function isValidHighlightColor(
  value: unknown,
): value is HighlightColorKey {
  return value === 'yellow' || value === 'orange' || value === 'blue';
}

export function getHighlightPreset(
  value: unknown,
): HighlightPreset | null {
  if (!isValidHighlightColor(value)) return null;
  return PRESET_BY_ID[value];
}

/**
 * Safely resolves an HTML `<mark>` element's color attribute or inline
 * background-color back to one of Folio's three allowed pastel presets.
 */
export function resolveHighlightColorFromElement(
  dataHighlight: string | null | undefined,
  styleBackground: string | null | undefined,
): HighlightColorKey | null {
  if (typeof dataHighlight === 'string') {
    const normalizedAttr = dataHighlight.trim().toLowerCase();
    if (isValidHighlightColor(normalizedAttr)) {
      return normalizedAttr;
    }
  }

  if (typeof styleBackground === 'string') {
    const normalizedBg = styleBackground
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');

    for (const preset of HIGHLIGHT_PALETTE) {
      if (normalizedBg === preset.background.toLowerCase()) {
        return preset.id;
      }
    }

    const compactRgb = normalizedBg.replace(/\s*,\s*/g, ', ');
    if (compactRgb in RGB_TO_PRESET) {
      return RGB_TO_PRESET[compactRgb];
    }
  }

  return null;
}

/**
 * Determines the next highlight color when a user clicks a pastel swatch.
 * Clicking the currently active swatch toggles highlighting off (`null`);
 * clicking a different swatch switches directly to that pastel color.
 */
export function getNextHighlightColor(
  activeColor: HighlightColorKey | null,
  clickedColor: HighlightColorKey,
): HighlightColorKey | null {
  return activeColor === clickedColor ? null : clickedColor;
}

/**
 * Determines whether clicking a document table row should open the document.
 * Ignores clicks on interactive controls (like Delete/Open buttons) and avoids
 * navigating when the user just dragged to select text.
 */
export function shouldOpenDocumentFromRowClick(options: {
  clickedInteractiveChild: boolean;
  selectedText: string;
}): boolean {
  if (options.clickedInteractiveChild) return false;
  if (options.selectedText.trim().length > 0) return false;
  return true;
}
