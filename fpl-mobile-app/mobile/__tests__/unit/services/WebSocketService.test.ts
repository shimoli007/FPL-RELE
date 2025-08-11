import WebSocketService from '@/services/WebSocketService';

// Mock AsyncStorage
const mockAsyncStorage = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
};

jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

// Mock NetInfo
const mockNetInfo = {
  addEventListener: jest.fn(),
  getCurrentState: jest.fn(() => Promise.resolve({ isConnected: true })),
};

jest.mock('@react-native-community/netinfo', () => mockNetInfo);

// Mock WebSocket
const mockWebSocket = {
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  send: jest.fn(),
  close: jest.fn(),
  readyState: 1, // OPEN
};

global.WebSocket = jest.fn(() => mockWebSocket);

describe('WebSocketService', () => {
  let wsService: any;

  beforeEach(() => {
    jest.clearAllMocks();
    mockAsyncStorage.getItem.mockResolvedValue('mock-token');
    wsService = new WebSocketService();
  });

  afterEach(() => {
    wsService?.destroy();
  });

  describe('Connection Management', () => {
    it('initializes with correct default values', () => {
      expect(wsService.ws).toBeNull();
      expect(wsService.reconnectAttempts).toBe(0);
      expect(wsService.maxReconnectAttempts).toBe(5);
      expect(wsService.isConnecting).toBe(false);
      expect(wsService.isOnline).toBe(true);
    });

    it('connects with auth token', async () => {
      await wsService.connect();

      expect(mockAsyncStorage.getItem).toHaveBeenCalledWith('auth_token');
      expect(global.WebSocket).toHaveBeenCalledWith(
        expect.stringContaining('token=mock-token')
      );
    });

    it('does not connect without auth token', async () => {
      mockAsyncStorage.getItem.mockResolvedValueOnce(null);

      await wsService.connect();

      expect(global.WebSocket).not.toHaveBeenCalled();
      expect(wsService.isConnecting).toBe(false);
    });

    it('does not connect when offline', async () => {
      wsService.isOnline = false;

      await wsService.connect();

      expect(global.WebSocket).not.toHaveBeenCalled();
    });

    it('does not connect when already connecting', async () => {
      wsService.isConnecting = true;

      await wsService.connect();

      expect(global.WebSocket).not.toHaveBeenCalled();
    });

    it('disconnects properly', () => {
      wsService.ws = mockWebSocket;

      wsService.disconnect();

      expect(mockWebSocket.close).toHaveBeenCalledWith(1000, 'Client disconnect');
      expect(wsService.ws).toBeNull();
    });
  });

  describe('Event Handling', () => {
    beforeEach(() => {
      wsService.ws = mockWebSocket;
    });

    it('handles connection open event', () => {
      const mockEmit = jest.spyOn(wsService, 'emit');
      
      wsService.ws.onopen();

      expect(wsService.isConnecting).toBe(false);
      expect(wsService.reconnectAttempts).toBe(0);
      expect(mockEmit).toHaveBeenCalledWith('connected');
    });

    it('handles connection close event with reconnection', () => {
      const mockScheduleReconnect = jest.spyOn(wsService, 'scheduleReconnect');
      const mockEmit = jest.spyOn(wsService, 'emit');
      
      wsService.ws.onclose({ code: 1006, reason: 'Connection lost' });

      expect(wsService.isConnecting).toBe(false);
      expect(mockEmit).toHaveBeenCalledWith('disconnected', { code: 1006, reason: 'Connection lost' });
      expect(mockScheduleReconnect).toHaveBeenCalled();
    });

    it('does not reconnect on normal close', () => {
      const mockScheduleReconnect = jest.spyOn(wsService, 'scheduleReconnect');
      
      wsService.ws.onclose({ code: 1000, reason: 'Normal closure' });

      expect(mockScheduleReconnect).not.toHaveBeenCalled();
    });

    it('handles connection error', () => {
      const mockEmit = jest.spyOn(wsService, 'emit');
      const error = new Error('Connection error');
      
      wsService.ws.onerror(error);

      expect(wsService.isConnecting).toBe(false);
      expect(mockEmit).toHaveBeenCalledWith('error', error);
    });

    it('handles incoming messages', () => {
      const mockHandleMessage = jest.spyOn(wsService, 'handleMessage');
      const message = { type: 'test', data: { value: 123 } };
      
      wsService.ws.onmessage({ data: JSON.stringify(message) });

      expect(mockHandleMessage).toHaveBeenCalledWith(message);
    });

    it('handles invalid JSON messages', () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
      
      wsService.ws.onmessage({ data: 'invalid json' });

      expect(consoleSpy).toHaveBeenCalledWith(
        'Error parsing WebSocket message:',
        expect.any(Error)
      );
      
      consoleSpy.mockRestore();
    });
  });

  describe('Message Handling', () => {
    beforeEach(() => {
      wsService.ws = mockWebSocket;
    });

    it('sends messages when connected', () => {
      const data = { test: 'data' };
      
      wsService.send('test_message', data);

      expect(mockWebSocket.send).toHaveBeenCalledWith(
        JSON.stringify({
          type: 'test_message',
          data,
          timestamp: expect.any(String),
        })
      );
    });

    it('does not send messages when disconnected', () => {
      wsService.ws = null;
      const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
      
      wsService.send('test_message', {});

      expect(mockWebSocket.send).not.toHaveBeenCalled();
      expect(consoleSpy).toHaveBeenCalledWith(
        'WebSocket not connected, cannot send message:',
        'test_message'
      );
      
      consoleSpy.mockRestore();
    });

    it('handles different message types', () => {
      const mockEmit = jest.spyOn(wsService, 'emit');

      wsService.handleMessage({ type: 'gameweek_update', data: { gameweek: 1 } });
      expect(mockEmit).toHaveBeenCalledWith('gameweek_update', { gameweek: 1 });

      wsService.handleMessage({ type: 'price_changes', data: { changes: [] } });
      expect(mockEmit).toHaveBeenCalledWith('price_changes', { changes: [] });

      wsService.handleMessage({ type: 'unknown_type', data: {} });
      expect(mockEmit).toHaveBeenCalledWith('message', { type: 'unknown_type', data: {} });
    });
  });

  describe('Event System', () => {
    it('adds event listeners', () => {
      const callback = jest.fn();
      
      wsService.on('test_event', callback);

      expect(wsService.listeners.get('test_event')).toContain(callback);
    });

    it('removes event listeners', () => {
      const callback = jest.fn();
      wsService.on('test_event', callback);
      
      wsService.off('test_event', callback);

      expect(wsService.listeners.get('test_event')).not.toContain(callback);
    });

    it('emits events to all listeners', () => {
      const callback1 = jest.fn();
      const callback2 = jest.fn();
      const data = { test: 'data' };
      
      wsService.on('test_event', callback1);
      wsService.on('test_event', callback2);
      
      wsService.emit('test_event', data);

      expect(callback1).toHaveBeenCalledWith(data);
      expect(callback2).toHaveBeenCalledWith(data);
    });

    it('handles errors in event listeners', () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();
      const errorCallback = jest.fn(() => {
        throw new Error('Callback error');
      });
      const goodCallback = jest.fn();
      
      wsService.on('test_event', errorCallback);
      wsService.on('test_event', goodCallback);
      
      wsService.emit('test_event', {});

      expect(consoleSpy).toHaveBeenCalledWith(
        'Error in WebSocket event listener:',
        expect.any(Error)
      );
      expect(goodCallback).toHaveBeenCalled();
      
      consoleSpy.mockRestore();
    });
  });

  describe('Subscription Management', () => {
    beforeEach(() => {
      wsService.ws = mockWebSocket;
    });

    it('subscribes to single event', () => {
      wsService.subscribe('gameweek_update');

      expect(mockWebSocket.send).toHaveBeenCalledWith(
        JSON.stringify({
          type: 'subscribe',
          data: { events: ['gameweek_update'] },
          timestamp: expect.any(String),
        })
      );
    });

    it('subscribes to multiple events', () => {
      wsService.subscribe(['gameweek_update', 'price_changes']);

      expect(mockWebSocket.send).toHaveBeenCalledWith(
        JSON.stringify({
          type: 'subscribe',
          data: { events: ['gameweek_update', 'price_changes'] },
          timestamp: expect.any(String),
        })
      );
    });

    it('unsubscribes from events', () => {
      wsService.unsubscribe(['gameweek_update']);

      expect(mockWebSocket.send).toHaveBeenCalledWith(
        JSON.stringify({
          type: 'unsubscribe',
          data: { events: ['gameweek_update'] },
          timestamp: expect.any(String),
        })
      );
    });

    it('uses high-level subscription methods', () => {
      const sendSpy = jest.spyOn(wsService, 'send');
      const joinRoomSpy = jest.spyOn(wsService, 'joinRoom');
      
      wsService.subscribeToFPLUpdates();
      expect(sendSpy).toHaveBeenCalledWith('subscribe', {
        events: ['gameweek_update', 'price_changes', 'deadline_alert', 'ownership_update', 'transfer_trends']
      });

      wsService.subscribeToLeagueUpdates(123);
      expect(joinRoomSpy).toHaveBeenCalledWith('league_123');
      expect(sendSpy).toHaveBeenCalledWith('subscribe', {
        events: ['league_update', 'standings_update', 'promotion_relegation']
      });
    });
  });

  describe('Connection State', () => {
    it('returns correct connection state', () => {
      expect(wsService.isConnected()).toBe(false);

      wsService.ws = { readyState: 1 }; // OPEN
      expect(wsService.isConnected()).toBe(true);

      wsService.ws = { readyState: 0 }; // CONNECTING
      expect(wsService.isConnected()).toBe(false);
    });

    it('returns correct connection state strings', () => {
      expect(wsService.getConnectionState()).toBe('disconnected');

      wsService.ws = { readyState: 0 }; // CONNECTING
      expect(wsService.getConnectionState()).toBe('connecting');

      wsService.ws = { readyState: 1 }; // OPEN
      expect(wsService.getConnectionState()).toBe('connected');

      wsService.ws = { readyState: 2 }; // CLOSING
      expect(wsService.getConnectionState()).toBe('closing');

      wsService.ws = { readyState: 3 }; // CLOSED
      expect(wsService.getConnectionState()).toBe('disconnected');
    });
  });

  describe('Reconnection Logic', () => {
    it('schedules reconnection with exponential backoff', () => {
      const mockConnect = jest.spyOn(wsService, 'connect');
      jest.useFakeTimers();
      
      wsService.reconnectAttempts = 2;
      wsService.scheduleReconnect();

      // Should schedule reconnection with delay = 1000 * 2^2 = 4000ms
      expect(setTimeout).toHaveBeenCalledWith(expect.any(Function), 4000);
      
      jest.advanceTimersByTime(4000);
      expect(mockConnect).toHaveBeenCalled();
      expect(wsService.reconnectAttempts).toBe(3);
      
      jest.useRealTimers();
    });

    it('does not schedule reconnection when offline', () => {
      wsService.isOnline = false;
      jest.useFakeTimers();
      
      wsService.scheduleReconnect();

      expect(setTimeout).not.toHaveBeenCalled();
      
      jest.useRealTimers();
    });
  });

  describe('Network State Handling', () => {
    it('sets up network listener', () => {
      expect(mockNetInfo.addEventListener).toHaveBeenCalled();
    });

    it('handles network state changes', () => {
      const mockConnect = jest.spyOn(wsService, 'connect');
      const mockDisconnect = jest.spyOn(wsService, 'disconnect');
      
      // Get the network listener callback
      const networkCallback = mockNetInfo.addEventListener.mock.calls[0][0];

      // Simulate going offline
      wsService.isOnline = true;
      networkCallback({ isConnected: false });
      expect(mockDisconnect).toHaveBeenCalled();

      // Simulate coming back online
      wsService.isOnline = false;
      networkCallback({ isConnected: true });
      expect(mockConnect).toHaveBeenCalled();
    });
  });

  describe('Cleanup', () => {
    it('destroys service properly', () => {
      wsService.ws = mockWebSocket;
      const mockDisconnect = jest.spyOn(wsService, 'disconnect');
      
      wsService.on('test', jest.fn());
      expect(wsService.listeners.size).toBe(1);
      
      wsService.destroy();

      expect(mockDisconnect).toHaveBeenCalled();
      expect(wsService.listeners.size).toBe(0);
    });
  });
});