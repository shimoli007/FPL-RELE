/**
 * Artillery load test processor functions
 * These functions provide utilities for load testing scenarios
 */

const crypto = require('crypto');

/**
 * Generate a unique timestamp for test data
 */
function generateTimestamp(context, events, done) {
  context.vars.timestamp = Date.now();
  return done();
}

/**
 * Generate random test data
 */
function generateTestData(context, events, done) {
  const randomId = Math.floor(Math.random() * 1000000);
  const randomString = crypto.randomBytes(8).toString('hex');
  
  context.vars.randomId = randomId;
  context.vars.randomString = randomString;
  context.vars.randomEmail = `loadtest${randomId}@example.com`;
  context.vars.randomUsername = `loaduser${randomId}`;
  
  return done();
}

/**
 * Validate API response structure
 */
function validateResponse(context, events, done) {
  const response = context.vars.$;
  
  // Track response validation metrics
  if (response && typeof response === 'object') {
    events.emit('counter', 'validation.response.valid', 1);
  } else {
    events.emit('counter', 'validation.response.invalid', 1);
  }
  
  return done();
}

/**
 * Track authentication success/failure
 */
function trackAuthentication(context, events, done) {
  if (context.vars.authToken) {
    events.emit('counter', 'auth.login.success', 1);
    events.emit('histogram', 'auth.token.length', context.vars.authToken.length);
  } else {
    events.emit('counter', 'auth.login.failure', 1);
  }
  
  return done();
}

/**
 * Simulate realistic user behavior with think time
 */
function addThinkTime(context, events, done) {
  // Random think time between 1-5 seconds
  const thinkTime = Math.floor(Math.random() * 4000) + 1000;
  
  setTimeout(() => {
    events.emit('histogram', 'user.think_time', thinkTime);
    return done();
  }, thinkTime);
}

/**
 * Log custom metrics for FPL-specific operations
 */
function trackFPLMetrics(context, events, done) {
  // Track different types of FPL requests
  const endpoint = context.vars.$endpoint || 'unknown';
  
  switch (endpoint) {
    case 'bootstrap-static':
      events.emit('counter', 'fpl.bootstrap.requests', 1);
      break;
    case 'fixtures':
      events.emit('counter', 'fpl.fixtures.requests', 1);
      break;
    case 'live':
      events.emit('counter', 'fpl.live.requests', 1);
      break;
    case 'element-summary':
      events.emit('counter', 'fpl.players.requests', 1);
      break;
  }
  
  return done();
}

/**
 * Simulate WebSocket connection patterns
 */
function simulateWebSocketBehavior(context, events, done) {
  // Simulate different WebSocket subscription patterns
  const subscriptionTypes = ['gameweek_update', 'price_changes', 'league_update'];
  const randomSubscription = subscriptionTypes[Math.floor(Math.random() * subscriptionTypes.length)];
  
  context.vars.wsSubscription = randomSubscription;
  events.emit('counter', `websocket.subscription.${randomSubscription}`, 1);
  
  return done();
}

/**
 * Generate realistic league data
 */
function generateLeagueData(context, events, done) {
  const leagueNames = [
    'Champions League', 'Premier Division', 'Elite League', 'Masters League',
    'Diamond Division', 'Gold League', 'Silver League', 'Bronze Division'
  ];
  
  const randomName = leagueNames[Math.floor(Math.random() * leagueNames.length)];
  const randomParticipants = Math.floor(Math.random() * 150) + 50; // 50-200 participants
  const randomDivisions = Math.floor(Math.random() * 8) + 3; // 3-10 divisions
  
  context.vars.leagueName = `${randomName} ${context.vars.randomString}`;
  context.vars.maxParticipants = randomParticipants;
  context.vars.divisionsCount = randomDivisions;
  
  return done();
}

/**
 * Handle rate limiting responses
 */
function handleRateLimit(context, events, done) {
  const response = context.vars.$;
  
  if (response && response.statusCode === 429) {
    events.emit('counter', 'api.rate_limited', 1);
    
    // Extract retry-after header if available
    const retryAfter = response.headers && response.headers['retry-after'];
    if (retryAfter) {
      events.emit('histogram', 'api.retry_after', parseInt(retryAfter));
    }
  }
  
  return done();
}

