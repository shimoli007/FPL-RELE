-- Seed data for achievements system
-- This will populate the achievements table with initial achievement definitions

INSERT INTO achievements (name, description, category, rarity, points, conditions, icon_url, badge_color, unlock_message) VALUES

-- PROMOTION ACHIEVEMENTS
('First Steps', 'Get promoted from the bottom division for the first time', 'promotion', 'common', 10, 
 '{"type": "first_promotion", "from_tier": 5}', '/icons/achievements/first-promotion.svg', '#22c55e', 
 'Congratulations! You''ve earned your first promotion!'),

('Rising Star', 'Get promoted 3 times in your FPL career', 'promotion', 'rare', 25, 
 '{"type": "total_promotions", "count": 3}', '/icons/achievements/rising-star.svg', '#3b82f6', 
 'You''re on the rise! Keep climbing those divisions!'),

('Elite Climber', 'Get promoted 10 times in your FPL career', 'promotion', 'epic', 50, 
 '{"type": "total_promotions", "count": 10}', '/icons/achievements/elite-climber.svg', '#8b5cf6', 
 'An elite climber! You know how to move up the ranks!'),

('Promotion Machine', 'Get promoted 25 times in your FPL career', 'promotion', 'legendary', 100, 
 '{"type": "total_promotions", "count": 25}', '/icons/achievements/promotion-machine.svg', '#f59e0b', 
 'Incredible! You''re a promotion machine!'),

('Top Flight', 'Reach the Premier Division', 'promotion', 'epic', 75, 
 '{"type": "reach_tier", "tier": 1}', '/icons/achievements/top-flight.svg', '#ef4444', 
 'Welcome to the Premier Division! You''ve reached the top!'),

('Back to Back', 'Get promoted in consecutive seasons', 'promotion', 'rare', 30, 
 '{"type": "consecutive_promotions", "count": 2}', '/icons/achievements/back-to-back.svg', '#10b981', 
 'Back-to-back promotions! You''re unstoppable!'),

-- PERFORMANCE ACHIEVEMENTS
('Century Maker', 'Score 100+ points in a single gameweek', 'performance', 'rare', 20, 
 '{"type": "gameweek_score", "min_score": 100}', '/icons/achievements/century.svg', '#06b6d4', 
 'What a gameweek! 100+ points is incredible!'),

('Double Century', 'Score 200+ points in a single gameweek', 'performance', 'legendary', 75, 
 '{"type": "gameweek_score", "min_score": 200}', '/icons/achievements/double-century.svg', '#dc2626', 
 'Legendary performance! 200+ points is extraordinary!'),

('Consistent Performer', 'Score 70+ points for 5 consecutive gameweeks', 'performance', 'epic', 40, 
 '{"type": "consecutive_scores", "min_score": 70, "count": 5}', '/icons/achievements/consistent.svg', '#7c3aed', 
 'Consistency is key! 5 weeks of 70+ points!'),

('Season Champion', 'Finish 1st in your division', 'performance', 'rare', 35, 
 '{"type": "division_position", "position": 1}', '/icons/achievements/champion.svg', '#fbbf24', 
 'Division Champion! You finished at the top!'),

('Perfect Start', 'Win your first 5 gameweeks of a season', 'performance', 'epic', 45, 
 '{"type": "perfect_start", "wins": 5}', '/icons/achievements/perfect-start.svg', '#34d399', 
 'Perfect start to the season! 5 wins in a row!'),

-- CONSISTENCY ACHIEVEMENTS  
('Iron Man', 'Play every gameweek in a season without missing', 'consistency', 'common', 15, 
 '{"type": "full_season", "missed_gameweeks": 0}', '/icons/achievements/iron-man.svg', '#6b7280', 
 'Iron Man! You played every single gameweek!'),

('Triple Captain Master', 'Use Triple Captain chip and score 50+ points', 'consistency', 'rare', 25, 
 '{"type": "chip_success", "chip": "triple_captain", "min_points": 50}', '/icons/achievements/triple-captain.svg', '#f97316', 
 'Master timing! Your Triple Captain brought home the points!'),

('Wildcard Wizard', 'Gain 30+ points the gameweek after using Wildcard', 'consistency', 'rare', 25, 
 '{"type": "wildcard_success", "min_gain": 30}', '/icons/achievements/wildcard.svg', '#8b5cf6', 
 'Wildcard Wizard! Your team overhaul paid off!'),

('Steady Eddie', 'Have an average score of 65+ over a full season', 'consistency', 'epic', 50, 
 '{"type": "season_average", "min_average": 65}', '/icons/achievements/steady.svg', '#059669', 
 'Steady Eddie! Consistent high performance all season!'),

-- SOCIAL ACHIEVEMENTS
('League Creator', 'Create your first league system', 'social', 'common', 10, 
 '{"type": "create_league", "count": 1}', '/icons/achievements/creator.svg', '#0d9488', 
 'Welcome to league management! You''ve created your first league!'),

('Community Builder', 'Have 50+ members join your league', 'social', 'rare', 30, 
 '{"type": "league_members", "count": 50}', '/icons/achievements/community.svg', '#7c2d12', 
 'Community Builder! Your league is thriving with 50+ members!'),

