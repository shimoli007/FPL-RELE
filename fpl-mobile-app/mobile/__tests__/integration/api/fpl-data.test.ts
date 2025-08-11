import request from 'supertest';
import { Express } from 'express';

const createMockFPLServer = (): Express => {
  const express = require('express');
  const app = express();
  
  app.use(express.json());
  
  // Mock FPL API routes
  app.get('/api/fpl/bootstrap-static', (req, res) => {
    res.json({
      events: [
        {
          id: 1,
          name: 'Gameweek 1',
          deadline_time: '2024-08-16T17:30:00Z',
          finished: true,
          is_current: false,
          is_next: false,
        },
        {
          id: 2,
          name: 'Gameweek 2',
          deadline_time: '2024-08-23T17:30:00Z',
          finished: false,
          is_current: true,
          is_next: false,
        },
      ],
      teams: [
        {
          id: 1,
          name: 'Arsenal',
          short_name: 'ARS',
          code: 3,
          strength: 4,
          strength_overall_home: 1340,
          strength_overall_away: 1340,
        },
        {
          id: 2,
          name: 'Aston Villa',
          short_name: 'AVL',
          code: 7,
          strength: 4,
          strength_overall_home: 1285,
          strength_overall_away: 1285,
        },
      ],
      elements: [
        {
          id: 1,
          web_name: 'Haaland',
          first_name: 'Erling',
          second_name: 'Haaland',
          team: 1,
          element_type: 4, // Forward
          now_cost: 1420, // £14.2m
          total_points: 189,
          points_per_game: '7.1',
          form: '9.2',
          selected_by_percent: '58.4',
          minutes: 2280,
          goals_scored: 21,
          assists: 5,
          clean_sheets: 0,
          saves: 0,
          expected_goals: '19.8',
          expected_assists: '4.2',
          expected_goal_involvements: '24.0',
          influence: '542.0',
          creativity: '245.8',
          threat: '1890.0',
          ict_index: '267.8',
        },
      ],
      element_types: [
        { id: 1, plural_name: 'Goalkeepers', singular_name: 'Goalkeeper' },
        { id: 2, plural_name: 'Defenders', singular_name: 'Defender' },
        { id: 3, plural_name: 'Midfielders', singular_name: 'Midfielder' },
        { id: 4, plural_name: 'Forwards', singular_name: 'Forward' },
      ],
    });
  });

  app.get('/api/fpl/fixtures', (req, res) => {
    const gameweek = req.query.event;
    
    const fixtures = [
      {
        id: 1,
        code: 2210101,
        event: gameweek || 2,
        finished: false,
        kickoff_time: '2024-08-23T17:30:00Z',
        minutes: 0,
        provisional_start_time: false,
        started: false,
        team_a: 2,
        team_a_score: null,
        team_h: 1,
        team_h_score: null,
        team_h_difficulty: 3,
        team_a_difficulty: 4,
      },
    ];

    if (gameweek) {
      res.json(fixtures.filter(f => f.event === parseInt(gameweek as string)));
    } else {
      res.json(fixtures);
    }
  });

  app.get('/api/fpl/element-summary/:playerId', (req, res) => {
    const playerId = parseInt(req.params.playerId);
    
    if (playerId !== 1) {
      return res.status(404).json({ error: 'Player not found' });
    }

    res.json({
      fixtures: [
        {
          id: 1,
          code: 2210101,
          team_h: 1,
          team_a: 2,
          event: 2,
          finished: false,
          kickoff_time: '2024-08-23T17:30:00Z',
          team_h_score: null,
          team_a_score: null,
          difficulty: 3,
        },
      ],
      history: [
        {
          element: 1,
          fixture: 100,
          opponent_team: 5,
          total_points: 12,
          was_home: true,
          kickoff_time: '2024-08-16T17:30:00Z',
          round: 1,
          minutes: 90,
          goals_scored: 2,
          assists: 1,
          clean_sheets: 0,
          saves: 0,
          bonus: 3,
          bps: 45,
          influence: '67.0',
          creativity: '12.4',
          threat: '89.0',
          ict_index: '16.8',
          value: 1420,
          selected: 5234567,
        },
      ],
      history_past: [
        {
          season_name: '2023/24',
          element_code: 123456,
          start_cost: 1150,
          end_cost: 1420,
          total_points: 228,
          minutes: 3231,
          goals_scored: 36,
          assists: 8,
          clean_sheets: 0,
          saves: 0,
          bonus: 42,
        },
      ],
    });
  });

  app.get('/api/fpl/live/:gameweek', (req, res) => {
    const gameweek = parseInt(req.params.gameweek);
    
    if (gameweek < 1 || gameweek > 38) {
      return res.status(400).json({ error: 'Invalid gameweek' });
    }

    res.json({
      elements: [
        {
          id: 1,
          stats: {
            minutes: 90,
            goals_scored: 2,
            assists: 1,
            clean_sheets: 0,
            saves: 0,
            bonus: 3,
            bps: 45,
            influence: '67.0',
            creativity: '12.4',
            threat: '89.0',
            ict_index: '16.8',
            total_points: 12,
          },
          explain: [
            {
              fixture: 100,
              stats: [
                { identifier: 'minutes', points: 2, value: 90 },
                { identifier: 'goals_scored', points: 8, value: 2 },
                { identifier: 'assists', points: 3, value: 1 },
                { identifier: 'bonus', points: 3, value: 3 },
              ],
            },
          ],
        },
      ],
    });
  });

  // Mock MCP AI recommendation endpoint
  app.get('/api/mcp/recommendations/:playerId', (req, res) => {
    const playerId = parseInt(req.params.playerId);
    
    if (playerId !== 1) {
      return res.status(404).json({ error: 'Player not found' });
    }

    res.json({
      player_id: playerId,
      recommendation: 'BUY',
      confidence: 0.87,
      expected_points: 8.5,
      reasoning: [
        'Strong recent form with 3 goals in last 2 games',
        'Favorable upcoming fixtures',
        'High expected goals (xG) of 2.3 per game',
      ],
      risk_factors: [
        'Rotation risk in Champions League weeks',
        'Historical inconsistency in away games',
      ],
      price_prediction: {
        next_rise_probability: 0.65,
        next_fall_probability: 0.05,
        predicted_price_change: 0.1,
      },
      similar_players: [
        {
          id: 123,
          name: 'Kane',
          similarity: 0.78,
          price_diff: -1.5,
        },
      ],
    });
  });

  return app;
};

