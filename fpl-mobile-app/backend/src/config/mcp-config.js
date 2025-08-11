const { createMCPClient } = require('../services/mcp-client');
const logger = require('../utils/logger');

// MCP Server Configuration
const MCP_CONFIG = {
  baseURL: process.env.MCP_SERVER_URL || 'http://localhost:8000',
  timeout: parseInt(process.env.MCP_TIMEOUT) || 30000,
  retryAttempts: parseInt(process.env.MCP_RETRY_ATTEMPTS) || 3,
  retryDelay: parseInt(process.env.MCP_RETRY_DELAY) || 1000
};

// Initialize MCP Client
async function initializeMCPClient() {
  try {
    logger.info('Initializing MCP client...');
    
    const mcpClient = createMCPClient(MCP_CONFIG);
    
    // Set up event listeners
    mcpClient.on('connected', () => {
      logger.info('✅ MCP client connected successfully');
    });
    
    mcpClient.on('disconnected', (error) => {
      if (error) {
        logger.error('❌ MCP client disconnected with error:', error.message);
      } else {
        logger.info('MCP client disconnected');
      }
    });
    
    mcpClient.on('error', (error) => {
      logger.error('MCP client error:', error.message);
    });
    
    // Attempt to connect
    const isConnected = await mcpClient.connect();
    
    if (isConnected) {
      logger.info('MCP client initialized and connected');
      return mcpClient;
    } else {
      logger.warn('MCP client initialized but connection failed - running in fallback mode');
      return mcpClient;
    }
    
  } catch (error) {
    logger.error('Failed to initialize MCP client:', error);
    logger.warn('Application will run with limited functionality (no AI features)');
    return null;
  }
}

// Health check for MCP server
async function checkMCPHealth() {
  try {
    const { getMCPClient } = require('../services/mcp-client');
    const mcpClient = getMCPClient();
    
    const health = await mcpClient.healthCheck();
    return health;
    
  } catch (error) {
    logger.error('MCP health check failed:', error);
    return { status: 'unhealthy', error: error.message };
  }
}

// Graceful shutdown
async function shutdownMCP() {
  try {
    const { getMCPClient } = require('../services/mcp-client');
    const mcpClient = getMCPClient();
    
    await mcpClient.disconnect();
    logger.info('MCP client shutdown completed');
    
  } catch (error) {
    logger.error('Error during MCP shutdown:', error);
  }
}

module.exports = {
  MCP_CONFIG,
  initializeMCPClient,
  checkMCPHealth,
  shutdownMCP
};