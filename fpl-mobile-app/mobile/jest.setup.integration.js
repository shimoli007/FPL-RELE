// Integration test setup
require('dotenv').config({ path: '.env.test' });

// Mock console to reduce noise in tests
global.console = {
  ...console,
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

// Test database setup
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/fpl_test';
process.env.API_BASE_URL = 'http://localhost:5000/api';
process.env.WS_URL = 'ws://localhost:3001/ws';

// Set test timeouts
jest.setTimeout(30000);

// Global test utilities
global.testUtils = {
  delay: (ms) => new Promise(resolve => setTimeout(resolve, ms)),
  
  createTestUser: () => ({
    id: 1,
    username: 'testuser',
    email: 'test@example.com',
    fplTeamId: 123456,
  }),
  
  createTestPlayer: () => ({
    id: 1,
    webName: 'TestPlayer',
    fullName: 'Test Player',
    position: 'MID',
    price: 10.0,
    points: 50,
    form: 5.0,
    selectedBy: 25.5,
  }),
  
  createTestFixture: () => ({
    id: 1,
    gameweek: 1,
    teamHome: 1,
    teamAway: 2,
    kickoffTime: new Date().toISOString(),
    difficulty: 3,
  }),
};

// Database cleanup before each test
beforeEach(() => {
  // This would clean test database tables
  // Implementation depends on your database setup
});

afterAll(() => {
  // Clean up any persistent connections
});