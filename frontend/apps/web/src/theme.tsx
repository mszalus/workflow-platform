import type { ReactNode } from 'react';
import { createTheme, MantineProvider, v8CssVariablesResolver, type CSSVariablesResolver } from '@mantine/core';
import '@mantine/core/styles.css';
import { colorVariables } from './colorVariables';
import './theme.css';

const theme = createTheme({
  primaryColor: 'brand',
  primaryShade: 5,
  autoContrast: true,
  colors: {
    brand: [
      '#ffe1cc',
      '#ffd3b3',
      '#ffc599',
      '#ffb680',
      '#ffa559',
      '#ff9330',
      '#f58416',
      '#d96a00',
      '#a84100',
      '#7a2e00',
    ],
    gray: [
      '#f1eadd',
      '#e8e4de',
      '#ddd8d0',
      '#d1cac0',
      '#b8afa3',
      '#a0968a',
      '#7a7168',
      '#5e5750',
      '#4d4741',
      '#35302c',
    ],
    red: ['#fbe9e7', '#f5cdc9', '#eba9a3', '#e0857c', '#d55e54', '#c9372c', '#c9372c', '#a82c23', '#87231b', '#661a14'],
  },
  white: '#fffdf8',
  black: '#2b2825',
  defaultRadius: 3,
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif",
  headings: {
    fontWeight: '500',
    sizes: {
      h1: { fontSize: 'clamp(1.375rem, 3.4vw, 1.625rem)', lineHeight: '1.25' },
      h2: { fontSize: '1rem', fontWeight: '600' },
    },
  },
  components: {
    Button: { styles: { root: { fontWeight: 600 } } },
    InputWrapper: { styles: { label: { fontWeight: 600, marginBottom: 4 } } },
  },
});

const cssVariablesResolver: CSSVariablesResolver = (resolvedTheme) => {
  const defaults = v8CssVariablesResolver(resolvedTheme);
  return {
    ...defaults,
    light: {
      ...defaults.light,
      ...colorVariables,
      '--mantine-color-body': '#faf5ec',
      '--mantine-color-default': 'var(--mantine-color-body)',
      '--mantine-color-dimmed': 'var(--mantine-color-gray-7)',
      '--mantine-color-placeholder': 'var(--mantine-color-gray-6)',
      '--mantine-color-anchor': 'var(--mantine-color-brand-8)',
      '--mantine-color-brand-light': 'var(--mantine-color-brand-0)',
      '--mantine-color-brand-light-hover': 'var(--mantine-color-brand-1)',
      '--mantine-color-brand-light-color': 'var(--mantine-color-brand-9)',
      '--mantine-color-gray-light-color': 'var(--mantine-color-gray-7)',
    },
  };
};

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <MantineProvider theme={theme} cssVariablesResolver={cssVariablesResolver}>
      {children}
    </MantineProvider>
  );
}
