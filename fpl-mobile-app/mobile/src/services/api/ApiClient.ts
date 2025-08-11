import { APIResponse, APIError } from '@/types';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Configuration
const API_CONFIG = {
  BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL || 'http://localhost:5000/api',
  TIMEOUT: 30000,
  MAX_RETRIES: 3,
  RETRY_DELAY: 1000,
};

// Token storage keys
const TOKEN_STORAGE_KEYS = {
  ACCESS_TOKEN: '@fpl_access_token',
  REFRESH_TOKEN: '@fpl_refresh_token',
};

interface RequestConfig {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  headers?: Record<string, string>;
  body?: any;
  timeout?: number;
  requiresAuth?: boolean;
  retries?: number;
}

interface RequestOptions extends RequestConfig {
  url: string;
}

class ApiClient {
  private baseURL: string;
  private defaultTimeout: number;
  private maxRetries: number;
  private retryDelay: number;

  constructor() {
    this.baseURL = API_CONFIG.BASE_URL;
    this.defaultTimeout = API_CONFIG.TIMEOUT;
    this.maxRetries = API_CONFIG.MAX_RETRIES;
    this.retryDelay = API_CONFIG.RETRY_DELAY;
  }

  // Main request method
  async request<T = any>(options: RequestOptions): Promise<APIResponse<T>> {
    const {
      url,
      method = 'GET',
      headers = {},
      body,
      timeout = this.defaultTimeout,
      requiresAuth = true,
      retries = this.maxRetries,
    } = options;

    let attempt = 0;
    let lastError: Error | null = null;

    while (attempt <= retries) {
      try {
        const response = await this.makeRequest<T>({
          url,
          method,
          headers,
          body,
          timeout,
          requiresAuth,
        });

        return response;
      } catch (error) {
        lastError = error as Error;
        attempt++;

        // Handle specific error types
        if (error instanceof ApiError) {
          // Don't retry on client errors (4xx)
          if (error.status && error.status >= 400 && error.status < 500) {
            throw error;
          }

          // Handle 401 Unauthorized - try to refresh token
          if (error.status === 401 && requiresAuth && attempt === 1) {
            try {
              await this.refreshToken();
              continue; // Retry with new token
            } catch (refreshError) {
              // Refresh failed, logout user
              await this.clearTokens();
              throw new ApiError('Authentication failed', 401, 'AUTH_FAILED');
            }
          }
        }

        // Wait before retry (exponential backoff)
        if (attempt <= retries) {
          const delay = this.retryDelay * Math.pow(2, attempt - 1);
          await this.delay(delay);
        }
      }
    }

    throw lastError || new ApiError('Request failed after retries', 0, 'REQUEST_FAILED');
  }

  // Make the actual HTTP request
  private async makeRequest<T>(options: RequestOptions): Promise<APIResponse<T>> {
    const {
      url,
      method = 'GET',
      headers = {},
      body,
      timeout = this.defaultTimeout,
      requiresAuth = true,
    } = options;

    const fullUrl = url.startsWith('http') ? url : `${this.baseURL}${url}`;
    
    // Prepare headers
    const requestHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      ...headers,
    };

    // Add auth header if required
    if (requiresAuth) {
      const token = await this.getAccessToken();
      if (token) {
        requestHeaders.Authorization = `Bearer ${token}`;
      }
    }

    // Create abort controller for timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(fullUrl, {
        method,
        headers: requestHeaders,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // Handle response
      if (!response.ok) {
        const errorData = await this.parseErrorResponse(response);
        throw new ApiError(
          errorData.message || `HTTP ${response.status}`,
          response.status,
          errorData.code
        );
      }

