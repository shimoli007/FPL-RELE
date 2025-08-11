import React from 'react';
import {
  View,
  ActivityIndicator,
  Text,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { LoadingSpinnerProps } from '@/types';

interface ExtendedLoadingSpinnerProps extends LoadingSpinnerProps {
  text?: string;
  overlay?: boolean;
}

const LoadingSpinner: React.FC<ExtendedLoadingSpinnerProps> = ({
  size = 'medium',
  color,
  style,
  text,
  overlay = false,
}) => {
  const { theme } = useTheme();

  const getSpinnerSize = (): 'small' | 'large' => {
    switch (size) {
      case 'small':
        return 'small';
      case 'large':
        return 'large';
      case 'medium':
      default:
        return 'large';
    }
  };

  const getSpinnerColor = (): string => {
    return color || theme.colors.primary;
  };

  const getTextSize = (): number => {
    switch (size) {
      case 'small':
        return 12;
      case 'medium':
        return 14;
      case 'large':
        return 16;
      default:
        return 14;
    }
  };

  const containerStyles: ViewStyle[] = [
    styles.container,
    overlay && styles.overlay,
    overlay && { backgroundColor: theme.colors.backdrop },
    style,
  ];

  return (
    <View style={containerStyles}>
      <View style={styles.content}>
        <ActivityIndicator
          size={getSpinnerSize()}
          color={getSpinnerColor()}
          testID="loading-spinner"
        />
        {text && (
          <Text
            style={[
              styles.text,
              {
                color: theme.colors.textSecondary,
                fontSize: getTextSize(),
                marginTop: theme.spacing.sm,
              },
            ]}
          >
            {text}
          </Text>
        )}
      </View>
    </View>
  );
};

// Full screen loading component
export const FullScreenLoader: React.FC<{
  text?: string;
  backgroundColor?: string;
}> = ({ text = 'Loading...', backgroundColor }) => {
  const { theme } = useTheme();
  
  return (
    <View
      style={[
        styles.fullScreen,
        { backgroundColor: backgroundColor || theme.colors.background },
      ]}
    >
      <LoadingSpinner size="large" text={text} />
    </View>
  );
};

// Inline loading component for smaller spaces
export const InlineLoader: React.FC<{
  text?: string;
  size?: 'small' | 'medium';
}> = ({ text, size = 'small' }) => {
  return (
    <View style={styles.inline}>
      <LoadingSpinner size={size} text={text} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
  },
  fullScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inline: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    textAlign: 'center',
    fontWeight: '500',
  },
});

export default LoadingSpinner;