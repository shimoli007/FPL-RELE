const prometheus = require('prom-client');
const { Pool } = require('pg');
const logger = require('../utils/logger');

class DatabaseMonitoringService {
  constructor(dbPool) {
    this.pool = dbPool;
    
    // Prometheus metrics for database monitoring
    this.dbConnectionsActive = new prometheus.Gauge({
      name: 'db_connections_active',
      help: 'Number of active database connections'
    });

    this.dbConnectionsIdle = new prometheus.Gauge({
      name: 'db_connections_idle', 
      help: 'Number of idle database connections'
    });

    this.dbConnectionsTotal = new prometheus.Gauge({
      name: 'db_connections_total',
      help: 'Total number of database connections'
    });

    this.dbQueryDuration = new prometheus.Histogram({
      name: 'db_query_duration_seconds',
      help: 'Database query execution time in seconds',
      labelNames: ['query_type', 'table', 'status'],
      buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10]
    });

    this.dbQueryCount = new prometheus.Counter({
      name: 'db_queries_total',
      help: 'Total number of database queries',
      labelNames: ['query_type', 'table', 'status']
    });

    this.dbSlowQueries = new prometheus.Counter({
      name: 'db_slow_queries_total',
      help: 'Number of slow database queries (>1s)',
      labelNames: ['query_type', 'table']
    });

    this.dbErrorsTotal = new prometheus.Counter({
      name: 'db_errors_total',
      help: 'Total number of database errors',
      labelNames: ['error_type', 'query_type']
    });

    this.dbTableSize = new prometheus.Gauge({
      name: 'db_table_size_bytes',
      help: 'Database table size in bytes',
      labelNames: ['table_name', 'database']
    });

    this.dbIndexUsage = new prometheus.Gauge({
      name: 'db_index_usage_ratio',
      help: 'Database index usage ratio',
      labelNames: ['table_name', 'index_name']
    });

    this.dbCacheHitRatio = new prometheus.Gauge({
      name: 'db_cache_hit_ratio',
      help: 'Database cache hit ratio',
      labelNames: ['cache_type']
    });

    this.dbLockWaitTime = new prometheus.Histogram({
      name: 'db_lock_wait_duration_seconds',
      help: 'Database lock wait time in seconds',
      labelNames: ['lock_type'],
      buckets: [0.001, 0.01, 0.1, 0.5, 1, 5, 10, 30]
    });

    this.dbReplicationLag = new prometheus.Gauge({
      name: 'db_replication_lag_seconds',
      help: 'Database replication lag in seconds',
      labelNames: ['replica_name']
    });

    // Performance metrics
    this.dbBlocksRead = new prometheus.Counter({
      name: 'db_blocks_read_total',
      help: 'Total number of disk blocks read',
      labelNames: ['table_name']
    });

    this.dbBlocksHit = new prometheus.Counter({
      name: 'db_blocks_hit_total',
      help: 'Total number of buffer hits',
      labelNames: ['table_name']
    });

    this.dbTuplesFetched = new prometheus.Counter({
      name: 'db_tuples_fetched_total',
      help: 'Total number of tuples fetched',
      labelNames: ['table_name']
    });

    this.dbTuplesReturned = new prometheus.Counter({
      name: 'db_tuples_returned_total',
      help: 'Total number of tuples returned',
      labelNames: ['table_name']
    });

