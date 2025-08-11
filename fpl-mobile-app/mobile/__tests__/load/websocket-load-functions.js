/**
 * WebSocket-specific load test functions for Artillery
 */

/**
 * Handle WebSocket connection events
 */
function onWSOpen(context, events, done) {
  console.log('WebSocket connection opened');
  events.emit('counter', 'websocket.connections.opened', 1);
  
  // Store connection timestamp
  context.vars.connectionStartTime = Date.now();
  
  return done();
}

/**
 * Handle WebSocket message events
 */
function onWSMessage(context, events, message, done) {
  try {
    // Try to parse as JSON
    const data = JSON.parse(message);
    
    // Track message types
    if (data.type) {
      events.emit('counter', `websocket.message.${data.type}`, 1);
    }
    
    // Track response times for request-response patterns
    if (data.type === 'pong' && context.vars.pingTimestamp) {
      const responseTime = Date.now() - context.vars.pingTimestamp;
      events.emit('histogram', 'websocket.ping_pong_time', responseTime);
    }
    
    // Track specific FPL message types
    switch (data.type) {
      case 'gameweek_update':
        events.emit('counter', 'fpl.gameweek_updates.received', 1);
        break;
      case 'price_changes':
        events.emit('counter', 'fpl.price_changes.received', 1);
        if (data.data && data.data.changes) {
          events.emit('histogram', 'fpl.price_changes.count', data.data.changes.length);
        }
        break;
      case 'live_scores':
        events.emit('counter', 'fpl.live_scores.received', 1);
        break;
      case 'ai_recommendation':
        events.emit('counter', 'fpl.ai_recommendations.received', 1);
        break;
      case 'error':
        events.emit('counter', 'websocket.errors.server', 1);
        break;
    }
    
    // Track message size
    events.emit('histogram', 'websocket.message.size_bytes', Buffer.byteLength(message, 'utf8'));
    
  } catch (error) {
    // Handle non-JSON messages
    events.emit('counter', 'websocket.message.non_json', 1);
  }
  
  events.emit('counter', 'websocket.messages.received', 1);
  return done();
}

/**
 * Handle WebSocket close events
 */
function onWSClose(context, events, done) {
  console.log('WebSocket connection closed');
  events.emit('counter', 'websocket.connections.closed', 1);
  
  // Calculate connection duration
  if (context.vars.connectionStartTime) {
    const duration = Date.now() - context.vars.connectionStartTime;
    events.emit('histogram', 'websocket.connection.duration', duration);
  }
  
  return done();
}

/**
 * Handle WebSocket error events
 */
function onWSError(context, events, error, done) {
  console.error('WebSocket error:', error.message);
  events.emit('counter', 'websocket.errors.client', 1);
  
  // Track error types
  if (error.code) {
    events.emit('counter', `websocket.error.code.${error.code}`, 1);
  }
  
  return done();
}

/**
 * Send ping message and track timestamp for RTT measurement
 */
function sendPingMessage(context, events, done) {
  context.vars.pingTimestamp = Date.now();
  
  const pingMessage = {
    type: 'ping',
    timestamp: context.vars.pingTimestamp
  };
  
  // This would be called in the scenario, message is sent via Artillery
  context.vars.pingMessage = JSON.stringify(pingMessage);
  
  return done();
}

/**
 * Generate realistic WebSocket subscription data
 */
function generateSubscriptionData(context, events, done) {
  const eventTypes = {
    basic: ['gameweek_update', 'deadline_alert'],
    premium: ['gameweek_update', 'deadline_alert', 'price_changes', 'ownership_update'],
    expert: ['gameweek_update', 'deadline_alert', 'price_changes', 'ownership_update', 'ai_recommendation', 'transfer_trends'],
    league: ['league_update', 'standings_update', 'promotion_relegation']
  };
  
  const subscriptionTypes = Object.keys(eventTypes);
  const randomType = subscriptionTypes[Math.floor(Math.random() * subscriptionTypes.length)];
  
  context.vars.subscriptionEvents = eventTypes[randomType];
  context.vars.subscriptionType = randomType;
  
  events.emit('counter', `websocket.subscription.${randomType}`, 1);
  
  return done();
}

/**
 * Simulate user activity patterns
 */
function simulateUserActivity(context, events, done) {
  const activityPatterns = [
    { name: 'passive', messageFrequency: 0.1, subscriptionChanges: 0.05 },
    { name: 'moderate', messageFrequency: 0.3, subscriptionChanges: 0.15 },
    { name: 'active', messageFrequency: 0.6, subscriptionChanges: 0.25 },
    { name: 'hyperactive', messageFrequency: 1.0, subscriptionChanges: 0.4 }
  ];
  
  const pattern = activityPatterns[Math.floor(Math.random() * activityPatterns.length)];
  context.vars.activityPattern = pattern;
  
  events.emit('counter', `websocket.user_pattern.${pattern.name}`, 1);
  
  return done();
}

