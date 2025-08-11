/**
 * Advanced Data Caching & Real-time Streaming Service
 * Implements high-performance caching with intelligent invalidation
 * and real-time data streaming for seamless user experience
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { realTimeProcessor } from './quantModels';

interface CacheItem<T> {
  data: T;
  timestamp: number;
  ttl: number; // Time to live in milliseconds
  version: number;
  priority: 'critical' | 'high' | 'medium' | 'low';
  compressionLevel: number;
}

interface CacheMetrics {
  hitRate: number;
  missRate: number;
  evictionCount: number;
  totalRequests: number;
  averageLatency: number;
  memoryUsage: number;
}

interface StreamSubscription {
  id: string;
  topics: string[];
  callback: (data: any) => void;
  filters?: Record<string, any>;
  rateLimiter: {
    maxUpdatesPerSecond: number;
    lastUpdate: number;
    updateCount: number;
  };
}

/**
 * Multi-level cache implementation with LRU eviction and compression
 */
class AdvancedDataCache {
  private memoryCache = new Map<string, CacheItem<any>>();
  private persistentCache = new Map<string, string>();
  private accessOrder = new Map<string, number>();
  private metrics: CacheMetrics = {
    hitRate: 0,
    missRate: 0,
    evictionCount: 0,
    totalRequests: 0,
    averageLatency: 0,
    memoryUsage: 0,
  };
  
  private readonly MAX_MEMORY_SIZE = 50 * 1024 * 1024; // 50MB
  private readonly MAX_ITEMS = 10000;
  private readonly COMPRESSION_THRESHOLD = 1024; // 1KB
  private currentMemoryUsage = 0;
  private accessCounter = 0;

  /**
   * Get data with intelligent cache strategy
   */
  async get<T>(
    key: string,
    fallback?: () => Promise<T>,
    options: {
      ttl?: number;
      priority?: CacheItem<T>['priority'];
      forceRefresh?: boolean;
    } = {}
  ): Promise<T | null> {
    const startTime = performance.now();
    this.metrics.totalRequests++;
    
    try {
      // Check memory cache first
      if (!options.forceRefresh && this.memoryCache.has(key)) {
        const item = this.memoryCache.get(key)!;
        
        if (this.isValid(item)) {
          this.updateAccessOrder(key);
          this.metrics.hitRate = this.calculateHitRate(true);
          
          const latency = performance.now() - startTime;
          this.updateAverageLatency(latency);
          
          return this.decompress(item.data, item.compressionLevel);
        } else {
          this.memoryCache.delete(key);
        }
      }
      
      // Check persistent cache
      if (!options.forceRefresh) {
        const persistentData = await this.getPersistent(key);
        if (persistentData && this.isValid(persistentData)) {
          // Promote to memory cache
          this.setMemoryCache(key, persistentData.data, {
            ttl: persistentData.ttl,
            priority: persistentData.priority,
          });
          
          this.metrics.hitRate = this.calculateHitRate(true);
          return this.decompress(persistentData.data, persistentData.compressionLevel);
        }
      }
      
      // Cache miss - use fallback
      this.metrics.missRate = this.calculateHitRate(false);
      
      if (fallback) {
        const data = await fallback();
        if (data !== null && data !== undefined) {
          await this.set(key, data, options);
        }
        
        const latency = performance.now() - startTime;
        this.updateAverageLatency(latency);
        
        return data;
      }
      
      return null;
    } catch (error) {
      console.error('Cache get error:', error);
      return fallback ? await fallback() : null;
    }
  }

  /**
   * Set data with intelligent storage strategy
   */
  async set<T>(
    key: string,
    data: T,
    options: {
      ttl?: number;
      priority?: CacheItem<T>['priority'];
      persistToDisk?: boolean;
    } = {}
  ): Promise<void> {
    const ttl = options.ttl || this.getDefaultTTL(options.priority || 'medium');
    const priority = options.priority || 'medium';
    
    try {
      // Compress if data is large
      const serialized = JSON.stringify(data);
      const shouldCompress = serialized.length > this.COMPRESSION_THRESHOLD;
      const compressedData = shouldCompress ? this.compress(data) : data;
      const compressionLevel = shouldCompress ? 1 : 0;
      
      // Create cache item
      const item: CacheItem<T> = {
        data: compressedData,
        timestamp: Date.now(),
        ttl,
        version: 1,
        priority,
        compressionLevel,
      };
      
      // Set in memory cache
      this.setMemoryCache(key, compressedData, { ttl, priority });
      
      // Optionally persist to disk for critical/high priority items
      if (options.persistToDisk !== false && ['critical', 'high'].includes(priority)) {
        await this.setPersistent(key, item);
      }
      
      // Update metrics
      this.updateMemoryUsage();
      
    } catch (error) {
      console.error('Cache set error:', error);
    }
  }

