const usageService = require('../../services/usage/usage.service');
const logger = require('../../config/logger');

class UsageController {
  // Create usage event
  async createUsageEvent(req, res) {
    try {
      const { userId, modelId, featureType, usageAmount, usageUnit = 'units', metadata } = req.body;

      if (!userId || (!modelId && !featureType) || !usageAmount) {
        return res.status(400).json({
          error: 'Missing required fields: userId, modelId or featureType, and usageAmount'
        });
      }

      const usageEvent = await usageService.createUsageEvent({
        userId,
        modelId,
        featureType,
        usageAmount,
        usageUnit,
        metadata
      });

      logger.info(`Usage event created: ${usageEvent.id}`);
      res.status(201).json(usageEvent);
    } catch (error) {
      logger.error('Error creating usage event:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get usage events by user
  async getUsageEventsByUser(req, res) {
    try {
      const { userId } = req.params;
      const { limit = 100, offset = 0, startDate, endDate, modelId, featureType } = req.query;

      const usageData = await usageService.getUsageEventsByUser(userId, {
        limit: parseInt(limit),
        offset: parseInt(offset),
        startDate,
        endDate,
        modelId,
        featureType
      });

      res.json(usageData);
    } catch (error) {
      logger.error('Error fetching usage events:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get usage aggregation by user and period
  async getUsageAggregationByUser(req, res) {
    try {
      const { userId } = req.params;
      const { period = 'month' } = req.query;

      const aggregations = await usageService.getUsageAggregationByUser(userId, period);
      res.json(aggregations);
    } catch (error) {
      logger.error('Error fetching usage aggregations:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get model usage statistics
  async getModelUsageStatistics(req, res) {
    try {
      const { modelId } = req.params;
      const { startDate, endDate } = req.query;

      const statistics = await usageService.getModelUsageStatistics(modelId, {
        startDate,
        endDate
      });

      res.json(statistics);
    } catch (error) {
      logger.error('Error fetching model usage statistics:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get cloud feature usage statistics
  async getFeatureUsageStatistics(req, res) {
    try {
      const { featureType } = req.params;
      const { startDate, endDate } = req.query;

      const statistics = await usageService.getFeatureUsageStatistics(featureType, {
        startDate,
        endDate
      });

      res.json(statistics);
    } catch (error) {
      logger.error('Error fetching feature usage statistics:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get usage trend data
  async getUsageTrend(req, res) {
    try {
      const { userId, modelId, featureType, period = 'month' } = req.query;

      if (!userId && !modelId && !featureType) {
        return res.status(400).json({
          error: 'At least one of userId, modelId, or featureType is required'
        });
      }

      let trendData;

      if (userId) {
        const usageData = await usageService.getUsageEventsByUser(userId, {
          startDate: this.getPeriodStart(period),
          endDate: new Date()
        });

        // Aggregate by day
        const dailyUsage = this.aggregateByDay(usageData.events);
        trendData = Object.entries(dailyUsage).map(([date, usage]) => ({
          date,
          usage
        }));
      } else if (modelId) {
        const statistics = await usageService.getModelUsageStatistics(modelId, {
          startDate: this.getPeriodStart(period),
          endDate: new Date()
        });

        trendData = this.aggregateByDay(statistics.events);
      } else if (featureType) {
        const statistics = await usageService.getFeatureUsageStatistics(featureType, {
          startDate: this.getPeriodStart(period),
          endDate: new Date()
        });

        trendData = this.aggregateByDay(statistics.events);
      }

      res.json(trendData);
    } catch (error) {
      logger.error('Error fetching usage trend:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Helper methods
  getPeriodStart(period) {
    const now = new Date();
    const startDate = new Date(now);

    switch (period) {
      case 'day':
        startDate.setDate(now.getDate() - 1);
        break;
      case 'week':
        startDate.setDate(now.getDate() - 7);
        break;
      case 'month':
        startDate.setMonth(now.getMonth() - 1);
        break;
      case 'quarter':
        startDate.setMonth(now.getMonth() - 3);
        break;
      case 'year':
        startDate.setFullYear(now.getFullYear() - 1);
        break;
      default:
        startDate.setMonth(now.getMonth() - 1);
    }

    startDate.setHours(0, 0, 0, 0);
    return startDate;
  }

  aggregateByDay(events) {
    const dailyUsage = {};
    events.forEach(event => {
      const date = event.eventDate.toISOString().split('T')[0];
      if (!dailyUsage[date]) {
        dailyUsage[date] = 0;
      }
      dailyUsage[date] += event.usageAmount;
    });
    return dailyUsage;
  }
}

module.exports = new UsageController();
