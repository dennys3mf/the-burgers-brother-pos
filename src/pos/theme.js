import { createTheme } from '@mantine/core';

// Brand typeface. Plus Jakarta Sans (free, OFL) until a Gilroy webfont licence is available.
export const POS_FONT_FAMILY = '"Plus Jakarta Sans", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

/*
 * Paletas «Sillar» (claro) y «Basalto» (oscuro).
 * Sillar: la piedra volcánica blanca de Arequipa, gris mineral sin tinte crema.
 * Basalto: negro volcánico con un leve verde oliva, nunca negro puro.
 * Mostaza: el amarillo de los rayos del logo. Solo para la acción principal y lo activo.
 * Tinta: el negro del logo; en el tema claro viste el menú lateral.
 */
export const burgersGoldPalette = [
  '#fff9e8',
  '#fdefc4',
  '#fadf8c',
  '#f7cd58',
  '#f4bd3a', // 4: mostaza del tema oscuro
  '#f2b42c',
  '#f0ae22', // 6: mostaza de marca (botones primarios, texto tinta encima)
  '#c98a0a',
  '#7a5600', // 8: mostaza para texto sobre blanco (contraste AA)
  '#4d3600',
];

// Sillar: grises minerales para separadores y texto secundario.
export const burgersWarmGray = [
  '#f7f7f4',
  '#efeeea',
  '#e2e0d9',
  '#cfccc3',
  '#a19e94',
  '#77746b',
  '#5c5a52',
  '#43413b',
  '#2b2a26',
  '#1a1a17',
];

// Basalto: de la roca clara al negro volcánico.
export const burgersDarkScale = [
  '#eceae3', // 0: texto principal
  '#d6d3ca', // 1: texto suave
  '#a09d93', // 2: texto secundario
  '#7d7a71', // 3: placeholders / iconos atenuados
  '#34352f', // 4: bordes
  '#2b2c27', // 5: hover
  '#23241f', // 6: controles elevados
  '#1a1b18', // 7: tarjetas / modales
  '#121311', // 8: fondo
  '#0c0d0b', // 9: menú lateral
];

export const POS_PALETTE = {
  light: { canvas: '#efeeea', ink: '#1a1a17' },
  dark: { canvas: '#121311', ink: '#0c0d0b' },
};

