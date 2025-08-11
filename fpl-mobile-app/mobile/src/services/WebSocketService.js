import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-netinfo/netinfo';

class WebSocketService {
  constructor() {
    this.ws = null;
    this.url = __DEV__ ? 'ws://localhost:3001/ws' : 'wss://your-domain.com/ws';
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 1000;
    this.isConnecting = false;
    this.isOnline = true;
    
    // Event listeners
    this.listeners = new Map();
    
    // Setup network listener
    this.setupNetworkListener();
  }

  setupNetworkListener() {
    NetInfo.addEventListener(state => {
      const wasOnline = this.isOnline;
      this.isOnline = state.isConnected;
      
      if (!wasOnline && this.isOnline) {
        // Back online - try to reconnect
        console.log('Network back online, attempting to reconnect WebSocket');
        this.connect();
      } else if (wasOnline && !this.isOnline) {
        // Went offline
        console.log('Network went offline');
        this.disconnect();
      }
    });
  }

  async connect() {
    if (this.isConnecting || (this.ws && this.ws.readyState === WebSocket.OPEN)) {
      return;
    }

    if (!this.isOnline) {
      console.log('Cannot connect WebSocket - no internet connection');
      return;
    }

    this.isConnecting = true;

    try {
      const token = await AsyncStorage.getItem('auth_token');
      if (!token) {
        console.log('No auth token available for WebSocket connection');
        this.isConnecting = false;
        return;
      }

      const wsUrl = `${this.url}?token=${token}`;
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        console.log('WebSocket connected');
        this.isConnecting = false;
        this.reconnectAttempts = 0;
        this.emit('connected');
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          console.log('WebSocket message received:', data.type);
          this.handleMessage(data);
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      this.ws.onclose = (event) => {
        console.log('WebSocket disconnected:', event.code, event.reason);
        this.isConnecting = false;
        this.emit('disconnected', { code: event.code, reason: event.reason });
        
        // Attempt to reconnect unless it was a normal close
        if (event.code !== 1000 && this.reconnectAttempts < this.maxReconnectAttempts) {
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        this.isConnecting = false;
        this.emit('error', error);
      };

    } catch (error) {
      console.error('Error creating WebSocket connection:', error);
      this.isConnecting = false;
      this.emit('error', error);
    }
  }

  disconnect() {
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }
  }

  scheduleReconnect() {
    if (!this.isOnline) {
      return;
    }

    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts);
    console.log(`Scheduling WebSocket reconnect in ${delay}ms (attempt ${this.reconnectAttempts + 1})`);
    
    setTimeout(() => {
      this.reconnectAttempts++;
      this.connect();
    }, delay);
  }

  send(type, data = {}) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const message = { type, data, timestamp: new Date().toISOString() };
      this.ws.send(JSON.stringify(message));
      console.log('WebSocket message sent:', type);
    } else {
      console.warn('WebSocket not connected, cannot send message:', type);
    }
  }

  handleMessage(message) {
    const { type, data } = message;
    
    switch (type) {
      case 'gameweek_update':
        this.emit('gameweek_update', data);
        break;
      case 'price_changes':
        this.emit('price_changes', data);
        break;
      case 'deadline_alert':
        this.emit('deadline_alert', data);
        break;
      case 'ownership_update':
        this.emit('ownership_update', data);
        break;
      case 'transfer_trends':
        this.emit('transfer_trends', data);
        break;
      case 'league_update':
        this.emit('league_update', data);
        break;
      case 'standings_update':
        this.emit('standings_update', data);
        break;
      case 'promotion_relegation':
        this.emit('promotion_relegation', data);
        break;
      case 'ai_recommendation':
        this.emit('ai_recommendation', data);
        break;
      case 'notification':
        this.emit('notification', data);
        break;
      case 'subscription_confirmed':
        this.emit('subscription_confirmed', data);
        break;
      case 'pong':
        // Heartbeat response
        break;
      default:
        console.log('Unknown WebSocket message type:', type);
        this.emit('message', message);
    }
  }

  // Event system
  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
  }

  off(event, callback) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).delete(callback);
    }
  }

  emit(event, data) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error('Error in WebSocket event listener:', error);
        }
      });
    }
  }

  // Subscription management
  subscribe(events) {
    if (!Array.isArray(events)) {
      events = [events];
    }
    
    this.send('subscribe', { events });
  }

  unsubscribe(events) {
    if (!Array.isArray(events)) {
      events = [events];
    }
    
    this.send('unsubscribe', { events });
  }

  // Room management
  joinRoom(roomId) {
    this.send('join_room', { roomId });
  }

  leaveRoom(roomId) {
    this.send('leave_room', { roomId });
  }

  // Heartbeat
  sendHeartbeat() {
    this.send('ping');
  }

  // Connection status
  isConnected() {
    return this.ws && this.ws.readyState === WebSocket.OPEN;
  }

  getConnectionState() {
    if (!this.ws) return 'disconnected';
    
    switch (this.ws.readyState) {
      case WebSocket.CONNECTING:
        return 'connecting';
      case WebSocket.OPEN:
        return 'connected';
      case WebSocket.CLOSING:
        return 'closing';
      case WebSocket.CLOSED:
        return 'disconnected';
      default:
        return 'unknown';
    }
  }

  // High-level subscription methods
  subscribeToFPLUpdates() {
    this.subscribe([
      'gameweek_update',
      'price_changes',
      'deadline_alert',
      'ownership_update',
      'transfer_trends'
    ]);
  }

  subscribeToLeagueUpdates(leagueId) {
    this.joinRoom(`league_${leagueId}`);
    this.subscribe([
      'league_update',
      'standings_update',
      'promotion_relegation'
    ]);
  }

  subscribeToAIUpdates() {
    this.subscribe(['ai_recommendation']);
  }

  subscribeToNotifications() {
    this.subscribe(['notification']);
  }

  unsubscribeFromAll() {
    this.send('unsubscribe_all');
  }

  // Cleanup
  destroy() {
    this.disconnect();
    this.listeners.clear();
  }
}

// Export singleton instance
export default new WebSocketService();