/**
 * Track API response times by endpoint
 */
function trackResponseTimes(context, events, done) {
  const response = context.vars.$;
  const endpoint = context.vars.$endpoint || 'unknown';
  
  if (response && response.timings) {
    // Track different phases of the request
    events.emit('histogram', `api.${endpoint}.dns_lookup`, response.timings.lookup || 0);
    events.emit('histogram', `api.${endpoint}.tcp_connection`, response.timings.connect || 0);
    events.emit('histogram', `api.${endpoint}.tls_handshake`, response.timings.secureConnect || 0);
    events.emit('histogram', `api.${endpoint}.time_to_first_byte`, response.timings.response || 0);
    events.emit('histogram', `api.${endpoint}.total_time`, response.timings.end || 0);
  }
  
  return done();
}

/**
 * Simulate different user personas
 */
function setUserPersona(context, events, done) {
  const personas = [
    { type: 'casual', requestFrequency: 0.3, features: ['basic'] },
    { type: 'active', requestFrequency: 0.6, features: ['basic', 'analytics'] },
    { type: 'expert', requestFrequency: 1.0, features: ['basic', 'analytics', 'ai', 'leagues'] },
    { type: 'premium', requestFrequency: 0.8, features: ['basic', 'analytics', 'ai', 'leagues', 'advanced'] }
  ];
  
  const randomPersona = personas[Math.floor(Math.random() * personas.length)];
  context.vars.userPersona = randomPersona;
  
  events.emit('counter', `user.persona.${randomPersona.type}`, 1);
  
  return done();
}

/**
 * Generate error scenarios for resilience testing
 */
function generateErrorScenario(context, events, done) {
  const errorTypes = ['timeout', 'server_error', 'not_found', 'unauthorized', 'rate_limit'];
  const randomError = errorTypes[Math.floor(Math.random() * errorTypes.length)];
  
  context.vars.errorScenario = randomError;
  events.emit('counter', `error.scenario.${randomError}`, 1);
  
  // Adjust request parameters based on error type
  switch (randomError) {
    case 'not_found':
      context.vars.invalidId = '999999';
      break;
    case 'unauthorized':
      context.vars.invalidToken = 'invalid-token-123';
      break;
    case 'timeout':
      // Set a very short timeout to simulate timeout scenarios
      context.vars.requestTimeout = 100;
      break;
  }
  
  return done();
}

/**
 * Clean up test data after scenarios
 */
function cleanup(context, events, done) {
  // Log cleanup metrics
  events.emit('counter', 'test.cleanup.executed', 1);
  
  // Clear sensitive data from context
  delete context.vars.authToken;
  delete context.vars.userId;
  
  return done();
}

/**
 * Performance benchmarking function
 */
function performanceBenchmark(context, events, done) {
  const start = process.hrtime.bigint();
  
  // Simulate some CPU-intensive operation
  let result = 0;
  for (let i = 0; i < 10000; i++) {
    result += Math.sqrt(i);
  }
  
  const end = process.hrtime.bigint();
  const duration = Number(end - start) / 1000000; // Convert to milliseconds
  
  events.emit('histogram', 'benchmark.cpu_intensive_task', duration);
  context.vars.benchmarkResult = result;
  
  return done();
}

/**
 * Memory usage tracking
 */
function trackMemoryUsage(context, events, done) {
  const memUsage = process.memoryUsage();
  
  events.emit('histogram', 'system.memory.heap_used', memUsage.heapUsed);
  events.emit('histogram', 'system.memory.heap_total', memUsage.heapTotal);
  events.emit('histogram', 'system.memory.external', memUsage.external);
  events.emit('histogram', 'system.memory.rss', memUsage.rss);
  
  return done();
}

module.exports = {
  generateTimestamp,
  generateTestData,
  validateResponse,
  trackAuthentication,
  addThinkTime,
  trackFPLMetrics,
  simulateWebSocketBehavior,
  generateLeagueData,
  handleRateLimit,
  trackResponseTimes,
  setUserPersona,
  generateErrorScenario,
  cleanup,
  performanceBenchmark,
  trackMemoryUsage
};