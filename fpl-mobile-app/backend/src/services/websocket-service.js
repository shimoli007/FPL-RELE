const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const { query } = require('../config/database');
const { getMCPClient } = require('./mcp-client');
const logger = require('../utils/logger');

class WebSocketService {
  constructor(server) {
    this.wss = new WebSocket.Server({ 
      server,
      port: process.env.WS_PORT || 3001,
      path: '/ws'
    });
    
    this.clients = new Map(); // Map of userId to WebSocket connections
    this.rooms = new Map();   // Map of roomId to Set of userIds
    this.heartbeatInterval = 30000; // 30 seconds
    this.mcpSubscriptions = new Map(); // Track MCP server subscriptions
    
    // Initialize MCP client for real-time features
    try {
      this.mcpClient = getMCPClient();
      this.setupMCPIntegration();
    } catch (error) {
      logger.warn('MCP client not available for WebSocket integration');
      this.mcpClient = null;
    }
    
    this.setupWebSocketServer();
    this.startHeartbeat();
    
    logger.info('WebSocket server initialized');
  }

  setupWebSocketServer() {
    this.wss.on('connection', async (ws, request) => {
      try {
        // Extract token from query parameters or headers
        const url = new URL(request.url, `http://${request.headers.host}`);
        const token = url.searchParams.get('token') || request.headers.authorization?.split(' ')[1];
        
        if (!token) {
          ws.close(4001, 'Unauthorized: No token provided');
          return;
        }

        // Verify JWT token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const userId = decoded.userId;

        // Verify user exists and is active
        const userResult = await query('SELECT id, username, is_active FROM users WHERE id = $1', [userId]);
        if (!userResult.rows.length || !userResult.rows[0].is_active) {
          ws.close(4001, 'Unauthorized: Invalid user');
          return;
        }

        // Setup connection
        const connectionInfo = {
          userId,
          username: userResult.rows[0].username,
          ws,
          lastPing: Date.now(),
          subscriptions: new Set(),
          rooms: new Set()
        };

        // Store connection
        this.clients.set(userId, connectionInfo);
        ws.userId = userId;

        logger.info(`WebSocket client connected: ${connectionInfo.username} (${userId})`);

        // Setup message handlers
        ws.on('message', (data) => this.handleMessage(ws, data));
        ws.on('close', () => this.handleDisconnect(ws));
        ws.on('error', (error) => this.handleError(ws, error));
        ws.on('pong', () => this.handlePong(ws));

        // Send connection confirmation
        this.sendToUser(userId, {
          type: 'connection_established',
          data: {
            userId,
            username: connectionInfo.username,
            timestamp: new Date().toISOString()
          }
        });

        // Auto-subscribe to user-specific room
        this.subscribeToRoom(userId, `user:${userId}`);

      } catch (error) {
        logger.error('WebSocket connection error:', error);
        ws.close(4001, 'Unauthorized: Invalid token');
      }
    });

    this.wss.on('error', (error) => {
      logger.error('WebSocket server error:', error);
    });

    logger.info(`WebSocket server listening on port ${process.env.WS_PORT || 3001}`);
  }

  handleMessage(ws, data) {
    try {
      const message = JSON.parse(data.toString());
      const client = this.clients.get(ws.userId);
      
      if (!client) return;

      logger.debug(`WebSocket message from ${client.username}:`, message);

      switch (message.type) {
        case 'ping':
          this.handlePing(ws);
          break;
          
        case 'subscribe':
          this.handleSubscribe(ws, message.data);
          break;
          
        case 'unsubscribe':
          this.handleUnsubscribe(ws, message.data);
          break;
          
        case 'join_room':
          this.handleJoinRoom(ws, message.data);
          break;
          
        case 'leave_room':
          this.handleLeaveRoom(ws, message.data);
          break;
          
        case 'live_score_request':
          this.handleLiveScoreRequest(ws, message.data);
          break;
          
        default:
          logger.warn(`Unknown WebSocket message type: ${message.type}`);
      }

    } catch (error) {
      logger.error('Error handling WebSocket message:', error);
      this.sendError(ws, 'Invalid message format');
    }
  }

  handlePing(ws) {
    const client = this.clients.get(ws.userId);
    if (client) {
      client.lastPing = Date.now();
      ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
    }
  }

  handlePong(ws) {
    const client = this.clients.get(ws.userId);
    if (client) {
      client.lastPing = Date.now();
    }
  }

