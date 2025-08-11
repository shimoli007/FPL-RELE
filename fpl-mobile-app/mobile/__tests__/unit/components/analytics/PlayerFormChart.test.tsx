import React from 'react';
import { render, fireEvent, waitFor, screen } from '@testing-library/react-native';
import PlayerFormChart from '@/components/analytics/PlayerFormChart';

// Mock theme provider
jest.mock('@/hooks/useTheme', () => ({
  useTheme: () => ({
    theme: {
      colors: {
        primary: '#007AFF',
        background: '#FFFFFF',
        text: '#000000',
        textSecondary: '#666666',
        surface: '#F8F9FA',
        border: '#E1E4E8',
        success: '#28A745',
        error: '#DC3545',
        warning: '#FFC107',
        fpl: {
          goalkeeper: '#FFB800',
          defender: '#00FF87',
          midfielder: '#00D9FF',
          forward: '#FF004F',
        },
      },
    },
  }),
}));

// Mock WebSocket hook
jest.mock('@/services/websocket', () => ({
  useWebSocketEvent: jest.fn((event, callback) => {
    // Mock event listener setup
  }),
}));

const mockPlayerData = {
  playerId: 1,
  playerName: 'Erling Haaland',
  position: 'FWD',
  teamColor: '#6CABDD',
  averagePoints: 7.2,
  trendDirection: 'up' as const,
  formData: [
    { gameweek: 15, points: 2, opponent: 'CRY', isHome: true, minutes: 90, goals: 0, assists: 0, cleanSheets: 0, bonus: 2 },
    { gameweek: 16, points: 6, opponent: 'BHA', isHome: false, minutes: 85, goals: 1, assists: 0, cleanSheets: 0, bonus: 1 },
    { gameweek: 17, points: 12, opponent: 'EVE', isHome: true, minutes: 90, goals: 2, assists: 1, cleanSheets: 0, bonus: 3 },
  ],
};

describe('PlayerFormChart Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders loading state initially', () => {
    render(<PlayerFormChart />);
    expect(screen.getByText('Player Form Chart')).toBeTruthy();
    expect(screen.getByTestId('loading-spinner')).toBeTruthy();
  });

  it('renders chart with player data', async () => {
    render(<PlayerFormChart playerData={mockPlayerData} />);
    
    await waitFor(() => {
      expect(screen.getByText('Erling Haaland Form')).toBeTruthy();
      expect(screen.getByText('7.2 avg')).toBeTruthy();
    });
  });

  it('displays form data correctly', async () => {
    render(<PlayerFormChart playerData={mockPlayerData} />);
    
    await waitFor(() => {
      // Check for gameweek labels
      expect(screen.getByText('15')).toBeTruthy();
      expect(screen.getByText('16')).toBeTruthy();
      expect(screen.getByText('17')).toBeTruthy();
      
      // Check for opponent labels
      expect(screen.getByText('vsCRY')).toBeTruthy();
      expect(screen.getByText('@BHA')).toBeTruthy();
      expect(screen.getByText('vsEVE')).toBeTruthy();
    });
  });

  it('handles point press interaction', async () => {
    render(<PlayerFormChart playerData={mockPlayerData} showInteractivity={true} />);
    
    await waitFor(() => {
      const chartBars = screen.getAllByTestId('chart-bar');
      expect(chartBars.length).toBeGreaterThan(0);
    });

    // Simulate pressing a bar
    const firstBar = screen.getAllByTestId('chart-bar')[0];
    fireEvent.press(firstBar);

    await waitFor(() => {
      // Check if detail panel appears
      expect(screen.getByText('GW15')).toBeTruthy();
      expect(screen.getByText('vs CRY')).toBeTruthy();
      expect(screen.getByText('2')).toBeTruthy(); // Points
    });
  });

  it('shows no data state when no form data available', async () => {
    const emptyData = { ...mockPlayerData, formData: [] };
    render(<PlayerFormChart playerData={emptyData} />);
    
    await waitFor(() => {
      expect(screen.getByText('No form data available')).toBeTruthy();
    });
  });

  it('displays correct trend indicator', async () => {
    const upTrendData = { ...mockPlayerData, trendDirection: 'up' as const };
    render(<PlayerFormChart playerData={upTrendData} />);
    
    await waitFor(() => {
      expect(screen.getByTestId('trend-up-icon')).toBeTruthy();
    });
  });

  it('handles different performance levels correctly', async () => {
    const mixedPerformanceData = {
      ...mockPlayerData,
      formData: [
        { gameweek: 15, points: 15, opponent: 'CRY', isHome: true, minutes: 90, goals: 3, assists: 0, cleanSheets: 0, bonus: 3 }, // Excellent
        { gameweek: 16, points: 7, opponent: 'BHA', isHome: false, minutes: 85, goals: 1, assists: 0, cleanSheets: 0, bonus: 1 }, // Good
        { gameweek: 17, points: 1, opponent: 'EVE', isHome: true, minutes: 90, goals: 0, assists: 0, cleanSheets: 0, bonus: 1 }, // Poor
      ],
    };
    
    render(<PlayerFormChart playerData={mixedPerformanceData} />);
    
    await waitFor(() => {
      // Should display different colors for different performance levels
      expect(screen.getAllByTestId('chart-bar')).toHaveLength(3);
    });
  });

  it('closes detail panel when close button pressed', async () => {
    render(<PlayerFormChart playerData={mockPlayerData} showInteractivity={true} />);
    
    await waitFor(() => {
      const chartBars = screen.getAllByTestId('chart-bar');
      fireEvent.press(chartBars[0]);
    });

    await waitFor(() => {
      expect(screen.getByText('GW15')).toBeTruthy();
    });

    // Close the detail panel
    const closeButton = screen.getByTestId('close-button');
    fireEvent.press(closeButton);

    await waitFor(() => {
      expect(screen.queryByText('GW15')).toBeNull();
    });
  });

  it('renders legend correctly', async () => {
    render(<PlayerFormChart playerData={mockPlayerData} />);
    
    await waitFor(() => {
      expect(screen.getByText('Excellent (10+)')).toBeTruthy();
      expect(screen.getByText('Good (6-9)')).toBeTruthy();
      expect(screen.getByText('Average (3-5)')).toBeTruthy();
      expect(screen.getByText('Poor (0-2)')).toBeTruthy();
    });
  });

  it('handles custom height prop', () => {
    render(<PlayerFormChart playerData={mockPlayerData} height={400} />);
    
    // Chart should render with custom height
    expect(screen.getByTestId('chart-container')).toBeTruthy();
  });

  it('disables interactivity when showInteractivity is false', async () => {
    render(<PlayerFormChart playerData={mockPlayerData} showInteractivity={false} />);
    
    await waitFor(() => {
      const chartBars = screen.getAllByTestId('chart-bar');
      fireEvent.press(chartBars[0]);
    });

    // Detail panel should not appear
    expect(screen.queryByText('GW15')).toBeNull();
  });
});