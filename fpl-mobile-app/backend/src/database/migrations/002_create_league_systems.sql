-- Migration: 002_create_league_systems.sql
-- Description: Create league systems for promotion/relegation structure

CREATE TYPE league_status AS ENUM ('active', 'completed', 'cancelled', 'draft');
CREATE TYPE season_status AS ENUM ('upcoming', 'active', 'completed');

CREATE TABLE league_systems (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    max_participants INTEGER NOT NULL DEFAULT 200,
    current_participants INTEGER DEFAULT 0,
    divisions_count INTEGER NOT NULL DEFAULT 10,
    promotion_spots INTEGER DEFAULT 3,
    relegation_spots INTEGER DEFAULT 3,
    season_start_date DATE,
    season_end_date DATE,
    status league_status DEFAULT 'draft',
    is_public BOOLEAN DEFAULT true,
    join_code VARCHAR(10) UNIQUE,
    entry_fee DECIMAL(10,2) DEFAULT 0,
    prize_pool DECIMAL(12,2) DEFAULT 0,
    rules JSONB DEFAULT '{}',
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Seasons table to track multiple seasons within a league system
CREATE TABLE seasons (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    league_system_id UUID NOT NULL REFERENCES league_systems(id) ON DELETE CASCADE,
    season_number INTEGER NOT NULL,
    name VARCHAR(255),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status season_status DEFAULT 'upcoming',
    fpl_season_start INTEGER, -- FPL gameweek when season starts
    fpl_season_end INTEGER,   -- FPL gameweek when season ends
    is_current BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(league_system_id, season_number),
    UNIQUE(league_system_id, is_current) WHERE is_current = true
);

-- Create indexes
CREATE INDEX idx_league_systems_owner ON league_systems(owner_id);
CREATE INDEX idx_league_systems_status ON league_systems(status);
CREATE INDEX idx_league_systems_public ON league_systems(is_public);
CREATE INDEX idx_league_systems_join_code ON league_systems(join_code);

CREATE INDEX idx_seasons_league_system ON seasons(league_system_id);
CREATE INDEX idx_seasons_status ON seasons(status);
CREATE INDEX idx_seasons_current ON seasons(is_current);
CREATE INDEX idx_seasons_dates ON seasons(start_date, end_date);

-- Create triggers for updated_at
CREATE TRIGGER update_league_systems_updated_at 
    BEFORE UPDATE ON league_systems 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_seasons_updated_at 
    BEFORE UPDATE ON seasons 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();