      const data = await response.json();
      return data as APIResponse<T>;
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof ApiError) {
        throw error;
      }

      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          throw new ApiError('Request timeout', 0, 'TIMEOUT');
        }
        
        throw new ApiError(
          error.message || 'Network error',
          0,
          'NETWORK_ERROR'
        );
      }

      throw new ApiError('Unknown error', 0, 'UNKNOWN_ERROR');
    }
  }

  // Parse error response
  private async parseErrorResponse(response: Response): Promise<{ message: string; code?: string }> {
    try {
      const errorData = await response.json();
      return {
        message: errorData.error || errorData.message || 'Unknown error',
        code: errorData.code,
      };
    } catch {
      return {
        message: `HTTP ${response.status} ${response.statusText}`,
      };
    }
  }

  // Token management
  async getAccessToken(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(TOKEN_STORAGE_KEYS.ACCESS_TOKEN);
    } catch (error) {
      console.warn('Failed to get access token:', error);
      return null;
    }
  }

  async setAccessToken(token: string): Promise<void> {
    try {
      await AsyncStorage.setItem(TOKEN_STORAGE_KEYS.ACCESS_TOKEN, token);
    } catch (error) {
      console.warn('Failed to set access token:', error);
    }
  }

  async getRefreshToken(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(TOKEN_STORAGE_KEYS.REFRESH_TOKEN);
    } catch (error) {
      console.warn('Failed to get refresh token:', error);
      return null;
    }
  }

  async setRefreshToken(token: string): Promise<void> {
    try {
      await AsyncStorage.setItem(TOKEN_STORAGE_KEYS.REFRESH_TOKEN, token);
    } catch (error) {
      console.warn('Failed to set refresh token:', error);
    }
  }

  async clearTokens(): Promise<void> {
    try {
      await AsyncStorage.multiRemove([
        TOKEN_STORAGE_KEYS.ACCESS_TOKEN,
        TOKEN_STORAGE_KEYS.REFRESH_TOKEN,
      ]);
    } catch (error) {
      console.warn('Failed to clear tokens:', error);
    }
  }

  // Refresh access token
  async refreshToken(): Promise<void> {
    const refreshToken = await this.getRefreshToken();
    if (!refreshToken) {
      throw new ApiError('No refresh token available', 401, 'NO_REFRESH_TOKEN');
    }

    const response = await this.request<{
      token: string;
      refreshToken: string;
    }>({
      url: '/auth/refresh',
      method: 'POST',
      body: { refreshToken },
      requiresAuth: false,
    });

    if (response.success && response.data) {
      await this.setAccessToken(response.data.token);
      await this.setRefreshToken(response.data.refreshToken);
    } else {
      throw new ApiError('Token refresh failed', 401, 'REFRESH_FAILED');
    }
  }

  // Convenience methods
  async get<T = any>(url: string, config?: Omit<RequestConfig, 'method'>): Promise<APIResponse<T>> {
    return this.request<T>({ url, method: 'GET', ...config });
  }

  async post<T = any>(url: string, body?: any, config?: Omit<RequestConfig, 'method' | 'body'>): Promise<APIResponse<T>> {
    return this.request<T>({ url, method: 'POST', body, ...config });
  }

  async put<T = any>(url: string, body?: any, config?: Omit<RequestConfig, 'method' | 'body'>): Promise<APIResponse<T>> {
    return this.request<T>({ url, method: 'PUT', body, ...config });
  }

  async patch<T = any>(url: string, body?: any, config?: Omit<RequestConfig, 'method' | 'body'>): Promise<APIResponse<T>> {
    return this.request<T>({ url, method: 'PATCH', body, ...config });
  }

  async delete<T = any>(url: string, config?: Omit<RequestConfig, 'method'>): Promise<APIResponse<T>> {
    return this.request<T>({ url, method: 'DELETE', ...config });
  }

  // Utility methods
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Update base URL (for testing or environment changes)
  setBaseURL(url: string): void {
    this.baseURL = url;
  }

  getBaseURL(): string {
    return this.baseURL;
  }
}

// Custom API Error class
export class ApiError extends Error implements APIError {
  public status?: number;
  public code?: string;
  public details?: Record<string, any>;

  constructor(message: string, status?: number, code?: string, details?: Record<string, any>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Create singleton instance
const apiClient = new ApiClient();

export { apiClient };
export default ApiClient;