  /**
   * Batch operations for efficiency
   */
  async getBatch<T>(keys: string[]): Promise<Map<string, T | null>> {
    const results = new Map<string, T | null>();
    
    // Process in parallel with concurrency limit
    const concurrency = 5;
    const chunks = this.chunkArray(keys, concurrency);
    
    for (const chunk of chunks) {
      const promises = chunk.map(async (key) => {
        const value = await this.get<T>(key);
        return [key, value] as [string, T | null];
      });
      
      const chunkResults = await Promise.all(promises);
      chunkResults.forEach(([key, value]) => results.set(key, value));
    }
    
    return results;
  }

  async setBatch<T>(
    items: Array<{ key: string; data: T; options?: any }>
  ): Promise<void> {
    const promises = items.map(({ key, data, options }) => 
      this.set(key, data, options)
    );
    
    await Promise.allSettled(promises);
  }

  /**
   * Intelligent cache invalidation
   */
  invalidate(pattern: string | RegExp): number {
    let count = 0;
    
    const keys = Array.from(this.memoryCache.keys());
    const isRegExp = pattern instanceof RegExp;
    
    for (const key of keys) {
      const shouldInvalidate = isRegExp 
        ? pattern.test(key)
        : key.includes(pattern);
        
      if (shouldInvalidate) {
        this.memoryCache.delete(key);
        this.accessOrder.delete(key);
        count++;
      }
    }
    
    this.updateMemoryUsage();
    return count;
  }

  /**
   * Smart prefetching based on usage patterns
   */
  async prefetch<T>(
    keys: string[],
    fetcher: (key: string) => Promise<T>,
    options: { priority?: CacheItem<T>['priority'] } = {}
  ): Promise<void> {
    // Prefetch in background with lower priority
    const prefetchPromises = keys.map(async (key) => {
      if (!this.memoryCache.has(key)) {
        try {
          const data = await fetcher(key);
          await this.set(key, data, { 
            ...options, 
            priority: options.priority || 'low' 
          });
        } catch (error) {
          // Silently fail for prefetch operations
        }
      }
    });
    
    // Don't await all - prefetch in background
    Promise.allSettled(prefetchPromises);
  }

  // Private methods
  private setMemoryCache<T>(
    key: string,
    data: T,
    options: { ttl: number; priority: CacheItem<T>['priority'] }
  ): void {
    // Check if we need to evict items
    this.ensureCapacity();
    
    const item: CacheItem<T> = {
      data,
      timestamp: Date.now(),
      ttl: options.ttl,
      version: 1,
      priority: options.priority,
      compressionLevel: 0,
    };
    
    this.memoryCache.set(key, item);
    this.updateAccessOrder(key);
  }

  private async getPersistent<T>(key: string): Promise<CacheItem<T> | null> {
    try {
      const data = await AsyncStorage.getItem(`cache_${key}`);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }

  private async setPersistent<T>(key: string, item: CacheItem<T>): Promise<void> {
    try {
      await AsyncStorage.setItem(`cache_${key}`, JSON.stringify(item));
    } catch (error) {
      // Handle storage errors gracefully
    }
  }

  private isValid<T>(item: CacheItem<T>): boolean {
    return Date.now() - item.timestamp < item.ttl;
  }

  private updateAccessOrder(key: string): void {
    this.accessOrder.set(key, ++this.accessCounter);
  }

  private ensureCapacity(): void {
    if (this.memoryCache.size >= this.MAX_ITEMS || 
        this.currentMemoryUsage >= this.MAX_MEMORY_SIZE) {
      this.evictLeastRecentlyUsed();
    }
  }

  private evictLeastRecentlyUsed(): void {
    // Sort by priority and access order
    const entries = Array.from(this.memoryCache.entries())
      .map(([key, item]) => ({
        key,
        item,
        accessOrder: this.accessOrder.get(key) || 0,
      }))
      .sort((a, b) => {
        // First sort by priority (lower priority first)
        const priorityOrder = { low: 0, medium: 1, high: 2, critical: 3 };
        const priorityDiff = priorityOrder[a.item.priority] - priorityOrder[b.item.priority];
        if (priorityDiff !== 0) return priorityDiff;
        
        // Then by access order (least recent first)
        return a.accessOrder - b.accessOrder;
      });
    
    // Evict 25% of items or until under limits
    const evictCount = Math.max(1, Math.floor(entries.length * 0.25));
    
    for (let i = 0; i < evictCount && i < entries.length; i++) {
      const { key } = entries[i];
      this.memoryCache.delete(key);
      this.accessOrder.delete(key);
      this.metrics.evictionCount++;
    }
    
    this.updateMemoryUsage();
  }

  private updateMemoryUsage(): void {
    this.currentMemoryUsage = Array.from(this.memoryCache.values())
      .reduce((total, item) => {
        return total + JSON.stringify(item).length * 2; // Rough UTF-16 estimate
      }, 0);
    
    this.metrics.memoryUsage = this.currentMemoryUsage;
  }

  private compress<T>(data: T): string {
    // Simple compression - in production, use proper compression library
    const json = JSON.stringify(data);
    return btoa(json); // Base64 encoding as placeholder
  }

  private decompress<T>(data: T, compressionLevel: number): T {
    if (compressionLevel === 0) return data;
    
    // Decompress if compressed
    try {
      const decompressed = atob(data as string);
      return JSON.parse(decompressed);
    } catch {
      return data; // Return as-is if decompression fails
    }
  }

  private getDefaultTTL(priority: CacheItem<any>['priority']): number {
    const ttls = {
      critical: 5 * 60 * 1000,    // 5 minutes
      high: 2 * 60 * 1000,       // 2 minutes
      medium: 60 * 1000,         // 1 minute
      low: 30 * 1000,            // 30 seconds
    };
    
    return ttls[priority];
  }

  private calculateHitRate(isHit: boolean): number {
    const hits = isHit ? this.metrics.hitRate * (this.metrics.totalRequests - 1) + 1 :
                         this.metrics.hitRate * (this.metrics.totalRequests - 1);
    return hits / this.metrics.totalRequests;
  }

  private updateAverageLatency(latency: number): void {
    const total = this.metrics.averageLatency * (this.metrics.totalRequests - 1) + latency;
    this.metrics.averageLatency = total / this.metrics.totalRequests;
  }

  private chunkArray<T>(array: T[], chunkSize: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += chunkSize) {
      chunks.push(array.slice(i, i + chunkSize));
    }
    return chunks;
  }

