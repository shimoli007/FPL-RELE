-- Sample data for testing and demonstration
-- This creates sample users, leagues, and test data

-- Create sample users
INSERT INTO users (id, email, username, first_name, last_name, fpl_team_id, fpl_team_name) VALUES
(uuid_generate_v4(), 'john.doe@example.com', 'johndoe', 'John', 'Doe', 12345, 'John''s Superstars'),
(uuid_generate_v4(), 'jane.smith@example.com', 'janesmith', 'Jane', 'Smith', 23456, 'Smith''s Warriors'),
(uuid_generate_v4(), 'mike.wilson@example.com', 'mikewilson', 'Mike', 'Wilson', 34567, 'Wilson FC'),
(uuid_generate_v4(), 'sarah.jones@example.com', 'sarahjones', 'Sarah', 'Jones', 45678, 'Jones United'),
(uuid_generate_v4(), 'david.brown@example.com', 'davidbrown', 'David', 'Brown', 56789, 'Brown''s Brigade'),
(uuid_generate_v4(), 'emma.taylor@example.com', 'emmataylor', 'Emma', 'Taylor', 67890, 'Taylor''s Team'),
(uuid_generate_v4(), 'alex.johnson@example.com', 'alexjohnson', 'Alex', 'Johnson', 78901, 'Johnson''s Giants'),
(uuid_generate_v4(), 'lisa.davis@example.com', 'lisadavis', 'Lisa', 'Davis', 89012, 'Davis Dynamos'),
(uuid_generate_v4(), 'chris.miller@example.com', 'chrismiller', 'Chris', 'Miller', 90123, 'Miller''s Marvels'),
(uuid_generate_v4(), 'amy.garcia@example.com', 'amygarcia', 'Amy', 'Garcia', 01234, 'Garcia Galaxy'),
-- Add more users for fuller leagues
(uuid_generate_v4(), 'tom.anderson@example.com', 'tomanderson', 'Tom', 'Anderson', 11111, 'Anderson''s Army'),
(uuid_generate_v4(), 'kate.martinez@example.com', 'katemartinez', 'Kate', 'Martinez', 22222, 'Martinez Magic'),
(uuid_generate_v4(), 'ryan.rodriguez@example.com', 'ryanrodriguez', 'Ryan', 'Rodriguez', 33333, 'Rodriguez Rovers'),
(uuid_generate_v4(), 'nicole.lee@example.com', 'nicolelee', 'Nicole', 'Lee', 44444, 'Lee''s Legends'),
(uuid_generate_v4(), 'jason.clark@example.com', 'jasonclark', 'Jason', 'Clark', 55555, 'Clark''s Crushers'),
(uuid_generate_v4(), 'megan.lewis@example.com', 'meganlewis', 'Megan', 'Lewis', 66666, 'Lewis Lions'),
(uuid_generate_v4(), 'kevin.walker@example.com', 'kevinwalker', 'Kevin', 'Walker', 77777, 'Walker Warriors'),
(uuid_generate_v4(), 'stephanie.hall@example.com', 'stephaniehall', 'Stephanie', 'Hall', 88888, 'Hall Heroes'),
(uuid_generate_v4(), 'daniel.allen@example.com', 'danielallen', 'Daniel', 'Allen', 99999, 'Allen Aces'),
(uuid_generate_v4(), 'rachel.young@example.com', 'rachelyoung', 'Rachel', 'Young', 10101, 'Young Yellows');

-- Create sample league system
WITH sample_league AS (
  INSERT INTO league_systems (
    id, name, description, owner_id, max_participants, divisions_count,
    promotion_spots, relegation_spots, status, is_public, join_code
  ) 
  SELECT 
    uuid_generate_v4() as id,
    'Premier FPL Championship' as name,
    'A competitive FPL league with promotion/relegation system. Battle your way to the top division!' as description,
    u.id as owner_id,
    100 as max_participants,
    5 as divisions_count,
    3 as promotion_spots,
    3 as relegation_spots,
    'active' as status,
    true as is_public,
    'PREMIER2024' as join_code
  FROM users u WHERE u.username = 'johndoe'
  RETURNING id, owner_id
),

