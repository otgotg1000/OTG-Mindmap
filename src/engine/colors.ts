import { ThemeMode } from '../types/mindmap';

export const BRANCH_PALETTE = [
  '#38BDF8', // Sky
  '#A78BFA', // Violet
  '#34D399', // Emerald
  '#FBBF24', // Amber
  '#F472B6', // Pink
  '#FB7185', // Rose
  '#2DD4BF', // Teal
  '#60A5FA', // Blue
] as const;

export interface ThemePreset {
  id: ThemeMode;
  label: string;
  isDark: boolean;
  bg: string;
  nodeBg: string;
  rootBg: string;
  textPrimary: string;
  rootText: string;
  linkColor: string;
  accent: string;
  swatches: [string, string, string];
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'dark',
    label: 'Midnight Slate',
    isDark: true,
    bg: '#0E1015',
    nodeBg: '#171A21',
    rootBg: '#1E2430',
    textPrimary: '#F1F5F9',
    rootText: '#F8FAFC',
    linkColor: '#94A3B8',
    accent: '#38BDF8',
    swatches: ['#0E1015', '#1E2430', '#38BDF8'],
  },
  {
    id: 'light',
    label: 'Crisp Light',
    isDark: false,
    bg: '#F8FAFC',
    nodeBg: '#FFFFFF',
    rootBg: '#0F172A',
    textPrimary: '#0F172A',
    rootText: '#F8FAFC',
    linkColor: '#64748B',
    accent: '#0284C7',
    swatches: ['#F8FAFC', '#0F172A', '#0284C7'],
  },
  {
    id: 'warm-paper',
    label: 'Warm Paper',
    isDark: false,
    bg: '#FAF6EE',
    nodeBg: '#FFFDF9',
    rootBg: '#2C2A25',
    textPrimary: '#24211D',
    rootText: '#FAF6EE',
    linkColor: '#7C7267',
    accent: '#B45309',
    swatches: ['#FAF6EE', '#2C2A25', '#D97706'],
  },
  {
    id: 'ocean',
    label: 'Deep Ocean',
    isDark: true,
    bg: '#071524',
    nodeBg: '#0D2238',
    rootBg: '#112E4D',
    textPrimary: '#ECFEFF',
    rootText: '#ECFEFF',
    linkColor: '#7DD3FC',
    accent: '#22D3EE',
    swatches: ['#071524', '#112E4D', '#22D3EE'],
  },
  {
    id: 'cotton-candy',
    label: 'Cotton Candy',
    isDark: false,
    bg: '#FFF4FA',
    nodeBg: '#FFFFFF',
    rootBg: '#701A75',
    textPrimary: '#3B123C',
    rootText: '#FDF2F8',
    linkColor: '#A21CAF',
    accent: '#EC4899',
    swatches: ['#FFF4FA', '#EC4899', '#38BDF8'],
  },
  {
    id: 'cyberpunk-volt',
    label: 'Cyberpunk Volt',
    isDark: true,
    bg: '#07080F',
    nodeBg: '#101321',
    rootBg: '#181E34',
    textPrimary: '#F4F7FF',
    rootText: '#D9FF00',
    linkColor: '#94A3B8',
    accent: '#D9FF00',
    swatches: ['#07080F', '#D9FF00', '#00F0FF'],
  },
];

export function getThemePreset(theme: ThemeMode): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === theme) || THEME_PRESETS[0];
}

export const ROOT_ACCENT_DARK = '#38BDF8';
export const ROOT_ACCENT_LIGHT = '#0284C7';

export function pickBranchColor(index: number): string {
  return BRANCH_PALETTE[((index % BRANCH_PALETTE.length) + BRANCH_PALETTE.length) % BRANCH_PALETTE.length];
}

/**
 * Convert a hex color (#RRGGBB) to rgba(r, g, b, alpha).
 */
export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) {
    return `rgba(56, 189, 248, ${alpha})`;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
