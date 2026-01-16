const { PostHog } = require('posthog-node');
const config = require('../../config');
const logger = require('../../config/logger');

const posthogClient = new PostHog(config.posthog.apiKey, {
  host: config.posthog.host,
  flushAt: 1,
  flushInterval: 0
});

class PostHogService {
  constructor() {
    this.client = posthogClient;
  }

  // Capture usage event
  async captureUsageEvent({ userId, eventName, properties = {} }) {
    try {
      await this.client.capture({
        distinctId: userId,
        event: eventName,
        properties: {
          ...properties,
          $lib: 'node',
          $lib_version: '1.0.0'
        }
      });

      logger.debug(`PostHog event captured: ${eventName} for user ${userId}`);
    } catch (error) {
      logger.error('PostHog capture event error:', error);
    }
  }

  // Track model usage
  async trackModelUsage(userId, modelId, usageAmount, metadata = {}) {
    return this.captureUsageEvent({
      userId,
      eventName: 'model_used',
      properties: {
        model_id: modelId,
        usage_amount: usageAmount,
        usage_unit: 'units',
        ...metadata
      }
    });
  }

  // Track cloud feature usage
  async trackCloudFeatureUsage(userId, featureType, usageAmount, metadata = {}) {
    return this.captureUsageEvent({
      userId,
      eventName: 'cloud_feature_used',
      properties: {
        feature_type: featureType,
        usage_amount: usageAmount,
        usage_unit: 'units',
        ...metadata
      }
    });
  }

  // Track billing event
  async trackBillingEvent(userId, eventName, properties = {}) {
    return this.captureUsageEvent({
      userId,
      eventName,
      properties: {
        category: 'billing',
        ...properties
      }
    });
  }

  // Identify user with properties
  async identifyUser(userId, properties = {}) {
    try {
      await this.client.identify({
        distinctId: userId,
        properties
      });

      logger.debug(`PostHog user identified: ${userId}`);
    } catch (error) {
      logger.error('PostHog identify user error:', error);
    }
  }

  // Shutdown client (call on server exit)
  async shutdown() {
    await this.client.shutdown();
  }
}

module.exports = new PostHogService();
