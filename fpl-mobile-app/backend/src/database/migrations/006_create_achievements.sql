-- Migration: 006_create_achievements.sql
-- Description: Achievement system for gamification

CREATE TYPE achievement_category AS ENUM ('promotion', 'performance', 'consistency', 'social', 'milestone', 'special');
CREATE TYPE achievement_rarity AS ENUM ('common', 'rare', 'epic', 'legendary');

-- Achievement definitions
CREATE TABLE achievements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL UNIQUE,
    description TEXT NOT NULL,
    category achievement_category NOT NULL,
    rarity achievement_rarity DEFAULT 'common',
    icon_url TEXT,
    badge_color VARCHAR(7), -- Hex color code
    points INTEGER DEFAULT 0, -- Achievement points awarded
    conditions JSONB NOT NULL, -- Conditions to unlock achievement
    is_active BOOLEAN DEFAULT true,
    is_secret BOOLEAN DEFAULT false, -- Hidden until unlocked
    unlock_message TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- User achievements
CREATE TABLE user_achievements (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    achievement_id UUID NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
    league_system_id UUID REFERENCES league_systems(id) ON DELETE CASCADE, -- Achievement earned in specific league
    season_id UUID REFERENCES seasons(id) ON DELETE CASCADE, -- Achievement earned in specific season
    progress JSONB DEFAULT '{}', -- Progress towards achievement
    unlocked_at TIMESTAMP,
    is_unlocked BOOLEAN DEFAULT false,
    context JSONB DEFAULT '{}', -- Additional context about how it was earned
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(user_id, achievement_id, league_system_id, season_id)
);

-- Achievement progress tracking
CREATE TABLE achievement_progress (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    achievement_id UUID NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
    league_system_id UUID REFERENCES league_systems(id) ON DELETE CASCADE,
    season_id UUID REFERENCES seasons(id) ON DELETE CASCADE,
    current_value INTEGER DEFAULT 0,
    target_value INTEGER NOT NULL,
    data JSONB DEFAULT '{}', -- Additional tracking data
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(user_id, achievement_id, league_system_id, season_id)
);

-- User profiles with achievement stats
CREATE TABLE user_profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    display_name VARCHAR(100),
    bio TEXT,
    location VARCHAR(255),
    favorite_team VARCHAR(100),
    total_achievement_points INTEGER DEFAULT 0,
    achievements_count INTEGER DEFAULT 0,
    common_achievements INTEGER DEFAULT 0,
    rare_achievements INTEGER DEFAULT 0,
    epic_achievements INTEGER DEFAULT 0,
    legendary_achievements INTEGER DEFAULT 0,
    first_promotion_date DATE,
    total_promotions INTEGER DEFAULT 0,
    total_relegations INTEGER DEFAULT 0,
    highest_tier_reached INTEGER,
    seasons_played INTEGER DEFAULT 0,
    is_public BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Leaderboards
CREATE TABLE achievement_leaderboards (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    league_system_id UUID REFERENCES league_systems(id) ON DELETE CASCADE,
    season_id UUID REFERENCES seasons(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    total_points INTEGER DEFAULT 0,
    achievements_count INTEGER DEFAULT 0,
    rank_position INTEGER,
    last_calculated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(league_system_id, season_id, user_id)
);

-- Create indexes
CREATE INDEX idx_achievements_category ON achievements(category);
CREATE INDEX idx_achievements_rarity ON achievements(rarity);
CREATE INDEX idx_achievements_active ON achievements(is_active);
CREATE INDEX idx_achievements_secret ON achievements(is_secret);

CREATE INDEX idx_user_achievements_user ON user_achievements(user_id);
CREATE INDEX idx_user_achievements_achievement ON user_achievements(achievement_id);
CREATE INDEX idx_user_achievements_league ON user_achievements(league_system_id);
CREATE INDEX idx_user_achievements_season ON user_achievements(season_id);
CREATE INDEX idx_user_achievements_unlocked ON user_achievements(is_unlocked);
CREATE INDEX idx_user_achievements_unlocked_at ON user_achievements(unlocked_at);

CREATE INDEX idx_achievement_progress_user ON achievement_progress(user_id);
CREATE INDEX idx_achievement_progress_achievement ON achievement_progress(achievement_id);
CREATE INDEX idx_achievement_progress_league ON achievement_progress(league_system_id);
CREATE INDEX idx_achievement_progress_updated ON achievement_progress(last_updated);

CREATE INDEX idx_user_profiles_user ON user_profiles(user_id);
CREATE INDEX idx_user_profiles_points ON user_profiles(total_achievement_points DESC);
CREATE INDEX idx_user_profiles_achievements ON user_profiles(achievements_count DESC);
CREATE INDEX idx_user_profiles_public ON user_profiles(is_public);

CREATE INDEX idx_leaderboards_league ON achievement_leaderboards(league_system_id);
CREATE INDEX idx_leaderboards_season ON achievement_leaderboards(season_id);
CREATE INDEX idx_leaderboards_user ON achievement_leaderboards(user_id);
CREATE INDEX idx_leaderboards_rank ON achievement_leaderboards(rank_position);
CREATE INDEX idx_leaderboards_points ON achievement_leaderboards(total_points DESC);

-- Create triggers
CREATE TRIGGER update_achievements_updated_at 
    BEFORE UPDATE ON achievements 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_achievements_updated_at 
    BEFORE UPDATE ON user_achievements 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_profiles_updated_at 
    BEFORE UPDATE ON user_profiles 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();