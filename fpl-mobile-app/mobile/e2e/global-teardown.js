const detox = require('detox');

module.exports = async function globalTeardown() {
  console.log('Cleaning up E2E test environment...');
  
  // Cleanup Detox
  await detox.cleanup();
  
  console.log('E2E test environment cleaned up');
};