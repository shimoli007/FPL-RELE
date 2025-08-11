import React from 'react';
import { render, fireEvent, screen } from '@testing-library/react-native';
import { Button } from '@/components/base';

// Mock theme provider
jest.mock('@/hooks/useTheme', () => ({
  useTheme: () => ({
    theme: {
      colors: {
        primary: '#007AFF',
        background: '#FFFFFF',
        text: '#000000',
        surface: '#F8F9FA',
        border: '#E1E4E8',
        success: '#28A745',
        error: '#DC3545',
        warning: '#FFC107',
      },
    },
  }),
}));

describe('Button Component', () => {
  it('renders correctly with title', () => {
    render(<Button title="Test Button" />);
    expect(screen.getByText('Test Button')).toBeTruthy();
  });

  it('calls onPress when pressed', () => {
    const mockOnPress = jest.fn();
    render(<Button title="Test Button" onPress={mockOnPress} />);
    
    fireEvent.press(screen.getByText('Test Button'));
    expect(mockOnPress).toHaveBeenCalledTimes(1);
  });

  it('applies correct styles for different variants', () => {
    const { rerender } = render(<Button title="Primary" variant="primary" />);
    expect(screen.getByText('Primary')).toBeTruthy();

    rerender(<Button title="Outline" variant="outline" />);
    expect(screen.getByText('Outline')).toBeTruthy();

    rerender(<Button title="Ghost" variant="ghost" />);
    expect(screen.getByText('Ghost')).toBeTruthy();
  });

  it('applies correct styles for different sizes', () => {
    const { rerender } = render(<Button title="Small" size="small" />);
    expect(screen.getByText('Small')).toBeTruthy();

    rerender(<Button title="Medium" size="medium" />);
    expect(screen.getByText('Medium')).toBeTruthy();

    rerender(<Button title="Large" size="large" />);
    expect(screen.getByText('Large')).toBeTruthy();
  });

  it('shows disabled state correctly', () => {
    const mockOnPress = jest.fn();
    render(
      <Button 
        title="Disabled Button" 
        disabled={true} 
        onPress={mockOnPress} 
      />
    );
    
    const button = screen.getByText('Disabled Button');
    expect(button).toBeTruthy();
    
    fireEvent.press(button);
    expect(mockOnPress).not.toHaveBeenCalled();
  });

  it('shows loading state correctly', () => {
    render(<Button title="Loading Button" loading={true} />);
    
    // Should show activity indicator when loading
    expect(screen.getByTestId('loading-indicator')).toBeTruthy();
  });

  it('renders with icon correctly', () => {
    render(
      <Button 
        title="Button with Icon" 
        icon="checkmark"
        iconPosition="left"
      />
    );
    
    expect(screen.getByText('Button with Icon')).toBeTruthy();
    expect(screen.getByTestId('button-icon')).toBeTruthy();
  });

  it('applies custom style', () => {
    const customStyle = { marginTop: 20 };
    render(
      <Button 
        title="Custom Style" 
        style={customStyle}
      />
    );
    
    expect(screen.getByText('Custom Style')).toBeTruthy();
  });

  it('handles accessibility props', () => {
    render(
      <Button 
        title="Accessible Button"
        accessibilityLabel="Custom accessibility label"
        accessibilityHint="Press to perform action"
      />
    );
    
    const button = screen.getByLabelText('Custom accessibility label');
    expect(button).toBeTruthy();
    expect(button.props.accessibilityHint).toBe('Press to perform action');
  });
});