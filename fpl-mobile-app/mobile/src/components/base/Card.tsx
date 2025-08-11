import React from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { CardProps } from '@/types';

const Card: React.FC<CardProps> = ({
  children,
  style,
  onPress,
  elevation = 2,
  padding = 16,
}) => {
  const { theme } = useTheme();

  const getCardStyles = (): ViewStyle => {
    const shadowStyle = elevation > 0 ? getShadowStyle(elevation) : {};
    
    return {
      backgroundColor: theme.colors.card,
      borderRadius: theme.borderRadius.lg,
      padding,
      ...shadowStyle,
    };
  };

  const getShadowStyle = (elevationLevel: number): ViewStyle => {
    switch (elevationLevel) {
      case 1:
        return theme.shadows.light;
      case 2:
        return theme.shadows.medium;
      case 3:
        return theme.shadows.heavy;
      default:
        return theme.shadows.medium;
    }
  };

  const cardStyles = [getCardStyles(), style];

  if (onPress) {
    return (
      <TouchableOpacity
        style={cardStyles}
        onPress={onPress}
        activeOpacity={0.8}
        accessible={true}
        accessibilityRole="button"
      >
        {children}
      </TouchableOpacity>
    );
  }

  return (
    <View style={cardStyles}>
      {children}
    </View>
  );
};

export default Card;