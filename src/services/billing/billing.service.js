const prisma = require('../../models/prisma');
const logger = require('../../config/logger');
const stripeService = require('../stripe/stripe.service');
const usageService = require('../usage/usage.service');
const posthogService = require('../usage/posthog.service');

class BillingService {
  // Per-model pricing configuration
  modelPricing = {
    'gpt-4': { pricePerUnit: 0.002, unit: 'tokens' },
    'gpt-3.5-turbo': { pricePerUnit: 0.0001, unit: 'tokens' },
    'claude-3-opus': { pricePerUnit: 0.015, unit: 'tokens' },
    'claude-3-sonnet': { pricePerUnit: 0.003, unit: 'tokens' },
    'dalle-3': { pricePerUnit: 0.04, unit: 'images' }
  };

  // Cloud feature pricing configuration
  cloudFeaturePricing = {
    'cloud-storage': { pricePerUnit: 0.02, unit: 'gb-hours' },
    'api-calls': { pricePerUnit: 0.001, unit: 'calls' },
    'processing-time': { pricePerUnit: 0.10, unit: 'hour' }
  };

  // Calculate usage cost for a specific model
  calculateModelUsageCost(modelId, usageAmount) {
    const pricing = this.modelPricing[modelId];
    if (!pricing) {
      throw new Error(`No pricing configured for model: ${modelId}`);
    }

    return usageAmount * pricing.pricePerUnit;
  }

  // Calculate usage cost for a cloud feature
  calculateCloudFeatureCost(featureType, usageAmount) {
    const pricing = this.cloudFeaturePricing[featureType];
    if (!pricing) {
      throw new Error(`No pricing configured for feature: ${featureType}`);
    }

    return usageAmount * pricing.pricePerUnit;
  }

  // Calculate total cost for all usage events in a period
  async calculateTotalUsageCost(userId, startDate, endDate) {
    const usageEvents = await prisma.usageEvent.findMany({
      where: {
        userId,
        eventDate: {
          gte: startDate,
          lte: endDate
        }
      }
    });

    let totalCost = 0;

    for (const event of usageEvents) {
      if (event.modelId) {
        totalCost += this.calculateModelUsageCost(event.modelId, event.usageAmount);
      } else if (event.featureType) {
        totalCost += this.calculateCloudFeatureCost(event.featureType, event.usageAmount);
      }
    }

    return totalCost;
  }