    // Initialize monitoring
    this.initializeMonitoring();
  }

  initializeMonitoring() {
    // Monitor connection pool every 30 seconds
    setInterval(() => {
      this.monitorConnectionPool();
    }, 30000);

    // Monitor database statistics every 5 minutes
    setInterval(() => {
      this.collectDatabaseStats();
    }, 300000);

    // Monitor table and index usage every 15 minutes
    setInterval(() => {
      this.monitorTableStats();
      this.monitorIndexUsage();
    }, 900000);

    // Monitor cache hit ratios every minute
    setInterval(() => {
      this.monitorCacheHitRatio();
    }, 60000);

    // Monitor replication lag every 30 seconds (if replicas exist)
    setInterval(() => {
      this.monitorReplicationLag();
    }, 30000);

    // Check for long-running queries every 2 minutes
    setInterval(() => {
      this.monitorLongRunningQueries();
    }, 120000);

    logger.info('Database monitoring initialized');
  }

  // Monitor connection pool status
  monitorConnectionPool() {
    if (!this.pool) return;

    try {
      const totalCount = this.pool.totalCount || 0;
      const idleCount = this.pool.idleCount || 0;
      const activeCount = totalCount - idleCount;

      this.dbConnectionsActive.set(activeCount);
      this.dbConnectionsIdle.set(idleCount);  
      this.dbConnectionsTotal.set(totalCount);

      // Log warnings if pool is near capacity
      const maxConnections = this.pool.options?.max || 10;
      if (totalCount / maxConnections > 0.8) {
        logger.warn('Database connection pool near capacity', {
          active: activeCount,
          idle: idleCount,
          total: totalCount,
          max: maxConnections
        });
      }
    } catch (error) {
      logger.error('Error monitoring connection pool:', error);
    }
  }

  // Collect general database statistics
  async collectDatabaseStats() {
    try {
      // Database size and activity
      const dbStatsQuery = `
        SELECT 
          datname as database_name,
          pg_database_size(datname) as size_bytes,
          numbackends as active_connections,
          xact_commit as transactions_committed,
          xact_rollback as transactions_rolled_back,
          blks_read as blocks_read,
          blks_hit as blocks_hit,
          tup_returned as tuples_returned,
          tup_fetched as tuples_fetched,
          tup_inserted as tuples_inserted,
          tup_updated as tuples_updated,
          tup_deleted as tuples_deleted
        FROM pg_stat_database 
        WHERE datname = current_database()
      `;

      const result = await this.executeQuery(dbStatsQuery);
      
      if (result.rows.length > 0) {
        const stats = result.rows[0];
        
        // Update block read/hit metrics
        this.dbBlocksRead.inc(parseInt(stats.blocks_read) || 0);
        this.dbBlocksHit.inc(parseInt(stats.blocks_hit) || 0);
        
        // Update tuple metrics
        this.dbTuplesReturned.inc(parseInt(stats.tuples_returned) || 0);
        this.dbTuplesFetched.inc(parseInt(stats.tuples_fetched) || 0);
      }

      logger.debug('Database statistics collected');
    } catch (error) {
      logger.error('Error collecting database stats:', error);
    }
  }

  // Monitor table statistics
  async monitorTableStats() {
    try {
      const tableStatsQuery = `
        SELECT 
          schemaname,
          tablename,
          pg_total_relation_size(schemaname||'.'||tablename) as size_bytes,
          n_tup_ins as inserts,
          n_tup_upd as updates,
          n_tup_del as deletes,
          n_live_tup as live_tuples,
          n_dead_tup as dead_tuples,
          last_vacuum,
          last_autovacuum,
          last_analyze,
          last_autoanalyze,
          seq_scan as sequential_scans,
          seq_tup_read as sequential_tuples_read,
          idx_scan as index_scans,
          idx_tup_fetch as index_tuples_fetched
        FROM pg_stat_user_tables
        WHERE schemaname = 'public'
        ORDER BY size_bytes DESC
      `;

      const result = await this.executeQuery(tableStatsQuery);
      
      result.rows.forEach(row => {
        // Update table size metric
        this.dbTableSize
          .labels(row.tablename, 'fpl_app')
          .set(parseInt(row.size_bytes) || 0);

        // Check for tables that need maintenance
        if (row.dead_tuples > row.live_tuples * 0.1) {
          logger.warn(`Table ${row.tablename} has high dead tuple ratio`, {
            table: row.tablename,
            live_tuples: row.live_tuples,
            dead_tuples: row.dead_tuples,
            last_vacuum: row.last_vacuum,
            last_autovacuum: row.last_autovacuum
          });
        }

        // Check for tables doing too many sequential scans
        const seqScanRatio = parseInt(row.sequential_scans) / 
          (parseInt(row.index_scans) + parseInt(row.sequential_scans) + 1);
        
        if (seqScanRatio > 0.7 && parseInt(row.sequential_tuples_read) > 1000) {
          logger.warn(`Table ${row.tablename} has high sequential scan ratio`, {
            table: row.tablename,
            seq_scans: row.sequential_scans,
            idx_scans: row.index_scans,
            seq_scan_ratio: seqScanRatio
          });
        }
      });

      logger.debug('Table statistics monitored');
    } catch (error) {
      logger.error('Error monitoring table stats:', error);
    }
  }

  // Monitor index usage
  async monitorIndexUsage() {
    try {
      const indexStatsQuery = `
        SELECT 
          schemaname,
          tablename,
          indexname,
          idx_scan as scans,
          idx_tup_read as tuples_read,
          idx_tup_fetch as tuples_fetched,
          pg_relation_size(indexrelid) as size_bytes
        FROM pg_stat_user_indexes
        WHERE schemaname = 'public'
        ORDER BY scans ASC
      `;

      const result = await this.executeQuery(indexStatsQuery);
      
      result.rows.forEach(row => {
        // Calculate index usage ratio
        const totalScans = row.scans || 0;
        const tableStatsQuery = `
          SELECT seq_scan + idx_scan as total_scans 
          FROM pg_stat_user_tables 
          WHERE tablename = '${row.tablename}'
        `;
        
        // For now, just track the index scan count
        this.dbIndexUsage
          .labels(row.tablename, row.indexname)
          .set(totalScans);

        // Identify unused indexes
        if (totalScans === 0 && parseInt(row.size_bytes) > 1024 * 1024) { // > 1MB
          logger.warn(`Unused index detected: ${row.indexname}`, {
            table: row.tablename,
            index: row.indexname,
            size_bytes: row.size_bytes
          });
        }
      });

      logger.debug('Index usage monitored');
    } catch (error) {
      logger.error('Error monitoring index usage:', error);
    }
  }

  // Monitor cache hit ratios
  async monitorCacheHitRatio() {
    try {
      const cacheStatsQuery = `
        SELECT 
          'buffer_cache' as cache_type,
          CASE 
            WHEN blks_hit + blks_read = 0 THEN 0
            ELSE round((blks_hit::float / (blks_hit + blks_read)) * 100, 2)
          END as hit_ratio
        FROM pg_stat_database
        WHERE datname = current_database()
        
        UNION ALL
        
        SELECT 
          'index_cache' as cache_type,
          CASE 
            WHEN idx_blks_hit + idx_blks_read = 0 THEN 0
            ELSE round((idx_blks_hit::float / (idx_blks_hit + idx_blks_read)) * 100, 2)
          END as hit_ratio
        FROM pg_statio_user_indexes
        WHERE schemaname = 'public'
        GROUP BY 1
      `;

      const result = await this.executeQuery(cacheStatsQuery);
      
      result.rows.forEach(row => {
        this.dbCacheHitRatio
          .labels(row.cache_type)
          .set(parseFloat(row.hit_ratio) / 100);

        // Alert on low cache hit ratios
        if (parseFloat(row.hit_ratio) < 90) {
          logger.warn(`Low ${row.cache_type} hit ratio: ${row.hit_ratio}%`);
        }
      });

      logger.debug('Cache hit ratios monitored');
    } catch (error) {
      logger.error('Error monitoring cache hit ratio:', error);
    }
  }

  // Monitor replication lag
  async monitorReplicationLag() {
    try {
      // Check if we're on a primary server
      const replicationQuery = `
        SELECT 
          client_addr,
          application_name,
          state,
          sync_state,
          EXTRACT(EPOCH FROM (now() - backend_start)) as connection_duration,
          pg_wal_lsn_diff(pg_current_wal_lsn(), flush_lsn) / 1024 / 1024 as lag_mb
        FROM pg_stat_replication
      `;

      const result = await this.executeQuery(replicationQuery);
      
      result.rows.forEach(row => {
        const lagSeconds = (parseFloat(row.lag_mb) || 0) / 1024; // Rough estimate
        
        this.dbReplicationLag
          .labels(row.application_name || 'replica')
          .set(lagSeconds);

        // Alert on high replication lag
        if (lagSeconds > 60) { // More than 1 minute lag
          logger.warn(`High replication lag detected`, {
            replica: row.application_name,
            lag_mb: row.lag_mb,
            lag_seconds: lagSeconds,
            state: row.state,
            sync_state: row.sync_state
          });
        }
      });

      logger.debug('Replication lag monitored');
    } catch (error) {
      // This might fail if not on primary or no replicas
      logger.debug('Replication monitoring not applicable or failed:', error.message);
    }
  }

  // Monitor long-running queries
  async monitorLongRunningQueries() {
    try {
      const longQueriesQuery = `
        SELECT 
          pid,
          now() - pg_stat_activity.query_start as duration,
          query,
          state,
          client_addr,
          application_name,
          usename
        FROM pg_stat_activity 
        WHERE (now() - pg_stat_activity.query_start) > interval '5 minutes'
          AND state = 'active'
          AND query != ''
          AND query NOT LIKE '%pg_stat_activity%'
      `;

      const result = await this.executeQuery(longQueriesQuery);
      
      if (result.rows.length > 0) {
        result.rows.forEach(row => {
          const durationMs = this.parseDuration(row.duration);
          const durationSeconds = durationMs / 1000;
          
          logger.warn('Long-running query detected', {
            pid: row.pid,
            duration: row.duration,
            duration_seconds: durationSeconds,
            query: row.query.substring(0, 200) + '...',
            state: row.state,
            client: row.client_addr,
            application: row.application_name,
            user: row.usename
          });

          // Consider killing queries that run too long (configurable)
          const maxQueryTime = parseInt(process.env.MAX_QUERY_TIME_SECONDS) || 600;
          if (durationSeconds > maxQueryTime) {
            logger.error(`Query exceeded maximum time limit`, {
              pid: row.pid,
              duration_seconds: durationSeconds,
              max_allowed: maxQueryTime
            });
            
            // Optionally terminate the query
            // await this.executeQuery(`SELECT pg_terminate_backend(${row.pid})`);
          }
        });
      }

      logger.debug('Long-running queries monitored');
    } catch (error) {
      logger.error('Error monitoring long-running queries:', error);
    }
  }

  // Monitor query performance
  monitorQuery(queryText, startTime) {
    const queryType = this.identifyQueryType(queryText);
    const tableName = this.extractTableName(queryText);
    
    return {
      end: (error = null) => {
        const duration = (Date.now() - startTime) / 1000;
        const status = error ? 'error' : 'success';
        
        // Record metrics
        this.dbQueryDuration
          .labels(queryType, tableName, status)
          .observe(duration);
          
        this.dbQueryCount
          .labels(queryType, tableName, status)
          .inc();

        // Track slow queries
        if (duration > 1.0) {
          this.dbSlowQueries
            .labels(queryType, tableName)
            .inc();
            
          logger.warn('Slow query detected', {
            query: queryText.substring(0, 200),
            duration: duration,
            table: tableName,
            type: queryType
          });
        }

        // Track errors
        if (error) {
          const errorType = this.classifyError(error);
          this.dbErrorsTotal
            .labels(errorType, queryType)
            .inc();
            
          logger.error('Database query error', {
            error: error.message,
            query: queryText.substring(0, 200),
            type: queryType,
            table: tableName,
            duration: duration
          });
        }

        logger.debug('Query monitored', {
          type: queryType,
          table: tableName,
          duration: duration,
          status: status
        });
      }
    };
  }

  // Utility methods
  identifyQueryType(query) {
    const normalizedQuery = query.trim().toUpperCase();
    
    if (normalizedQuery.startsWith('SELECT')) return 'SELECT';
    if (normalizedQuery.startsWith('INSERT')) return 'INSERT';
    if (normalizedQuery.startsWith('UPDATE')) return 'UPDATE';
    if (normalizedQuery.startsWith('DELETE')) return 'DELETE';
    if (normalizedQuery.startsWith('CREATE')) return 'CREATE';
    if (normalizedQuery.startsWith('ALTER')) return 'ALTER';
    if (normalizedQuery.startsWith('DROP')) return 'DROP';
    if (normalizedQuery.startsWith('WITH')) return 'WITH';
    
    return 'OTHER';
  }

  extractTableName(query) {
    const normalizedQuery = query.trim().toLowerCase();
    
    // Simple regex to extract table name - can be improved
    const fromMatch = normalizedQuery.match(/from\s+([a-zA-Z_][a-zA-Z0-9_]*)/);
    if (fromMatch) return fromMatch[1];
    
    const intoMatch = normalizedQuery.match(/into\s+([a-zA-Z_][a-zA-Z0-9_]*)/);
    if (intoMatch) return intoMatch[1];
    
    const updateMatch = normalizedQuery.match(/update\s+([a-zA-Z_][a-zA-Z0-9_]*)/);
    if (updateMatch) return updateMatch[1];
    
    return 'unknown';
  }

  classifyError(error) {
    const message = error.message?.toLowerCase() || '';
    const code = error.code || '';
    
    if (code === '23505' || message.includes('duplicate key')) return 'duplicate_key';
    if (code === '23503' || message.includes('foreign key')) return 'foreign_key';
    if (code === '23502' || message.includes('not null')) return 'not_null';
    if (code === '42P01' || message.includes('does not exist')) return 'relation_not_exist';
    if (code === '42601' || message.includes('syntax error')) return 'syntax_error';
    if (message.includes('connection')) return 'connection_error';
    if (message.includes('timeout')) return 'timeout';
    if (message.includes('deadlock')) return 'deadlock';
    
    return 'other';
  }

  parseDuration(pgInterval) {
    // Parse PostgreSQL interval format like "00:05:30.123"
    const parts = pgInterval.toString().match(/(\d+):(\d+):(\d+)\.?(\d+)?/);
    if (parts) {
      const hours = parseInt(parts[1]);
      const minutes = parseInt(parts[2]);
      const seconds = parseInt(parts[3]);
      const milliseconds = parseInt(parts[4] || 0);
      
      return (hours * 3600 + minutes * 60 + seconds) * 1000 + milliseconds;
    }
    
    return 0;
  }

  async executeQuery(queryText, params = []) {
    const client = await this.pool.connect();
    const startTime = Date.now();
    const monitor = this.monitorQuery(queryText, startTime);
    
    try {
      const result = await client.query(queryText, params);
      monitor.end();
      return result;
    } catch (error) {
      monitor.end(error);
      throw error;
    } finally {
      client.release();
    }
  }

  // Health check method
  async getHealthMetrics() {
    try {
      const healthQuery = `
        SELECT 
          current_database() as database,
          pg_database_size(current_database()) as size_bytes,
          (SELECT count(*) FROM pg_stat_activity WHERE state = 'active') as active_connections,
          (SELECT setting::int FROM pg_settings WHERE name = 'max_connections') as max_connections,
          EXTRACT(EPOCH FROM (now() - pg_postmaster_start_time())) as uptime_seconds
      `;
      
      const result = await this.executeQuery(healthQuery);
      const stats = result.rows[0];
      
      return {
        database: stats.database,
        size_bytes: parseInt(stats.size_bytes),
        connections: {
          active: parseInt(stats.active_connections),
          max: parseInt(stats.max_connections),
          usage_percent: (parseInt(stats.active_connections) / parseInt(stats.max_connections)) * 100
        },
        uptime_seconds: parseFloat(stats.uptime_seconds),
        pool: {
          total: this.pool?.totalCount || 0,
          active: (this.pool?.totalCount || 0) - (this.pool?.idleCount || 0),
          idle: this.pool?.idleCount || 0
        },
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      logger.error('Error getting database health metrics:', error);
      throw error;
    }
  }

  // Performance report
  async getPerformanceReport(hours = 24) {
    try {
      const performanceQuery = `
        WITH query_stats AS (
          SELECT 
            query,
            calls,
            total_time,
            mean_time,
            min_time,
            max_time,
            stddev_time,
            rows as total_rows
          FROM pg_stat_statements 
          WHERE last_seen >= now() - interval '${hours} hours'
          ORDER BY total_time DESC
          LIMIT 20
        ),
        table_stats AS (
          SELECT 
            schemaname || '.' || tablename as full_name,
            seq_scan,
            seq_tup_read,
            idx_scan,
            idx_tup_fetch,
            n_tup_ins + n_tup_upd + n_tup_del as modifications
          FROM pg_stat_user_tables
          WHERE schemaname = 'public'
        )
        SELECT 'queries' as type, to_jsonb(array_agg(query_stats.*)) as data
        FROM query_stats
        UNION ALL
        SELECT 'tables' as type, to_jsonb(array_agg(table_stats.*)) as data  
        FROM table_stats
      `;

      const result = await this.executeQuery(performanceQuery);
      
      const report = {};
      result.rows.forEach(row => {
        report[row.type] = row.data;
      });

      return report;
    } catch (error) {
      logger.warn('pg_stat_statements not available for performance report:', error.message);
      return { error: 'pg_stat_statements extension not available' };
    }
  }
}

module.exports = DatabaseMonitoringService;