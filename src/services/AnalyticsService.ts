import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const GA_ENDPOINT = 'https://www.google-analytics.com/mp/collect';

const MEASUREMENT_ID = process.env.EXPO_PUBLIC_GA_MEASUREMENT_ID || '';
const API_SECRET = process.env.EXPO_PUBLIC_GA_API_SECRET || '';

const CLIENT_ID_KEY = '@showfim_ga_client_id';

class AnalyticsService {
  private clientId: string | null = null;
  private isEnabled: boolean = true;

  constructor() {
    this.init();
  }

  /**
   * Initializes the analytics service by loading or generating a persistent client_id
   */
  private async init() {
    try {
      const storedId = await AsyncStorage.getItem(CLIENT_ID_KEY);
      if (storedId) {
        this.clientId = storedId;
      } else {
        // Generate a random client ID (UUID v4 format approximation)
        this.clientId = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
          var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
          return v.toString(16);
        });
        await AsyncStorage.setItem(CLIENT_ID_KEY, this.clientId);
      }
    } catch (e) {
      console.warn('Analytics Init Error:', e);
      // Fallback client ID
      this.clientId = 'fallback-client-id-' + Date.now();
    }
  }

  /**
   * Send an event to GA4 Measurement Protocol
   */
  public async logEvent(eventName: string, params: Record<string, any> = {}) {
    if (!this.isEnabled || !this.clientId) return;

    if (!MEASUREMENT_ID || !API_SECRET) {
      console.log(`[Analytics - Dry Run] Event: ${eventName}`, params);
      return;
    }

    try {
      // Standard GA4 params
      const baseParams = {
        engagement_time_msec: 100, // Minimal engagement time to ensure event registers
        platform: Platform.OS,
        ...params
      };

      const payload = {
        client_id: this.clientId,
        events: [{
          name: eventName,
          params: baseParams
        }]
      };

      await fetch(`${GA_ENDPOINT}?measurement_id=${MEASUREMENT_ID}&api_secret=${API_SECRET}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
    } catch (e) {
      console.warn('Analytics Log Error:', e);
    }
  }

  /**
   * Log a screen view
   */
  public async logScreenView(screenName: string, screenClass?: string) {
    await this.logEvent('screen_view', {
      screen_name: screenName,
      screen_class: screenClass || screenName
    });
  }

  /**
   * Set user id if logged in
   */
  public async setUserId(userId: string | null) {
    if (!userId) return;
    // We can send a login event or user property, but Measurement Protocol doesn't have a direct setUserId method like Firebase SDK.
    // We can log a login event instead
    await this.logEvent('login', { user_id: userId });
  }

  /**
   * Opt in or out of tracking
   */
  public setEnabled(enabled: boolean) {
    this.isEnabled = enabled;
  }
}

export default new AnalyticsService();
