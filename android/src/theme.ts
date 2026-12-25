export interface Palette {
  bg: string;
  surface: string;
  surfaceMuted: string;
  ink: string;
  inkMuted: string;
  inkSubtle: string;
  border: string;
  borderStrong: string;
  accent: string;
  accentSoft: string;
  ok: string;
  err: string;
}

export const LIGHT_PALETTE: Palette = {
  bg: '#F6F6F3',
  surface: '#FFFFFF',
  surfaceMuted: '#EFEFEA',
  ink: '#161614',
  inkMuted: '#686862',
  inkSubtle: '#8F8F88',
  border: '#E5E5DF',
  borderStrong: '#D4D4CC',
  accent: '#D95D39',
  accentSoft: 'rgba(217, 93, 57, 0.12)',
  ok: '#2E7D52',
  err: '#B83A2D',
};

export const DARK_PALETTE: Palette = {
  bg: '#111110',
  surface: '#1A1A18',
  surfaceMuted: '#242421',
  ink: '#F3F3EE',
  inkMuted: '#9A9A93',
  inkSubtle: '#6E6E68',
  border: '#2A2A26',
  borderStrong: '#3A3A35',
  accent: '#E56F4C',
  accentSoft: 'rgba(229, 111, 76, 0.18)',
  ok: '#5BBD84',
  err: '#E06C60',
};
