const prisma = require('../../models/prisma');
const logger = require('../../config/logger');
const usageService = require('../usage/usage.service');
const billingService = require('../billing/billing.service');

class ReportingService {
  // Get usage report by user
  async getUserUsageReport(userId, period = 'month', options = {}) {
    const { startDate, endDate } = options;

    try {
      // Get usage events
      const usageEvents = await usageService.getUsageEventsByUser(userId, {
        startDate,
        endDate
      });

      // Calculate costs
      let totalCost = 0;
      const modelCosts = {};
      const featureCosts = {};

      for (const event of usageEvents.events) {
        if (event.modelId) {
          const cost = billingService.calculateModelUsageCost(
            event.modelId,
            event.usageAmount
          );
          totalCost += cost;
          modelCosts[event.modelId] = (modelCosts[event.modelId] || 0) + cost;
        } else if (event.featureType) {
          const cost = billingService.calculateCloudFeatureCost(
            event.featureType,
            event.usageAmount
          );
          totalCost += cost;
          featureCosts[event.featureType] = (featureCosts[event.featureType] || 0) + cost;
        }
      }

      // Get billing information
      const billingHistory = await billingService.getBillingHistory(userId, {
        startDate,
        endDate
      });

      // Calculate average daily usage
      const daysInPeriod = this.calculateDaysInPeriod(period, startDate, endDate);
      const averageDailyCost = totalCost / daysInPeriod;

      return {
        period,
        startDate: startDate || this.getPeriodStart(period),
        endDate: endDate || new Date(),
        totalCost,
        averageDailyCost,
        modelCosts,
        featureCosts,
        usageEvents: usageEvents.events.length,
        invoices: billingHistory.invoices,
        totalInvoices: billingHistory.total
      };
    } catch (error) {
      logger.error('Error generating user usage report:', error);
      throw error;
    }
  }

  // Get usage report by model
  async getModelUsageReport(modelId, period = 'month', options = {}) {
    const { startDate, endDate } = options;

    try {
      const statistics = await usageService.getModelUsageStatistics(modelId, {
        startDate,
        endDate
      });

      // Get daily usage trend
      const dailyUsage = await this.getDailyUsageTrend('model', modelId, period, startDate, endDate);

      // Calculate costs
      const totalCost = statistics.totalUsage * billingService.modelPricing[modelId].pricePerUnit;

      return {
        modelId,
        period,
        startDate: startDate || this.getPeriodStart(period),
        endDate: endDate || new Date(),
        totalUsage: statistics.totalUsage,
        totalCost,
        totalUsers: statistics.totalUsers,
        averageUsage: statistics.averageUsage,
        dailyUsage,
        pricing: billingService.modelPricing[modelId]
      };
    } catch (error) {
      logger.error('Error generating model usage report:', error);
      throw error;
    }
  }

  // Get usage report by cloud feature
  async getFeatureUsageReport(featureType, period = 'month', options = {}) {
    const { startDate, endDate } = options;

    try {
      const statistics = await usageService.getFeatureUsageStatistics(featureType, {
        startDate,
        endDate
      });

      // Get daily usage trend
      const dailyUsage = await this.getDailyUsageTrend('feature', featureType, period, startDate, endDate);

      // Calculate costs
      const totalCost = statistics.totalUsage * billingService.cloudFeaturePricing[featureType].pricePerUnit;

      return {
        featureType,
        period,
        startDate: startDate || this.getPeriodStart(period),
        endDate: endDate || new Date(),
        totalUsage: statistics.totalUsage,
        totalCost,
        totalUsers: statistics.totalUsers,
        averageUsage: statistics.averageUsage,
        dailyUsage,
        pricing: billingService.cloudFeaturePricing[featureType]
      };
    } catch (error) {
      logger.error('Error generating feature usage report:', error);
      throw error;
    }
  }

  // Get daily usage trend
  async getDailyUsageTrend(type, id, period, startDate, endDate) {
    const periodStart = startDate || this.getPeriodStart(period);
    const periodEnd = endDate || new Date();

    const where = {
      eventDate: {
        gte: periodStart,
        lte: periodEnd
      }
    };

    if (type === 'model') {
      where.modelId = id;
    } else if (type === 'feature') {
      where.featureType = id;
    }

    try {
      const events = await prisma.usageEvent.findMany({
        where,
        select: {
          eventDate: true,
          usageAmount: true
        },
        orderBy: {
          eventDate: 'asc'
        }
      });

      // Aggregate by date
      const dailyUsage = {};
      events.forEach(event => {
        const date = event.eventDate.toISOString().split('T')[0];
        if (!dailyUsage[date]) {
          dailyUsage[date] = 0;
        }
        dailyUsage[date] += event.usageAmount;
      });

      return Object.entries(dailyUsage).map(([date, usage]) => ({
        date,
        usage
      }));
    } catch (error) {
      logger.error('Error fetching daily usage trend:', error);
      return [];
    }
  }

