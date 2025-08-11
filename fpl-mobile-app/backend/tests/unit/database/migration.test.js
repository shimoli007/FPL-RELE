const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// Test database configuration
const TEST_DB_CONFIG = {
  host: process.env.TEST_DB_HOST || 'localhost',
  port: process.env.TEST_DB_PORT || 5432,
  database: process.env.TEST_DB_NAME || 'fpl_test',
  user: process.env.TEST_DB_USER || 'test_user',
  password: process.env.TEST_DB_PASSWORD || 'test_password',
};

describe('Database Migration Tests', () => {
  let pool;
  let client;

  beforeAll(async () => {
    pool = new Pool(TEST_DB_CONFIG);
    client = await pool.connect();
  });

  afterAll(async () => {
    if (client) {
      client.release();
    }
    if (pool) {
      await pool.end();
    }
  });

  beforeEach(async () => {
    // Clean up database before each test
    await cleanDatabase();
  });

  const cleanDatabase = async () => {
    // Drop all tables in reverse dependency order
    const dropQueries = [
      'DROP TABLE IF EXISTS achievements CASCADE',
      'DROP TABLE IF EXISTS notifications CASCADE',
      'DROP TABLE IF EXISTS promotion_history CASCADE', 
      'DROP TABLE IF EXISTS memberships CASCADE',
      'DROP TABLE IF EXISTS divisions CASCADE',
      'DROP TABLE IF EXISTS seasons CASCADE',
      'DROP TABLE IF EXISTS league_systems CASCADE',
      'DROP TABLE IF EXISTS users CASCADE',
      'DROP TYPE IF EXISTS league_status CASCADE',
      'DROP TYPE IF EXISTS season_status CASCADE',
      'DROP TYPE IF EXISTS notification_type CASCADE',
      'DROP TYPE IF EXISTS achievement_type CASCADE',
      'DROP EXTENSION IF EXISTS "uuid-ossp" CASCADE',
    ];

    for (const query of dropQueries) {
      try {
        await client.query(query);
      } catch (error) {
        // Ignore errors for non-existent objects
        if (!error.message.includes('does not exist')) {
          console.warn(`Warning during cleanup: ${error.message}`);
        }
      }
    }
  };

  const runMigration = async (migrationNumber) => {
    const migrationPath = path.join(
      __dirname,
      '../../../src/database/migrations',
      `${migrationNumber.toString().padStart(3, '0')}_*.sql`
    );
    
    const migrationFiles = fs.readdirSync(path.dirname(migrationPath))
      .filter(file => file.startsWith(migrationNumber.toString().padStart(3, '0')))
      .sort();

    if (migrationFiles.length === 0) {
      throw new Error(`Migration ${migrationNumber} not found`);
    }

    const migrationFile = migrationFiles[0];
    const fullPath = path.join(path.dirname(migrationPath), migrationFile);
    const migrationSQL = fs.readFileSync(fullPath, 'utf8');
    
    await client.query(migrationSQL);
    return migrationFile;
  };

  const runMigrations = async (upTo = null) => {
    const migrationsDir = path.join(__dirname, '../../../src/database/migrations');
    const migrationFiles = fs.readdirSync(migrationsDir)
      .filter(file => file.endsWith('.sql'))
      .sort();

    const targetFiles = upTo 
      ? migrationFiles.filter(file => parseInt(file.substring(0, 3)) <= upTo)
      : migrationFiles;

    for (const file of targetFiles) {
      const migrationSQL = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await client.query(migrationSQL);
    }

    return targetFiles;
  };

  describe('Migration 001: Create Users', () => {
    it('should create users table with correct structure', async () => {
      await runMigration(1);

      // Check if users table exists with correct columns
      const result = await client.query(`
        SELECT column_name, data_type, is_nullable, column_default
        FROM information_schema.columns
        WHERE table_name = 'users'
        ORDER BY ordinal_position
      `);

      const columns = result.rows;
      expect(columns.length).toBeGreaterThan(0);

      // Verify essential columns exist
      const columnNames = columns.map(col => col.column_name);
      expect(columnNames).toContain('id');
      expect(columnNames).toContain('email');
      expect(columnNames).toContain('username');
      expect(columnNames).toContain('password_hash');
      expect(columnNames).toContain('fpl_team_id');
      expect(columnNames).toContain('created_at');
      expect(columnNames).toContain('updated_at');

      // Check data types
      const emailCol = columns.find(col => col.column_name === 'email');
      expect(emailCol.data_type).toBe('character varying');
      expect(emailCol.is_nullable).toBe('NO');

      const idCol = columns.find(col => col.column_name === 'id');
      expect(idCol.data_type).toBe('uuid');
      expect(idCol.column_default).toContain('uuid_generate_v4()');
    });

    it('should create required indexes', async () => {
      await runMigration(1);

      const indexQuery = `
        SELECT indexname, indexdef
        FROM pg_indexes
        WHERE tablename = 'users'
      `;
      
      const result = await client.query(indexQuery);
      const indexes = result.rows.map(row => row.indexname);

      expect(indexes).toContain('idx_users_email');
      expect(indexes).toContain('idx_users_username');
      expect(indexes).toContain('idx_users_fpl_team_id');
      expect(indexes).toContain('idx_users_created_at');
      expect(indexes).toContain('idx_users_active');
    });

    it('should create unique constraints', async () => {
      await runMigration(1);

      // Test unique constraint on email
      await client.query(`
        INSERT INTO users (email, username, password_hash) 
        VALUES ('test@example.com', 'testuser1', 'hash1')
      `);

      await expect(
        client.query(`
          INSERT INTO users (email, username, password_hash) 
          VALUES ('test@example.com', 'testuser2', 'hash2')
        `)
      ).rejects.toThrow();

      // Test unique constraint on username
      await expect(
        client.query(`
          INSERT INTO users (email, username, password_hash) 
          VALUES ('test2@example.com', 'testuser1', 'hash3')
        `)
      ).rejects.toThrow();
    });

    it('should create updated_at trigger', async () => {
      await runMigration(1);

      // Insert a user
      const insertResult = await client.query(`
        INSERT INTO users (email, username, password_hash) 
        VALUES ('trigger@example.com', 'triggeruser', 'hash1')
        RETURNING id, created_at, updated_at
      `);

      const userId = insertResult.rows[0].id;
      const originalUpdatedAt = insertResult.rows[0].updated_at;

      // Wait a moment to ensure timestamp difference
      await new Promise(resolve => setTimeout(resolve, 10));

      // Update the user
      await client.query(`
        UPDATE users SET first_name = 'Updated' WHERE id = $1
      `, [userId]);

      // Check that updated_at changed
      const selectResult = await client.query(`
        SELECT updated_at FROM users WHERE id = $1
      `, [userId]);

      const newUpdatedAt = selectResult.rows[0].updated_at;
      expect(new Date(newUpdatedAt)).toBeInstanceOf(Date);
      expect(new Date(newUpdatedAt).getTime()).toBeGreaterThan(new Date(originalUpdatedAt).getTime());
    });
  });

  describe('Migration 002: Create League Systems', () => {
    beforeEach(async () => {
      // Run users migration first as it's a dependency
      await runMigration(1);
    });

    it('should create league_systems table with correct structure', async () => {
      await runMigration(2);

      const result = await client.query(`
        SELECT column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_name = 'league_systems'
        ORDER BY ordinal_position
      `);

      const columnNames = result.rows.map(col => col.column_name);
      expect(columnNames).toContain('id');
      expect(columnNames).toContain('name');
      expect(columnNames).toContain('owner_id');
      expect(columnNames).toContain('max_participants');
      expect(columnNames).toContain('divisions_count');
      expect(columnNames).toContain('status');
    });

    it('should create custom enum types', async () => {
      await runMigration(2);

      // Check if enum types exist
      const enumQuery = `
        SELECT typname 
        FROM pg_type 
        WHERE typtype = 'e' AND typname IN ('league_status', 'season_status')
      `;
      
      const result = await client.query(enumQuery);
      const enumTypes = result.rows.map(row => row.typname);
      
      expect(enumTypes).toContain('league_status');
      expect(enumTypes).toContain('season_status');
    });

    it('should enforce foreign key constraints', async () => {
      await runMigration(2);

      // Insert a test user first
      const userResult = await client.query(`
        INSERT INTO users (email, username, password_hash) 
        VALUES ('owner@example.com', 'owner', 'hash')
        RETURNING id
      `);
      const userId = userResult.rows[0].id;

      // Should succeed with valid user_id
      await client.query(`
        INSERT INTO league_systems (name, owner_id) 
        VALUES ('Test League', $1)
      `, [userId]);

      // Should fail with invalid user_id
      await expect(
        client.query(`
          INSERT INTO league_systems (name, owner_id) 
          VALUES ('Test League 2', 'invalid-uuid')
        `)
      ).rejects.toThrow();
    });

    it('should create seasons table with proper constraints', async () => {
      await runMigration(2);

      // Insert test data
      const userResult = await client.query(`
        INSERT INTO users (email, username, password_hash) 
        VALUES ('season@example.com', 'seasonuser', 'hash')
        RETURNING id
      `);
      const userId = userResult.rows[0].id;

      const leagueResult = await client.query(`
        INSERT INTO league_systems (name, owner_id) 
        VALUES ('Season Test League', $1)
        RETURNING id
      `, [userId]);
      const leagueId = leagueResult.rows[0].id;

      // Should succeed with valid data
      await client.query(`
        INSERT INTO seasons (league_system_id, season_number, name, start_date, end_date, is_current) 
        VALUES ($1, 1, 'Season 1', '2024-08-01', '2025-05-01', true)
      `, [leagueId]);

      // Should enforce unique constraint on (league_system_id, season_number)
      await expect(
        client.query(`
          INSERT INTO seasons (league_system_id, season_number, name, start_date, end_date) 
          VALUES ($1, 1, 'Duplicate Season', '2024-08-01', '2025-05-01')
        `, [leagueId])
      ).rejects.toThrow();

      // Should enforce unique constraint on current season
      await expect(
        client.query(`
          INSERT INTO seasons (league_system_id, season_number, name, start_date, end_date, is_current) 
          VALUES ($1, 2, 'Season 2', '2025-08-01', '2026-05-01', true)
        `, [leagueId])
      ).rejects.toThrow();
    });
  });

  describe('Migration Rollback', () => {
    it('should handle missing dependencies gracefully', async () => {
      // Try to run migration 2 without migration 1
      await expect(runMigration(2)).rejects.toThrow();
    });

    it('should allow clean recreation after cleanup', async () => {
      // Run migrations
      await runMigrations(2);
      
      // Clean database
      await cleanDatabase();
      
      // Should be able to run migrations again
      await expect(runMigrations(2)).resolves.not.toThrow();
    });
  });

  describe('Migration Performance', () => {
    it('should complete migration 001 within reasonable time', async () => {
      const start = Date.now();
      await runMigration(1);
      const duration = Date.now() - start;
      
      expect(duration).toBeLessThan(5000); // Should complete within 5 seconds
    });

    it('should handle large data volumes', async () => {
      await runMigration(1);
      
      // Insert test data to verify performance with volume
      const batchSize = 100;
      const promises = [];
      
      for (let i = 0; i < batchSize; i++) {
        promises.push(
          client.query(`
            INSERT INTO users (email, username, password_hash) 
            VALUES ($1, $2, 'test_hash')
          `, [`test${i}@example.com`, `testuser${i}`])
        );
      }
      
      const start = Date.now();
      await Promise.all(promises);
      const duration = Date.now() - start;
      
      expect(duration).toBeLessThan(10000); // Should insert 100 users within 10 seconds
      
      // Verify all records were inserted
      const countResult = await client.query('SELECT COUNT(*) FROM users');
      expect(parseInt(countResult.rows[0].count)).toBe(batchSize);
    });
  });

  describe('Data Integrity', () => {
    beforeEach(async () => {
      await runMigrations();
    });

    it('should maintain referential integrity on cascade delete', async () => {
      // Create test user
      const userResult = await client.query(`
        INSERT INTO users (email, username, password_hash) 
        VALUES ('cascade@example.com', 'cascadeuser', 'hash')
        RETURNING id
      `);
      const userId = userResult.rows[0].id;

      // Create league system
      const leagueResult = await client.query(`
        INSERT INTO league_systems (name, owner_id) 
        VALUES ('Cascade Test League', $1)
        RETURNING id
      `, [userId]);
      const leagueId = leagueResult.rows[0].id;

      // Create season
      await client.query(`
        INSERT INTO seasons (league_system_id, season_number, name, start_date, end_date) 
        VALUES ($1, 1, 'Test Season', '2024-08-01', '2025-05-01')
      `, [leagueId]);

      // Verify data exists
      let seasonCount = await client.query('SELECT COUNT(*) FROM seasons WHERE league_system_id = $1', [leagueId]);
      expect(parseInt(seasonCount.rows[0].count)).toBe(1);

      // Delete user (should cascade)
      await client.query('DELETE FROM users WHERE id = $1', [userId]);

      // Verify cascaded deletion
      const leagueCount = await client.query('SELECT COUNT(*) FROM league_systems WHERE id = $1', [leagueId]);
      expect(parseInt(leagueCount.rows[0].count)).toBe(0);

      seasonCount = await client.query('SELECT COUNT(*) FROM seasons WHERE league_system_id = $1', [leagueId]);
      expect(parseInt(seasonCount.rows[0].count)).toBe(0);
    });

    it('should validate enum constraints', async () => {
      const userResult = await client.query(`
        INSERT INTO users (email, username, password_hash) 
        VALUES ('enum@example.com', 'enumuser', 'hash')
        RETURNING id
      `);
      const userId = userResult.rows[0].id;

      // Should accept valid enum values
      await client.query(`
        INSERT INTO league_systems (name, owner_id, status) 
        VALUES ('Valid Status League', $1, 'active')
      `, [userId]);

      // Should reject invalid enum values
      await expect(
        client.query(`
          INSERT INTO league_systems (name, owner_id, status) 
          VALUES ('Invalid Status League', $1, 'invalid_status')
        `, [userId])
      ).rejects.toThrow();
    });
  });
});