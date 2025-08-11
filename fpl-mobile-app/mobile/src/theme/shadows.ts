import { ViewStyle } from 'react-native';
import { Platform } from 'react-native';

// iOS shadow styles
const iosShadows = {
  light: {
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  } as ViewStyle,
  
  medium: {
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  } as ViewStyle,
  
  heavy: {
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  } as ViewStyle,
};

// Android elevation styles
const androidShadows = {
  light: {
    elevation: 2,
  } as ViewStyle,
  
  medium: {
    elevation: 4,
  } as ViewStyle,
  
  heavy: {
    elevation: 8,
  } as ViewStyle,
};

// Platform-specific shadows
export const shadows = Platform.select({
  ios: iosShadows,
  android: androidShadows,
  default: iosShadows,
})!;

// Card shadow variations
export const cardShadows = {
  none: {},
  light: shadows.light,
  medium: shadows.medium,
  heavy: shadows.heavy,
};