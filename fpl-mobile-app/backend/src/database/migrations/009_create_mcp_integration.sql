-- Migration: Create MCP Integration Tables
-- Description: Tables to track MCP server interactions and subscriptions

-- MCP Requests Log - Track all requests to MCP server
CREATE TABLE mcp_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  method VARCHAR(10) NOT NULL DEFAULT 'GET',
  request_data JSONB,
  response_data JSONB,
  status_code INTEGER,
  response_time_ms INTEGER,
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Indexes for performance
  INDEX idx_mcp_requests_user_id (user_id),
  INDEX idx_mcp_requests_endpoint (endpoint),
  INDEX idx_mcp_requests_created_at (created_at),
  INDEX idx_mcp_requests_status_code (status_code)
);

-- MCP Subscriptions - Track user subscriptions to real-time updates
CREATE TABLE mcp_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subscription_type VARCHAR(50) NOT NULL,
  subscription_data JSONB NOT NULL DEFAULT '{}',
  mcp_subscription_id TEXT, -- ID from MCP server
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP WITH TIME ZONE,
  
  -- Ensure user can't have duplicate active subscriptions of same type
  UNIQUE(user_id, subscription_type, is_active) WHERE is_active = true,
  
  -- Indexes
  INDEX idx_mcp_subscriptions_user_id (user_id),
  INDEX idx_mcp_subscriptions_type (subscription_type),
  INDEX idx_mcp_subscriptions_active (is_active),
  INDEX idx_mcp_subscriptions_expires_at (expires_at)
);

-- MCP Cache - Cache responses from MCP server
CREATE TABLE mcp_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cache_key VARCHAR(255) NOT NULL UNIQUE,
  data JSONB NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  accessed_count INTEGER DEFAULT 0,
  last_accessed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Indexes
  INDEX idx_mcp_cache_key (cache_key),
  INDEX idx_mcp_cache_expires_at (expires_at),
  INDEX idx_mcp_cache_accessed_count (accessed_count)
);

-- AI Recommendations History - Track AI recommendations provided to users
CREATE TABLE ai_recommendations_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recommendation_type VARCHAR(50) NOT NULL, -- 'transfer', 'captain', 'differential', etc.
  gameweek INTEGER,
  fpl_team_id INTEGER,
  recommendation_data JSONB NOT NULL,
  confidence_score DECIMAL(3,2), -- 0.00 to 1.00
  user_feedback VARCHAR(20), -- 'accepted', 'rejected', 'modified'
  actual_outcome JSONB, -- Track if recommendation was successful
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  feedback_at TIMESTAMP WITH TIME ZONE,
  
  -- Indexes
  INDEX idx_ai_recs_user_id (user_id),
  INDEX idx_ai_recs_type (recommendation_type),
  INDEX idx_ai_recs_gameweek (gameweek),
  INDEX idx_ai_recs_created_at (created_at),
  INDEX idx_ai_recs_feedback (user_feedback)
);

