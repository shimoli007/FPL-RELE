import { apiClient, ApiError } from './ApiClient';
import { User, APIResponse } from '@/types';

interface LoginCredentials {
  email: string;
  password: string;
}

interface RegisterData {
  email: string;
  password: string;
  username: string;
  fpl_team_id?: number;
}

interface AuthResponse {
  user: User;
  token: string;
  refreshToken: string;
}

class AuthService {
  // Login user
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    try {
      const response = await apiClient.post<AuthResponse>(
        '/auth/login',
        credentials,
        { requiresAuth: false }
      );

      if (response.success && response.data) {
        // Store tokens
        await apiClient.setAccessToken(response.data.token);
        await apiClient.setRefreshToken(response.data.refreshToken);

        return response.data;
      }

      throw new ApiError('Login failed', 401);
    } catch (error) {
      console.error('Auth Service - login error:', error);
      throw error;
    }
  }

  // Register user
  async register(userData: RegisterData): Promise<AuthResponse> {
    try {
      const response = await apiClient.post<AuthResponse>(
        '/auth/register',
        userData,
        { requiresAuth: false }
      );

      if (response.success && response.data) {
        // Store tokens
        await apiClient.setAccessToken(response.data.token);
        await apiClient.setRefreshToken(response.data.refreshToken);

        return response.data;
      }

      throw new ApiError('Registration failed', 400);
    } catch (error) {
      console.error('Auth Service - register error:', error);
      throw error;
    }
  }

  // Logout user
  async logout(): Promise<void> {
    try {
      // Notify server about logout
      try {
        await apiClient.post('/auth/logout');
      } catch (error) {
        // Continue with local logout even if server call fails
        console.warn('Server logout failed:', error);
      }

      // Clear local tokens
      await apiClient.clearTokens();
    } catch (error) {
      console.error('Auth Service - logout error:', error);
      throw error;
    }
  }

  // Forgot password
  async forgotPassword(email: string): Promise<void> {
    try {
      const response = await apiClient.post(
        '/auth/forgot-password',
        { email },
        { requiresAuth: false }
      );

      if (!response.success) {
        throw new ApiError('Failed to send reset email', 400);
      }
    } catch (error) {
      console.error('Auth Service - forgotPassword error:', error);
      throw error;
    }
  }

  // Reset password
  async resetPassword(token: string, newPassword: string): Promise<void> {
    try {
      const response = await apiClient.post(
        '/auth/reset-password',
        { token, password: newPassword },
        { requiresAuth: false }
      );

      if (!response.success) {
        throw new ApiError('Failed to reset password', 400);
      }
    } catch (error) {
      console.error('Auth Service - resetPassword error:', error);
      throw error;
    }
  }

  // Change password
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    try {
      const response = await apiClient.post('/auth/change-password', {
        currentPassword,
        newPassword,
      });

      if (!response.success) {
        throw new ApiError('Failed to change password', 400);
      }
    } catch (error) {
      console.error('Auth Service - changePassword error:', error);
      throw error;
    }
  }

  // Get user profile
  async getProfile(): Promise<User> {
    try {
      const response = await apiClient.get<User>('/auth/profile');

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to get user profile', 500);
    } catch (error) {
      console.error('Auth Service - getProfile error:', error);
      throw error;
    }
  }

  // Update user profile
  async updateProfile(updates: Partial<User>): Promise<User> {
    try {
      const response = await apiClient.patch<User>('/auth/profile', updates);

      if (response.success && response.data) {
        return response.data;
      }

      throw new ApiError('Failed to update profile', 400);
    } catch (error) {
      console.error('Auth Service - updateProfile error:', error);
      throw error;
    }
  }

  // Link FPL team
  async linkFPLTeam(teamId: number): Promise<void> {
    try {
      const response = await apiClient.post('/auth/link-fpl-team', {
        fpl_team_id: teamId,
      });

      if (!response.success) {
        throw new ApiError('Failed to link FPL team', 400);
      }
    } catch (error) {
      console.error('Auth Service - linkFPLTeam error:', error);
      throw error;
    }
  }

  // Unlink FPL team
  async unlinkFPLTeam(): Promise<void> {
    try {
      const response = await apiClient.delete('/auth/link-fpl-team');

      if (!response.success) {
        throw new ApiError('Failed to unlink FPL team', 400);
      }
    } catch (error) {
      console.error('Auth Service - unlinkFPLTeam error:', error);
      throw error;
    }
  }

  // Refresh access token
  async refreshToken(): Promise<void> {
    try {
      await apiClient.refreshToken();
    } catch (error) {
      console.error('Auth Service - refreshToken error:', error);
      throw error;
    }
  }

  // Check if user is authenticated
  async isAuthenticated(): Promise<boolean> {
    try {
      const token = await apiClient.getAccessToken();
      if (!token) return false;

      // Verify token with server
      const response = await apiClient.get('/auth/verify-token');
      return response.success;
    } catch {
      return false;
    }
  }

  // Delete account
  async deleteAccount(password: string): Promise<void> {
    try {
      const response = await apiClient.delete('/auth/account', {
        body: { password },
      });

      if (!response.success) {
        throw new ApiError('Failed to delete account', 400);
      }

      // Clear local tokens
      await apiClient.clearTokens();
    } catch (error) {
      console.error('Auth Service - deleteAccount error:', error);
      throw error;
    }
  }

  // Verify email
  async verifyEmail(token: string): Promise<void> {
    try {
      const response = await apiClient.post(
        '/auth/verify-email',
        { token },
        { requiresAuth: false }
      );

      if (!response.success) {
        throw new ApiError('Failed to verify email', 400);
      }
    } catch (error) {
      console.error('Auth Service - verifyEmail error:', error);
      throw error;
    }
  }

  // Resend verification email
  async resendVerificationEmail(): Promise<void> {
    try {
      const response = await apiClient.post('/auth/resend-verification');

      if (!response.success) {
        throw new ApiError('Failed to resend verification email', 400);
      }
    } catch (error) {
      console.error('Auth Service - resendVerificationEmail error:', error);
      throw error;
    }
  }
}

// Create singleton instance
const authService = new AuthService();

export { authService };
export default AuthService;