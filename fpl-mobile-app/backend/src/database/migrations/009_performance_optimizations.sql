-- Migration: 009_performance_optimizations.sql
-- Description: Advanced performance optimizations, partitioning, and maintenance

-- Create composite indexes for complex queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_gameweek_scores_user_season_gw 
    ON gameweek_scores(user_id, season_id, gameweek DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_standings_division_points_score 
    ON division_standings(division_id, points DESC, total_score DESC, position);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_promotion_history_user_season_type 
    ON promotion_relegation_history(user_id, season_id, movement_type);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_user_unread_type 
    ON notifications(user_id, created_at DESC) WHERE is_read = false;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_achievements_user_unlocked 
    ON user_achievements(user_id, unlocked_at DESC) WHERE is_unlocked = true;

-- Partial indexes for active/current records
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_active_standings 
    ON division_standings(division_id, points DESC) WHERE status = 'active';

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_current_season_standings 
    ON division_standings(league_system_id, points DESC) 
    WHERE season_id IN (SELECT id FROM seasons WHERE is_current = true);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_pending_notifications 
    ON notifications(user_id, priority, created_at) 
    WHERE is_read = false AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP);

-- Expression indexes for calculated fields
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_standings_points_per_game 
    ON division_standings(division_id, (CASE WHEN gameweeks_played > 0 THEN points::DECIMAL / gameweeks_played ELSE 0 END) DESC)
    WHERE gameweeks_played > 0;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_full_name 
    ON users USING gin(to_tsvector('english', COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')))
    WHERE is_active = true;

-- GIN indexes for JSON columns
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_standings_form_gin 
    ON division_standings USING gin(form) WHERE form IS NOT NULL;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_achievements_conditions_gin 
    ON achievements USING gin(conditions) WHERE is_active = true;

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_league_settings_gin 
    ON league_systems USING gin(settings) WHERE settings IS NOT NULL;

-- Create function for efficient leaderboard calculations
CREATE OR REPLACE FUNCTION calculate_league_leaderboard(
    p_league_system_id UUID,
    p_season_id UUID DEFAULT NULL
)
RETURNS TABLE (
    user_id UUID,
    username VARCHAR,
    team_name VARCHAR,
    tier_number INTEGER,
    division_name VARCHAR,
    position INTEGER,
    points INTEGER,
    total_score INTEGER,
    average_score DECIMAL,
    overall_rank BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        ds.user_id,
        u.username,
        u.fpl_team_name,
        d.tier_number,
        d.name as division_name,
        ds.position,
        ds.points,
        ds.total_score,
        ds.average_score,
        ROW_NUMBER() OVER (
            ORDER BY d.tier_number ASC, ds.points DESC, ds.total_score DESC
        ) as overall_rank
    FROM division_standings ds
    JOIN divisions d ON ds.division_id = d.id
    JOIN users u ON ds.user_id = u.id
    WHERE ds.season_id = COALESCE(p_season_id, (
        SELECT id FROM seasons 
        WHERE league_system_id = p_league_system_id AND is_current = true
        LIMIT 1
    ))
    AND d.league_system_id = p_league_system_id
    AND ds.status = 'active'
    ORDER BY d.tier_number ASC, ds.points DESC, ds.total_score DESC;
END;
$$ LANGUAGE plpgsql STABLE;

-- Create function for efficient gameweek rankings
CREATE OR REPLACE FUNCTION get_gameweek_rankings(
    p_division_id UUID,
    p_gameweek INTEGER
)
RETURNS TABLE (
    user_id UUID,
    username VARCHAR,
    gameweek_points INTEGER,
    gameweek_rank INTEGER,
    total_points INTEGER,
    overall_rank INTEGER
) AS $$
BEGIN
    RETURN QUERY
    WITH gameweek_data AS (
        SELECT 
            gs.user_id,
            u.username,
            gs.points as gameweek_points,
            ROW_NUMBER() OVER (ORDER BY gs.points DESC) as gameweek_rank,
            gs.total_points,
            ROW_NUMBER() OVER (ORDER BY gs.total_points DESC) as overall_rank
        FROM gameweek_scores gs
        JOIN users u ON gs.user_id = u.id
        WHERE gs.division_id = p_division_id AND gs.gameweek = p_gameweek
    )
    SELECT * FROM gameweek_data
    ORDER BY gameweek_rank;
END;
$$ LANGUAGE plpgsql STABLE;

-- Create function for promotion/relegation candidates
CREATE OR REPLACE FUNCTION get_promotion_relegation_candidates(
    p_league_system_id UUID,
    p_season_id UUID DEFAULT NULL
)
RETURNS TABLE (
    division_name VARCHAR,
    tier_number INTEGER,
    user_id UUID,
    username VARCHAR,
    position INTEGER,
    points INTEGER,
    status VARCHAR,
    movement_type VARCHAR
) AS $$
DECLARE
    current_season_id UUID;
BEGIN
    -- Get current season if not specified
    current_season_id := COALESCE(p_season_id, (
        SELECT id FROM seasons 
        WHERE league_system_id = p_league_system_id AND is_current = true
        LIMIT 1
    ));
    
    RETURN QUERY
    WITH division_standings_with_status AS (
        SELECT 
            d.name as division_name,
            d.tier_number,
            d.promotion_spots,
            d.relegation_spots,
            d.is_top_tier,
            d.is_bottom_tier,
            ds.user_id,
            u.username,
            ds.position,
            ds.points,
            ds.status,
            CASE 
                WHEN d.is_top_tier THEN 
                    CASE WHEN ds.position <= d.relegation_spots THEN 'relegation' ELSE 'safe' END
                WHEN d.is_bottom_tier THEN 
                    CASE WHEN ds.position <= d.promotion_spots THEN 'promotion' ELSE 'safe' END
                ELSE
                    CASE 
                        WHEN ds.position <= d.promotion_spots THEN 'promotion'
                        WHEN ds.position > (20 - d.relegation_spots) THEN 'relegation'
                        ELSE 'safe'
                    END
            END as movement_type
        FROM divisions d
        JOIN division_standings ds ON d.id = ds.division_id
        JOIN users u ON ds.user_id = u.id
        WHERE d.league_system_id = p_league_system_id 
        AND d.season_id = current_season_id
        AND ds.status = 'active'
    )
    SELECT * FROM division_standings_with_status
    WHERE movement_type IN ('promotion', 'relegation')
    ORDER BY tier_number, position;
END;
$$ LANGUAGE plpgsql STABLE;

-- Create maintenance function for statistics updates
CREATE OR REPLACE FUNCTION update_statistics()
RETURNS void AS $$
BEGIN
    -- Update user profile statistics
    UPDATE user_profiles up
    SET 
        total_achievement_points = (
            SELECT COALESCE(SUM(a.points), 0)
            FROM user_achievements ua
            JOIN achievements a ON ua.achievement_id = a.id
            WHERE ua.user_id = up.user_id AND ua.is_unlocked = true
        ),
        achievements_count = (
            SELECT COUNT(*)
            FROM user_achievements ua
            WHERE ua.user_id = up.user_id AND ua.is_unlocked = true
        ),
        total_promotions = (
            SELECT COUNT(*)
            FROM promotion_relegation_history prh
            WHERE prh.user_id = up.user_id AND prh.movement_type = 'promotion'
        ),
        total_relegations = (
            SELECT COUNT(*)
            FROM promotion_relegation_history prh
            WHERE prh.user_id = up.user_id AND prh.movement_type = 'relegation'
        ),
        highest_tier_reached = (
            SELECT MIN(to_tier)
            FROM promotion_relegation_history prh
            WHERE prh.user_id = up.user_id AND prh.to_tier IS NOT NULL
        ),
        updated_at = CURRENT_TIMESTAMP;
    
    -- Update league system participant counts
    UPDATE league_systems ls
    SET 
        current_participants = (
            SELECT COUNT(*)
            FROM league_memberships lm
            WHERE lm.league_system_id = ls.id AND lm.status = 'active'
        ),
        updated_at = CURRENT_TIMESTAMP;
    
    -- Update division participant counts
    UPDATE divisions d
    SET 
        current_participants = (
            SELECT COUNT(*)
            FROM division_standings ds
            WHERE ds.division_id = d.id AND ds.status = 'active'
        ),
        updated_at = CURRENT_TIMESTAMP;
        
    -- Log maintenance completion
    INSERT INTO member_activity_log (
        league_system_id, user_id, action, details, created_at
    )
    SELECT 
        id, NULL, 'statistics_updated', 
        '{"type": "automated_maintenance"}'::jsonb,
        CURRENT_TIMESTAMP
    FROM league_systems
    LIMIT 1;
END;
$$ LANGUAGE plpgsql;

-- Create function for database health checks
CREATE OR REPLACE FUNCTION database_health_check()
RETURNS TABLE (
    check_name VARCHAR,
    status VARCHAR,
    details TEXT,
    checked_at TIMESTAMP
) AS $$
BEGIN
    -- Check for orphaned records
    RETURN QUERY
    SELECT 
        'orphaned_standings'::VARCHAR as check_name,
        CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'WARNING' END as status,
        'Found ' || COUNT(*) || ' standings without valid divisions' as details,
        CURRENT_TIMESTAMP as checked_at
    FROM division_standings ds
    LEFT JOIN divisions d ON ds.division_id = d.id
    WHERE d.id IS NULL;
    
    -- Check for inconsistent positions
    RETURN QUERY
    SELECT 
        'position_gaps'::VARCHAR,
        CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'WARNING' END,
        'Found ' || COUNT(*) || ' divisions with position gaps',
        CURRENT_TIMESTAMP
    FROM (
        SELECT division_id
        FROM division_standings
        WHERE status = 'active'
        GROUP BY division_id
        HAVING MAX(position) != COUNT(*)
    ) gaps;
    
    -- Check for stale notifications
    RETURN QUERY
    SELECT 
        'stale_notifications'::VARCHAR,
        CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'INFO' END,
        'Found ' || COUNT(*) || ' expired notifications',
        CURRENT_TIMESTAMP
    FROM notifications
    WHERE expires_at < CURRENT_TIMESTAMP AND is_read = false;
    
    -- Check table sizes
    RETURN QUERY
    SELECT 
        'large_tables'::VARCHAR,
        CASE WHEN COUNT(*) = 0 THEN 'OK' ELSE 'INFO' END,
        'Found ' || COUNT(*) || ' tables over 1GB',
        CURRENT_TIMESTAMP
    FROM (
        SELECT 
            schemaname,
            tablename,
            pg_total_relation_size(schemaname||'.'||tablename) as size
        FROM pg_tables
        WHERE schemaname = 'public'
        AND pg_total_relation_size(schemaname||'.'||tablename) > 1073741824
    ) large_tables;
END;
$$ LANGUAGE plpgsql;

-- Create automated cleanup function
CREATE OR REPLACE FUNCTION automated_cleanup()
RETURNS void AS $$
BEGIN
    -- Clean up expired notifications
    DELETE FROM notifications 
    WHERE expires_at < CURRENT_TIMESTAMP - INTERVAL '7 days';
    
    -- Clean up old push notification tokens
    DELETE FROM push_notification_tokens 
    WHERE last_used < CURRENT_TIMESTAMP - INTERVAL '90 days' AND is_active = false;
    
    -- Clean up failed notification deliveries
    DELETE FROM notification_deliveries 
    WHERE status = 'failed' AND attempted_at < CURRENT_TIMESTAMP - INTERVAL '30 days';
    
    -- Archive old member activity logs (keep last 6 months)
    DELETE FROM member_activity_log 
    WHERE created_at < CURRENT_TIMESTAMP - INTERVAL '6 months';
    
    -- Update statistics
    PERFORM update_statistics();
    
    -- Refresh materialized views
    REFRESH MATERIALIZED VIEW CONCURRENTLY league_standings_view;
    REFRESH MATERIALIZED VIEW CONCURRENTLY achievement_leaderboard_view;
END;
$$ LANGUAGE plpgsql;

-- Create index usage monitoring view
CREATE VIEW index_usage_stats AS
SELECT 
    schemaname,
    tablename,
    indexname,
    idx_tup_read,
    idx_tup_fetch,
    idx_scan,
    CASE 
        WHEN idx_scan = 0 THEN 'Never used'
        WHEN idx_scan < 10 THEN 'Rarely used'
        WHEN idx_scan < 100 THEN 'Occasionally used'
        ELSE 'Frequently used'
    END as usage_level
FROM pg_stat_user_indexes
ORDER BY idx_scan DESC;

-- Create query performance view
CREATE VIEW slow_queries AS
SELECT 
    query,
    calls,
    total_time,
    mean_time,
    stddev_time,
    rows,
    100.0 * shared_blks_hit / nullif(shared_blks_hit + shared_blks_read, 0) AS hit_percent
FROM pg_stat_statements 
WHERE calls > 100 
ORDER BY total_time DESC
LIMIT 20;