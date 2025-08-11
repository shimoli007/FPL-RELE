// Performance test setup
require('dotenv').config({ path: '.env.test' });

// Performance test configuration
process.env.NODE_ENV = 'test';
process.env.PERFORMANCE_TEST = 'true';

// Extended timeouts for performance tests
jest.setTimeout(60000);

// Mock high-resolution time
global.performance = {
  now: jest.fn(() => Date.now()),
  mark: jest.fn(),
  measure: jest.fn(),
};

// Performance measurement utilities
global.performanceUtils = {
  measureTime: async (fn, name = 'operation') => {
    const start = Date.now();
    const result = await fn();
    const end = Date.now();
    const duration = end - start;
    
    console.log(`Performance: ${name} took ${duration}ms`);
    return { result, duration };
  },
  
  measureMemory: () => {
    if (process.memoryUsage) {
      const usage = process.memoryUsage();
      return {
        rss: usage.rss / 1024 / 1024, // MB
        heapUsed: usage.heapUsed / 1024 / 1024, // MB
        heapTotal: usage.heapTotal / 1024 / 1024, // MB
      };
    }
    return null;
  },
  
  expectPerformance: (duration, maxMs, operation = 'Operation') => {
    expect(duration).toBeLessThan(maxMs);
    console.log(`✓ ${operation} completed in ${duration}ms (limit: ${maxMs}ms)`);
  },
  
  expectMemoryUsage: (memoryMB, maxMB, operation = 'Operation') => {
    expect(memoryMB).toBeLessThan(maxMB);
    console.log(`✓ ${operation} used ${memoryMB}MB memory (limit: ${maxMB}MB)`);
  },
};

// WebSocket performance testing utilities
global.wsPerformanceUtils = {
  createTestWebSocket: (url = 'ws://localhost:3001/ws') => {
    const WebSocket = require('ws');
    return new WebSocket(url);
  },
  
  measureConnectionTime: async (url) => {
    const start = Date.now();
    return new Promise((resolve, reject) => {
      const ws = global.wsPerformanceUtils.createTestWebSocket(url);
      
      ws.on('open', () => {
        const duration = Date.now() - start;
        ws.close();
        resolve(duration);
      });
      
      ws.on('error', (error) => {
        reject(error);
      });
      
      setTimeout(() => {
        ws.close();
        reject(new Error('Connection timeout'));
      }, 10000);
    });
  },
  
  measureMessageLatency: async (ws, message) => {
    const start = Date.now();
    return new Promise((resolve, reject) => {
      ws.once('message', () => {
        const latency = Date.now() - start;
        resolve(latency);
      });
      
      ws.send(JSON.stringify({ ...message, timestamp: start }));
      
      setTimeout(() => {
        reject(new Error('Message timeout'));
      }, 5000);
    });
  },
};

beforeEach(() => {
  // Clear performance marks
  if (global.performance.clearMarks) {
    global.performance.clearMarks();
  }
});

afterAll(() => {
  // Clean up performance test resources
});