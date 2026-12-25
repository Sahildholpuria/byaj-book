/**
 * Minimal, calm design palette inspired by crisp paper ledgers and Indian ink.
 * High contrast for readability across budget Android phones and iPhones.
 */
export const colors = {
  bg: '#F7F5F0', // Warm off-white paper canvas
  surface: '#FFFFFF',
  surfaceMuted: '#EFECE5',
  border: '#E2DDD2',
  borderStrong: '#CBC4B5',

  ink: '#1A1F1C',
  inkSecondary: '#555E58',
  inkMuted: '#7E8680',

  // Primary brand — deep forest green (trust, clarity, money)
  primary: '#1B5E43',
  primaryPressed: '#144933',
  primarySoft: '#E6F2EC',

  // Semantic colors for Diya (Given / Receivable) vs Liya (Borrowed / Payable)
  given: '#1B5E43',
  givenSoft: '#E6F2EC',
  borrowed: '#B4432C',
  borrowedSoft: '#FBECE8',

  // Highlights
  amber: '#9A6200',
  amberSoft: '#FDF4E1',
  danger: '#B3261E',
  dangerSoft: '#FDECEA',
  settled: '#4A5568',
  settledSoft: '#EDF0F4',

  white: '#FFFFFF',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const shadow = {
  card: {
    shadowColor: '#1A1F1C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  floating: {
    shadowColor: '#1A1F1C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 6,
  },
} as const;
