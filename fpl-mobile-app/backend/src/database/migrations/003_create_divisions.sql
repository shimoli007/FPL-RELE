-- Migration: 003_create_divisions.sql
-- Description: Create divisions within league systems

CREATE TYPE division_tier AS ENUM ('premier', 'championship', 'league_one', 'league_two', 'conference');

CREATE TABLE divisions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    league_system_id UUID NOT NULL REFERENCES league_systems(id) ON DELETE CASCADE,
    season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    tier division_tier NOT NULL,
    tier_number INTEGER NOT NULL, -- 1 = highest tier (Premier), 2 = second tier, etc.
    division_number INTEGER NOT NULL, -- Multiple divisions per tier (e.g., League One A, League One B)
    max_participants INTEGER DEFAULT 20,
    current_participants INTEGER DEFAULT 0,
    promotion_spots INTEGER DEFAULT 3,
    relegation_spots INTEGER DEFAULT 3,
    playoff_spots INTEGER DEFAULT 0, -- For promotion playoffs
    is_top_tier BOOLEAN DEFAULT false,
    is_bottom_tier BOOLEAN DEFAULT false,
    prize_pool DECIMAL(10,2) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(league_system_id, season_id, tier_number, division_number)
);

-- Division standings for tracking performance within divisions
CREATE TABLE division_standings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    division_id UUID NOT NULL REFERENCES divisions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
    position INTEGER,
    points INTEGER DEFAULT 0,
    total_score INTEGER DEFAULT 0, -- Sum of all FPL gameweek scores
    gameweeks_played INTEGER DEFAULT 0,
    average_score DECIMAL(6,2) DEFAULT 0,
    highest_score INTEGER DEFAULT 0,
    lowest_score INTEGER DEFAULT 0,
    captain_points INTEGER DEFAULT 0,
    bench_points INTEGER DEFAULT 0,
    transfers_made INTEGER DEFAULT 0,
    transfer_cost INTEGER DEFAULT 0,
    chips_used JSONB DEFAULT '[]',
    form JSONB DEFAULT '[]', -- Last 5 gameweek scores
    status VARCHAR(20) DEFAULT 'active', -- active, promoted, relegated, playoff
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(division_id, user_id, season_id)
);

-- Gameweek scores for detailed tracking
CREATE TABLE gameweek_scores (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    standing_id UUID NOT NULL REFERENCES division_standings(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    division_id UUID NOT NULL REFERENCES divisions(id) ON DELETE CASCADE,
    season_id UUID NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
    gameweek INTEGER NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    total_points INTEGER, -- Running total
    transfers_made INTEGER DEFAULT 0,
    transfer_cost INTEGER DEFAULT 0,
    captain_points INTEGER DEFAULT 0,
    vice_captain_points INTEGER DEFAULT 0,
    bench_points INTEGER DEFAULT 0,
    chip_used VARCHAR(50), -- wildcard, freehit, triple_captain, bench_boost
    team_value DECIMAL(8,2),
    bank_balance DECIMAL(6,2),
    overall_rank INTEGER,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(user_id, season_id, gameweek)
);

-- Create indexes
CREATE INDEX idx_divisions_league_system ON divisions(league_system_id);
CREATE INDEX idx_divisions_season ON divisions(season_id);
CREATE INDEX idx_divisions_tier ON divisions(tier_number);
CREATE INDEX idx_divisions_tier_division ON divisions(tier_number, division_number);

CREATE INDEX idx_standings_division ON division_standings(division_id);
CREATE INDEX idx_standings_user ON division_standings(user_id);
CREATE INDEX idx_standings_season ON division_standings(season_id);
CREATE INDEX idx_standings_position ON division_standings(position);
CREATE INDEX idx_standings_points ON division_standings(points DESC);

CREATE INDEX idx_gameweek_scores_standing ON gameweek_scores(standing_id);
CREATE INDEX idx_gameweek_scores_user_season ON gameweek_scores(user_id, season_id);
CREATE INDEX idx_gameweek_scores_gameweek ON gameweek_scores(gameweek);
CREATE INDEX idx_gameweek_scores_division_gameweek ON gameweek_scores(division_id, gameweek);

-- Create triggers
CREATE TRIGGER update_divisions_updated_at 
    BEFORE UPDATE ON divisions 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_division_standings_updated_at 
    BEFORE UPDATE ON division_standings 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();