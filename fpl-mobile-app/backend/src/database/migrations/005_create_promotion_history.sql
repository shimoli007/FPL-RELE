-- Migration: 005_create_promotion_history.sql
-- Description: Track promotion/relegation history and movements

CREATE TYPE movement_type AS ENUM ('promotion', 'relegation', 'playoff_promotion', 'playoff_relegation', 'stayed');
CREATE TYPE playoff_status AS ENUM ('qualified', 'winner', 'loser', 'not_applicable');

-- Promotion/Relegation history
CREATE TABLE promotion_relegation_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    league_system_id UUID NOT NULL REFERENCES league_systems(id) ON DELETE CASCADE,
    season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
    from_division_id UUID REFERENCES divisions(id),
    to_division_id UUID REFERENCES divisions(id),
    from_tier INTEGER NOT NULL,
    to_tier INTEGER,
    from_division_name VARCHAR(255),
    to_division_name VARCHAR(255),
    movement_type movement_type NOT NULL,
    final_position INTEGER NOT NULL,
    final_points INTEGER NOT NULL,
    total_score INTEGER NOT NULL,
    promotion_spots INTEGER,
    relegation_spots INTEGER,
    was_automatic BOOLEAN DEFAULT true,
    playoff_result playoff_status DEFAULT 'not_applicable',
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Playoff system
CREATE TABLE playoffs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    league_system_id UUID NOT NULL REFERENCES league_systems(id) ON DELETE CASCADE,
    season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
    division_id UUID NOT NULL REFERENCES divisions(id) ON DELETE CASCADE,
    playoff_type VARCHAR(50) NOT NULL, -- promotion_playoff, relegation_playoff
    target_tier INTEGER NOT NULL, -- Tier they're competing to get into/avoid
    start_gameweek INTEGER,
    end_gameweek INTEGER,
    format VARCHAR(50) DEFAULT 'head_to_head', -- head_to_head, mini_league
    status VARCHAR(20) DEFAULT 'pending', -- pending, active, completed
    winner_id UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Playoff participants
CREATE TABLE playoff_participants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    playoff_id UUID NOT NULL REFERENCES playoffs(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    division_standing_id UUID NOT NULL REFERENCES division_standings(id) ON DELETE CASCADE,
    qualifying_position INTEGER NOT NULL,
    qualifying_points INTEGER NOT NULL,
    playoff_position INTEGER,
    playoff_points INTEGER DEFAULT 0,
    result playoff_status DEFAULT 'qualified',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(playoff_id, user_id)
);

-- Season summary for quick lookups
CREATE TABLE season_summary (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    league_system_id UUID NOT NULL REFERENCES league_systems(id) ON DELETE CASCADE,
    season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
    final_division_id UUID NOT NULL REFERENCES divisions(id),
    final_tier INTEGER NOT NULL,
    final_position INTEGER NOT NULL,
    final_points INTEGER NOT NULL,
    total_score INTEGER NOT NULL,
    average_score DECIMAL(6,2) NOT NULL,
    gameweeks_played INTEGER NOT NULL,
    highest_score INTEGER,
    lowest_score INTEGER,
    movement_type movement_type NOT NULL,
    was_promoted BOOLEAN DEFAULT false,
    was_relegated BOOLEAN DEFAULT false,
    participated_in_playoffs BOOLEAN DEFAULT false,
    achievements_earned UUID[] DEFAULT ARRAY[]::UUID[],
    rank_in_league INTEGER, -- Overall rank across all divisions
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(user_id, league_system_id, season_id)
);

-- Create indexes
CREATE INDEX idx_promotion_history_user ON promotion_relegation_history(user_id);
CREATE INDEX idx_promotion_history_league ON promotion_relegation_history(league_system_id);
CREATE INDEX idx_promotion_history_season ON promotion_relegation_history(season_id);
CREATE INDEX idx_promotion_history_movement ON promotion_relegation_history(movement_type);
CREATE INDEX idx_promotion_history_from_tier ON promotion_relegation_history(from_tier);
CREATE INDEX idx_promotion_history_to_tier ON promotion_relegation_history(to_tier);

CREATE INDEX idx_playoffs_league_season ON playoffs(league_system_id, season_id);
CREATE INDEX idx_playoffs_division ON playoffs(division_id);
CREATE INDEX idx_playoffs_status ON playoffs(status);

CREATE INDEX idx_playoff_participants_playoff ON playoff_participants(playoff_id);
CREATE INDEX idx_playoff_participants_user ON playoff_participants(user_id);
CREATE INDEX idx_playoff_participants_position ON playoff_participants(qualifying_position);

CREATE INDEX idx_season_summary_user ON season_summary(user_id);
CREATE INDEX idx_season_summary_league ON season_summary(league_system_id);
CREATE INDEX idx_season_summary_season ON season_summary(season_id);
CREATE INDEX idx_season_summary_tier ON season_summary(final_tier);
CREATE INDEX idx_season_summary_movement ON season_summary(movement_type);
CREATE INDEX idx_season_summary_promoted ON season_summary(was_promoted);
CREATE INDEX idx_season_summary_relegated ON season_summary(was_relegated);
CREATE INDEX idx_season_summary_rank ON season_summary(rank_in_league);

-- Create triggers
CREATE TRIGGER update_playoffs_updated_at 
    BEFORE UPDATE ON playoffs 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_playoff_participants_updated_at 
    BEFORE UPDATE ON playoff_participants 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_season_summary_updated_at 
    BEFORE UPDATE ON season_summary 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();