  handleSubscribe(ws, subscriptionData) {
    const client = this.clients.get(ws.userId);
    if (!client) return;

    const { events = [] } = subscriptionData;
    
    events.forEach(event => {
      client.subscriptions.add(event);
    });

    this.sendToUser(ws.userId, {
      type: 'subscription_confirmed',
      data: {
        subscriptions: Array.from(client.subscriptions)
      }
    });

    logger.info(`User ${client.username} subscribed to events:`, events);
  }

  handleUnsubscribe(ws, subscriptionData) {
    const client = this.clients.get(ws.userId);
    if (!client) return;

    const { events = [] } = subscriptionData;
    
    events.forEach(event => {
      client.subscriptions.delete(event);
    });

    this.sendToUser(ws.userId, {
      type: 'unsubscription_confirmed',
      data: {
        subscriptions: Array.from(client.subscriptions)
      }
    });
  }

  handleJoinRoom(ws, roomData) {
    const { roomId, roomType = 'general' } = roomData;
    
    if (!roomId) {
      this.sendError(ws, 'Room ID is required');
      return;
    }

    // Validate room access based on type
    if (!this.validateRoomAccess(ws.userId, roomId, roomType)) {
      this.sendError(ws, 'Access denied to room');
      return;
    }

    this.subscribeToRoom(ws.userId, roomId);
    
    const client = this.clients.get(ws.userId);
    this.sendToUser(ws.userId, {
      type: 'room_joined',
      data: {
        roomId,
        roomType,
        username: client.username
      }
    });

    // Notify other room members
    this.broadcastToRoom(roomId, {
      type: 'user_joined_room',
      data: {
        userId: ws.userId,
        username: client.username,
        roomId
      }
    }, ws.userId);
  }

  handleLeaveRoom(ws, roomData) {
    const { roomId } = roomData;
    
    if (!roomId) return;

    this.unsubscribeFromRoom(ws.userId, roomId);
    
    const client = this.clients.get(ws.userId);
    this.sendToUser(ws.userId, {
      type: 'room_left',
      data: { roomId }
    });

    // Notify other room members
    this.broadcastToRoom(roomId, {
      type: 'user_left_room',
      data: {
        userId: ws.userId,
        username: client.username,
        roomId
      }
    }, ws.userId);
  }

  async handleLiveScoreRequest(ws, requestData) {
    try {
      const { leagueSystemId, divisionId } = requestData;
      const client = this.clients.get(ws.userId);

      // Verify user has access to this league/division
      if (!await this.verifyLeagueAccess(ws.userId, leagueSystemId, divisionId)) {
        this.sendError(ws, 'Access denied to league data');
        return;
      }

      // Get live standings
      const liveStandings = await this.getLiveStandings(leagueSystemId, divisionId);
      
      this.sendToUser(ws.userId, {
        type: 'live_standings',
        data: {
          leagueSystemId,
          divisionId,
          standings: liveStandings,
          timestamp: new Date().toISOString()
        }
      });

    } catch (error) {
      logger.error('Error handling live score request:', error);
      this.sendError(ws, 'Failed to fetch live standings');
    }
  }

  handleDisconnect(ws) {
    const client = this.clients.get(ws.userId);
    
    if (client) {
      // Remove from all rooms
      client.rooms.forEach(roomId => {
        this.unsubscribeFromRoom(ws.userId, roomId);
      });

      // Remove client
      this.clients.delete(ws.userId);
      
      logger.info(`WebSocket client disconnected: ${client.username} (${ws.userId})`);
    }
  }

  handleError(ws, error) {
    logger.error(`WebSocket error for user ${ws.userId}:`, error);
  }

