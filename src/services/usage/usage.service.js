const prisma = require('../../models/prisma');
const logger = require('../../config/logger');
const posthogService = require('./posthog.service');

class UsageService {
  // Create new usage event
  async createUsageEvent(data) {
    try {
      const usageEvent = await prisma.usageEvent.create({
        data: {
          ...data,
          eventDate: new Date()
        }
      });

      logger.debug(`Usage event created: ${usageEvent.id}`);

      // Send event to PostHog for analytics
      if (data.modelId) {
        await posthogService.trackModelUsage(
          data.userId,
          data.modelId,
          data.usageAmount,
          data.metadata
        );
      } else if (data.featureType) {
        await posthogService.trackCloudFeatureUsage(
          data.userId,
          data.featureType,
          data.usageAmount,
          data.metadata
        );
      }

      return usageEvent;
    } catch (error) {
      logger.error('Error creating usage event:', error);
      throw error;
    }
  }

  // Get usage events by user
  async getUsageEventsByUser(userId, options = {}) {
    const { limit = 100, offset = 0, startDate, endDate, modelId, featureType } = options;

    const where = {
      userId
    };

    if (startDate) {
      where.eventDate = { ...where.eventDate, gte: new Date(startDate) };
    }
    if (endDate) {
      where.eventDate = { ...where.eventDate, lte: new Date(endDate) };
    }
    if (modelId) {
      where.modelId = modelId;
    }
    if (featureType) {
      where.featureType = featureType;
    }

    try {
      const [events, total] = await Promise.all([
        prisma.usageEvent.findMany({
          where,
          orderBy: { eventDate: 'desc' },
          take: limit,
          skip: offset
        }),
        prisma.usageEvent.count({ where })
      ]);

      return {
        events,
        total,
        limit,
        offset
      };
    } catch (error) {
      logger.error('Error fetching usage events:', error);
      throw error;
    }
  }

  // Get usage aggregation by user and period
  async getUsageAggregationByUser(userId, period = 'month') {
    const now = new Date();
    let startDate;

    switch (period) {
      case 'day':
        startDate = new Date(now.setDate(now.getDate() - 1));
        break;
      case 'week':
        startDate = new Date(now.setDate(now.getDate() - 7));
        break;
      case 'month':
        startDate = new Date(now.setMonth(now.getMonth() - 1));
        break;
      case 'quarter':
        startDate = new Date(now.setMonth(now.getMonth() - 3));
        break;
      case 'year':
        startDate = new Date(now.setFullYear(now.getFullYear() - 1));
        break;
      default:
        startDate = new Date(now.setMonth(now.getMonth() - 1));
    }

    try {
      const aggregations = await prisma.usageEvent.groupBy({
        by: ['modelId', 'featureType'],
        where: {
          userId,
          eventDate: {
            gte: startDate,
            lte: new Date()
          }
        },
        _sum: {
          usageAmount: true
        },
        _count: true
      });

      return aggregations;
    } catch (error) {
      logger.error('Error fetching usage aggregations:', error);
      throw error;
    }
  }

  // Get model usage statistics
  async getModelUsageStatistics(modelId, options = {}) {
    const { startDate, endDate } = options;

    const where = {
      modelId
    };

    if (startDate) {
      where.eventDate = { ...where.eventDate, gte: new Date(startDate) };
    }
    if (endDate) {
      where.eventDate = { ...where.eventDate, lte: new Date(endDate) };
    }

    try {
      const [usageData, totalUsers] = await Promise.all([
        prisma.usageEvent.groupBy({
          by: ['userId'],
          where,
          _sum: {
            usageAmount: true
          }
        }),
        prisma.usageEvent.findMany({
          where,
          select: { userId: true },
          distinct: ['userId']
        })
      ]);

      const totalUsage = usageData.reduce((sum, item) => sum + (item._sum.usageAmount || 0), 0);
      const averageUsage = totalUsage / totalUsers.length;

      return {
        modelId,
        totalUsers: totalUsers.length,
        totalUsage,
        averageUsage
      };
    } catch (error) {
      logger.error('Error fetching model usage statistics:', error);
      throw error;
    }
  }

  // Get cloud feature usage statistics
  async getFeatureUsageStatistics(featureType, options = {}) {
    const { startDate, endDate } = options;

    const where = {
      featureType
    };

    if (startDate) {
      where.eventDate = { ...where.eventDate, gte: new Date(startDate) };
    }
    if (endDate) {
      where.eventDate = { ...where.eventDate, lte: new Date(endDate) };
    }

    try {
      const [usageData, totalUsers] = await Promise.all([
        prisma.usageEvent.groupBy({
          by: ['userId'],
          where,
          _sum: {
            usageAmount: true
          }
        }),
        prisma.usageEvent.findMany({
          where,
          select: { userId: true },
          distinct: ['userId']
        })
      ]);

      const totalUsage = usageData.reduce((sum, item) => sum + (item._sum.usageAmount || 0), 0);
      const averageUsage = totalUsage / totalUsers.length;

      return {
        featureType,
        totalUsers: totalUsers.length,
        totalUsage,
        averageUsage
      };
    } catch (error) {
      logger.error('Error fetching feature usage statistics:', error);
      throw error;
    }
  }

  // Delete old usage events (for data retention)
  async deleteOldUsageEvents(olderThanDays = 365) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    try {
      const deletedCount = await prisma.usageEvent.deleteMany({
        where: {
          eventDate: {
            lt: cutoffDate
          }
        }
      });

      logger.info(`Deleted ${deletedCount.count} old usage events`);
      return deletedCount.count;
    } catch (error) {
      logger.error('Error deleting old usage events:', error);
      throw error;
    }
  }
}

module.exports = new UsageService();
