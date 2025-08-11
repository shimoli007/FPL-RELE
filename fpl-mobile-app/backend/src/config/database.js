const { Pool } = require('pg');
const logger = require('../utils/logger');

// Database configuration
const config = {
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'fpl_mobile_app',
  user: process.env.DB_USER || 'fpl_user',
  password: process.env.DB_PASSWORD || 'fpl_password',
  
  // Connection pool settings
  max: parseInt(process.env.DB_POOL_MAX) || 20,
  min: parseInt(process.env.DB_POOL_MIN) || 5,
  idle: parseInt(process.env.DB_POOL_IDLE) || 10000,
  acquire: parseInt(process.env.DB_POOL_ACQUIRE) || 60000,
  evict: parseInt(process.env.DB_POOL_EVICT) || 1000,
  
  // SSL configuration for production
  ssl: process.env.NODE_ENV === 'production' ? {
    require: true,
    rejectUnauthorized: false
  } : false,
  
  // Connection timeout
  connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT) || 2000,
  idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT) || 30000,
  
  // Query timeout
  query_timeout: parseInt(process.env.DB_QUERY_TIMEOUT) || 60000,
  
  // Application name for connection identification
  application_name: 'fpl-mobile-app'
};

// Create connection pool
const pool = new Pool(config);

// Pool event handlers
pool.on('connect', (client) => {
  logger.info('Database client connected');
  // Set session timezone
  client.query('SET timezone = "UTC"');
});

pool.on('error', (err, client) => {
  logger.error('Database client error:', err);
});

pool.on('acquire', (client) => {
  logger.debug('Database client acquired from pool');
});

pool.on('release', (client) => {
  logger.debug('Database client released back to pool');
});

// Database connection test
const testConnection = async () => {
  try {
    const client = await pool.connect();
    const result = await client.query('SELECT NOW() as current_time, version() as version');
    logger.info('Database connected successfully:', {
      time: result.rows[0].current_time,
      version: result.rows[0].version.split(' ')[0]
    });
    client.release();
    return true;
  } catch (error) {
    logger.error('Database connection failed:', error);
    throw error;
  }
};

// Execute query with error handling and logging
const query = async (text, params = []) => {
  const start = Date.now();
  const client = await pool.connect();
  
  try {
    const result = await client.query(text, params);
    const duration = Date.now() - start;
    
    logger.debug('Database query executed', {
      query: text.substring(0, 100) + (text.length > 100 ? '...' : ''),
      duration: `${duration}ms`,
      rows: result.rowCount
    });
    
    return result;
  } catch (error) {
    const duration = Date.now() - start;
    logger.error('Database query error', {
      query: text.substring(0, 100) + (text.length > 100 ? '...' : ''),
      duration: `${duration}ms`,
      error: error.message,
      params: params
    });
    throw error;
  } finally {
    client.release();
  }
};

// Execute transaction
const transaction = async (queries) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    logger.debug('Database transaction started');
    
    const results = [];
    for (const { text, params = [] } of queries) {
      const result = await client.query(text, params);
      results.push(result);
    }
    
    await client.query('COMMIT');
    logger.debug('Database transaction committed');
    
    return results;
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Database transaction rolled back:', error);
    throw error;
  } finally {
    client.release();
  }
};

// Get connection pool stats
const getPoolStats = () => {
  return {
    total: pool.totalCount,
    idle: pool.idleCount,
    waiting: pool.waitingCount
  };
};

// Close all connections
const closePool = async () => {
  try {
    await pool.end();
    logger.info('Database pool closed');
  } catch (error) {
    logger.error('Error closing database pool:', error);
    throw error;
  }
};

// Health check
const healthCheck = async () => {
  try {
    const result = await query('SELECT 1 as healthy');
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      pool: getPoolStats()
    };
  } catch (error) {
    return {
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString(),
      pool: getPoolStats()
    };
  }
};

module.exports = {
  pool,
  query,
  transaction,
  testConnection,
  getPoolStats,
  closePool,
  healthCheck
};