import { apiClient } from '../api/ApiClient';
import { WebSocketMessage, WebSocketEvents } from '@/types';

type EventListener<T = any> = (data: T) => void;
type EventMap = { [K in keyof WebSocketEvents]: WebSocketEvents[K] };

interface WebSocketConfig {
  url?: string;
  reconnectAttempts?: number;
  reconnectInterval?: number;
  heartbeatInterval?: number;
  connectTimeout?: number;
}

class WebSocketClient {
  private ws: WebSocket | null = null;
  private config: Required<WebSocketConfig>;
  private listeners: Map<string, Set<EventListener>> = new Map();
  private reconnectAttempts: number = 0;
  private reconnectTimeoutId: NodeJS.Timeout | null = null;
  private heartbeatIntervalId: NodeJS.Timeout | null = null;
  private isConnecting: boolean = false;
  private isConnected: boolean = false;
  private shouldConnect: boolean = false;
  private lastPingTime: number = 0;
  private pingTimeoutId: NodeJS.Timeout | null = null;

  constructor(config: WebSocketConfig = {}) {
    this.config = {
      url: config.url || process.env.EXPO_PUBLIC_WS_URL || 'ws://localhost:3001/ws',
      reconnectAttempts: config.reconnectAttempts ?? 5,
      reconnectInterval: config.reconnectInterval ?? 3000,
      heartbeatInterval: config.heartbeatInterval ?? 30000,
      connectTimeout: config.connectTimeout ?? 10000,
    };
  }

  // Connect to WebSocket server
  async connect(): Promise<void> {
    if (this.isConnecting || this.isConnected) {
      return;
    }

    this.shouldConnect = true;
    this.isConnecting = true;

    try {
      // Get auth token for connection
      const token = await apiClient.getAccessToken();
      const wsUrl = token 
        ? `${this.config.url}?token=${encodeURIComponent(token)}`
        : this.config.url;

      return new Promise((resolve, reject) => {
        const connectTimeout = setTimeout(() => {
          this.cleanup();
          reject(new Error('WebSocket connection timeout'));
        }, this.config.connectTimeout);

        this.ws = new WebSocket(wsUrl);

        this.ws.onopen = () => {
          clearTimeout(connectTimeout);
          this.isConnecting = false;
          this.isConnected = true;
          this.reconnectAttempts = 0;

          console.log('WebSocket connected');
          this.startHeartbeat();
          this.emit('connection', { status: 'connected' });
          resolve();
        };

        this.ws.onmessage = (event) => {
          this.handleMessage(event);
        };

        this.ws.onerror = (error) => {
          clearTimeout(connectTimeout);
          console.error('WebSocket error:', error);
          this.emit('error', error);
          
          if (this.isConnecting) {
            reject(error);
          }
        };

        this.ws.onclose = (event) => {
          clearTimeout(connectTimeout);
          this.isConnecting = false;
          this.isConnected = false;
          this.stopHeartbeat();

          console.log('WebSocket disconnected:', event.code, event.reason);
          this.emit('disconnection', { 
            code: event.code, 
            reason: event.reason,
            wasClean: event.wasClean 
          });

          // Attempt reconnection if it wasn't a clean close and we should stay connected
          if (this.shouldConnect && !event.wasClean && event.code !== 1000) {
            this.scheduleReconnect();
          }
        };
      });
    } catch (error) {
      this.isConnecting = false;
      console.error('Failed to connect to WebSocket:', error);
      throw error;
    }
  }

  // Disconnect from WebSocket server
  disconnect(): void {
    this.shouldConnect = false;
    this.clearReconnectTimeout();
    this.stopHeartbeat();
    
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.close(1000, 'Client disconnect');
    }
    
