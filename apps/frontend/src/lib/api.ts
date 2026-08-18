/**
 * API Client
 * Axios instance with interceptors for auth, tenant context, and error handling
 */

import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { getInitials, generateRequestId } from './utils';

// Extend axios config to include metadata
declare module 'axios' {
  interface InternalAxiosRequestConfig {
    metadata?: { startTime: number };
  }
}

class ApiClient {
  private client: AxiosInstance;
  private accessToken: string | null = null;
  private refreshToken: string | null = null;
  private organizationId: string | null = null;
  private refreshPromise: Promise<string> | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api',
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
    this.loadTokensFromStorage();
  }

  private setupInterceptors() {
    // Request interceptor
    this.client.interceptors.request.use(
      (config: InternalAxiosRequestConfig) => {
        // Add request ID for tracing
        config.headers['X-Request-Id'] = generateRequestId();

        // Add auth token
        if (this.accessToken) {
          config.headers.Authorization = `Bearer ${this.accessToken}`;
        }

        // Add organization context
        if (this.organizationId) {
          config.headers['X-Organization-Id'] = this.organizationId;
        }

        // Track request timing
        config.metadata = { startTime: Date.now() };

        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor
    this.client.interceptors.response.use(
      (response) => {
        // Log response time in development
        if (process.env.NODE_ENV === 'development' && response.config.metadata) {
          const duration = Date.now() - response.config.metadata.startTime;
          console.log(`[API] ${response.config.method?.toUpperCase()} ${response.config.url} - ${response.status} (${duration}ms)`);
        }
        return response;
      },
      async (error: AxiosError) => {
        const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

        // Handle 401 - token expired
        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;

          try {
            const newAccessToken = await this.refreshAccessToken();
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            return this.client(originalRequest);
          } catch (refreshError) {
            this.clearAuth();
            if (typeof window !== 'undefined') {
              window.location.href = '/auth/login';
            }
            return Promise.reject(refreshError);
          }
        }

        // Handle other errors
        const message = (error.response?.data as any)?.message || error.message || 'An error occurred';
        const statusCode = error.response?.status;

        return Promise.reject({
          message,
          statusCode,
          errors: (error.response?.data as any)?.errors,
          data: error.response?.data,
        });
      }
    );
  }

  private loadTokensFromStorage() {
    if (typeof window !== 'undefined') {
      this.accessToken = localStorage.getItem('accessToken');
      this.refreshToken = localStorage.getItem('refreshToken');
      this.organizationId = localStorage.getItem('organizationId');
    }
  }

  private saveTokensToStorage() {
    if (typeof window !== 'undefined') {
      if (this.accessToken) localStorage.setItem('accessToken', this.accessToken);
      if (this.refreshToken) localStorage.setItem('refreshToken', this.refreshToken);
      if (this.organizationId) localStorage.setItem('organizationId', this.organizationId);
    }
  }

  private clearAuth() {
    this.accessToken = null;
    this.refreshToken = null;
    this.organizationId = null;

    if (typeof window !== 'undefined') {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('organizationId');
    }
  }

  setAuth(accessToken: string, refreshToken: string, organizationId: string) {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
    this.organizationId = organizationId;
    this.saveTokensToStorage();
  }

  setOrganization(organizationId: string) {
    this.organizationId = organizationId;
    if (typeof window !== 'undefined') {
      localStorage.setItem('organizationId', organizationId);
    }
  }

  async refreshAccessToken(): Promise<string> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    if (!this.refreshToken) {
      throw new Error('No refresh token available');
    }

    this.refreshPromise = (async () => {
      try {
        const response = await axios.post(
          `${this.client.defaults.baseURL}/auth/refresh`,
          { refreshToken: this.refreshToken },
          { headers: { 'X-Request-Id': generateRequestId() } }
        );

        const { accessToken, refreshToken } = response.data.data;
        this.accessToken = accessToken;
        this.refreshToken = refreshToken;
        this.saveTokensToStorage();

        return accessToken;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  // Auth endpoints
  async register(data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    organizationName: string;
    organizationSlug: string;
    phoneNumber?: string;
  }) {
    const response = await this.client.post('/auth/register', data);
    const { accessToken, refreshToken, organization } = response.data.data;
    this.setAuth(accessToken, refreshToken, organization.id);
    return response.data;
  }

  async login(data: { email: string; password: string; mfaCode?: string; organizationId?: string }) {
    const response = await this.client.post('/auth/login', data);
    const { accessToken, refreshToken, organizationId } = response.data.data;
    this.setAuth(accessToken, refreshToken, organizationId);
    return response.data;
  }

  async logout() {
    await this.client.post('/auth/logout');
    this.clearAuth();
  }

  async getMe() {
    const response = await this.client.get('/auth/me');
    return response.data;
  }

  async refreshTokens() {
    const response = await this.client.post('/auth/refresh', { refreshToken: this.refreshToken });
    const { accessToken, refreshToken } = response.data.data;
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
    this.saveTokensToStorage();
    return response.data;
  }

  async switchOrganization(organizationId: string) {
    const response = await this.client.post('/auth/switch-organization', { organizationId });
    const { accessToken, refreshToken, organization } = response.data.data;
    this.setAuth(accessToken, refreshToken, organization.id);
    return response.data;
  }

  async getUserOrganizations() {
    const response = await this.client.get('/auth/organizations');
    return response.data;
  }

  // Generic HTTP methods
  get<T>(url: string, params?: any) {
    return this.client.get<T>(url, { params });
  }

  post<T>(url: string, data?: any) {
    return this.client.post<T>(url, data);
  }

  patch<T>(url: string, data?: any) {
    return this.client.patch<T>(url, data);
  }

  put<T>(url: string, data?: any) {
    return this.client.put<T>(url, data);
  }

  delete<T>(url: string) {
    return this.client.delete<T>(url);
  }

  // Check if authenticated
  isAuthenticated(): boolean {
    return !!this.accessToken;
  }

  getOrganizationId(): string | null {
    return this.organizationId;
  }
}

// Singleton instance
export const api = new ApiClient();

// React Query helper types
export type ApiResponse<T> = {
  statusCode: number;
  message: string;
  data: T;
  timestamp: string;
};

export type PaginatedResponse<T> = {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};