  getMetrics(): CacheMetrics {
    return { ...this.metrics };
  }

  clear(): void {
    this.memoryCache.clear();
    this.accessOrder.clear();
    this.currentMemoryUsage = 0;
    this.accessCounter = 0;
    this.metrics = {
      hitRate: 0,
      missRate: 0,
      evictionCount: 0,
      totalRequests: 0,
      averageLatency: 0,
      memoryUsage: 0,
    };
  }
}

/**
 * Real-time streaming service with intelligent buffering
 */
class RealTimeStreamer {
  private subscriptions = new Map<string, StreamSubscription>();
  private connectionState: 'disconnected' | 'connecting' | 'connected' = 'disconnected';
  private reconnectAttempts = 0;
  private readonly MAX_RECONNECT_ATTEMPTS = 5;
  private readonly RECONNECT_DELAY = 1000;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private messageBuffer: any[] = [];
  private readonly BUFFER_SIZE = 1000;

  /**
   * Subscribe to real-time updates with intelligent rate limiting
   */
  subscribe(
    topics: string[],
    callback: (data: any) => void,
    options: {
      maxUpdatesPerSecond?: number;
      filters?: Record<string, any>;
      priority?: 'critical' | 'high' | 'medium' | 'low';
    } = {}
  ): string {
    const id = this.generateSubscriptionId();
    
    const subscription: StreamSubscription = {
      id,
      topics,
      callback,
      filters: options.filters,
      rateLimiter: {
        maxUpdatesPerSecond: options.maxUpdatesPerSecond || 10,
        lastUpdate: 0,
        updateCount: 0,
      },
    };
    
    this.subscriptions.set(id, subscription);
    
    // Auto-connect if not connected
    if (this.connectionState === 'disconnected') {
      this.connect();
    }
    
    return id;
  }

  /**
   * Unsubscribe from updates
   */
  unsubscribe(subscriptionId: string): void {
    this.subscriptions.delete(subscriptionId);
    
    // Disconnect if no active subscriptions
    if (this.subscriptions.size === 0) {
      this.disconnect();
    }
  }

  /**
   * Batch subscribe for efficiency
   */
  subscribeBatch(
    subscriptions: Array<{
      topics: string[];
      callback: (data: any) => void;
      options?: any;
    }>
  ): string[] {
    return subscriptions.map(({ topics, callback, options }) =>
      this.subscribe(topics, callback, options)
    );
  }

  /**
   * Connect to real-time data source
   */
  private async connect(): Promise<void> {
    if (this.connectionState !== 'disconnected') return;
    
    this.connectionState = 'connecting';
    
    try {
      // Simulate WebSocket connection
      await new Promise(resolve => setTimeout(resolve, 500));
      
      this.connectionState = 'connected';
      this.reconnectAttempts = 0;
      
      // Start real-time processor
      realTimeProcessor.startProcessing((updates) => {
        this.handleUpdates(updates);
      });
      
      // Start heartbeat
      this.startHeartbeat();
      
      console.log('Real-time streaming connected');
      
    } catch (error) {
      console.error('Failed to connect to real-time stream:', error);
      this.handleConnectionError();
    }
  }