-- Create current season
sample_season AS (
  INSERT INTO seasons (
    id, league_system_id, season_number, name, start_date, end_date, 
    status, fpl_season_start, fpl_season_end, is_current
  )
  SELECT 
    uuid_generate_v4() as id,
    sl.id as league_system_id,
    1 as season_number,
    '2023/24 Season' as name,
    '2023-08-12' as start_date,
    '2024-05-28' as end_date,
    'active' as status,
    1 as fpl_season_start,
    38 as fpl_season_end,
    true as is_current
  FROM sample_league sl
  RETURNING id, league_system_id
),

-- Create divisions
sample_divisions AS (
  INSERT INTO divisions (
    id, league_system_id, season_id, name, tier, tier_number, division_number,
    max_participants, promotion_spots, relegation_spots, is_top_tier, is_bottom_tier
  )
  SELECT 
    uuid_generate_v4() as id,
    ss.league_system_id,
    ss.id as season_id,
    div_data.name,
    div_data.tier,
    div_data.tier_number,
    div_data.division_number,
    20 as max_participants,
    CASE WHEN div_data.tier_number = 5 THEN 0 ELSE 3 END as promotion_spots,
    CASE WHEN div_data.tier_number = 1 THEN 0 ELSE 3 END as relegation_spots,
    div_data.tier_number = 1 as is_top_tier,
    div_data.tier_number = 5 as is_bottom_tier
  FROM sample_season ss
  CROSS JOIN (
    VALUES 
      ('Premier Division', 'premier', 1, 1),
      ('Championship', 'championship', 2, 1), 
      ('League One', 'league_one', 3, 1),
      ('League Two', 'league_two', 4, 1),
      ('Conference', 'conference', 5, 1)
  ) AS div_data(name, tier, tier_number, division_number)
  RETURNING id, name, tier_number, season_id, league_system_id
)

-- Create league memberships for all sample users
INSERT INTO league_memberships (league_system_id, user_id, status, joined_at)
SELECT DISTINCT
  sd.league_system_id,
  u.id as user_id,
  'active' as status,
  CURRENT_TIMESTAMP - INTERVAL '30 days' as joined_at
FROM sample_divisions sd
CROSS JOIN users u
LIMIT 20;

-- Create division standings with sample data
WITH user_divisions AS (
  SELECT 
    u.id as user_id,
    u.username,
    sd.id as division_id,
    sd.season_id,
    sd.tier_number,
    ROW_NUMBER() OVER (PARTITION BY sd.id ORDER BY RANDOM()) as user_order
  FROM users u
  CROSS JOIN sample_divisions sd
  WHERE u.id IN (SELECT user_id FROM league_memberships WHERE league_system_id = sd.league_system_id)
),
filtered_user_divisions AS (
  SELECT *
  FROM user_divisions
  WHERE user_order <= 4  -- 4 users per division
)

INSERT INTO division_standings (
  division_id, user_id, season_id, position, points, total_score, 
  gameweeks_played, average_score, highest_score, lowest_score
)
SELECT 
  fud.division_id,
  fud.user_id,
  fud.season_id,
  ROW_NUMBER() OVER (PARTITION BY fud.division_id ORDER BY RANDOM()) as position,
  -- Generate realistic points (higher for better divisions)
  (2200 - (fud.tier_number * 200) + (RANDOM() * 300)::INTEGER) as points,
  (2200 - (fud.tier_number * 200) + (RANDOM() * 300)::INTEGER) as total_score,
  25 as gameweeks_played,
  (88 - (fud.tier_number * 5) + (RANDOM() * 15))::DECIMAL(6,2) as average_score,
  (140 - (fud.tier_number * 10) + (RANDOM() * 20)::INTEGER) as highest_score,
  (45 + (RANDOM() * 15)::INTEGER) as lowest_score
FROM filtered_user_divisions fud;

