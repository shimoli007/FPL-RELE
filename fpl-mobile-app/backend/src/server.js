const http = require('http');
const { app, initializeWebSocket } = require('./app');
const logger = require('./utils/logger');

// Load environment variables
require('dotenv').config();

const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '0.0.0.0';

// Create HTTP server
const server = http.createServer(app);

// Initialize WebSocket server
initializeWebSocket(server);

// Start server
server.listen(PORT, HOST, () => {
  logger.info(`🚀 Server running on ${HOST}:${PORT}`);
  logger.info(`📊 Environment: ${process.env.NODE_ENV || 'development'}`);
  logger.info(`🗄️  Database: ${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432}`);
  logger.info(`🔌 WebSocket server initialized`);
  
  console.log(`
  ╭─────────────────────────────────────────────────────────╮
  │                                                         │
  │  🏆 FPL League Manager API Server                      │
  │                                                         │
  │  📍 Server: http://${HOST}:${PORT}                    │
  │  📊 Health: http://${HOST}:${PORT}/health             │
  │  📖 API Info: http://${HOST}:${PORT}/api              │
  │                                                         │
  ╰─────────────────────────────────────────────────────────╯
  `);
});

// Handle server errors
server.on('error', (error) => {
  if (error.syscall !== 'listen') {
    throw error;
  }

  const bind = typeof PORT === 'string' ? 'Pipe ' + PORT : 'Port ' + PORT;

  switch (error.code) {
    case 'EACCES':
      logger.error(`${bind} requires elevated privileges`);
      process.exit(1);
      break;
    case 'EADDRINUSE':
      logger.error(`${bind} is already in use`);
      process.exit(1);
      break;
    default:
      throw error;
  }
});

// Handle server listening
server.on('listening', () => {
  const addr = server.address();
  const bind = typeof addr === 'string' ? 'pipe ' + addr : 'port ' + addr.port;
  logger.info(`Server listening on ${bind}`);
});

module.exports = server;