  // Create an invoice for a user
  async createInvoice(userId, startDate, endDate) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: {
          subscriptions: {
            where: { status: 'active' }
          }
        }
      });

      if (!user) {
        throw new Error(`User not found: ${userId}`);
      }

      if (user.subscriptions.length === 0) {
        throw new Error(`User has no active subscriptions: ${userId}`);
      }

      // Calculate usage cost
      const usageCost = await this.calculateTotalUsageCost(userId, startDate, endDate);

      // Create invoice
      const invoice = await prisma.invoice.create({
        data: {
          userId,
          subscriptionId: user.subscriptions[0].id,
          amountDue: usageCost,
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days from now
        }
      });

      logger.info(`Invoice created for user ${userId}: ${invoice.id}`);

      // Track billing event in PostHog
      await posthogService.trackBillingEvent(
        userId,
        'invoice_created',
        {
          invoiceId: invoice.id,
          amountDue: usageCost,
          periodStart: startDate.toISOString(),
          periodEnd: endDate.toISOString()
        }
      );

      return invoice;
    } catch (error) {
      logger.error('Error creating invoice:', error);
      throw error;
    }
  }

  // Apply promotional code to user's subscription
  async applyPromoCode(userId, promoCode) {
    try {
      const promotion = await prisma.promotion.findFirst({
        where: {
          code: promoCode.toUpperCase(),
          isActive: true,
          validFrom: { lte: new Date() },
          validUntil: { gte: new Date() },
          ...(promotion.maxUses ? { currentUses: { lt: promotion.maxUses } } : {})
        }
      });

      if (!promotion) {
        throw new Error('Invalid or expired promotional code');
      }

      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: {
          subscriptions: {
            where: { status: 'active' }
          }
        }
      });

      if (!user || user.subscriptions.length === 0) {
        throw new Error('User has no active subscription to apply promo code');
      }

      // Apply promo code to Stripe subscription if Stripe customer exists
      if (user.stripeCustomerId && user.subscriptions[0].stripeSubscriptionId) {
        await stripeService.applyCoupon(
          user.subscriptions[0].stripeSubscriptionId,
          promotion.code
        );
      }

      // Update promotion usage count
      await prisma.promotion.update({
        where: { id: promotion.id },
        data: { currentUses: promotion.currentUses + 1 }
      });

      logger.info(`Promo code ${promoCode} applied to user ${userId}`);

      // Track billing event in PostHog
      await posthogService.trackBillingEvent(
        userId,
        'promo_code_applied',
        {
          promoCode,
          discountType: promotion.discountType,
          discountValue: promotion.discountValue
        }
      );

      return promotion;
    } catch (error) {
      logger.error('Error applying promo code:', error);
      throw error;
    }
  }

  // Extend user's trial period
  async extendTrialPeriod(userId, extensionDays, reason = 'Trial extension') {
    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: {
          subscriptions: {
            where: { status: 'active' }
          }
        }
      });

      if (!user || user.subscriptions.length === 0) {
        throw new Error('User has no active subscription to extend trial');
      }

      const subscription = user.subscriptions[0];
      
      // Calculate new trial end date
      const newTrialEnd = new Date(subscription.trialEnd || new Date());
      newTrialEnd.setDate(newTrialEnd.getDate() + extensionDays);

      // Update subscription
      const updatedSubscription = await prisma.subscription.update({
        where: { id: subscription.id },
        data: {
          trialEnd: newTrialEnd
        }
      });

      // Create trial extension record
      await prisma.trialExtension.create({
        data: {
          userId,
          subscriptionId: subscription.id,
          extensionDays,
          reason
        }
      });

      logger.info(`Trial extended for user ${userId} by ${extensionDays} days`);

      // Track billing event in PostHog
      await posthogService.trackBillingEvent(
        userId,
        'trial_extended',
        {
          extensionDays,
          newTrialEnd: newTrialEnd.toISOString(),
          reason
        }
      );

      return updatedSubscription;
    } catch (error) {
      logger.error('Error extending trial period:', error);
      throw error;
    }
  }

  // Get user's billing history
  async getBillingHistory(userId, options = {}) {
    const { limit = 50, offset = 0, startDate, endDate, status } = options;

    const where = {
      userId
    };

    if (startDate) {
      where.invoiceDate = { ...where.invoiceDate, gte: new Date(startDate) };
    }
    if (endDate) {
      where.invoiceDate = { ...where.invoiceDate, lte: new Date(endDate) };
    }
    if (status) {
      where.status = status;
    }

    try {
      const [invoices, total] = await Promise.all([
        prisma.invoice.findMany({
          where,
          orderBy: { invoiceDate: 'desc' },
          take: limit,
          skip: offset
        }),
        prisma.invoice.count({ where })
      ]);

      return {
        invoices,
        total,
        limit,
        offset
      };
    } catch (error) {
      logger.error('Error fetching billing history:', error);
      throw error;
    }
  }

  // Mark invoice as paid
  async markInvoiceAsPaid(invoiceId, paymentDetails = {}) {
    try {
      const invoice = await prisma.invoice.findUnique({
        where: { id: invoiceId }
      });

      if (!invoice) {
        throw new Error(`Invoice not found: ${invoiceId}`);
      }

      if (invoice.status === 'paid') {
        logger.warn(`Invoice ${invoiceId} is already paid`);
        return invoice;
      }

      const updatedInvoice = await prisma.invoice.update({
        where: { id: invoiceId },
        data: {
          status: 'paid',
          amountPaid: invoice.amountDue,
          paidDate: new Date()
        }
      });

      logger.info(`Invoice ${invoiceId} marked as paid`);

      // Track billing event in PostHog
      const user = await prisma.user.findUnique({
        where: { id: invoice.userId }
      });

      await posthogService.trackBillingEvent(
        invoice.userId,
        'invoice_paid',
        {
          invoiceId: invoice.id,
          amountPaid: invoice.amountDue,
          paymentMethod: paymentDetails.paymentMethod || 'credit_card',
          transactionId: paymentDetails.transactionId
        }
      );

      return updatedInvoice;
    } catch (error) {
      logger.error('Error marking invoice as paid:', error);
      throw error;
    }
  }
}

module.exports = new BillingService();