-- Create sample gameweek scores for the last 5 gameweeks
WITH recent_standings AS (
  SELECT ds.*, u.username
  FROM division_standings ds
  JOIN users u ON ds.user_id = u.id
)
INSERT INTO gameweek_scores (
  standing_id, user_id, division_id, season_id, gameweek, points, 
  total_points, transfers_made, transfer_cost, captain_points
)
SELECT 
  rs.id as standing_id,
  rs.user_id,
  rs.division_id,
  rs.season_id,
  gw.gameweek,
  (50 + (RANDOM() * 50)::INTEGER) as points,
  -- Running total
  NULL as total_points,
  CASE WHEN RANDOM() < 0.3 THEN (RANDOM() * 3)::INTEGER ELSE 0 END as transfers_made,
  CASE WHEN RANDOM() < 0.3 THEN (RANDOM() * 12)::INTEGER ELSE 0 END as transfer_cost,
  (8 + (RANDOM() * 15)::INTEGER) as captain_points
FROM recent_standings rs
CROSS JOIN (VALUES (21), (22), (23), (24), (25)) AS gw(gameweek);

-- Create user profiles for sample users
INSERT INTO user_profiles (
  user_id, display_name, bio, favorite_team, total_achievement_points,
  achievements_count, total_promotions, total_relegations, highest_tier_reached, seasons_played
)
SELECT 
  u.id,
  u.first_name || ' ' || u.last_name as display_name,
  'FPL enthusiast competing in the Premier FPL Championship league system.' as bio,
  CASE (RANDOM() * 6)::INTEGER
    WHEN 0 THEN 'Arsenal'
    WHEN 1 THEN 'Chelsea'
    WHEN 2 THEN 'Liverpool'
    WHEN 3 THEN 'Manchester City'
    WHEN 4 THEN 'Manchester United'
    WHEN 5 THEN 'Tottenham'
    ELSE 'Arsenal'
  END as favorite_team,
  (RANDOM() * 500)::INTEGER as total_achievement_points,
  (RANDOM() * 15)::INTEGER as achievements_count,
  (RANDOM() * 5)::INTEGER as total_promotions,
  (RANDOM() * 3)::INTEGER as total_relegations,
  (1 + (RANDOM() * 4)::INTEGER) as highest_tier_reached,
  1 as seasons_played
FROM users u;

-- Award some sample achievements
WITH random_achievements AS (
  SELECT 
    a.id as achievement_id,
    u.id as user_id,
    sl.id as league_system_id,
    ss.id as season_id
  FROM achievements a
  CROSS JOIN users u
  CROSS JOIN (SELECT id FROM league_systems LIMIT 1) sl
  CROSS JOIN (SELECT id FROM seasons WHERE is_current = true LIMIT 1) ss
  WHERE RANDOM() < 0.1  -- 10% chance each user gets each achievement
)
INSERT INTO user_achievements (
  user_id, achievement_id, league_system_id, season_id, 
  is_unlocked, unlocked_at, context
)
SELECT 
  ra.user_id,
  ra.achievement_id,
  ra.league_system_id,
  ra.season_id,
  true as is_unlocked,
  CURRENT_TIMESTAMP - (RANDOM() * INTERVAL '30 days') as unlocked_at,
  '{"method": "sample_data"}' as context
FROM random_achievements ra
LIMIT 50;  -- Limit to reasonable number

-- Create some sample notifications
INSERT INTO notifications (
  user_id, type, title, message, priority, league_system_id, season_id, created_at
)
SELECT 
  u.id as user_id,
  'season_start' as type,
  'Welcome to the Premier FPL Championship!' as title,
  'The 2023/24 season has begun! Good luck in your division and may the best manager win!' as message,
  'normal' as priority,
  ls.id as league_system_id,
  s.id as season_id,
  CURRENT_TIMESTAMP - INTERVAL '30 days' as created_at
FROM users u
CROSS JOIN league_systems ls
CROSS JOIN seasons s
WHERE s.is_current = true
LIMIT 20;