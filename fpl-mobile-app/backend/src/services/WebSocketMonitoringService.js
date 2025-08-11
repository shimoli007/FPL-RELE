const prometheus = require('prom-client');
const EventEmitter = require('events');
const logger = require('../utils/logger');

class WebSocketMonitoringService extends EventEmitter {
  constructor() {
    super();
    
    // Connection tracking
    this.activeConnections = new Map();
    this.connectionStats = {
      total: 0,
      active: 0,
      authenticated: 0,
      anonymous: 0,
      premium: 0,
      free: 0
    };
    
    // Room/namespace tracking
    this.rooms = new Map();
    this.namespaces = new Map();
    
    // Performance metrics
    this.messageBuffer = [];
    this.connectionHistory = [];
    
    // Prometheus metrics
    this.initializeMetrics();
    
    // Start monitoring processes
    this.startMonitoring();
  }

  initializeMetrics() {
    // Connection metrics
    this.wsConnectionsActive = new prometheus.Gauge({
      name: 'websocket_connections_active',
      help: 'Number of active WebSocket connections',
      labelNames: ['user_type', 'platform']
    });

    this.wsConnectionsTotal = new prometheus.Counter({
      name: 'websocket_connections_total',
      help: 'Total WebSocket connections established',
      labelNames: ['user_type', 'platform']
    });

    this.wsConnectionDuration = new prometheus.Histogram({
      name: 'websocket_connection_duration_seconds',
      help: 'WebSocket connection duration in seconds',
      labelNames: ['user_type', 'disconnect_reason'],
      buckets: [1, 10, 60, 300, 1800, 3600, 7200, 14400, 28800]
    });

    this.wsConnectionErrors = new prometheus.Counter({
      name: 'websocket_connection_errors_total',
      help: 'Total WebSocket connection errors',
      labelNames: ['error_type', 'user_type']
    });

    // Message metrics
    this.wsMessagesTotal = new prometheus.Counter({
      name: 'websocket_messages_total',
      help: 'Total WebSocket messages',
      labelNames: ['direction', 'message_type', 'user_type']
    });

    this.wsMessageDuration = new prometheus.Histogram({
      name: 'websocket_message_processing_duration_seconds',
      help: 'WebSocket message processing duration',
      labelNames: ['message_type', 'status'],
      buckets: [0.001, 0.01, 0.1, 0.5, 1, 2, 5]
    });

    this.wsMessageErrors = new prometheus.Counter({
      name: 'websocket_message_errors_total',
      help: 'Total WebSocket message errors',
      labelNames: ['error_type', 'message_type']
    });

    this.wsMessageSize = new prometheus.Histogram({
      name: 'websocket_message_size_bytes',
      help: 'WebSocket message size in bytes',
      labelNames: ['direction', 'message_type'],
      buckets: [100, 500, 1000, 5000, 10000, 50000, 100000]
    });

    // Room and subscription metrics
    this.wsRoomsActive = new prometheus.Gauge({
      name: 'websocket_rooms_active',
      help: 'Number of active WebSocket rooms',
      labelNames: ['room_type']
    });

    this.wsRoomSubscriptions = new prometheus.Gauge({
      name: 'websocket_room_subscriptions',
      help: 'Number of subscriptions per room',
      labelNames: ['room_name', 'room_type']
    });

    // Performance metrics
    this.wsLatency = new prometheus.Histogram({
      name: 'websocket_latency_seconds',
      help: 'WebSocket round-trip latency',
      labelNames: ['user_type'],
      buckets: [0.01, 0.05, 0.1, 0.2, 0.5, 1, 2, 5]
    });

    this.wsMessageRate = new prometheus.Gauge({
      name: 'websocket_messages_per_second',
      help: 'WebSocket messages per second',
      labelNames: ['direction']
    });

    this.wsMemoryUsage = new prometheus.Gauge({
      name: 'websocket_memory_usage_bytes',
      help: 'WebSocket service memory usage',
      labelNames: ['memory_type']
    });

    // Authentication metrics
    this.wsAuthAttempts = new prometheus.Counter({
      name: 'websocket_auth_attempts_total',
      help: 'Total WebSocket authentication attempts',
      labelNames: ['status', 'auth_method']
    });

    this.wsAuthDuration = new prometheus.Histogram({
      name: 'websocket_auth_duration_seconds',
      help: 'WebSocket authentication duration',
      buckets: [0.1, 0.5, 1, 2, 5, 10]
    });
  }

  startMonitoring() {
    // Update connection stats every 30 seconds
    setInterval(() => {
      this.updateConnectionMetrics();
    }, 30000);

    // Calculate message rates every minute
    setInterval(() => {
      this.calculateMessageRates();
    }, 60000);

    // Clean up old data every 5 minutes
    setInterval(() => {
      this.cleanupOldData();
    }, 300000);

    // Monitor memory usage every 2 minutes
    setInterval(() => {
      this.monitorMemoryUsage();
    }, 120000);

    // Send heartbeats and measure latency every minute
    setInterval(() => {
      this.measureLatency();
    }, 60000);

    logger.info('WebSocket monitoring started');
  }

