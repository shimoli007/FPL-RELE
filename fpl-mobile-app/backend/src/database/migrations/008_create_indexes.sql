-- Migration: 008_create_indexes.sql
-- Description: Additional performance indexes and materialized views

-- Composite indexes for common queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_division_standings_performance 
    ON division_standings(division_id, points DESC, total_score DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_gameweek_scores_user_gameweek 
    ON gameweek_scores(user_id, gameweek DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_promotion_history_user_season 
    ON promotion_relegation_history(user_id, season_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_memberships_league_status 
    ON league_memberships(league_system_id, status);

-- Partial indexes for active records
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_active_league_systems 
    ON league_systems(created_at DESC) WHERE status = 'active';

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_active_seasons 
    ON seasons(start_date DESC) WHERE status = 'active';

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_active_memberships 
    ON league_memberships(joined_at DESC) WHERE status = 'active';

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_unread_notifications 
    ON notifications(created_at DESC) WHERE is_read = false;

-- Indexes for leaderboard queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_season_summary_leaderboard 
    ON season_summary(league_system_id, season_id, final_points DESC, total_score DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_achievement_leaderboard 
    ON user_profiles(total_achievement_points DESC, achievements_count DESC);

-- Full-text search indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_league_systems_search 
    ON league_systems USING gin(to_tsvector('english', name || ' ' || COALESCE(description, '')));

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_search 
    ON users USING gin(to_tsvector('english', username || ' ' || COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')));

-- Create materialized view for league standings across all divisions
CREATE MATERIALIZED VIEW league_standings_view AS
WITH division_stats AS (
    SELECT 
        ds.user_id,
        ds.league_system_id,
        ds.season_id,
        d.tier_number,
        d.division_number,
        ds.position as division_position,
        ds.points,
        ds.total_score,
        ds.average_score,
        ds.gameweeks_played,
        u.username,
        u.first_name,
        u.last_name,
        u.fpl_team_name,
        -- Calculate overall rank within league system
        ROW_NUMBER() OVER (
            PARTITION BY ds.league_system_id, ds.season_id 
            ORDER BY d.tier_number ASC, ds.points DESC, ds.total_score DESC
        ) as overall_rank
    FROM division_standings ds
    JOIN divisions d ON ds.division_id = d.id
    JOIN users u ON ds.user_id = u.id
    WHERE ds.status = 'active'
)
SELECT 
    user_id,
    league_system_id,
    season_id,
    tier_number,
    division_number,
    division_position,
    overall_rank,
    points,
    total_score,
    average_score,
    gameweeks_played,
    username,
    first_name,
    last_name,
    fpl_team_name,
    CASE 
        WHEN tier_number = 1 THEN 'Premier'
        WHEN tier_number = 2 THEN 'Championship'
        WHEN tier_number = 3 THEN 'League One'
        WHEN tier_number = 4 THEN 'League Two'
        ELSE 'Conference'
    END as tier_name
FROM division_stats;

-- Create indexes on materialized view
CREATE INDEX idx_league_standings_view_league_season 
    ON league_standings_view(league_system_id, season_id);
CREATE INDEX idx_league_standings_view_user 
    ON league_standings_view(user_id);
CREATE INDEX idx_league_standings_view_overall_rank 
    ON league_standings_view(overall_rank);
CREATE INDEX idx_league_standings_view_tier 
    ON league_standings_view(tier_number);

-- Create materialized view for achievement leaderboards
CREATE MATERIALIZED VIEW achievement_leaderboard_view AS
SELECT 
    up.user_id,
    u.username,
    u.first_name,
    u.last_name,
    up.total_achievement_points,
    up.achievements_count,
    up.common_achievements,
    up.rare_achievements,
    up.epic_achievements,
    up.legendary_achievements,
    up.total_promotions,
    up.highest_tier_reached,
    up.seasons_played,
    ROW_NUMBER() OVER (ORDER BY up.total_achievement_points DESC, up.achievements_count DESC) as global_rank
FROM user_profiles up
JOIN users u ON up.user_id = u.id
WHERE up.is_public = true AND u.is_active = true;

-- Create indexes on achievement leaderboard view
CREATE INDEX idx_achievement_leaderboard_view_rank 
    ON achievement_leaderboard_view(global_rank);
CREATE INDEX idx_achievement_leaderboard_view_user 
    ON achievement_leaderboard_view(user_id);
CREATE INDEX idx_achievement_leaderboard_view_points 
    ON achievement_leaderboard_view(total_achievement_points DESC);

-- Create function to refresh materialized views
CREATE OR REPLACE FUNCTION refresh_leaderboard_views()
RETURNS void AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY league_standings_view;
    REFRESH MATERIALIZED VIEW CONCURRENTLY achievement_leaderboard_view;
END;
$$ LANGUAGE plpgsql;

-- Create function for efficient gameweek score updates
CREATE OR REPLACE FUNCTION update_division_standings_from_gameweek(
    p_user_id UUID,
    p_season_id UUID,
    p_gameweek INTEGER,
    p_points INTEGER
)
RETURNS void AS $$
BEGIN
    -- Update division standings with new gameweek data
    UPDATE division_standings 
    SET 
        points = points + p_points,
        gameweeks_played = gameweeks_played + 1,
        total_score = (
            SELECT SUM(points) 
            FROM gameweek_scores 
            WHERE user_id = p_user_id AND season_id = p_season_id
        ),
        average_score = (
            SELECT AVG(points) 
            FROM gameweek_scores 
            WHERE user_id = p_user_id AND season_id = p_season_id
        ),
        highest_score = GREATEST(highest_score, p_points),
        lowest_score = CASE 
            WHEN lowest_score IS NULL OR lowest_score = 0 THEN p_points
            ELSE LEAST(lowest_score, p_points)
        END,
        form = (
            SELECT array_agg(points ORDER BY gameweek DESC)::JSONB
            FROM (
                SELECT points 
                FROM gameweek_scores 
                WHERE user_id = p_user_id AND season_id = p_season_id
                ORDER BY gameweek DESC 
                LIMIT 5
            ) last_five
        ),
        updated_at = CURRENT_TIMESTAMP
    WHERE user_id = p_user_id AND season_id = p_season_id;
    
    -- Update positions within division
    WITH ranked_standings AS (
        SELECT 
            id,
            ROW_NUMBER() OVER (ORDER BY points DESC, total_score DESC) as new_position
        FROM division_standings
        WHERE division_id = (
            SELECT division_id 
            FROM division_standings 
            WHERE user_id = p_user_id AND season_id = p_season_id
        )
    )
    UPDATE division_standings 
    SET position = rs.new_position
    FROM ranked_standings rs
    WHERE division_standings.id = rs.id;
END;
$$ LANGUAGE plpgsql;

-- Create performance monitoring view
CREATE VIEW performance_metrics AS
SELECT 
    schemaname,
    tablename,
    attname,
    n_distinct,
    correlation,
    most_common_vals,
    most_common_freqs
FROM pg_stats 
WHERE schemaname = 'public'
ORDER BY tablename, attname;