-- User Preferences - Extended preferences for AI and notifications
CREATE TABLE user_preferences_extended (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  
  -- AI Preferences
  ai_enabled BOOLEAN DEFAULT true,
  ai_risk_level VARCHAR(20) DEFAULT 'medium', -- 'conservative', 'medium', 'aggressive'
  ai_formation_preference VARCHAR(10), -- '3-4-3', '3-5-2', etc.
  ai_budget_strategy VARCHAR(20) DEFAULT 'balanced', -- 'conservative', 'balanced', 'aggressive'
  ai_differential_threshold INTEGER DEFAULT 5, -- ownership % threshold
  
  -- Real-time Update Preferences
  realtime_price_changes BOOLEAN DEFAULT true,
  realtime_deadline_alerts BOOLEAN DEFAULT true,
  realtime_gameweek_updates BOOLEAN DEFAULT true,
  realtime_league_updates BOOLEAN DEFAULT true,
  realtime_ai_recommendations BOOLEAN DEFAULT false,
  
  -- Mobile App Preferences
  theme VARCHAR(20) DEFAULT 'system', -- 'light', 'dark', 'system'
  language VARCHAR(10) DEFAULT 'en',
  currency VARCHAR(3) DEFAULT 'USD',
  timezone VARCHAR(50),
  
  -- Data Usage Preferences
  auto_sync_enabled BOOLEAN DEFAULT true,
  wifi_only_sync BOOLEAN DEFAULT false,
  background_refresh BOOLEAN DEFAULT true,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- User Sessions - Track user sessions for analytics and security
CREATE TABLE user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_token_hash VARCHAR(255) NOT NULL,
  device_info JSONB,
  ip_address INET,
  user_agent TEXT,
  platform VARCHAR(20), -- 'mobile', 'web', 'desktop'
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  last_activity_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMP WITH TIME ZONE,
  ended_at TIMESTAMP WITH TIME ZONE,
  
  -- Indexes
  INDEX idx_user_sessions_user_id (user_id),
  INDEX idx_user_sessions_token_hash (session_token_hash),
  INDEX idx_user_sessions_active (is_active),
  INDEX idx_user_sessions_expires_at (expires_at),
  INDEX idx_user_sessions_last_activity (last_activity_at)
);

-- API Usage Tracking - Track API usage for rate limiting and analytics
CREATE TABLE api_usage_tracking (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  ip_address INET,
  endpoint TEXT NOT NULL,
  method VARCHAR(10) NOT NULL,
  status_code INTEGER NOT NULL,
  response_time_ms INTEGER,
  user_agent TEXT,
  request_size_bytes INTEGER,
  response_size_bytes INTEGER,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Partitioning by date for performance
  PARTITION BY RANGE (created_at)
);

-- Create partitions for API usage tracking (monthly partitions)
CREATE TABLE api_usage_tracking_y2024m01 PARTITION OF api_usage_tracking
  FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');
  
CREATE TABLE api_usage_tracking_y2024m02 PARTITION OF api_usage_tracking
  FOR VALUES FROM ('2024-02-01') TO ('2024-03-01');

-- Add more partitions as needed...

-- User Activity Log - Detailed activity tracking
CREATE TABLE user_activity_detailed (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  activity_type VARCHAR(50) NOT NULL,
  activity_data JSONB NOT NULL DEFAULT '{}',
  ip_address INET,
  user_agent TEXT,
  session_id UUID REFERENCES user_sessions(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Indexes
  INDEX idx_user_activity_user_id (user_id),
  INDEX idx_user_activity_type (activity_type),
  INDEX idx_user_activity_created_at (created_at),
  INDEX idx_user_activity_session_id (session_id)
);

-- Push Notification Tokens - Store device tokens for push notifications
CREATE TABLE push_notification_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_token VARCHAR(500) NOT NULL,
  platform VARCHAR(20) NOT NULL, -- 'ios', 'android', 'web'
  device_info JSONB,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  last_used_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  -- Ensure unique tokens per user
  UNIQUE(user_id, device_token),
  
  -- Indexes
  INDEX idx_push_tokens_user_id (user_id),
  INDEX idx_push_tokens_device_token (device_token),
  INDEX idx_push_tokens_platform (platform),
  INDEX idx_push_tokens_active (is_active)
);

-- WebSocket Connections - Track active WebSocket connections
CREATE TABLE websocket_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  connection_id VARCHAR(255) NOT NULL UNIQUE,
  ip_address INET,
  user_agent TEXT,
  subscriptions TEXT[] DEFAULT '{}',
  rooms TEXT[] DEFAULT '{}',
  connected_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  last_activity_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  disconnected_at TIMESTAMP WITH TIME ZONE,
  
  -- Indexes
  INDEX idx_ws_connections_user_id (user_id),
  INDEX idx_ws_connections_connection_id (connection_id),
  INDEX idx_ws_connections_connected_at (connected_at)
);