  // Connection lifecycle methods
  trackConnectionStart(connectionId, connectionInfo) {
    const startTime = Date.now();
    const connection = {
      id: connectionId,
      userId: connectionInfo.userId,
      userType: connectionInfo.userType || 'anonymous',
      platform: connectionInfo.platform || 'unknown',
      ipAddress: connectionInfo.ipAddress,
      userAgent: connectionInfo.userAgent,
      startTime: startTime,
      lastActivity: startTime,
      messagesSent: 0,
      messagesReceived: 0,
      bytesTransferred: 0,
      subscriptions: new Set(),
      isAuthenticated: !!connectionInfo.userId,
      metadata: connectionInfo.metadata || {}
    };

    this.activeConnections.set(connectionId, connection);
    
    // Update stats
    this.connectionStats.total++;
    this.connectionStats.active++;
    
    if (connection.isAuthenticated) {
      this.connectionStats.authenticated++;
      if (connection.userType === 'premium') {
        this.connectionStats.premium++;
      } else {
        this.connectionStats.free++;
      }
    } else {
      this.connectionStats.anonymous++;
    }

    // Update Prometheus metrics
    this.wsConnectionsTotal
      .labels(connection.userType, connection.platform)
      .inc();

    logger.info('WebSocket connection started', {
      connectionId,
      userId: connection.userId,
      userType: connection.userType,
      platform: connection.platform
    });

    this.emit('connectionStart', connection);
  }

  trackConnectionEnd(connectionId, reason = 'normal') {
    const connection = this.activeConnections.get(connectionId);
    if (!connection) {
      logger.warn('Attempted to end non-existent connection:', connectionId);
      return;
    }

    const endTime = Date.now();
    const duration = (endTime - connection.startTime) / 1000;

    // Update stats
    this.connectionStats.active--;
    
    if (connection.isAuthenticated) {
      this.connectionStats.authenticated--;
      if (connection.userType === 'premium') {
        this.connectionStats.premium--;
      } else {
        this.connectionStats.free--;
      }
    } else {
      this.connectionStats.anonymous--;
    }

    // Update Prometheus metrics
    this.wsConnectionDuration
      .labels(connection.userType, reason)
      .observe(duration);

    // Store connection history
    this.connectionHistory.push({
      ...connection,
      endTime,
      duration,
      disconnectReason: reason
    });

    // Clean up subscriptions
    connection.subscriptions.forEach(roomId => {
      this.removeFromRoom(connectionId, roomId);
    });

    this.activeConnections.delete(connectionId);

    logger.info('WebSocket connection ended', {
      connectionId,
      userId: connection.userId,
      duration,
      reason,
      messagesSent: connection.messagesSent,
      messagesReceived: connection.messagesReceived
    });

    this.emit('connectionEnd', {
      ...connection,
      endTime,
      duration,
      disconnectReason: reason
    });
  }

  trackConnectionError(connectionId, error, errorType = 'unknown') {
    const connection = this.activeConnections.get(connectionId);
    const userType = connection?.userType || 'unknown';

    this.wsConnectionErrors
      .labels(errorType, userType)
      .inc();

    logger.error('WebSocket connection error', {
      connectionId,
      userId: connection?.userId,
      error: error.message,
      errorType,
      stack: error.stack
    });

    this.emit('connectionError', {
      connectionId,
      connection,
      error,
      errorType
    });
  }

  // Message tracking methods
  trackMessage(connectionId, direction, messageType, messageSize, processingTime = null) {
    const connection = this.activeConnections.get(connectionId);
    if (!connection) return;

    const userType = connection.userType;
    connection.lastActivity = Date.now();
    connection.bytesTransferred += messageSize;

    if (direction === 'sent') {
      connection.messagesSent++;
    } else {
      connection.messagesReceived++;
    }

    // Update Prometheus metrics
    this.wsMessagesTotal
      .labels(direction, messageType, userType)
      .inc();

    this.wsMessageSize
      .labels(direction, messageType)
      .observe(messageSize);

    if (processingTime !== null) {
      this.wsMessageDuration
        .labels(messageType, 'success')
        .observe(processingTime / 1000);
    }

    // Store for rate calculation
    this.messageBuffer.push({
      timestamp: Date.now(),
      direction,
      messageType,
      size: messageSize,
      connectionId,
      userType
    });

    logger.debug('WebSocket message tracked', {
      connectionId,
      direction,
      messageType,
      size: messageSize,
      processingTime
    });

    this.emit('message', {
      connectionId,
      connection,
      direction,
      messageType,
      messageSize,
      processingTime
    });
  }