  /**
   * Disconnect from real-time data source
   */
  private disconnect(): void {
    if (this.connectionState === 'disconnected') return;
    
    this.connectionState = 'disconnected';
    
    realTimeProcessor.stopProcessing();
    this.stopHeartbeat();
    
    console.log('Real-time streaming disconnected');
  }

  /**
   * Handle incoming updates with intelligent routing
   */
  private handleUpdates(updates: any[]): void {
    for (const update of updates) {
      this.routeUpdate(update);
    }
  }

  private routeUpdate(update: any): void {
    for (const [_, subscription] of this.subscriptions) {
      if (this.shouldRouteToSubscription(update, subscription)) {
        if (this.checkRateLimit(subscription)) {
          subscription.callback(update);
        } else {
          // Buffer update if rate limited
          this.bufferUpdate(update, subscription.id);
        }
      }
    }
  }

  private shouldRouteToSubscription(update: any, subscription: StreamSubscription): boolean {
    // Check if update matches subscribed topics
    const matchesTopic = subscription.topics.some(topic => 
      update.type === topic || update.type.startsWith(topic)
    );
    
    if (!matchesTopic) return false;
    
    // Apply filters if present
    if (subscription.filters) {
      for (const [key, value] of Object.entries(subscription.filters)) {
        if (update[key] !== value) return false;
      }
    }
    
    return true;
  }

  private checkRateLimit(subscription: StreamSubscription): boolean {
    const now = Date.now();
    const timeSinceLastUpdate = now - subscription.rateLimiter.lastUpdate;
    
    if (timeSinceLastUpdate >= 1000) {
      // Reset counter every second
      subscription.rateLimiter.updateCount = 1;
      subscription.rateLimiter.lastUpdate = now;
      return true;
    }
    
    if (subscription.rateLimiter.updateCount < subscription.rateLimiter.maxUpdatesPerSecond) {
      subscription.rateLimiter.updateCount++;
      return true;
    }
    
    return false;
  }

  private bufferUpdate(update: any, subscriptionId: string): void {
    this.messageBuffer.push({ update, subscriptionId, timestamp: Date.now() });
    
    // Prevent buffer overflow
    if (this.messageBuffer.length > this.BUFFER_SIZE) {
      this.messageBuffer = this.messageBuffer.slice(-this.BUFFER_SIZE / 2);
    }
  }

  private handleConnectionError(): void {
    this.connectionState = 'disconnected';
    
    if (this.reconnectAttempts < this.MAX_RECONNECT_ATTEMPTS) {
      this.reconnectAttempts++;
      const delay = this.RECONNECT_DELAY * Math.pow(2, this.reconnectAttempts - 1);
      
      setTimeout(() => {
        console.log(`Attempting to reconnect... (${this.reconnectAttempts}/${this.MAX_RECONNECT_ATTEMPTS})`);
        this.connect();
      }, delay);
    } else {
      console.error('Max reconnection attempts reached');
    }
  }

  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      // Send heartbeat and process buffered messages
      this.processBufferedMessages();
    }, 1000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  private processBufferedMessages(): void {
    const now = Date.now();
    const messagesToProcess = this.messageBuffer.filter(msg => 
      now - msg.timestamp < 5000 // Only process messages less than 5 seconds old
    );
    
    this.messageBuffer = [];
    
    for (const { update, subscriptionId } of messagesToProcess) {
      const subscription = this.subscriptions.get(subscriptionId);
      if (subscription && this.checkRateLimit(subscription)) {
        subscription.callback(update);
      }
    }
  }

  private generateSubscriptionId(): string {
    return `sub_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  getConnectionState(): string {
    return this.connectionState;
  }

  getSubscriptionCount(): number {
    return this.subscriptions.size;
  }
}

// Export singleton instances
export const dataCache = new AdvancedDataCache();
export const realTimeStreamer = new RealTimeStreamer();

// Utility functions for common patterns
export const withCache = <T extends any[], R>(
  fn: (...args: T) => Promise<R>,
  keyGenerator: (...args: T) => string,
  ttl?: number
) => {
  return async (...args: T): Promise<R> => {
    const key = keyGenerator(...args);
    
    const cached = await dataCache.get<R>(key);
    if (cached !== null) {
      return cached;
    }
    
    const result = await fn(...args);
    await dataCache.set(key, result, { ttl });
    
    return result;
  };
};

export const invalidatePattern = (pattern: string | RegExp): number => {
  return dataCache.invalidate(pattern);
};

export type { CacheMetrics, StreamSubscription };