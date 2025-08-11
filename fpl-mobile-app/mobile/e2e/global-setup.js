const detox = require('detox');

module.exports = async function globalSetup() {
  console.log('Setting up E2E test environment...');
  
  // Initialize Detox
  await detox.init();
  
  // Additional global setup
  console.log('E2E test environment ready');
};