const prisma = require('../../models/prisma');
const logger = require('../../config/logger');
const stripeService = require('../../services/stripe/stripe.service');
const auditService = require('../../services/billing/audit.service');

class SubscriptionController {
  // Create subscription
  async createSubscription(req, res) {
    try {
      const { userId, planId, stripeSubscriptionId, trialEnd } = req.body;

      if (!userId || !planId) {
        return res.status(400).json({ error: 'Missing required fields: userId and planId' });
      }

      const subscription = await prisma.subscription.create({
        data: {
          userId,
          planId,
          stripeSubscriptionId,
          status: 'active',
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          trialEnd: trialEnd ? new Date(trialEnd) : null
        }
      });

      logger.info(`Subscription created: ${subscription.id}`);

      // Log audit entry
      await auditService.logUserAction(userId, 'subscription_created', 'subscription', subscription.id, {
        planId,
        trialEnd
      });

      res.json(subscription);
    } catch (error) {
      logger.error('Error creating subscription:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get subscription by ID
  async getSubscriptionById(req, res) {
    try {
      const { subscriptionId } = req.params;

      const subscription = await prisma.subscription.findUnique({
        where: { id: subscriptionId },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              name: true
            }
          }
        }
      });

      if (!subscription) {
        return res.status(404).json({ error: 'Subscription not found' });
      }

      res.json(subscription);
    } catch (error) {
      logger.error('Error fetching subscription:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get user's subscriptions
  async getSubscriptionsByUser(req, res) {
    try {
      const { userId } = req.params;

      const subscriptions = await prisma.subscription.findMany({
        where: { userId },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              name: true
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      });

      res.json(subscriptions);
    } catch (error) {
      logger.error('Error fetching subscriptions:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Update subscription
  async updateSubscription(req, res) {
    try {
      const { subscriptionId } = req.params;
      const { planId, status, trialEnd } = req.body;

      const subscription = await prisma.subscription.update({
        where: { id: subscriptionId },
        data: {
          planId,
          status,
          trialEnd: trialEnd ? new Date(trialEnd) : null
        }
      });

      logger.info(`Subscription updated: ${subscription.id}`);

      // Log audit entry
      await auditService.logUserAction(subscription.userId, 'subscription_updated', 'subscription', subscription.id, {
        changes: req.body
      });

      res.json(subscription);
    } catch (error) {
      logger.error('Error updating subscription:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Cancel subscription
  async cancelSubscription(req, res) {
    try {
      const { subscriptionId } = req.params;

      const subscription = await prisma.subscription.update({
        where: { id: subscriptionId },
        data: {
          status: 'cancelled'
        }
      });

      // Cancel in Stripe if Stripe subscription ID exists
      if (subscription.stripeSubscriptionId) {
        await stripeService.cancelSubscription(subscription.stripeSubscriptionId);
      }

      logger.info(`Subscription cancelled: ${subscription.id}`);

      // Log audit entry
      await auditService.logUserAction(subscription.userId, 'subscription_cancelled', 'subscription', subscription.id);

      res.json(subscription);
    } catch (error) {
      logger.error('Error cancelling subscription:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get active subscriptions count
  async getActiveSubscriptionsCount(req, res) {
    try {
      const count = await prisma.subscription.count({
        where: { status: 'active' }
      });

      res.json({ count });
    } catch (error) {
      logger.error('Error fetching active subscriptions count:', error);
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new SubscriptionController();