  // Room management
  subscribeToRoom(userId, roomId) {
    const client = this.clients.get(userId);
    if (!client) return;

    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, new Set());
    }

    this.rooms.get(roomId).add(userId);
    client.rooms.add(roomId);

    logger.debug(`User ${userId} joined room ${roomId}`);
  }

  unsubscribeFromRoom(userId, roomId) {
    const client = this.clients.get(userId);
    if (!client) return;

    const room = this.rooms.get(roomId);
    if (room) {
      room.delete(userId);
      if (room.size === 0) {
        this.rooms.delete(roomId);
      }
    }

    client.rooms.delete(roomId);
    logger.debug(`User ${userId} left room ${roomId}`);
  }

  // Messaging
  sendToUser(userId, message) {
    const client = this.clients.get(userId);
    
    if (client && client.ws.readyState === WebSocket.OPEN) {
      try {
        client.ws.send(JSON.stringify(message));
        return true;
      } catch (error) {
        logger.error(`Error sending message to user ${userId}:`, error);
        this.clients.delete(userId);
        return false;
      }
    }
    
    return false;
  }

  broadcastToRoom(roomId, message, excludeUserId = null) {
    const room = this.rooms.get(roomId);
    if (!room) return 0;

    let sentCount = 0;
    room.forEach(userId => {
      if (userId !== excludeUserId) {
        if (this.sendToUser(userId, message)) {
          sentCount++;
        }
      }
    });

    return sentCount;
  }

  broadcastToSubscribers(eventType, message) {
    let sentCount = 0;
    
    this.clients.forEach((client, userId) => {
      if (client.subscriptions.has(eventType)) {
        if (this.sendToUser(userId, {
          type: eventType,
          ...message
        })) {
          sentCount++;
        }
      }
    });

    return sentCount;
  }

  sendError(ws, errorMessage) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'error',
        error: errorMessage,
        timestamp: new Date().toISOString()
      }));
    }
  }

  // Event broadcasting methods
  broadcastGameweekUpdate(gameweek, liveData) {
    return this.broadcastToSubscribers('gameweek_update', {
      data: {
        gameweek,
        liveData,
        timestamp: new Date().toISOString()
      }
    });
  }

  broadcastPromotionRelegation(leagueSystemId, movements) {
    const roomId = `league:${leagueSystemId}`;
    
    return this.broadcastToRoom(roomId, {
      type: 'promotion_relegation',
      data: {
        leagueSystemId,
        movements,
        timestamp: new Date().toISOString()
      }
    });
  }

  broadcastStandingsUpdate(leagueSystemId, divisionId, standings) {
    const roomId = `division:${divisionId}`;
    
    return this.broadcastToRoom(roomId, {
      type: 'standings_update',
      data: {
        leagueSystemId,
        divisionId,
        standings,
        timestamp: new Date().toISOString()
      }
    });
  }

  broadcastAchievementUnlocked(userId, achievement) {
    return this.sendToUser(userId, {
      type: 'achievement_unlocked',
      data: {
        achievement,
        timestamp: new Date().toISOString()
      }
    });
  }

  // Validation methods
  async validateRoomAccess(userId, roomId, roomType) {
    try {
      if (roomType === 'user' && roomId === `user:${userId}`) {
        return true;
      }

      if (roomType === 'league' || roomId.startsWith('league:')) {
        const leagueSystemId = roomId.replace('league:', '');
        return await this.verifyLeagueAccess(userId, leagueSystemId);
      }

      if (roomType === 'division' || roomId.startsWith('division:')) {
        const divisionId = roomId.replace('division:', '');
        return await this.verifyDivisionAccess(userId, divisionId);
      }

      return false;

    } catch (error) {
      logger.error('Error validating room access:', error);
      return false;
    }
  }

  async verifyLeagueAccess(userId, leagueSystemId, divisionId = null) {
    try {
      let query_text = `
        SELECT 1 FROM league_memberships lm
        WHERE lm.user_id = $1 AND lm.league_system_id = $2 AND lm.status = 'active'
      `;
      let params = [userId, leagueSystemId];

      if (divisionId) {
        query_text = `
          SELECT 1 FROM division_standings ds
          JOIN divisions d ON ds.division_id = d.id
          WHERE ds.user_id = $1 AND d.league_system_id = $2 AND ds.status = 'active'
        `;
        if (divisionId !== 'all') {
          query_text += ' AND ds.division_id = $3';
          params.push(divisionId);
        }
      }

      const result = await query(query_text, params);
      return result.rows.length > 0;

    } catch (error) {
      logger.error('Error verifying league access:', error);
      return false;
    }
  }

  async verifyDivisionAccess(userId, divisionId) {
    try {
      const result = await query(`
        SELECT 1 FROM division_standings ds
        WHERE ds.user_id = $1 AND ds.division_id = $2 AND ds.status = 'active'
      `, [userId, divisionId]);

      return result.rows.length > 0;

    } catch (error) {
      logger.error('Error verifying division access:', error);
      return false;
    }
  }

  // Data fetching methods
  async getLiveStandings(leagueSystemId, divisionId = null) {
    try {
      let query_text = `
        SELECT 
          ls.user_id, ls.username, ls.points, ls.total_score,
          ls.tier_number, ls.division_name, ls.overall_rank
        FROM league_standings_view ls
        WHERE ls.league_system_id = $1
      `;
      let params = [leagueSystemId];

      if (divisionId && divisionId !== 'all') {
        query_text += ' AND ls.division_id = $2';
        params.push(divisionId);
      }

      query_text += ' ORDER BY ls.overall_rank';

      const result = await query(query_text, params);
      return result.rows;

    } catch (error) {
      logger.error('Error fetching live standings:', error);
      return [];
    }
  }

  // Heartbeat to keep connections alive
  startHeartbeat() {
    setInterval(() => {
      const now = Date.now();
      const deadConnections = [];

      this.clients.forEach((client, userId) => {
        if (now - client.lastPing > this.heartbeatInterval * 2) {
          deadConnections.push(userId);
        } else if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
        }
      });

      // Clean up dead connections
      deadConnections.forEach(userId => {
        const client = this.clients.get(userId);
        if (client) {
          logger.warn(`Removing dead WebSocket connection for user ${userId}`);
          client.ws.terminate();
          this.handleDisconnect(client.ws);
        }
      });

    }, this.heartbeatInterval);
  }

  // MCP Integration for Real-time Updates
  setupMCPIntegration() {
    if (!this.mcpClient) return;

    logger.info('Setting up MCP integration for real-time updates');

    // Set up polling for live data updates
    this.startLiveDataPolling();
  }

  startLiveDataPolling() {
    if (!this.mcpClient) return;

    // Poll for gameweek updates every 30 seconds during active periods
    setInterval(async () => {
      try {
        await this.checkForGameweekUpdates();
        await this.checkForPriceChanges();
        await this.checkForDeadlineUpdates();
      } catch (error) {
        logger.error('Error during live data polling:', error);
      }
    }, 30000);

    // Poll for less frequent updates every 5 minutes
    setInterval(async () => {
      try {
        await this.checkForOwnershipUpdates();
        await this.checkForTransferTrends();
      } catch (error) {
        logger.error('Error during periodic data polling:', error);
      }
    }, 300000);
  }

  async checkForGameweekUpdates() {
    if (!this.mcpClient) return;

    try {
      const currentGameweek = await this.mcpClient.getCurrentGameweek();
      
      // Broadcast gameweek updates to all clients
      this.broadcast('gameweek_update', {
        gameweek: currentGameweek,
        timestamp: new Date().toISOString()
      });

    } catch (error) {
      logger.error('Error checking gameweek updates:', error);
    }
  }

  async checkForPriceChanges() {
    if (!this.mcpClient) return;

    try {
      const priceChanges = await this.mcpClient.getPriceChanges();
      
      if (priceChanges && priceChanges.length > 0) {
        this.broadcast('price_changes', {
          changes: priceChanges,
          timestamp: new Date().toISOString()
        });
      }

    } catch (error) {
      logger.error('Error checking price changes:', error);
    }
  }

  async checkForDeadlineUpdates() {
    if (!this.mcpClient) return;

    try {
      const deadlineInfo = await this.mcpClient.getDeadlineInfo();
      
      // Calculate time to deadline
      const deadline = new Date(deadlineInfo.deadline_time);
      const now = new Date();
      const timeToDeadline = deadline.getTime() - now.getTime();
      
      // Send notifications at key intervals (24h, 6h, 1h, 15min)
      const alertThresholds = [
        24 * 60 * 60 * 1000,  // 24 hours
        6 * 60 * 60 * 1000,   // 6 hours
        60 * 60 * 1000,       // 1 hour
        15 * 60 * 1000        // 15 minutes
      ];

      for (const threshold of alertThresholds) {
        if (timeToDeadline <= threshold && timeToDeadline > (threshold - 30000)) {
          this.broadcast('deadline_alert', {
            deadline: deadlineInfo.deadline_time,
            timeRemaining: timeToDeadline,
            gameweek: deadlineInfo.gameweek,
            timestamp: new Date().toISOString()
          });
          break;
        }
      }

    } catch (error) {
      logger.error('Error checking deadline updates:', error);
    }
  }

  async checkForOwnershipUpdates() {
    if (!this.mcpClient) return;

    try {
      const ownershipStats = await this.mcpClient.getOwnershipStats();
      
      this.broadcast('ownership_update', {
        ownership: ownershipStats,
        timestamp: new Date().toISOString()
      });

    } catch (error) {
      logger.error('Error checking ownership updates:', error);
    }
  }

  async checkForTransferTrends() {
    if (!this.mcpClient) return;

    try {
      const transferTrends = await this.mcpClient.getTransferTrends();
      
      this.broadcast('transfer_trends', {
        trends: transferTrends,
        timestamp: new Date().toISOString()
      });

    } catch (error) {
      logger.error('Error checking transfer trends:', error);
    }
  }

  // Real-time league-specific updates
  async broadcastLeagueUpdate(leagueId, updateType, data) {
    const roomId = `league_${leagueId}`;
    
    this.broadcastToRoom(roomId, 'league_update', {
      leagueId,
      updateType,
      data,
      timestamp: new Date().toISOString()
    });
  }

  async broadcastPromotionRelegation(leagueId, movements) {
    const roomId = `league_${leagueId}`;
    
    this.broadcastToRoom(roomId, 'promotion_relegation', {
      leagueId,
      movements,
      timestamp: new Date().toISOString()
    });
  }

  async broadcastStandingsUpdate(leagueId, standings) {
    const roomId = `league_${leagueId}`;
    
    this.broadcastToRoom(roomId, 'standings_update', {
      leagueId,
      standings,
      timestamp: new Date().toISOString()
    });
  }

  // AI Recommendations real-time updates
  async broadcastAIUpdate(userId, recommendationType, data) {
    const client = this.clients.get(userId);
    
    if (client && client.subscriptions.has('ai_updates')) {
      this.sendToClient(userId, 'ai_recommendation', {
        type: recommendationType,
        data,
        timestamp: new Date().toISOString()
      });
    }
  }

  // Enhanced subscription management with MCP integration
  async subscribeToMCPUpdates(userId, subscriptions) {
    if (!this.mcpClient || !subscriptions.length) return;

    try {
      // Subscribe to MCP server updates
      const mcpSubscription = await this.mcpClient.subscribeToUpdates({
        user_id: userId,
        events: subscriptions,
        delivery_method: 'websocket'
      });

      // Track MCP subscriptions
      this.mcpSubscriptions.set(userId, mcpSubscription);

      logger.debug(`User ${userId} subscribed to MCP updates:`, subscriptions);

    } catch (error) {
      logger.error(`Failed to subscribe user ${userId} to MCP updates:`, error);
    }
  }

  async unsubscribeFromMCPUpdates(userId) {
    if (!this.mcpClient) return;

    const subscription = this.mcpSubscriptions.get(userId);
    if (subscription) {
      try {
        await this.mcpClient.unsubscribeFromUpdates([subscription.id]);
        this.mcpSubscriptions.delete(userId);
        
        logger.debug(`User ${userId} unsubscribed from MCP updates`);
      } catch (error) {
        logger.error(`Failed to unsubscribe user ${userId} from MCP updates:`, error);
      }
    }
  }

  // Enhanced client management with MCP integration
  async handleClientSubscriptions(ws, subscriptions) {
    const userId = ws.userId;
    const client = this.clients.get(userId);
    
    if (!client) return;

    // Update local subscriptions
    client.subscriptions.clear();
    subscriptions.forEach(sub => client.subscriptions.add(sub));

    // Filter MCP-compatible subscriptions
    const mcpSubscriptions = subscriptions.filter(sub => 
      ['price_changes', 'ownership_updates', 'transfer_trends', 'ai_updates'].includes(sub)
    );

    // Subscribe to MCP updates
    if (mcpSubscriptions.length > 0) {
      await this.subscribeToMCPUpdates(userId, mcpSubscriptions);
    }

    this.sendToClient(userId, 'subscription_confirmed', { 
      subscriptions,
      mcpEnabled: !!this.mcpClient
    });
  }

  // Statistics
  getConnectionStats() {
    const stats = {
      totalConnections: this.clients.size,
      totalRooms: this.rooms.size,
      connectionsByRoom: {},
      subscriptionsByEvent: {},
      mcpSubscriptions: this.mcpSubscriptions.size,
      mcpEnabled: !!this.mcpClient
    };

    // Count connections by room
    this.rooms.forEach((userIds, roomId) => {
      stats.connectionsByRoom[roomId] = userIds.size;
    });

    // Count subscriptions by event
    this.clients.forEach((client) => {
      client.subscriptions.forEach(event => {
        stats.subscriptionsByEvent[event] = (stats.subscriptionsByEvent[event] || 0) + 1;
      });
    });

    return stats;
  }

  // Cleanup
  close() {
    this.wss.clients.forEach(ws => {
      ws.terminate();
    });
    this.wss.close();
    logger.info('WebSocket server closed');
  }
}

module.exports = WebSocketService;