    this.cleanup();
  }

  // Send message to server
  send(message: WebSocketMessage): boolean {
    if (!this.isConnected || !this.ws) {
      console.warn('WebSocket not connected, message not sent:', message);
      return false;
    }

    try {
      const messageWithTimestamp = {
        ...message,
        timestamp: new Date().toISOString(),
      };

      this.ws.send(JSON.stringify(messageWithTimestamp));
      return true;
    } catch (error) {
      console.error('Failed to send WebSocket message:', error);
      return false;
    }
  }

  // Subscribe to specific FPL events
  subscribeToFPLUpdates(events: (keyof WebSocketEvents)[] = []): boolean {
    const defaultEvents = [
      'price_changes',
      'gameweek_update',
      'transfer_deadline',
      'league_update',
      'ai_recommendation'
    ] as (keyof WebSocketEvents)[];

    const eventsToSubscribe = events.length > 0 ? events : defaultEvents;

    return this.send({
      type: 'subscribe',
      data: { events: eventsToSubscribe }
    });
  }

  // Unsubscribe from events
  unsubscribeFromEvents(events: (keyof WebSocketEvents)[]): boolean {
    return this.send({
      type: 'unsubscribe',
      data: { events }
    });
  }

  // Event listener management
  on<K extends keyof EventMap>(event: K, listener: EventListener<EventMap[K]>): void;
  on(event: string, listener: EventListener): void;
  on(event: string, listener: EventListener): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(listener);
  }

  off<K extends keyof EventMap>(event: K, listener: EventListener<EventMap[K]>): void;
  off(event: string, listener: EventListener): void;
  off(event: string, listener: EventListener): void {
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.delete(listener);
      if (eventListeners.size === 0) {
        this.listeners.delete(event);
      }
    }
  }

  // Remove all listeners for an event
  removeAllListeners(event?: string): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }

  // Emit event to listeners
  private emit(event: string, data: any): void {
    const eventListeners = this.listeners.get(event);
    if (eventListeners) {
      eventListeners.forEach(listener => {
        try {
          listener(data);
        } catch (error) {
          console.error(`Error in WebSocket event listener for ${event}:`, error);
        }
      });
    }
  }

  // Handle incoming messages
  private handleMessage(event: MessageEvent): void {
    try {
      const message: WebSocketMessage = JSON.parse(event.data);
      
      // Handle different message types
      switch (message.type) {
        case 'pong':
          this.handlePong();
          break;
        case 'price_changes':
        case 'gameweek_update':
        case 'transfer_deadline':
        case 'league_update':
        case 'ai_recommendation':
          this.emit(message.type, message.data);
          break;
        default:
          // Emit the raw message for custom handling
          this.emit('message', message);
          this.emit(message.type, message.data);
      }
    } catch (error) {
      console.error('Failed to parse WebSocket message:', error);
      this.emit('error', { message: 'Failed to parse message', error });
    }
  }

  // Start heartbeat mechanism
  private startHeartbeat(): void {
    this.stopHeartbeat();
    
    this.heartbeatIntervalId = setInterval(() => {
      this.ping();
    }, this.config.heartbeatInterval);
  }

  // Stop heartbeat mechanism
  private stopHeartbeat(): void {
    if (this.heartbeatIntervalId) {
      clearInterval(this.heartbeatIntervalId);
      this.heartbeatIntervalId = null;
    }
    
    if (this.pingTimeoutId) {
      clearTimeout(this.pingTimeoutId);
      this.pingTimeoutId = null;
    }
  }

  // Send ping to server
  private ping(): void {
    if (!this.isConnected) return;

    this.lastPingTime = Date.now();
    this.send({ type: 'ping', data: {} });

    // Set timeout for pong response
    this.pingTimeoutId = setTimeout(() => {
      console.warn('WebSocket ping timeout');
      this.ws?.close(1006, 'Ping timeout');
    }, 10000); // 10 second timeout
  }

  // Handle pong response
  private handlePong(): void {
    if (this.pingTimeoutId) {
      clearTimeout(this.pingTimeoutId);
      this.pingTimeoutId = null;
    }
    
    const latency = Date.now() - this.lastPingTime;
    this.emit('pong', { latency });
  }

  // Schedule reconnection attempt
  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.config.reconnectAttempts) {
      console.error('Max reconnection attempts reached');
      this.emit('max_reconnects_reached', {});
      return;
    }

    this.clearReconnectTimeout();
    
    const delay = Math.min(
      this.config.reconnectInterval * Math.pow(2, this.reconnectAttempts),
      30000 // Max 30 seconds
    );

    console.log(`Attempting to reconnect in ${delay}ms... (attempt ${this.reconnectAttempts + 1})`);

    this.reconnectTimeoutId = setTimeout(async () => {
      this.reconnectAttempts++;
      
      try {
        await this.connect();
      } catch (error) {
        console.error('Reconnection failed:', error);
        this.scheduleReconnect();
      }
    }, delay);
  }

  // Clear reconnection timeout
  private clearReconnectTimeout(): void {
    if (this.reconnectTimeoutId) {
      clearTimeout(this.reconnectTimeoutId);
      this.reconnectTimeoutId = null;
    }
  }

  // Cleanup resources
  private cleanup(): void {
    this.ws = null;
    this.isConnected = false;
    this.isConnecting = false;
  }

  // Get connection status
  getConnectionStatus(): {
    connected: boolean;
    connecting: boolean;
    reconnectAttempts: number;
  } {
    return {
      connected: this.isConnected,
      connecting: this.isConnecting,
      reconnectAttempts: this.reconnectAttempts,
    };
  }

  // Get WebSocket ready state
  getReadyState(): number | null {
    return this.ws?.readyState ?? null;
  }

  // Update WebSocket URL (for environment changes)
  updateConfig(config: Partial<WebSocketConfig>): void {
    this.config = { ...this.config, ...config };
  }
}

// Create singleton instance
const webSocketClient = new WebSocketClient();

export { webSocketClient };
export default WebSocketClient;