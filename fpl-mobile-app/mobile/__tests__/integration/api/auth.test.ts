import request from 'supertest';
import { Express } from 'express';

// Mock API server setup - this would normally import your actual server
const createMockServer = (): Express => {
  const express = require('express');
  const app = express();
  
  app.use(express.json());
  
  // Mock auth routes
  app.post('/api/auth/register', (req, res) => {
    const { email, password, username } = req.body;
    
    if (!email || !password || !username) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    if (email === 'existing@test.com') {
      return res.status(409).json({ error: 'User already exists' });
    }
    
    res.status(201).json({
      user: {
        id: 1,
        email,
        username,
        created_at: new Date().toISOString(),
      },
      token: 'mock-jwt-token',
    });
  });
  
  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }
    
    if (email !== 'test@example.com' || password !== 'correct-password') {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    res.json({
      user: {
        id: 1,
        email: 'test@example.com',
        username: 'testuser',
        fpl_team_id: 123456,
      },
      token: 'mock-jwt-token',
    });
  });
  
  app.post('/api/auth/refresh', (req, res) => {
    const { refreshToken } = req.body;
    
    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token required' });
    }
    
    if (refreshToken !== 'valid-refresh-token') {
      return res.status(401).json({ error: 'Invalid refresh token' });
    }
    
    res.json({
      token: 'new-jwt-token',
      refreshToken: 'new-refresh-token',
    });
  });
  
  app.post('/api/auth/logout', (req, res) => {
    const authorization = req.headers.authorization;
    
    if (!authorization || !authorization.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    
    res.status(204).send();
  });
  
  app.get('/api/auth/profile', (req, res) => {
    const authorization = req.headers.authorization;
    
    if (!authorization || !authorization.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    
    const token = authorization.split(' ')[1];
    if (token !== 'valid-token') {
      return res.status(401).json({ error: 'Invalid token' });
    }
    
    res.json({
      id: 1,
      email: 'test@example.com',
      username: 'testuser',
      fpl_team_id: 123456,
      created_at: '2024-01-01T00:00:00.000Z',
      updated_at: '2024-01-01T00:00:00.000Z',
    });
  });
  
  return app;
};

describe('Auth API Integration Tests', () => {
  let app: Express;

  beforeAll(() => {
    app = createMockServer();
  });

  describe('POST /api/auth/register', () => {
    it('should register a new user successfully', async () => {
      const userData = {
        email: 'newuser@test.com',
        password: 'securePassword123',
        username: 'newuser',
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(userData)
        .expect(201);

      expect(response.body).toMatchObject({
        user: {
          id: expect.any(Number),
          email: userData.email,
          username: userData.username,
          created_at: expect.any(String),
        },
        token: expect.any(String),
      });
    });

    it('should return 400 for missing required fields', async () => {
      const incompleteData = {
        email: 'test@test.com',
        // missing password and username
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(incompleteData)
        .expect(400);

      expect(response.body).toEqual({
        error: 'Missing required fields',
      });
    });

    it('should return 409 for existing user', async () => {
      const existingUser = {
        email: 'existing@test.com',
        password: 'password123',
        username: 'existing',
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(existingUser)
        .expect(409);

      expect(response.body).toEqual({
        error: 'User already exists',
      });
    });
  });

  describe('POST /api/auth/login', () => {
    it('should login successfully with correct credentials', async () => {
      const credentials = {
        email: 'test@example.com',
        password: 'correct-password',
      };

      const response = await request(app)
        .post('/api/auth/login')
        .send(credentials)
        .expect(200);

      expect(response.body).toMatchObject({
        user: {
          id: expect.any(Number),
          email: credentials.email,
          username: expect.any(String),
          fpl_team_id: expect.any(Number),
        },
        token: expect.any(String),
      });
    });

    it('should return 400 for missing credentials', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: 'test@example.com' }) // missing password
        .expect(400);

      expect(response.body).toEqual({
        error: 'Email and password required',
      });
    });

    it('should return 401 for invalid credentials', async () => {
      const wrongCredentials = {
        email: 'wrong@example.com',
        password: 'wrong-password',
      };

      const response = await request(app)
        .post('/api/auth/login')
        .send(wrongCredentials)
        .expect(401);

      expect(response.body).toEqual({
        error: 'Invalid credentials',
      });
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('should refresh token successfully', async () => {
      const response = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'valid-refresh-token' })
        .expect(200);

      expect(response.body).toMatchObject({
        token: expect.any(String),
        refreshToken: expect.any(String),
      });
    });

    it('should return 400 for missing refresh token', async () => {
      const response = await request(app)
        .post('/api/auth/refresh')
        .send({})
        .expect(400);

      expect(response.body).toEqual({
        error: 'Refresh token required',
      });
    });

    it('should return 401 for invalid refresh token', async () => {
      const response = await request(app)
        .post('/api/auth/refresh')
        .send({ refreshToken: 'invalid-token' })
        .expect(401);

      expect(response.body).toEqual({
        error: 'Invalid refresh token',
      });
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should logout successfully with valid token', async () => {
      await request(app)
        .post('/api/auth/logout')
        .set('Authorization', 'Bearer valid-token')
        .expect(204);
    });

    it('should return 401 for missing authorization header', async () => {
      const response = await request(app)
        .post('/api/auth/logout')
        .expect(401);

      expect(response.body).toEqual({
        error: 'Authentication required',
      });
    });

    it('should return 401 for malformed authorization header', async () => {
      const response = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', 'Invalid-Format')
        .expect(401);

      expect(response.body).toEqual({
        error: 'Authentication required',
      });
    });
  });

  describe('GET /api/auth/profile', () => {
    it('should get user profile with valid token', async () => {
      const response = await request(app)
        .get('/api/auth/profile')
        .set('Authorization', 'Bearer valid-token')
        .expect(200);

      expect(response.body).toMatchObject({
        id: expect.any(Number),
        email: expect.any(String),
        username: expect.any(String),
        fpl_team_id: expect.any(Number),
        created_at: expect.any(String),
        updated_at: expect.any(String),
      });
    });

    it('should return 401 for missing token', async () => {
      const response = await request(app)
        .get('/api/auth/profile')
        .expect(401);

      expect(response.body).toEqual({
        error: 'Authentication required',
      });
    });

    it('should return 401 for invalid token', async () => {
      const response = await request(app)
        .get('/api/auth/profile')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body).toEqual({
        error: 'Invalid token',
      });
    });
  });

  describe('API Response Times', () => {
    it('should respond to login within acceptable time', async () => {
      const start = Date.now();
      
      await request(app)
        .post('/api/auth/login')
        .send({
          email: 'test@example.com',
          password: 'correct-password',
        })
        .expect(200);
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(500); // Should respond within 500ms
    });

    it('should respond to profile request within acceptable time', async () => {
      const start = Date.now();
      
      await request(app)
        .get('/api/auth/profile')
        .set('Authorization', 'Bearer valid-token')
        .expect(200);
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(200); // Should respond within 200ms
    });
  });
});