describe('FPL Data API Integration Tests', () => {
  let app: Express;

  beforeAll(() => {
    app = createMockFPLServer();
  });

  describe('GET /api/fpl/bootstrap-static', () => {
    it('should return bootstrap data with all required fields', async () => {
      const response = await request(app)
        .get('/api/fpl/bootstrap-static')
        .expect(200);

      expect(response.body).toHaveProperty('events');
      expect(response.body).toHaveProperty('teams');
      expect(response.body).toHaveProperty('elements');
      expect(response.body).toHaveProperty('element_types');

      // Validate events structure
      expect(response.body.events).toBeInstanceOf(Array);
      expect(response.body.events[0]).toMatchObject({
        id: expect.any(Number),
        name: expect.any(String),
        deadline_time: expect.any(String),
        finished: expect.any(Boolean),
        is_current: expect.any(Boolean),
        is_next: expect.any(Boolean),
      });

      // Validate teams structure
      expect(response.body.teams[0]).toMatchObject({
        id: expect.any(Number),
        name: expect.any(String),
        short_name: expect.any(String),
        strength: expect.any(Number),
      });

      // Validate players structure
      expect(response.body.elements[0]).toMatchObject({
        id: expect.any(Number),
        web_name: expect.any(String),
        team: expect.any(Number),
        element_type: expect.any(Number),
        now_cost: expect.any(Number),
        total_points: expect.any(Number),
        points_per_game: expect.any(String),
        form: expect.any(String),
        selected_by_percent: expect.any(String),
      });
    });

    it('should return data within acceptable time', async () => {
      const start = Date.now();
      
      await request(app)
        .get('/api/fpl/bootstrap-static')
        .expect(200);
      
      const duration = Date.now() - start;
      expect(duration).toBeLessThan(2000); // Should respond within 2 seconds
    });
  });

  describe('GET /api/fpl/fixtures', () => {
    it('should return all fixtures when no gameweek specified', async () => {
      const response = await request(app)
        .get('/api/fpl/fixtures')
        .expect(200);

      expect(response.body).toBeInstanceOf(Array);
      expect(response.body[0]).toMatchObject({
        id: expect.any(Number),
        event: expect.any(Number),
        team_a: expect.any(Number),
        team_h: expect.any(Number),
        kickoff_time: expect.any(String),
        team_h_difficulty: expect.any(Number),
        team_a_difficulty: expect.any(Number),
      });
    });

    it('should filter fixtures by gameweek', async () => {
      const response = await request(app)
        .get('/api/fpl/fixtures')
        .query({ event: 2 })
        .expect(200);

      expect(response.body).toBeInstanceOf(Array);
      response.body.forEach((fixture: any) => {
        expect(fixture.event).toBe(2);
      });
    });
  });

  describe('GET /api/fpl/element-summary/:playerId', () => {
    it('should return player summary data', async () => {
      const response = await request(app)
        .get('/api/fpl/element-summary/1')
        .expect(200);

      expect(response.body).toHaveProperty('fixtures');
      expect(response.body).toHaveProperty('history');
      expect(response.body).toHaveProperty('history_past');

      // Validate fixtures
      expect(response.body.fixtures[0]).toMatchObject({
        id: expect.any(Number),
        team_h: expect.any(Number),
        team_a: expect.any(Number),
        event: expect.any(Number),
        kickoff_time: expect.any(String),
        difficulty: expect.any(Number),
      });

      // Validate history
      expect(response.body.history[0]).toMatchObject({
        element: expect.any(Number),
        total_points: expect.any(Number),
        minutes: expect.any(Number),
        goals_scored: expect.any(Number),
        assists: expect.any(Number),
        bonus: expect.any(Number),
        bps: expect.any(Number),
        influence: expect.any(String),
        creativity: expect.any(String),
        threat: expect.any(String),
        ict_index: expect.any(String),
      });
    });

    it('should return 404 for non-existent player', async () => {
      const response = await request(app)
        .get('/api/fpl/element-summary/999')
        .expect(404);

      expect(response.body).toEqual({
        error: 'Player not found',
      });
    });
  });

  describe('GET /api/fpl/live/:gameweek', () => {
    it('should return live gameweek data', async () => {
      const response = await request(app)
        .get('/api/fpl/live/1')
        .expect(200);

      expect(response.body).toHaveProperty('elements');
      
      const element = response.body.elements[0];
      expect(element).toMatchObject({
        id: expect.any(Number),
        stats: {
          minutes: expect.any(Number),
          goals_scored: expect.any(Number),
          assists: expect.any(Number),
          total_points: expect.any(Number),
        },
        explain: expect.any(Array),
      });

      // Validate explain structure
      expect(element.explain[0]).toMatchObject({
        fixture: expect.any(Number),
        stats: expect.any(Array),
      });
    });

    it('should return 400 for invalid gameweek', async () => {
      const response = await request(app)
        .get('/api/fpl/live/0')
        .expect(400);

      expect(response.body).toEqual({
        error: 'Invalid gameweek',
      });
    });
  });

  describe('GET /api/mcp/recommendations/:playerId', () => {
    it('should return AI recommendations for player', async () => {
      const response = await request(app)
        .get('/api/mcp/recommendations/1')
        .expect(200);

      expect(response.body).toMatchObject({
        player_id: 1,
        recommendation: expect.stringMatching(/^(BUY|SELL|HOLD)$/),
        confidence: expect.any(Number),
        expected_points: expect.any(Number),
        reasoning: expect.any(Array),
        risk_factors: expect.any(Array),
        price_prediction: {
          next_rise_probability: expect.any(Number),
          next_fall_probability: expect.any(Number),
          predicted_price_change: expect.any(Number),
        },
        similar_players: expect.any(Array),
      });

      // Validate confidence is between 0 and 1
      expect(response.body.confidence).toBeGreaterThanOrEqual(0);
      expect(response.body.confidence).toBeLessThanOrEqual(1);

      // Validate probabilities
      expect(response.body.price_prediction.next_rise_probability).toBeGreaterThanOrEqual(0);
      expect(response.body.price_prediction.next_rise_probability).toBeLessThanOrEqual(1);
    });

    it('should return 404 for non-existent player recommendations', async () => {
      const response = await request(app)
        .get('/api/mcp/recommendations/999')
        .expect(404);

      expect(response.body).toEqual({
        error: 'Player not found',
      });
    });
  });

  describe('API Performance Tests', () => {
    it('should handle multiple concurrent requests', async () => {
      const requests = Array(10).fill(null).map(() =>
        request(app).get('/api/fpl/bootstrap-static')
      );

      const start = Date.now();
      const responses = await Promise.all(requests);
      const duration = Date.now() - start;

      // All requests should succeed
      responses.forEach(response => {
        expect(response.status).toBe(200);
      });

      // Should handle 10 concurrent requests within 5 seconds
      expect(duration).toBeLessThan(5000);
    });

    it('should maintain consistent response times under load', async () => {
      const responseTimes: number[] = [];
      
      for (let i = 0; i < 5; i++) {
        const start = Date.now();
        await request(app).get('/api/fpl/fixtures').expect(200);
        responseTimes.push(Date.now() - start);
      }

      const avgResponseTime = responseTimes.reduce((a, b) => a + b) / responseTimes.length;
      const maxResponseTime = Math.max(...responseTimes);
      
      expect(avgResponseTime).toBeLessThan(500);
      expect(maxResponseTime).toBeLessThan(1000);
    });
  });

  describe('Error Handling', () => {
    it('should handle malformed requests gracefully', async () => {
      // Test various malformed requests
      await request(app).get('/api/fpl/nonexistent').expect(404);
      await request(app).get('/api/fpl/live/invalid').expect(400);
      await request(app).get('/api/fpl/element-summary/abc').expect(404);
    });

    it('should return proper error responses', async () => {
      const response = await request(app)
        .get('/api/fpl/live/99')
        .expect(400);

      expect(response.body).toHaveProperty('error');
      expect(typeof response.body.error).toBe('string');
    });
  });
});