  trackMessageError(connectionId, messageType, error, errorType = 'processing_error') {
    const connection = this.activeConnections.get(connectionId);

    this.wsMessageErrors
      .labels(errorType, messageType)
      .inc();

    if (connection) {
      this.wsMessageDuration
        .labels(messageType, 'error')
        .observe(0); // No processing time for errors
    }

    logger.error('WebSocket message error', {
      connectionId,
      userId: connection?.userId,
      messageType,
      error: error.message,
      errorType
    });

    this.emit('messageError', {
      connectionId,
      connection,
      messageType,
      error,
      errorType
    });
  }

  // Room and subscription management
  addToRoom(connectionId, roomId, roomType = 'general') {
    const connection = this.activeConnections.get(connectionId);
    if (!connection) return;

    // Add to connection's subscriptions
    connection.subscriptions.add(roomId);

    // Track room
    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, {
        id: roomId,
        type: roomType,
        connections: new Set(),
        createdAt: Date.now(),
        messageCount: 0
      });
    }

    const room = this.rooms.get(roomId);
    room.connections.add(connectionId);

    // Update metrics
    this.updateRoomMetrics();

    logger.debug('Connection added to room', {
      connectionId,
      roomId,
      roomType,
      roomSize: room.connections.size
    });

    this.emit('roomJoin', {
      connectionId,
      connection,
      roomId,
      roomType,
      roomSize: room.connections.size
    });
  }

  removeFromRoom(connectionId, roomId) {
    const connection = this.activeConnections.get(connectionId);
    const room = this.rooms.get(roomId);

    if (connection) {
      connection.subscriptions.delete(roomId);
    }

    if (room) {
      room.connections.delete(connectionId);
      
      // Remove empty rooms
      if (room.connections.size === 0) {
        this.rooms.delete(roomId);
      }
    }

    // Update metrics
    this.updateRoomMetrics();

    logger.debug('Connection removed from room', {
      connectionId,
      roomId,
      roomSize: room?.connections.size || 0
    });

    this.emit('roomLeave', {
      connectionId,
      connection,
      roomId,
      roomSize: room?.connections.size || 0
    });
  }

  // Authentication tracking
  trackAuthentication(connectionId, success, authMethod = 'token', duration = 0) {
    const connection = this.activeConnections.get(connectionId);
    const status = success ? 'success' : 'failure';

    this.wsAuthAttempts
      .labels(status, authMethod)
      .inc();

    this.wsAuthDuration
      .observe(duration / 1000);

    if (success && connection) {
      connection.isAuthenticated = true;
      this.connectionStats.authenticated++;
      this.connectionStats.anonymous = Math.max(0, this.connectionStats.anonymous - 1);
    }

    logger.info('WebSocket authentication attempt', {
      connectionId,
      userId: connection?.userId,
      success,
      authMethod,
      duration
    });

    this.emit('authentication', {
      connectionId,
      connection,
      success,
      authMethod,
      duration
    });
  }

  // Metrics update methods
  updateConnectionMetrics() {
    // Update active connection gauges
    const connectionsByType = this.groupConnectionsByType();
    
    Object.entries(connectionsByType).forEach(([userType, platforms]) => {
      Object.entries(platforms).forEach(([platform, count]) => {
        this.wsConnectionsActive
          .labels(userType, platform)
          .set(count);
      });
    });

    // Update room metrics
    this.updateRoomMetrics();

    logger.debug('Connection metrics updated', this.connectionStats);
  }

  updateRoomMetrics() {
    const roomsByType = new Map();

    this.rooms.forEach((room, roomId) => {
      if (!roomsByType.has(room.type)) {
        roomsByType.set(room.type, 0);
      }
      roomsByType.set(room.type, roomsByType.get(room.type) + 1);

      // Update subscription count for each room
      this.wsRoomSubscriptions
        .labels(roomId, room.type)
        .set(room.connections.size);
    });

    // Update active rooms count
    roomsByType.forEach((count, type) => {
      this.wsRoomsActive
        .labels(type)
        .set(count);
    });
  }

  calculateMessageRates() {
    const now = Date.now();
    const oneMinuteAgo = now - 60000;

    // Filter messages from last minute
    const recentMessages = this.messageBuffer.filter(msg => 
      msg.timestamp >= oneMinuteAgo
    );

    // Calculate rates by direction
    const sentCount = recentMessages.filter(msg => msg.direction === 'sent').length;
    const receivedCount = recentMessages.filter(msg => msg.direction === 'received').length;

    this.wsMessageRate
      .labels('sent')
      .set(sentCount / 60); // messages per second

    this.wsMessageRate
      .labels('received')  
      .set(receivedCount / 60);

    logger.debug('Message rates calculated', {
      sentPerSecond: sentCount / 60,
      receivedPerSecond: receivedCount / 60,
      totalRecentMessages: recentMessages.length
    });
  }

  cleanupOldData() {
    const now = Date.now();
    const oneHourAgo = now - 3600000;

    // Clean message buffer (keep last hour)
    this.messageBuffer = this.messageBuffer.filter(msg => 
      msg.timestamp >= oneHourAgo
    );

    // Clean connection history (keep last 24 hours)
    const oneDayAgo = now - 86400000;
    this.connectionHistory = this.connectionHistory.filter(conn => 
      conn.endTime >= oneDayAgo
    );

    logger.debug('Old data cleaned up', {
      messageBufferSize: this.messageBuffer.length,
      connectionHistorySize: this.connectionHistory.length
    });
  }

  monitorMemoryUsage() {
    const memUsage = process.memoryUsage();
    
    this.wsMemoryUsage
      .labels('rss')
      .set(memUsage.rss);

    this.wsMemoryUsage
      .labels('heapTotal')
      .set(memUsage.heapTotal);

    this.wsMemoryUsage
      .labels('heapUsed')
      .set(memUsage.heapUsed);

    this.wsMemoryUsage
      .labels('external')
      .set(memUsage.external);

    // Calculate WebSocket-specific memory usage estimates
    const connectionsMemory = this.activeConnections.size * 1024; // ~1KB per connection
    const roomsMemory = this.rooms.size * 256; // ~256 bytes per room
    const bufferMemory = this.messageBuffer.length * 64; // ~64 bytes per message

    this.wsMemoryUsage
      .labels('connections')
      .set(connectionsMemory);

    this.wsMemoryUsage
      .labels('rooms')
      .set(roomsMemory);

    this.wsMemoryUsage
      .labels('messageBuffer')
      .set(bufferMemory);
  }

  async measureLatency() {
    const promises = [];
    
    this.activeConnections.forEach((connection, connectionId) => {
      if (connection.isAuthenticated) {
        const promise = this.pingConnection(connectionId)
          .then(latency => {
            if (latency !== null) {
              this.wsLatency
                .labels(connection.userType)
                .observe(latency / 1000);
            }
          })
          .catch(error => {
            logger.debug('Latency measurement failed', {
              connectionId,
              error: error.message
            });
          });
        
        promises.push(promise);
      }
    });

    await Promise.allSettled(promises);
  }

  async pingConnection(connectionId) {
    // This would be implemented based on your WebSocket library
    // Return latency in milliseconds or null if failed
    return null;
  }

  // Utility methods
  groupConnectionsByType() {
    const groups = {};
    
    this.activeConnections.forEach(connection => {
      const userType = connection.userType;
      const platform = connection.platform;
      
      if (!groups[userType]) {
        groups[userType] = {};
      }
      
      if (!groups[userType][platform]) {
        groups[userType][platform] = 0;
      }
      
      groups[userType][platform]++;
    });
    
    return groups;
  }

  // Public API methods
  getConnectionStats() {
    return {
      ...this.connectionStats,
      rooms: {
        total: this.rooms.size,
        byType: this.getRoomStats()
      },
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      timestamp: new Date().toISOString()
    };
  }

  getRoomStats() {
    const stats = {};
    this.rooms.forEach(room => {
      if (!stats[room.type]) {
        stats[room.type] = 0;
      }
      stats[room.type]++;
    });
    return stats;
  }

  getConnectionInfo(connectionId) {
    const connection = this.activeConnections.get(connectionId);
    if (!connection) return null;

    return {
      ...connection,
      subscriptions: Array.from(connection.subscriptions),
      duration: Date.now() - connection.startTime
    };
  }

  getRoomInfo(roomId) {
    const room = this.rooms.get(roomId);
    if (!room) return null;

    return {
      ...room,
      connections: Array.from(room.connections),
      age: Date.now() - room.createdAt
    };
  }

  getTopActiveRooms(limit = 10) {
    return Array.from(this.rooms.values())
      .sort((a, b) => b.connections.size - a.connections.size)
      .slice(0, limit)
      .map(room => ({
        id: room.id,
        type: room.type,
        connections: room.connections.size,
        messageCount: room.messageCount,
        age: Date.now() - room.createdAt
      }));
  }

  getRecentConnectionHistory(limit = 100) {
    return this.connectionHistory
      .slice(-limit)
      .map(conn => ({
        id: conn.id,
        userId: conn.userId,
        userType: conn.userType,
        platform: conn.platform,
        duration: conn.duration,
        disconnectReason: conn.disconnectReason,
        messagesSent: conn.messagesSent,
        messagesReceived: conn.messagesReceived,
        bytesTransferred: conn.bytesTransferred
      }));
  }
}

module.exports = WebSocketMonitoringService;