  // Get system-wide usage report
  async getSystemUsageReport(period = 'month', options = {}) {
    const { startDate, endDate } = options;

    try {
      const periodStart = startDate || this.getPeriodStart(period);
      const periodEnd = endDate || new Date();

      // Get all active users in period
      const activeUsers = await prisma.user.findMany({
        where: {
          subscriptions: {
            some: {
              status: 'active',
              currentPeriodStart: { lte: periodEnd },
              currentPeriodEnd: { gte: periodStart }
            }
          }
        },
        select: {
          id: true,
          email: true,
          name: true
        }
      });

      // Calculate system-wide metrics
      let totalUsage = 0;
      let totalCost = 0;
      const modelUsage = {};
      const featureUsage = {};

      for (const user of activeUsers) {
        const userReport = await this.getUserUsageReport(user.id, period, {
          startDate: periodStart,
          endDate: periodEnd
        });

        totalCost += userReport.totalCost;
        
        Object.entries(userReport.modelCosts).forEach(([modelId, cost]) => {
          if (!modelUsage[modelId]) {
            modelUsage[modelId] = { usage: 0, cost: 0 };
          }
          const modelPrice = billingService.modelPricing[modelId].pricePerUnit;
          const usageAmount = cost / modelPrice;
          modelUsage[modelId].usage += usageAmount;
          modelUsage[modelId].cost += cost;
          totalUsage += usageAmount;
        });

        Object.entries(userReport.featureCosts).forEach(([featureType, cost]) => {
          if (!featureUsage[featureType]) {
            featureUsage[featureType] = { usage: 0, cost: 0 };
          }
          const featurePrice = billingService.cloudFeaturePricing[featureType].pricePerUnit;
          const usageAmount = cost / featurePrice;
          featureUsage[featureType].usage += usageAmount;
          featureUsage[featureType].cost += cost;
          totalUsage += usageAmount;
        });
      }

      return {
        period,
        startDate: periodStart,
        endDate: periodEnd,
        totalUsers: activeUsers.length,
        totalUsage,
        totalCost,
        averageCostPerUser: totalCost / activeUsers.length,
        modelUsage,
        featureUsage
      };
    } catch (error) {
      logger.error('Error generating system usage report:', error);
      throw error;
    }
  }

  // Get revenue report
  async getRevenueReport(period = 'month', options = {}) {
    const { startDate, endDate } = options;

    try {
      const periodStart = startDate || this.getPeriodStart(period);
      const periodEnd = endDate || new Date();

      // Get all paid invoices in period
      const paidInvoices = await prisma.invoice.findMany({
        where: {
          status: 'paid',
          paidDate: {
            gte: periodStart,
            lte: periodEnd
          }
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              name: true
            }
          }
        },
        orderBy: {
          paidDate: 'asc'
        }
      });

      // Calculate revenue metrics
      const totalRevenue = paidInvoices.reduce((sum, invoice) => sum + invoice.amountPaid, 0);
      const averageInvoiceAmount = totalRevenue / paidInvoices.length;
      const uniquePayingUsers = new Set(paidInvoices.map(invoice => invoice.userId)).size;

      // Revenue by payment method (if available)
      const revenueByPaymentMethod = {};
      paidInvoices.forEach(invoice => {
        const paymentMethod = invoice.metadata?.paymentMethod || 'unknown';
        revenueByPaymentMethod[paymentMethod] = (revenueByPaymentMethod[paymentMethod] || 0) + invoice.amountPaid;
      });

      return {
        period,
        startDate: periodStart,
        endDate: periodEnd,
        totalRevenue,
        averageInvoiceAmount,
        totalInvoices: paidInvoices.length,
        uniquePayingUsers,
        revenueByPaymentMethod,
        invoices: paidInvoices.slice(0, 50) // Return first 50 invoices for reference
      };
    } catch (error) {
      logger.error('Error generating revenue report:', error);
      throw error;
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

  calculateDaysInPeriod(period, startDate, endDate) {
    if (startDate && endDate) {
      const diffTime = endDate - startDate;
      return diffTime / (1000 * 60 * 60 * 24);
    }

    switch (period) {
      case 'day':
        return 1;
      case 'week':
        return 7;
      case 'month':
        return 30;
      case 'quarter':
        return 90;
      case 'year':
        return 365;
      default:
        return 30;
    }
  }
}

module.exports = new ReportingService();
