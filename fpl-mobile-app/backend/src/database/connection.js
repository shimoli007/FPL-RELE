const fs = require('fs').promises;
const path = require('path');
const { query, transaction } = require('../config/database');
const logger = require('../utils/logger');

// Run database migrations
const runMigrations = async () => {
  try {
    logger.info('Starting database migrations...');
    
    // Create migrations table if it doesn't exist
    await query(`
      CREATE TABLE IF NOT EXISTS migrations (
        id SERIAL PRIMARY KEY,
        filename VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    // Get list of executed migrations
    const { rows: executedMigrations } = await query(
      'SELECT filename FROM migrations ORDER BY id'
    );
    
    const executedFiles = executedMigrations.map(row => row.filename);
    
    // Read migration files
    const migrationsDir = path.join(__dirname, 'migrations');
    const migrationFiles = await fs.readdir(migrationsDir);
    const sqlFiles = migrationFiles
      .filter(file => file.endsWith('.sql'))
      .sort();
    
    // Execute pending migrations
    for (const file of sqlFiles) {
      if (!executedFiles.includes(file)) {
        logger.info(`Executing migration: ${file}`);
        
        const filePath = path.join(migrationsDir, file);
        const migrationSQL = await fs.readFile(filePath, 'utf8');
        
        // Execute migration in transaction
        await transaction([
          { text: migrationSQL },
          { 
            text: 'INSERT INTO migrations (filename) VALUES ($1)',
            params: [file]
          }
        ]);
        
        logger.info(`Migration ${file} executed successfully`);
      }
    }
    
    logger.info('Database migrations completed');
  } catch (error) {
    logger.error('Migration failed:', error);
    throw error;
  }
};

// Run database seeds
const runSeeds = async () => {
  try {
    logger.info('Starting database seeding...');
    
    // Create seeds table if it doesn't exist
    await query(`
      CREATE TABLE IF NOT EXISTS seeds (
        id SERIAL PRIMARY KEY,
        filename VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    
    // Get list of executed seeds
    const { rows: executedSeeds } = await query(
      'SELECT filename FROM seeds ORDER BY id'
    );
    
    const executedFiles = executedSeeds.map(row => row.filename);
    
    // Read seed files
    const seedsDir = path.join(__dirname, 'seeds');
    const seedFiles = await fs.readdir(seedsDir);
    const sqlFiles = seedFiles
      .filter(file => file.endsWith('.sql'))
      .sort();
    
    // Execute pending seeds
    for (const file of sqlFiles) {
      if (!executedFiles.includes(file)) {
        logger.info(`Executing seed: ${file}`);
        
        const filePath = path.join(seedsDir, file);
        const seedSQL = await fs.readFile(filePath, 'utf8');
        
        // Execute seed in transaction
        await transaction([
          { text: seedSQL },
          { 
            text: 'INSERT INTO seeds (filename) VALUES ($1)',
            params: [file]
          }
        ]);
        
        logger.info(`Seed ${file} executed successfully`);
      }
    }
    
    logger.info('Database seeding completed');
  } catch (error) {
    logger.error('Seeding failed:', error);
    throw error;
  }
};

// Reset database (use with caution!)
const resetDatabase = async () => {
  try {
    logger.warn('Resetting database...');
    
    // Drop all tables (cascade to drop dependent objects)
    const dropTables = `
      DROP SCHEMA IF EXISTS public CASCADE;
      CREATE SCHEMA public;
      GRANT ALL ON SCHEMA public TO public;
    `;
    
    await query(dropTables);
    logger.info('Database reset completed');
    
    // Re-run migrations and seeds
    await runMigrations();
    await runSeeds();
    
  } catch (error) {
    logger.error('Database reset failed:', error);
    throw error;
  }
};

// Get database statistics
const getDatabaseStats = async () => {
  try {
    const stats = await query(`
      SELECT 
        schemaname,
        tablename,
        n_tup_ins as inserts,
        n_tup_upd as updates,
        n_tup_del as deletes,
        n_live_tup as live_tuples,
        n_dead_tup as dead_tuples,
        last_vacuum,
        last_autovacuum,
        last_analyze,
        last_autoanalyze
      FROM pg_stat_user_tables
      ORDER BY n_live_tup DESC
    `);
    
    const sizes = await query(`
      SELECT 
        schemaname,
        tablename,
        pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC
    `);
    
    return {
      tableStats: stats.rows,
      tableSizes: sizes.rows
    };
  } catch (error) {
    logger.error('Failed to get database stats:', error);
    throw error;
  }
};

// Vacuum and analyze all tables
const maintenanceTasks = async () => {
  try {
    logger.info('Starting database maintenance...');
    
    // Get all user tables
    const { rows: tables } = await query(`
      SELECT tablename 
      FROM pg_tables 
      WHERE schemaname = 'public'
    `);
    
    // Vacuum and analyze each table
    for (const table of tables) {
      await query(`VACUUM ANALYZE ${table.tablename}`);
      logger.info(`Vacuumed and analyzed table: ${table.tablename}`);
    }
    
    // Refresh materialized views
    await query('SELECT refresh_leaderboard_views()');
    logger.info('Refreshed materialized views');
    
    logger.info('Database maintenance completed');
  } catch (error) {
    logger.error('Database maintenance failed:', error);
    throw error;
  }
};

module.exports = {
  runMigrations,
  runSeeds,
  resetDatabase,
  getDatabaseStats,
  maintenanceTasks
};