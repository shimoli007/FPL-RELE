import { Theme } from '@/types';
import { lightColors, darkColors } from './colors';
import { typography } from './typography';
import { spacing, borderRadius } from './spacing';
import { shadows } from './shadows';

// Light theme
export const lightTheme: Theme = {
  colors: lightColors,
  dark: false,
  spacing,
  borderRadius,
  typography,
  shadows,
};

// Dark theme
export const darkTheme: Theme = {
  colors: darkColors,
  dark: true,
  spacing,
  borderRadius,
  typography,
  shadows,
};

// Theme utilities
export const getTheme = (isDark: boolean): Theme => {
  return isDark ? darkTheme : lightTheme;
};

// Export all theme components
export * from './colors';
export * from './typography';
export * from './spacing';
export * from './shadows';
export { lightTheme as theme }; // Default export