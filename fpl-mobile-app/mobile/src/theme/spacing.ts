// Spacing scale based on 4px grid system
export const spacing = {
  xs: 4,   // 4px
  sm: 8,   // 8px
  md: 16,  // 16px
  lg: 24,  // 24px
  xl: 32,  // 32px
  xxl: 48, // 48px
} as const;

// Border radius scale
export const borderRadius = {
  xs: 2,   // 2px
  sm: 4,   // 4px
  md: 8,   // 8px
  lg: 12,  // 12px
  xl: 16,  // 16px
  full: 9999, // Fully rounded
} as const;

// Elevation (Android shadow) values
export const elevation = {
  none: 0,
  low: 2,
  medium: 4,
  high: 8,
  highest: 16,
} as const;