('Referee', 'Moderate a league for a full season', 'social', 'rare', 25, 
 '{"type": "moderate_season", "role": "moderator"}', '/icons/achievements/referee.svg', '#374151', 
 'Great moderation! You kept the league running smoothly!'),

('Inviter', 'Successfully invite 10 friends to join FPL leagues', 'social', 'common', 15, 
 '{"type": "successful_invites", "count": 10}', '/icons/achievements/inviter.svg', '#be123c', 
 'Great networking! 10 successful invitations!'),

-- MILESTONE ACHIEVEMENTS
('Veteran', 'Complete 5 seasons', 'milestone', 'rare', 30, 
 '{"type": "seasons_completed", "count": 5}', '/icons/achievements/veteran.svg', '#92400e', 
 'FPL Veteran! 5 seasons of experience under your belt!'),

('Legend', 'Complete 10 seasons', 'milestone', 'epic', 60, 
 '{"type": "seasons_completed", "count": 10}', '/icons/achievements/legend.svg', '#7c2d12', 
 'FPL Legend! A decade of Fantasy Premier League!'),

('Points Milestone', 'Accumulate 10,000 total points across all seasons', 'milestone', 'epic', 50, 
 '{"type": "total_points", "count": 10000}', '/icons/achievements/milestone.svg', '#1e40af', 
 'Incredible milestone! 10,000 total points scored!'),

('Early Adopter', 'Join within the first month of launch', 'milestone', 'legendary', 100, 
 '{"type": "early_adopter", "cutoff_date": "2024-02-01"}', '/icons/achievements/early-adopter.svg', '#991b1b', 
 'Early Adopter! Thanks for being part of our journey from the start!'),

-- SPECIAL ACHIEVEMENTS  
('Comeback Kid', 'Finish in top 3 after being in relegation zone with 5 gameweeks left', 'special', 'epic', 55, 
 '{"type": "comeback", "from_position": "relegation", "to_position": 3, "gameweeks_left": 5}', '/icons/achievements/comeback.svg', '#dc2626', 
 'What a comeback! From relegation zone to top 3!'),

('Giant Killer', 'Finish above someone who was in a higher tier the previous season', 'special', 'rare', 35, 
 '{"type": "giant_killer", "requirement": "finish_above_higher_tier"}', '/icons/achievements/giant-killer.svg', '#b45309', 
 'Giant Killer! You beat someone from a higher division!'),

('Lucky 7', 'Score exactly 77 points in a gameweek', 'special', 'rare', 20, 
 '{"type": "exact_score", "score": 77}', '/icons/achievements/lucky-7.svg', '#16a34a', 
 'Lucky 7! Exactly 77 points - what are the odds!'),

('Captain Fantastic', 'Have your captain score 25+ points in 3 consecutive gameweeks', 'special', 'epic', 45, 
 '{"type": "captain_streak", "min_points": 25, "consecutive": 3}', '/icons/achievements/captain-fantastic.svg', '#c2410c', 
 'Captain Fantastic! Your captaincy choices are on fire!'),

('Perfect 10', 'Have 10 players score points in a single gameweek', 'special', 'rare', 30, 
 '{"type": "all_players_score", "count": 10}', '/icons/achievements/perfect-10.svg', '#0369a1', 
 'Perfect 10! Every single player in your team scored!'),

('Clean Sheet King', 'Get 5 clean sheets from defenders in one gameweek', 'special', 'legendary', 80, 
 '{"type": "clean_sheets", "position": "defender", "count": 5, "gameweek": 1}', '/icons/achievements/clean-sheet.svg', '#065f46', 
 'Clean Sheet King! 5 defensive clean sheets in one week!');

-- Insert notification templates
INSERT INTO notification_templates (type, title_template, message_template, variables) VALUES
('promotion', 'Congratulations! 🎉', 'You''ve been promoted to {{division_name}}! Well done on finishing {{position}} in {{previous_division}}.', '["division_name", "position", "previous_division"]'),
('relegation', 'Season Update', 'You''ve been relegated to {{division_name}}. Don''t worry, this is your chance for a comeback in {{season_name}}!', '["division_name", "season_name"]'),
('achievement_unlocked', 'Achievement Unlocked! 🏆', 'Congratulations! You''ve unlocked the "{{achievement_name}}" achievement worth {{points}} points!', '["achievement_name", "points"]'),
('league_invitation', 'League Invitation', '{{inviter_name}} has invited you to join {{league_name}}. Click to accept!', '["inviter_name", "league_name"]'),
('season_start', 'New Season Starting! ⚽', 'The new season of {{league_name}} starts today. Good luck!', '["league_name"]'),
('season_end', 'Season Complete', 'Season {{season_name}} has ended. Check out the final standings and promotion/relegation results!', '["season_name"]'),
('gameweek_reminder', 'Gameweek Deadline Soon! ⏰', 'Don''t forget to set your team for Gameweek {{gameweek}}. Deadline is {{deadline}}.', '["gameweek", "deadline"]'),
('playoff_qualification', 'Playoff Qualification! 🔥', 'You''ve qualified for the {{playoff_type}} playoffs! The battle begins in Gameweek {{start_gameweek}}.', '["playoff_type", "start_gameweek"]');