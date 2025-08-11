import { ThemeColors } from '@/types';

export const lightColors: ThemeColors = {
  primary: '#00FF87', // FPL signature green
  secondary: '#37003C', // FPL signature purple
  background: '#FFFFFF',
  surface: '#F8F9FA',
  error: '#DC3545',
  warning: '#FFC107',
  success: '#28A745',
  text: '#212529',
  textSecondary: '#6C757D',
  border: '#E9ECEF',
  disabled: '#ADB5BD',
  placeholder: '#9E9E9E',
  card: '#FFFFFF',
  notification: '#007BFF',
  backdrop: 'rgba(0, 0, 0, 0.5)',
  fpl: {
    goalkeeper: '#FFD700', // Gold
    defender: '#00A652', // Green  
    midfielder: '#007BFF', // Blue
    forward: '#DC3545', // Red
    difficulty: {
      easy: '#00A652', // Green
      medium: '#FFC107', // Yellow
      hard: '#DC3545', // Red
    },
  },
};

export const darkColors: ThemeColors = {
  primary: '#00FF87', // Keep the signature green
  secondary: '#37003C',
  background: '#121212',
  surface: '#1E1E1E',
  error: '#CF6679',
  warning: '#FFB74D',
  success: '#81C784',
  text: '#FFFFFF',
  textSecondary: '#B0B0B0',
  border: '#2C2C2C',
  disabled: '#616161',
  placeholder: '#757575',
  card: '#1E1E1E',
  notification: '#64B5F6',
  backdrop: 'rgba(0, 0, 0, 0.7)',
  fpl: {
    goalkeeper: '#FFD700', // Gold (same in dark)
    defender: '#00A652', // Green (same in dark) 
    midfielder: '#64B5F6', // Lighter blue for dark mode
    forward: '#CF6679', // Lighter red for dark mode
    difficulty: {
      easy: '#81C784', // Light green
      medium: '#FFB74D', // Light yellow
      hard: '#CF6679', // Light red
    },
  },
};

// FPL specific colors
export const fplColors = {
  positions: {
    goalkeeper: '#FFD700', // Gold
    defender: '#00A652', // Green  
    midfielder: '#007BFF', // Blue
    forward: '#DC3545', // Red
  },
  difficulty: {
    1: '#00A652', // Very Easy - Green
    2: '#90EE90', // Easy - Light Green
    3: '#FFC107', // Moderate - Yellow
    4: '#FF6B35', // Difficult - Orange
    5: '#DC3545', // Very Difficult - Red
  },
  form: {
    excellent: '#00A652',
    good: '#90EE90',
    average: '#FFC107',
    poor: '#FF6B35',
    terrible: '#DC3545',
  },
  ownership: {
    high: '#DC3545', // High ownership - Red (avoid)
    medium: '#FFC107', // Medium ownership - Yellow
    low: '#00A652', // Low ownership - Green (differential)
  },
};

export const gradients = {
  primary: ['#00FF87', '#00D4AA'],
  secondary: ['#37003C', '#4A0E4E'],
  success: ['#28A745', '#20C997'],
  warning: ['#FFC107', '#FFD700'],
  error: ['#DC3545', '#E74C3C'],
  info: ['#007BFF', '#17A2B8'],
  dark: ['#212529', '#343A40'],
  light: ['#F8F9FA', '#E9ECEF'],
};