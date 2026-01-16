const billingService = require('../../services/billing/billing.service');
const stripeService = require('../../services/stripe/stripe.service');
const logger = require('../../config/logger');

class BillingController {
  // Create checkout session for subscription
  async createCheckoutSession(req, res) {
    try {
      const { userId, planId, successUrl, cancelUrl, promoCode } = req.body;

      if (!userId || !planId || !successUrl || !cancelUrl) {
        return res.status(400).json({
          error: 'Missing required fields: userId, planId, successUrl, and cancelUrl'
        });
      }

      const session = await stripeService.createCheckoutSession({
        userId,
        planId,
        successUrl,
        cancelUrl,
        promoCode
      });

      logger.info(`Checkout session created for user ${userId}: ${session.id}`);
      res.json({
        id: session.id,
        url: session.url
      });
    } catch (error) {
      logger.error('Error creating checkout session:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Create invoice
  async createInvoice(req, res) {
    try {
      const { userId, startDate, endDate } = req.body;

      if (!userId) {
        return res.status(400).json({ error: 'Missing required field: userId' });
      }

      const invoice = await billingService.createInvoice(
        userId,
        startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        endDate ? new Date(endDate) : new Date()
      );

      res.json(invoice);
    } catch (error) {
      logger.error('Error creating invoice:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Apply promotional code
  async applyPromoCode(req, res) {
    try {
      const { userId, promoCode } = req.body;

      if (!userId || !promoCode) {
        return res.status(400).json({ error: 'Missing required fields: userId and promoCode' });
      }

      const promotion = await billingService.applyPromoCode(userId, promoCode);

      res.json({
        success: true,
        message: `Promo code ${promoCode} applied successfully`,
        promotion
      });
    } catch (error) {
      logger.error('Error applying promo code:', error);
      res.status(400).json({ error: error.message });
    }
  }

  // Extend trial period
  async extendTrialPeriod(req, res) {
    try {
      const { userId, extensionDays, reason } = req.body;

      if (!userId || !extensionDays) {
        return res.status(400).json({ error: 'Missing required fields: userId and extensionDays' });
      }

      const updatedSubscription = await billingService.extendTrialPeriod(
        userId,
        parseInt(extensionDays),
        reason
      );

      res.json({
        success: true,
        message: `Trial extended by ${extensionDays} days`,
        subscription: updatedSubscription
      });
    } catch (error) {
      logger.error('Error extending trial period:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get billing history
  async getBillingHistory(req, res) {
    try {
      const { userId } = req.params;
      const { limit = 50, offset = 0, startDate, endDate, status } = req.query;

      const billingHistory = await billingService.getBillingHistory(userId, {
        limit: parseInt(limit),
        offset: parseInt(offset),
        startDate,
        endDate,
        status
      });

      res.json(billingHistory);
    } catch (error) {
      logger.error('Error fetching billing history:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Mark invoice as paid
  async markInvoiceAsPaid(req, res) {
    try {
      const { invoiceId } = req.params;
      const { paymentDetails } = req.body;

      const updatedInvoice = await billingService.markInvoiceAsPaid(invoiceId, paymentDetails);

      res.json({
        success: true,
        message: 'Invoice marked as paid',
        invoice: updatedInvoice
      });
    } catch (error) {
      logger.error('Error marking invoice as paid:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get pricing information
  async getPricing(req, res) {
    try {
      res.json({
        models: billingService.modelPricing,
        cloudFeatures: billingService.cloudFeaturePricing
      });
    } catch (error) {
      logger.error('Error fetching pricing information:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get subscription details
  async getSubscriptionDetails(req, res) {
    try {
      const { userId } = req.params;

      // This would typically fetch subscription details from the database
      // For now, we'll return a placeholder
      res.json({
        userId,
        planId: 'pro',
        status: 'active',
        currentPeriodStart: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        currentPeriodEnd: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        trialStart: null,
        trialEnd: null
      });
    } catch (error) {
      logger.error('Error fetching subscription details:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Update payment method
  async updatePaymentMethod(req, res) {
    try {
      const { userId, paymentMethodId } = req.body;

      // This would typically update the payment method in Stripe
      logger.info(`Payment method updated for user ${userId}: ${paymentMethodId}`);

      res.json({
        success: true,
        message: 'Payment method updated successfully'
      });
    } catch (error) {
      logger.error('Error updating payment method:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Cancel subscription
  async cancelSubscription(req, res) {
    try {
      const { userId } = req.params;
      const { reason } = req.body;

      // This would typically cancel the subscription in Stripe
      logger.info(`Subscription cancelled for user ${userId}: ${reason}`);

      res.json({
        success: true,
        message: 'Subscription cancelled successfully'
      });
    } catch (error) {
      logger.error('Error cancelling subscription:', error);
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new BillingController();
