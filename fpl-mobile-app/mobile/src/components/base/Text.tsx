import React from 'react';
import { Text as RNText, TextProps as RNTextProps, TextStyle } from 'react-native';
import { useTheme } from '@/hooks/useTheme';

interface TextProps extends RNTextProps {
  variant?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'body1' | 'body2' | 'caption' | 'button';
  color?: 'primary' | 'secondary' | 'text' | 'textSecondary' | 'error' | 'warning' | 'success';
  align?: 'left' | 'center' | 'right' | 'justify';
  weight?: 'light' | 'regular' | 'medium' | 'semiBold' | 'bold';
}

const Text: React.FC<TextProps> = ({
  children,
  variant = 'body1',
  color = 'text',
  align = 'left',
  weight,
  style,
  ...props
}) => {
  const { theme } = useTheme();

  const getTextColor = (): string => {
    switch (color) {
      case 'primary':
        return theme.colors.primary;
      case 'secondary':
        return theme.colors.secondary;
      case 'textSecondary':
        return theme.colors.textSecondary;
      case 'error':
        return theme.colors.error;
      case 'warning':
        return theme.colors.warning;
      case 'success':
        return theme.colors.success;
      case 'text':
      default:
        return theme.colors.text;
    }
  };

  const getFontWeight = (): TextStyle['fontWeight'] => {
    if (weight) {
      switch (weight) {
        case 'light':
          return '300';
        case 'regular':
          return '400';
        case 'medium':
          return '500';
        case 'semiBold':
          return '600';
        case 'bold':
          return '700';
        default:
          return '400';
      }
    }
    // Use variant's default weight if no weight specified
    return theme.typography[variant].fontWeight;
  };

  const textStyles: TextStyle[] = [
    theme.typography[variant],
    {
      color: getTextColor(),
      textAlign: align,
      fontWeight: getFontWeight(),
    },
    style,
  ];

  return (
    <RNText style={textStyles} {...props}>
      {children}
    </RNText>
  );
};

export default Text;