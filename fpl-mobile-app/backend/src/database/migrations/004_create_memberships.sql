-- Migration: 004_create_memberships.sql
-- Description: Create membership and invitation system

CREATE TYPE membership_status AS ENUM ('active', 'pending', 'suspended', 'banned', 'left');
CREATE TYPE invitation_status AS ENUM ('pending', 'accepted', 'declined', 'expired');
CREATE TYPE member_role AS ENUM ('owner', 'admin', 'moderator', 'member');

-- League memberships
CREATE TABLE league_memberships (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    league_system_id UUID NOT NULL REFERENCES league_systems(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role member_role DEFAULT 'member',
    status membership_status DEFAULT 'active',
    entry_fee_paid DECIMAL(10,2) DEFAULT 0,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    left_at TIMESTAMP,
    banned_at TIMESTAMP,
    banned_reason TEXT,
    banned_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(league_system_id, user_id)
);

-- Invitations system
CREATE TABLE league_invitations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    league_system_id UUID NOT NULL REFERENCES league_systems(id) ON DELETE CASCADE,
    inviter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invitee_email VARCHAR(255) NOT NULL,
    invitee_id UUID REFERENCES users(id) ON DELETE SET NULL,
    invitation_code VARCHAR(50) UNIQUE NOT NULL,
    status invitation_status DEFAULT 'pending',
    message TEXT,
    expires_at TIMESTAMP NOT NULL,
    accepted_at TIMESTAMP,
    declined_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Join requests for private leagues
CREATE TABLE join_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    league_system_id UUID NOT NULL REFERENCES league_systems(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    message TEXT,
    status invitation_status DEFAULT 'pending',
    reviewed_by UUID REFERENCES users(id),
    reviewed_at TIMESTAMP,
    review_notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(league_system_id, user_id)
);

-- Member activity log
CREATE TABLE member_activity_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    league_system_id UUID NOT NULL REFERENCES league_systems(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action VARCHAR(100) NOT NULL, -- joined, left, promoted, relegated, banned, etc.
    details JSONB DEFAULT '{}',
    performed_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX idx_memberships_league ON league_memberships(league_system_id);
CREATE INDEX idx_memberships_user ON league_memberships(user_id);
CREATE INDEX idx_memberships_status ON league_memberships(status);
CREATE INDEX idx_memberships_role ON league_memberships(role);
CREATE INDEX idx_memberships_joined ON league_memberships(joined_at);

CREATE INDEX idx_invitations_league ON league_invitations(league_system_id);
CREATE INDEX idx_invitations_inviter ON league_invitations(inviter_id);
CREATE INDEX idx_invitations_invitee_email ON league_invitations(invitee_email);
CREATE INDEX idx_invitations_invitee_id ON league_invitations(invitee_id);
CREATE INDEX idx_invitations_code ON league_invitations(invitation_code);
CREATE INDEX idx_invitations_status ON league_invitations(status);
CREATE INDEX idx_invitations_expires ON league_invitations(expires_at);

CREATE INDEX idx_join_requests_league ON join_requests(league_system_id);
CREATE INDEX idx_join_requests_user ON join_requests(user_id);
CREATE INDEX idx_join_requests_status ON join_requests(status);

CREATE INDEX idx_activity_log_league ON member_activity_log(league_system_id);
CREATE INDEX idx_activity_log_user ON member_activity_log(user_id);
CREATE INDEX idx_activity_log_action ON member_activity_log(action);
CREATE INDEX idx_activity_log_created ON member_activity_log(created_at);

-- Create triggers
CREATE TRIGGER update_league_memberships_updated_at 
    BEFORE UPDATE ON league_memberships 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_league_invitations_updated_at 
    BEFORE UPDATE ON league_invitations 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_join_requests_updated_at 
    BEFORE UPDATE ON join_requests 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();