/**
 * Generate room/channel subscription data
 */
function generateRoomData(context, events, done) {
  const roomTypes = [
    { type: 'gameweek', prefix: 'gameweek_', range: [1, 38] },
    { type: 'league', prefix: 'league_', range: [1, 10000] },
    { type: 'division', prefix: 'division_', range: [1, 100] },
    { type: 'user', prefix: 'user_', range: [1, 100000] }
  ];
  
  const roomType = roomTypes[Math.floor(Math.random() * roomTypes.length)];
  const roomId = Math.floor(Math.random() * (roomType.range[1] - roomType.range[0] + 1)) + roomType.range[0];
  
  context.vars.roomName = `${roomType.prefix}${roomId}`;
  context.vars.roomType = roomType.type;
  
  events.emit('counter', `websocket.room.${roomType.type}`, 1);
  
  return done();
}

/**
 * Track WebSocket performance metrics
 */
function trackWSPerformance(context, events, done) {
  // Simulate measuring various WebSocket performance aspects
  const metrics = {
    messageLatency: Math.random() * 100, // 0-100ms
    connectionStability: Math.random() * 10, // 0-10 (higher is better)
    throughput: Math.random() * 1000 + 100, // 100-1100 messages/second
  };
  
  events.emit('histogram', 'websocket.performance.message_latency', metrics.messageLatency);
  events.emit('histogram', 'websocket.performance.connection_stability', metrics.connectionStability);
  events.emit('histogram', 'websocket.performance.throughput', metrics.throughput);
  
  return done();
}

/**
 * Handle authentication for WebSocket connections
 */
function handleWSAuth(context, events, done) {
  // Generate or use existing auth token
  if (!context.vars.authToken) {
    // Simulate token generation for test
    const testTokens = [
      'test-token-1', 'test-token-2', 'test-token-3', 'test-token-4', 'test-token-5'
    ];
    context.vars.authToken = testTokens[Math.floor(Math.random() * testTokens.length)];
  }
  
  // Track authentication attempts
  events.emit('counter', 'websocket.auth.attempts', 1);
  
  return done();
}

/**
 * Simulate message burst scenarios (like during live events)
 */
function generateMessageBurst(context, events, done) {
  const burstTypes = [
    { name: 'goal_scored', messages: 15, duration: 30 },
    { name: 'deadline_approaching', messages: 25, duration: 60 },
    { name: 'gameweek_started', messages: 20, duration: 45 },
    { name: 'price_changes_released', messages: 30, duration: 90 }
  ];
  
  const burstType = burstTypes[Math.floor(Math.random() * burstTypes.length)];
  context.vars.burstType = burstType;
  
  events.emit('counter', `websocket.burst.${burstType.name}`, 1);
  events.emit('histogram', 'websocket.burst.message_count', burstType.messages);
  
  return done();
}

/**
 * Clean up WebSocket test data
 */
function cleanupWSTest(context, events, done) {
  // Clear WebSocket-specific variables
  delete context.vars.connectionStartTime;
  delete context.vars.pingTimestamp;
  delete context.vars.subscriptionEvents;
  delete context.vars.roomName;
  delete context.vars.authToken;
  
  events.emit('counter', 'websocket.test.cleanup', 1);
  
  return done();
}

/**
 * Monitor connection quality
 */
function monitorConnectionQuality(context, events, done) {
  // Simulate connection quality metrics
  const quality = {
    latency: Math.random() * 200 + 10, // 10-210ms
    jitter: Math.random() * 50, // 0-50ms
    packetLoss: Math.random() * 0.05, // 0-5%
    bandwidth: Math.random() * 1000 + 100 // 100-1100 Kbps
  };
  
  events.emit('histogram', 'websocket.quality.latency', quality.latency);
  events.emit('histogram', 'websocket.quality.jitter', quality.jitter);
  events.emit('histogram', 'websocket.quality.packet_loss', quality.packetLoss);
  events.emit('histogram', 'websocket.quality.bandwidth', quality.bandwidth);
  
  // Determine overall connection quality score
  let qualityScore = 100;
  qualityScore -= quality.latency * 0.1;
  qualityScore -= quality.jitter * 0.5;
  qualityScore -= quality.packetLoss * 1000;
  qualityScore = Math.max(0, Math.min(100, qualityScore));
  
  events.emit('histogram', 'websocket.quality.overall_score', qualityScore);
  
  return done();
}

module.exports = {
  onWSOpen,
  onWSMessage,
  onWSClose, 
  onWSError,
  sendPingMessage,
  generateSubscriptionData,
  simulateUserActivity,
  generateRoomData,
  trackWSPerformance,
  handleWSAuth,
  generateMessageBurst,
  cleanupWSTest,
  monitorConnectionQuality
};