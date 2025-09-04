/**
 * Shared code between client and server
 * Useful to share types between client and server
 * and/or small pure JS functions that can be used on both client and server
 */

/**
 * Example response type for /api/demo
 */
export interface DemoResponse {
  message: string;
}

// GA4 connection + metrics types
export interface GAConnectRequest {
  propertyId: string;
  serviceAccountJson: string;
}

export interface GAStatusResponse {
  connected: boolean;
  propertyId: string | null;
  authType: 'service_account' | 'oauth' | null;
}

export interface OAuthInitiateResponse {
  authUrl: string;
}

export interface LlmSourceMetrics {
  source: string; // e.g., ChatGPT, Perplexity, Claude
  sessions: number;
  averageSessionDuration: number; // seconds
  engagementRate: number; // 0..1
}

export interface LlmMetricsResponse {
  totals: {
    sessions: number;
    averageSessionDuration: number;
    engagementRate: number;
  };
  sources: LlmSourceMetrics[];
}

export interface LlmPageRow {
  pagePath: string;
  sessions: number;
  averageSessionDuration: number;
  engagementRate: number;
  topSource?: string;
  topSourceSessions?: number;
}

export interface LlmPagesResponse {
  totals: {
    sessions: number;
    averageSessionDuration: number;
    engagementRate: number;
  };
  pages: LlmPageRow[];
}

export interface LlmTimeseriesPoint {
  date: string; // YYYY-MM-DD
  sessions: number;
  averageSessionDuration: number;
  engagementRate: number;
}

export interface LlmTimeseriesResponse {
  points: LlmTimeseriesPoint[];
}
