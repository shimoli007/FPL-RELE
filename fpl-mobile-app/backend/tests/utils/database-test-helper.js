const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

/**
 * Database test helper utilities for migration testing
 */
class DatabaseTestHelper {
  constructor(config = {}) {
    this.config = {
      host: process.env.TEST_DB_HOST || 'localhost',
      port: process.env.TEST_DB_PORT || 5432,
      database: process.env.TEST_DB_NAME || 'fpl_test',
      user: process.env.TEST_DB_USER || 'test_user',
      password: process.env.TEST_DB_PASSWORD || 'test_password',
      ...config
    };
    
    this.pool = null;
    this.client = null;
  }

  async connect() {
    this.pool = new Pool(this.config);
    this.client = await this.pool.connect();
    return this.client;
  }

  async disconnect() {
    if (this.client) {
      this.client.release();
      this.client = null;
    }
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }

  async query(sql, params = []) {
    if (!this.client) {
      throw new Error('Database not connected. Call connect() first.');
    }
    return await this.client.query(sql, params);
  }

  /**
   * Clean the entire test database
   */
  async cleanDatabase() {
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
      'DROP TYPE IF EXISTS achievement_type CASCADE',
      'DROP TYPE IF EXISTS notification_type CASCADE',
      'DROP TYPE IF EXISTS season_status CASCADE',
      'DROP TYPE IF EXISTS league_status CASCADE',
      'DROP FUNCTION IF EXISTS update_updated_at_column() CASCADE',
      'DROP EXTENSION IF EXISTS "uuid-ossp" CASCADE',
    ];