-- Create functions for updating timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers for updated_at columns
CREATE TRIGGER update_mcp_subscriptions_updated_at 
  BEFORE UPDATE ON mcp_subscriptions 
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_preferences_extended_updated_at 
  BEFORE UPDATE ON user_preferences_extended 
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_push_tokens_updated_at 
  BEFORE UPDATE ON push_notification_tokens 
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Create function to cleanup expired cache entries
CREATE OR REPLACE FUNCTION cleanup_expired_mcp_cache()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM mcp_cache WHERE expires_at < CURRENT_TIMESTAMP;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Create function to cleanup old API usage tracking data
CREATE OR REPLACE FUNCTION cleanup_old_api_usage(days_to_keep INTEGER DEFAULT 90)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM api_usage_tracking 
  WHERE created_at < CURRENT_TIMESTAMP - INTERVAL '1 day' * days_to_keep;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Create indexes for performance optimization
CREATE INDEX CONCURRENTLY idx_users_fpl_team_id ON users(fpl_team_id) WHERE fpl_team_id IS NOT NULL;
CREATE INDEX CONCURRENTLY idx_users_last_login ON users(last_login_at DESC);
CREATE INDEX CONCURRENTLY idx_users_created_at ON users(created_at DESC);

-- Add comments for documentation
COMMENT ON TABLE mcp_requests IS 'Log of all requests made to the MCP server for debugging and analytics';
COMMENT ON TABLE mcp_subscriptions IS 'Track user subscriptions to real-time updates from MCP server';
COMMENT ON TABLE mcp_cache IS 'Cache responses from MCP server to improve performance';
COMMENT ON TABLE ai_recommendations_history IS 'History of AI recommendations provided to users with feedback tracking';
COMMENT ON TABLE user_preferences_extended IS 'Extended user preferences for AI, notifications, and app settings';
COMMENT ON TABLE user_sessions IS 'Track user authentication sessions for security and analytics';
COMMENT ON TABLE api_usage_tracking IS 'Track API usage for rate limiting and analytics (partitioned by month)';
COMMENT ON TABLE user_activity_detailed IS 'Detailed user activity tracking for analytics and audit trail';
COMMENT ON TABLE push_notification_tokens IS 'Store device tokens for push notifications';
COMMENT ON TABLE websocket_connections IS 'Track active WebSocket connections for real-time features';

-- Create views for common queries
CREATE VIEW active_user_sessions AS
SELECT 
  us.id,
  us.user_id,
  u.username,
  us.platform,
  us.ip_address,
  us.created_at,
  us.last_activity_at,
  us.expires_at
FROM user_sessions us
JOIN users u ON us.user_id = u.id
WHERE us.is_active = true 
  AND us.expires_at > CURRENT_TIMESTAMP;

CREATE VIEW user_activity_summary AS
SELECT 
  u.id as user_id,
  u.username,
  COUNT(DISTINCT us.id) as active_sessions,
  COUNT(DISTINCT pnt.id) as push_token_count,
  COUNT(DISTINCT wsc.id) as websocket_connections,
  MAX(us.last_activity_at) as last_activity,
  COUNT(DISTINCT DATE(uar.created_at)) as active_days_last_30
FROM users u
LEFT JOIN user_sessions us ON u.id = us.user_id AND us.is_active = true
LEFT JOIN push_notification_tokens pnt ON u.id = pnt.user_id AND pnt.is_active = true
LEFT JOIN websocket_connections wsc ON u.id = wsc.user_id AND wsc.disconnected_at IS NULL
LEFT JOIN user_activity_detailed uar ON u.id = uar.user_id 
  AND uar.created_at >= CURRENT_TIMESTAMP - INTERVAL '30 days'
WHERE u.is_active = true
GROUP BY u.id, u.username;

-- Grant appropriate permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;
GRANT SELECT ON active_user_sessions TO app_user;
GRANT SELECT ON user_activity_summary TO app_user;