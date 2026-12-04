import { createTheme } from '@mantine/core';

// Brand typeface. Plus Jakarta Sans (free, OFL) until a Gilroy webfont licence is available.
export const POS_FONT_FAMILY = '"Plus Jakarta Sans", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

export const burgersGoldPalette = [
  '#fff8eb',
  '#fdecc8',
  '#f9d88f',
  '#f3c25a',
  '#efb342', // 4: ámbar del modo oscuro
  '#e8a63e',
  '#e4a23c', // 6: marca ámbar (botones primarios en tema claro, texto oscuro encima)
  '#b97c1d',
  '#8a5a0b', // 8: ámbar para texto sobre blanco (contraste AA)
  '#5c3c06',
];

// Neutral gray for the light POS: separators and secondary text without beige tint.
export const burgersWarmGray = [
  '#f8f9fb',
  '#f1f3f6',
  '#e4e7ec',
  '#d0d5dd',
  '#98a2b3',
  '#667085',
  '#475467',
  '#344054',
  '#1d2939',
  '#101828',
];

export const burgersDarkScale = [
  '#f5eedc', // 0: texto crema cálido de la carta original
  '#e6dec8', // 1: crema suave
  '#b5b0a5', // 2: texto secundario de la carta
  '#8a8478', // 3: placeholders / iconos atenuados
  '#383838', // 4: bordes oscuros sutiles de la carta
  '#2f2f2f', // 5: hover oscuro
  '#292929', // 6: inputs / controles elevados (--menu-elevated)
  '#1c1c1c', // 7: tarjetas / sidebar / header / modales (--menu-surface)
  '#111111', // 8: fondo negro carbón principal (--menu-bg)
  '#0b0b0b', // 9: negro profundo
];

export const posCssVariablesResolver = () => ({
  variables: {},
  light: {
    '--mantine-color-body': '#f5f6f8',
    '--mantine-color-text': '#18181b',
    '--mantine-color-bright': '#09090b',
    '--mantine-color-dimmed': '#52525b',
    '--mantine-color-placeholder': '#71717a',
    '--mantine-color-default': '#ffffff',
    '--mantine-color-default-hover': '#f4f5f7',
    '--mantine-color-default-color': '#18181b',
    '--mantine-color-default-border': '#d0d5dd',
    '--mantine-color-disabled': '#f1f3f6',
    '--mantine-color-disabled-color': '#71717a',
    '--mantine-color-disabled-border': '#e4e7ec',
    '--mantine-color-anchor': '#8a5a0b',
    '--mantine-primary-color-filled': '#e4a23c',
    '--mantine-primary-color-filled-hover': '#d4912a',
    '--mantine-primary-color-light': 'rgba(228, 162, 60, 0.14)',
    '--mantine-primary-color-light-hover': 'rgba(228, 162, 60, 0.22)',
    '--mantine-primary-color-light-color': '#7a4d07',
    '--mantine-primary-color-contrast': '#18181b',
    '--pos-chrome': '#ffffff',
    '--pos-card': '#ffffff',
    '--pos-well': '#f5f6f8',
    '--pos-row': '#ffffff',
    '--pos-subtle': '#f4f5f7',
    '--pos-border': '#e4e7ec',
    '--pos-border-soft': '#eef0f3',
    '--pos-card-shadow': 'none',
    '--pos-note-bg': '#f8f9fb',
    '--pos-note-border': '#e4e7ec',
    '--pos-note-text': '#27272a',
  },
  dark: {
    '--pos-chrome': '#161513',
    '--pos-card': '#1c1c1c',
    '--pos-well': '#141311',
    '--pos-row': '#24211c',
    '--pos-subtle': '#24211c',
    '--pos-border': '#2e2b26',
    '--pos-border-soft': '#26231e',
    '--pos-card-shadow': 'none',
    '--pos-note-bg': 'rgba(255, 255, 255, 0.04)',
    '--pos-note-border': '#38332c',
    '--pos-note-text': '#f5eedc',
  },
});

const deepen = (base, deep) => [...base.slice(0, 6), ...deep];
const semanticLightColors = {
  teal: deepen(['#e6fcf5', '#c3fae8', '#96f2d7', '#63e6be', '#38d9a9', '#20c997'], ['#087f5b', '#076b4c', '#065a40', '#044a34']),
  green: deepen(['#ebfbee', '#d3f9d8', '#b2f2bb', '#8ce99a', '#69db7c', '#51cf66'], ['#237032', '#1c5c29', '#154620', '#0f3518']),
  red: deepen(['#fff5f5', '#ffe3e3', '#ffc9c9', '#ffa8a8', '#ff8787', '#ff6b6b'], ['#c92a2a', '#a82222', '#8a1c1c', '#6b1515']),
  orange: deepen(['#fff4e6', '#ffe8cc', '#ffd8a8', '#ffc078', '#ffa94d', '#ff922b'], ['#c2410c', '#a3370a', '#862d08', '#682306']),
  blue: deepen(['#e7f5ff', '#d0ebff', '#a5d8ff', '#74c0fc', '#4dabf7', '#339af0'], ['#1864ab', '#145491', '#104477', '#0c345c']),
};

export function getPosMantineTheme(colorScheme = 'dark') {
  const isDark = colorScheme === 'dark';
  return createTheme({
    primaryColor: 'brandGold',
    primaryShade: isDark ? { light: 4, dark: 4 } : { light: 6, dark: 4 },
    autoContrast: true,
    luminanceThreshold: 0.3,
    black: isDark ? '#111111' : '#18181b',
    white: '#ffffff',
    defaultRadius: 'md',
    colors: {
      dark: burgersDarkScale,
      gray: burgersWarmGray,
      brandGold: burgersGoldPalette,
      // Light theme: Mantine's shade 6 of these is too pale for text on white (<4.5:1),
      // so status colors use deeper tones for text, light badges and filled buttons.
      ...(isDark ? {} : semanticLightColors),
    },
    spacing: {
      xs: '8px',
      sm: '12px',
      md: '16px',
      lg: '24px',
      xl: '32px',
    },
    shadows: {
      xs: 'none',
      sm: 'none',
      md: isDark ? '0 8px 24px rgba(0, 0, 0, 0.35)' : '0 8px 24px rgba(43, 36, 30, 0.08)',
    },
    fontFamily: POS_FONT_FAMILY,
    fontSizes: {
      xs: '12px',
      sm: '14px',
      md: '16px',
      lg: '20px',
      xl: '24px',
    },
    headings: {
      fontFamily: POS_FONT_FAMILY,
      fontWeight: '700',
      sizes: {
        // Type scale: Heading 1 24 / Heading 2 20 / Heading 3 16 / Body 1 14 / Body 2 12.
        h1: { fontSize: '24px', lineHeight: '1.2' },
        h2: { fontSize: '20px', lineHeight: '1.25' },
        h3: { fontSize: '16px', lineHeight: '1.3' },
        h4: { fontSize: '16px', lineHeight: '1.35' },
        h5: { fontSize: '14px', lineHeight: '1.4' },
      },
    },
    components: {
      Button: {
        defaultProps: {
          radius: 'md',
        },
        styles: {
          root: { fontWeight: 600 },
        },
      },
      Card: {
        defaultProps: {
          withBorder: true,
          radius: 'md',
          shadow: 'none',
        },
      },
      Modal: {
        defaultProps: {
          radius: 'md',
          centered: true,
        },
      },
      Table: {
        defaultProps: {
          fz: 'sm',
          verticalSpacing: 'sm',
        },
      },
    },
  });
}

export const posMantineTheme = getPosMantineTheme('dark');