    for (const query of dropQueries) {
      try {
        await this.query(query);
      } catch (error) {
        // Ignore errors for non-existent objects
        if (!error.message.includes('does not exist')) {
          console.warn(`Warning during cleanup: ${error.message}`);
        }
      }
    }
  }

  /**
   * Get the migrations directory path
   */
  getMigrationsPath() {
    return path.join(__dirname, '../../src/database/migrations');
  }

  /**
   * Get all migration files sorted by number
   */
  getMigrationFiles() {
    const migrationsDir = this.getMigrationsPath();
    return fs.readdirSync(migrationsDir)
      .filter(file => file.endsWith('.sql'))
      .sort();
  }

  /**
   * Run a specific migration by number
   */
  async runMigration(migrationNumber) {
    const migrationFiles = this.getMigrationFiles()
      .filter(file => file.startsWith(migrationNumber.toString().padStart(3, '0')));

    if (migrationFiles.length === 0) {
      throw new Error(`Migration ${migrationNumber} not found`);
    }

    const migrationFile = migrationFiles[0];
    const migrationPath = path.join(this.getMigrationsPath(), migrationFile);
    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
    
    await this.query(migrationSQL);
    return migrationFile;
  }

  /**
   * Run migrations up to a specific number
   */
  async runMigrations(upTo = null) {
    const migrationFiles = this.getMigrationFiles();
    
    const targetFiles = upTo 
      ? migrationFiles.filter(file => parseInt(file.substring(0, 3)) <= upTo)
      : migrationFiles;

    const results = [];
    for (const file of targetFiles) {
      const migrationPath = path.join(this.getMigrationsPath(), file);
      const migrationSQL = fs.readFileSync(migrationPath, 'utf8');
      await this.query(migrationSQL);
      results.push(file);
    }

    return results;
  }

  /**
   * Check if a table exists
   */
  async tableExists(tableName) {
    const result = await this.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = $1
      )
    `, [tableName]);
    
    return result.rows[0].exists;
  }

  /**
   * Get table schema information
   */
  async getTableSchema(tableName) {
    const result = await this.query(`
      SELECT 
        column_name, 
        data_type, 
        is_nullable, 
        column_default,
        character_maximum_length
      FROM information_schema.columns
      WHERE table_name = $1
      ORDER BY ordinal_position
    `, [tableName]);
    
    return result.rows;
  }

  /**
   * Get indexes for a table
   */
  async getTableIndexes(tableName) {
    const result = await this.query(`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename = $1
    `, [tableName]);
    
    return result.rows;
  }

  /**
   * Get foreign key constraints for a table
   */
  async getForeignKeys(tableName) {
    const result = await this.query(`
      SELECT
        tc.table_name, 
        kcu.column_name, 
        ccu.table_name AS foreign_table_name,
        ccu.column_name AS foreign_column_name,
        rc.delete_rule,
        rc.update_rule
      FROM information_schema.table_constraints AS tc 
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
        AND ccu.table_schema = tc.table_schema
      JOIN information_schema.referential_constraints AS rc
        ON tc.constraint_name = rc.constraint_name
      WHERE tc.constraint_type = 'FOREIGN KEY' 
        AND tc.table_name = $1
    `, [tableName]);
    
    return result.rows;
  }

  /**
   * Check if an enum type exists
   */
  async enumExists(enumName) {
    const result = await this.query(`
      SELECT EXISTS (
        SELECT FROM pg_type 
        WHERE typname = $1 AND typtype = 'e'
      )
    `, [enumName]);
    
    return result.rows[0].exists;
  }

  /**
   * Get enum values
   */
  async getEnumValues(enumName) {
    const result = await this.query(`
      SELECT enumlabel
      FROM pg_enum
      JOIN pg_type ON pg_enum.enumtypid = pg_type.oid
      WHERE pg_type.typname = $1
      ORDER BY enumsortorder
    `, [enumName]);
    
    return result.rows.map(row => row.enumlabel);
  }

  /**
   * Insert test data for testing
   */
  async insertTestUser(overrides = {}) {
    const userData = {
      email: 'test@example.com',
      username: 'testuser',
      password_hash: 'test_hash',
      first_name: 'Test',
      last_name: 'User',
      is_active: true,
      ...overrides
    };

    const columns = Object.keys(userData).join(', ');
    const placeholders = Object.keys(userData).map((_, i) => `$${i + 1}`).join(', ');
    const values = Object.values(userData);

    const result = await this.query(`
      INSERT INTO users (${columns})
      VALUES (${placeholders})
      RETURNING *
    `, values);

    return result.rows[0];
  }

  /**
   * Insert test league system
   */
  async insertTestLeagueSystem(ownerId, overrides = {}) {
    const leagueData = {
      name: 'Test League',
      owner_id: ownerId,
      max_participants: 100,
      divisions_count: 5,
      status: 'active',
      is_public: true,
      ...overrides
    };

    const columns = Object.keys(leagueData).join(', ');
    const placeholders = Object.keys(leagueData).map((_, i) => `$${i + 1}`).join(', ');
    const values = Object.values(leagueData);

    const result = await this.query(`
      INSERT INTO league_systems (${columns})
      VALUES (${placeholders})
      RETURNING *
    `, values);

    return result.rows[0];
  }

  /**
   * Count records in a table
   */
  async countRecords(tableName, whereClause = '', params = []) {
    const query = `SELECT COUNT(*) FROM ${tableName}${whereClause ? ` WHERE ${whereClause}` : ''}`;
    const result = await this.query(query, params);
    return parseInt(result.rows[0].count);
  }

  /**
   * Measure query performance
   */
  async measureQueryTime(queryFn) {
    const start = process.hrtime.bigint();
    const result = await queryFn();
    const end = process.hrtime.bigint();
    const duration = Number(end - start) / 1000000; // Convert to milliseconds
    
    return { result, duration };
  }

  /**
   * Create test database if it doesn't exist
   */
  static async createTestDatabase(config = {}) {
    const adminConfig = {
      host: config.host || 'localhost',
      port: config.port || 5432,
      database: 'postgres', // Connect to default database
      user: config.user || 'postgres',
      password: config.password || 'postgres',
    };

    const testDbName = config.database || 'fpl_test';
    const adminPool = new Pool(adminConfig);
    
    try {
      // Check if test database exists
      const checkResult = await adminPool.query(
        'SELECT 1 FROM pg_database WHERE datname = $1',
        [testDbName]
      );

      if (checkResult.rows.length === 0) {
        // Create test database
        await adminPool.query(`CREATE DATABASE ${testDbName}`);
        console.log(`Created test database: ${testDbName}`);
      }
    } catch (error) {
      console.error('Error creating test database:', error);
      throw error;
    } finally {
      await adminPool.end();
    }
  }

  /**
   * Drop test database
   */
  static async dropTestDatabase(config = {}) {
    const adminConfig = {
      host: config.host || 'localhost',
      port: config.port || 5432,
      database: 'postgres',
      user: config.user || 'postgres', 
      password: config.password || 'postgres',
    };

    const testDbName = config.database || 'fpl_test';
    const adminPool = new Pool(adminConfig);
    
    try {
      // Terminate all connections to the test database
      await adminPool.query(`
        SELECT pg_terminate_backend(pg_stat_activity.pid)
        FROM pg_stat_activity
        WHERE pg_stat_activity.datname = $1
          AND pid <> pg_backend_pid()
      `, [testDbName]);

      // Drop test database
      await adminPool.query(`DROP DATABASE IF EXISTS ${testDbName}`);
      console.log(`Dropped test database: ${testDbName}`);
    } catch (error) {
      console.error('Error dropping test database:', error);
      throw error;
    } finally {
      await adminPool.end();
    }
  }
}

module.exports = DatabaseTestHelper;