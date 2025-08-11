import React, { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { webSocketClient } from './WebSocketClient';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { selectIsAuthenticated } from '@/store/slices/authSlice';
import { setWebSocketConnectionStatus } from '@/store/slices/uiSlice';
import { updatePlayerPrice } from '@/store/slices/fplSlice';
import { addNotification } from '@/store/slices/uiSlice';
import { WebSocketEvents } from '@/types';

interface WebSocketContextType {
  isConnected: boolean;
  isConnecting: boolean;
  reconnectAttempts: number;
  connect: () => Promise<void>;
  disconnect: () => void;
  subscribeToFPLUpdates: (events?: (keyof WebSocketEvents)[]) => boolean;
  connectionStatus: 'connected' | 'connecting' | 'disconnected' | 'reconnecting';
}

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

interface WebSocketProviderProps {
  children: ReactNode;
  autoConnect?: boolean;
  reconnectOnForeground?: boolean;
}

export const WebSocketProvider: React.FC<WebSocketProviderProps> = ({
  children,
  autoConnect = true,
  reconnectOnForeground = true,
}) => {
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [reconnectAttempts, setReconnectAttempts] = useState(0);
  const [connectionStatus, setConnectionStatus] = useState<
    'connected' | 'connecting' | 'disconnected' | 'reconnecting'
  >('disconnected');

  // Connect to WebSocket
  const connect = useCallback(async () => {
    if (!isAuthenticated) {
      console.warn('Cannot connect to WebSocket without authentication');
      return;
    }

    try {
      setIsConnecting(true);
      setConnectionStatus('connecting');
      
      await webSocketClient.connect();
    } catch (error) {
      console.error('Failed to connect to WebSocket:', error);
      setConnectionStatus('disconnected');
    } finally {
      setIsConnecting(false);
    }
  }, [isAuthenticated]);

  // Disconnect from WebSocket
  const disconnect = useCallback(() => {
    webSocketClient.disconnect();
    setConnectionStatus('disconnected');
  }, []);

  // Subscribe to FPL updates
  const subscribeToFPLUpdates = useCallback((events?: (keyof WebSocketEvents)[]) => {
    return webSocketClient.subscribeToFPLUpdates(events);
  }, []);

  // Setup WebSocket event listeners
  useEffect(() => {
    // Connection events
    const handleConnection = () => {
      console.log('WebSocket connected');
      setIsConnected(true);
      setIsConnecting(false);
      setReconnectAttempts(0);
      setConnectionStatus('connected');
      dispatch(setWebSocketConnectionStatus(true));
      
      // Auto-subscribe to FPL updates
      subscribeToFPLUpdates();
      
      // Show connection notification
      dispatch(addNotification({
        type: 'success',
        title: 'Connected',
        message: 'Real-time updates enabled',
        duration: 2000,
      }));
    };

    const handleDisconnection = (data: { code: number; reason: string; wasClean: boolean }) => {
      console.log('WebSocket disconnected:', data);
      setIsConnected(false);
      setIsConnecting(false);
      dispatch(setWebSocketConnectionStatus(false));
      
      if (!data.wasClean && data.code !== 1000) {
        setConnectionStatus('reconnecting');
        
        // Show disconnection notification
        dispatch(addNotification({
          type: 'warning',
          title: 'Connection Lost',
          message: 'Attempting to reconnect...',
          duration: 3000,
        }));
      } else {
        setConnectionStatus('disconnected');
      }
    };

    const handleError = (error: any) => {
      console.error('WebSocket error:', error);
      setIsConnecting(false);
      
      dispatch(addNotification({
        type: 'error',
        title: 'Connection Error',
        message: 'Failed to connect to real-time updates',
        duration: 3000,
      }));
    };

    const handleMaxReconnectsReached = () => {
      setConnectionStatus('disconnected');
      setReconnectAttempts(0);
      
      dispatch(addNotification({
        type: 'error',
        title: 'Connection Failed',
        message: 'Unable to establish real-time connection',
        duration: 5000,
      }));
    };

    // FPL-specific event handlers
    const handlePriceChanges = (data: { player_id: number; old_price: number; new_price: number }) => {
      console.log('Price change received:', data);
      
      dispatch(updatePlayerPrice({
        playerId: data.player_id,
        newPrice: data.new_price * 10, // Convert back to FPL format (£m * 10)
      }));
      
      dispatch(addNotification({
        type: 'info',
        title: 'Price Change',
        message: `Player price updated: ${data.new_price > data.old_price ? '+' : ''}£${(data.new_price - data.old_price).toFixed(1)}m`,
        duration: 4000,
      }));
    };

    const handleGameweekUpdate = (data: { gameweek: number; status: string; deadline: string }) => {
      console.log('Gameweek update received:', data);
      
      dispatch(addNotification({
        type: 'info',
        title: 'Gameweek Update',
        message: `Gameweek ${data.gameweek}: ${data.status}`,
        duration: 3000,
      }));
    };

    const handleTransferDeadline = (data: { gameweek: number; deadline: string; time_remaining: number }) => {
      console.log('Transfer deadline alert:', data);
      
      const hoursRemaining = Math.floor(data.time_remaining / 3600);
      const minutesRemaining = Math.floor((data.time_remaining % 3600) / 60);
      
      dispatch(addNotification({
        type: 'warning',
        title: 'Transfer Deadline',
        message: `${hoursRemaining}h ${minutesRemaining}m remaining for GW${data.gameweek}`,
        duration: 5000,
      }));
    };

    const handleLeagueUpdate = (data: { league_id: number; type: string; data: any }) => {
      console.log('League update received:', data);
      
      dispatch(addNotification({
        type: 'info',
        title: 'League Update',
        message: 'League standings have been updated',
        duration: 3000,
      }));
    };

    const handleAIRecommendation = (data: { type: string; recommendations: any[]; generated_at: string }) => {
      console.log('AI recommendation received:', data);
      
      dispatch(addNotification({
        type: 'success',
        title: 'New AI Recommendations',
        message: `${data.recommendations.length} new ${data.type} recommendations available`,
        duration: 4000,
      }));
    };

    // Register event listeners
    webSocketClient.on('connection', handleConnection);
    webSocketClient.on('disconnection', handleDisconnection);
    webSocketClient.on('error', handleError);
    webSocketClient.on('max_reconnects_reached', handleMaxReconnectsReached);
    webSocketClient.on('price_changes', handlePriceChanges);
    webSocketClient.on('gameweek_update', handleGameweekUpdate);
    webSocketClient.on('transfer_deadline', handleTransferDeadline);
    webSocketClient.on('league_update', handleLeagueUpdate);
    webSocketClient.on('ai_recommendation', handleAIRecommendation);

    // Cleanup listeners on unmount
    return () => {
      webSocketClient.removeAllListeners();
    };
  }, [dispatch, subscribeToFPLUpdates]);

  // Auto-connect when authenticated
  useEffect(() => {
    if (isAuthenticated && autoConnect && !isConnected && !isConnecting) {
      connect();
    } else if (!isAuthenticated && (isConnected || isConnecting)) {
      disconnect();
    }
  }, [isAuthenticated, autoConnect, isConnected, isConnecting, connect, disconnect]);

  // Handle app state changes (foreground/background)
  useEffect(() => {
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active' && reconnectOnForeground && isAuthenticated) {
        // App came to foreground, check connection
        const status = webSocketClient.getConnectionStatus();
        if (!status.connected && !status.connecting) {
          console.log('App foregrounded, attempting to reconnect WebSocket');
          connect();
        }
      } else if (nextAppState === 'background') {
        // App went to background, optionally disconnect to save resources
        // For FPL app, we might want to keep connection for price alerts
        console.log('App backgrounded, maintaining WebSocket connection for updates');
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription?.remove();
  }, [reconnectOnForeground, isAuthenticated, connect]);

  // Update reconnect attempts from client
  useEffect(() => {
    const updateAttempts = () => {
      const status = webSocketClient.getConnectionStatus();
      setReconnectAttempts(status.reconnectAttempts);
    };

    const interval = setInterval(updateAttempts, 1000);
    return () => clearInterval(interval);
  }, []);

  const contextValue: WebSocketContextType = {
    isConnected,
    isConnecting,
    reconnectAttempts,
    connect,
    disconnect,
    subscribeToFPLUpdates,
    connectionStatus,
  };

  return (
    <WebSocketContext.Provider value={contextValue}>
      {children}
    </WebSocketContext.Provider>
  );
};

// Custom hook to use WebSocket context
export const useWebSocket = (): WebSocketContextType => {
  const context = useContext(WebSocketContext);
  if (context === undefined) {
    throw new Error('useWebSocket must be used within a WebSocketProvider');
  }
  return context;
};

// Hook for subscribing to specific WebSocket events
export const useWebSocketEvent = <T = any>(
  event: string,
  handler: (data: T) => void,
  deps: React.DependencyList = []
) => {
  useEffect(() => {
    webSocketClient.on(event, handler);
    return () => {
      webSocketClient.off(event, handler);
    };
  }, deps);
};