export const posCssVariablesResolver = () => ({
  variables: {
    '--pos-mustard': '#f0ae22',
    '--pos-mustard-hover': '#e09f12',
    '--pos-ink': '#1a1a17',
  },
  light: {
    '--mantine-color-body': '#efeeea',
    '--mantine-color-text': '#1a1a17',
    '--mantine-color-bright': '#0f0f0d',
    '--mantine-color-dimmed': '#5c5a52',
    '--mantine-color-placeholder': '#8b887e',
    '--mantine-color-default': '#ffffff',
    '--mantine-color-default-hover': '#f6f5f1',
    '--mantine-color-default-color': '#1a1a17',
    '--mantine-color-default-border': '#d6d3cb',
    '--mantine-color-disabled': '#efeeea',
    '--mantine-color-disabled-color': '#8b887e',
    '--mantine-color-disabled-border': '#e2e0d9',
    '--mantine-color-anchor': '#7a5600',
    '--mantine-primary-color-filled': '#f0ae22',
    '--mantine-primary-color-filled-hover': '#e09f12',
    '--mantine-primary-color-light': 'rgba(240, 174, 34, 0.16)',
    '--mantine-primary-color-light-hover': 'rgba(240, 174, 34, 0.24)',
    '--mantine-primary-color-light-color': '#6b4b00',
    '--mantine-primary-color-contrast': '#1a1a17',
    '--pos-canvas': '#efeeea',
    '--pos-chrome': '#ffffff',
    '--pos-card': '#ffffff',
    '--pos-well': '#f6f5f1',
    '--pos-row': '#ffffff',
    '--pos-subtle': '#f6f5f1',
    '--pos-hover': 'rgba(26, 26, 23, 0.045)',
    '--pos-border': '#e2e0d9',
    '--pos-border-strong': '#cfccc3',
    '--pos-border-soft': '#ecebe5',
    '--pos-card-shadow': '0 1px 0 rgba(26, 26, 23, 0.04)',
    '--pos-note-bg': '#f7f7f4',
    '--pos-note-border': '#e2e0d9',
    '--pos-note-text': '#2b2a26',
    '--pos-accent-tint': 'rgba(240, 174, 34, 0.16)',
    '--pos-accent-line': '#f0ae22',
    '--pos-accent-text': '#7a5600',
    '--pos-focus': '#c98a0a',
    '--pos-mobile-active': '#1a1a17',
    '--pos-mobile-active-fg': '#f7f7f4',
  },
  dark: {
    '--mantine-color-body': '#121311',
    '--mantine-color-text': '#eceae3',
    '--mantine-color-bright': '#faf9f5',
    '--mantine-color-dimmed': '#a09d93',
    '--mantine-color-placeholder': '#7d7a71',
    '--mantine-color-default': '#1f201c',
    '--mantine-color-default-hover': '#2b2c27',
    '--mantine-color-default-color': '#eceae3',
    '--mantine-color-default-border': '#3a3b35',
    '--mantine-color-anchor': '#f7cd58',
    '--mantine-primary-color-filled': '#f4bd3a',
    '--mantine-primary-color-filled-hover': '#f7cd58',
    '--mantine-primary-color-light': 'rgba(244, 189, 58, 0.14)',
    '--mantine-primary-color-light-hover': 'rgba(244, 189, 58, 0.22)',
    '--mantine-primary-color-light-color': '#f7cd58',
    '--mantine-primary-color-contrast': '#1a1a17',
    // Filled status buttons: deep tones so white text stays readable on basalt.
    '--mantine-color-teal-filled': '#0e8a66',
    '--mantine-color-teal-filled-hover': '#0b7a5a',
    '--mantine-color-green-filled': '#2b8a3e',
    '--mantine-color-green-filled-hover': '#237032',
    '--mantine-color-red-filled': '#c92a2a',
    '--mantine-color-red-filled-hover': '#a82222',
    '--mantine-color-orange-filled': '#d9480f',
    '--mantine-color-orange-filled-hover': '#c2410c',
    '--mantine-color-blue-filled': '#1c6fc2',
    '--mantine-color-blue-filled-hover': '#1864ab',
    '--pos-canvas': '#121311',
    '--pos-chrome': '#0c0d0b',
    '--pos-card': '#1a1b18',
    '--pos-well': '#151613',
    '--pos-row': '#23241f',
    '--pos-subtle': '#22231f',
    '--pos-hover': 'rgba(236, 234, 227, 0.06)',
    '--pos-border': '#2d2e29',
    '--pos-border-strong': '#3f403a',
    '--pos-border-soft': '#252621',
    '--pos-card-shadow': 'none',
    '--pos-note-bg': 'rgba(236, 234, 227, 0.04)',
    '--pos-note-border': '#34352f',
    '--pos-note-text': '#eceae3',
    '--pos-accent-tint': 'rgba(244, 189, 58, 0.13)',
    '--pos-accent-line': '#f4bd3a',
    '--pos-accent-text': '#f7cd58',
    '--pos-focus': '#f4bd3a',
    '--pos-mobile-active': '#eceae3',
    '--pos-mobile-active-fg': '#121311',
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
    black: '#1a1a17',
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
      md: isDark ? '0 12px 32px rgba(0, 0, 0, 0.45)' : '0 12px 32px rgba(26, 26, 23, 0.10)',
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
      Badge: {
        defaultProps: {
          radius: 'sm',
        },
        styles: {
          root: { textTransform: 'none', letterSpacing: 0, fontWeight: 650 },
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
