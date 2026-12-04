import { createTheme } from '@mantine/core';

export const burgersGoldPalette = [
  '#fdf6e7',
  '#f7e6c4',
  '#f1d59b',
  '#ebbf6c',
  '#efb342',
  '#dfa134',
  '#d99b38',
  '#9c6112',
  '#824e0d',
  '#5c3608',
];

export const burgersWarmGray = [
  '#f7f2ea',
  '#efe9df',
  '#e5ddd0',
  '#d8cec0',
  '#c8bcab',
  '#998c7c',
  '#6b5f53',
  '#4a4037',
  '#382f27',
  '#2b241e',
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
    '--mantine-color-body': '#faf6ee',
    '--mantine-color-text': '#231d17',
    '--mantine-color-bright': '#1b1611',
    '--mantine-color-dimmed': '#5a4f44',
    '--mantine-color-placeholder': '#7e7163',
    '--mantine-color-default': '#f3ece0',
    '--mantine-color-default-hover': '#e7decb',
    '--mantine-color-default-color': '#231d17',
    '--mantine-color-default-border': '#cbbda6',
    '--mantine-color-disabled': '#eae2d4',
    '--mantine-color-disabled-color': '#857869',
    '--mantine-color-disabled-border': '#d5c8b4',
    '--mantine-color-anchor': '#8c530d',
    '--mantine-primary-color-filled': '#d99b38',
    '--mantine-primary-color-filled-hover': '#c98a28',
    '--mantine-primary-color-light': 'rgba(217, 155, 56, 0.18)',
    '--mantine-primary-color-light-hover': 'rgba(217, 155, 56, 0.27)',
    '--mantine-primary-color-light-color': '#784609',
    '--mantine-primary-color-contrast': '#231d17',
    '--pos-chrome': '#f7f2ea',
    '--pos-card': '#fffdf8',
    '--pos-well': '#efe8dc',
    '--pos-row': '#fffdf8',
    '--pos-subtle': '#f1ebe0',
    '--pos-border': '#d7ccba',
    '--pos-border-soft': '#e6ddd0',
    '--pos-card-shadow': 'none',
    '--pos-note-bg': 'rgba(43, 36, 30, 0.045)',
    '--pos-note-border': '#d5c9b6',
    '--pos-note-text': '#2b241e',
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

export function getPosMantineTheme(colorScheme = 'dark') {
  const isDark = colorScheme === 'dark';
  return createTheme({
    primaryColor: 'brandGold',
    primaryShade: isDark ? { light: 4, dark: 4 } : { light: 6, dark: 4 },
    autoContrast: true,
    luminanceThreshold: 0.3,
    black: isDark ? '#111111' : '#2b241e',
    white: isDark ? '#ffffff' : '#fffcf5',
    defaultRadius: 'md',
    colors: {
      dark: burgersDarkScale,
      gray: burgersWarmGray,
      brandGold: burgersGoldPalette,
    },
    spacing: {
      xs: '8px',
      sm: '12px',
      md: '16px',
      lg: '22px',
      xl: '28px',
    },
    shadows: {
      xs: 'none',
      sm: 'none',
      md: isDark ? '0 8px 24px rgba(0, 0, 0, 0.35)' : '0 8px 24px rgba(43, 36, 30, 0.08)',
    },
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontSizes: {
      xs: '12px',
      sm: '14px',
      md: '16px',
      lg: '18px',
      xl: '22px',
    },
    headings: {
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      fontWeight: '700',
      sizes: {
        h1: { fontSize: '28px', lineHeight: '1.18' },
        h2: { fontSize: '23px', lineHeight: '1.22' },
        h3: { fontSize: '19px', lineHeight: '1.28' },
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
