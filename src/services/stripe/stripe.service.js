const stripe = require('stripe');
const config = require('../../config');
const logger = require('../../config/logger');
const prisma = require('../../models/prisma');

const stripeClient = stripe(config.stripe.secretKey);

class StripeService {
  constructor() {
    this.client = stripeClient;
  }

  // Create a Stripe customer
  async createCustomer(user) {
    try {
      const customer = await this.client.customers.create({
        email: user.email,
        name: user.name
      });

      return customer;
    } catch (error) {
      logger.error('Stripe create customer error:', error);
      throw error;
    }
  }

  // Create a checkout session for subscription
  async createCheckoutSession({ user, planId, successUrl, cancelUrl, promoCode }) {
    try {
      let customerId = user.stripeCustomerId;

      if (!customerId) {
        const customer = await this.createCustomer(user);
        customerId = customer.id;
        
        // Update user with Stripe customer ID
        await prisma.user.update({
          where: { id: user.id },
          data: { stripeCustomerId: customerId }
        });
      }

      const session = await this.client.checkout.sessions.create({
        customer: customerId,
        payment_method_types: ['card'],
        line_items: [
          {
            price: planId,
            quantity: 1
          }
        ],
        mode: 'subscription',
        success_url: successUrl,
        cancel_url: cancelUrl,
        discounts: promoCode ? [{ coupon: promoCode }] : undefined
      });

      return session;
    } catch (error) {
      logger.error('Stripe create checkout session error:', error);
      throw error;
    }
  }

  // Create a payment intent for one-time payments
  async createPaymentIntent({ amount, currency = 'usd', metadata = {} }) {
    try {
      const paymentIntent = await this.client.paymentIntents.create({
        amount: Math.round(amount * 100), // Convert to cents
        currency,
        metadata
      });

      return paymentIntent;
    } catch (error) {
      logger.error('Stripe create payment intent error:', error);
      throw error;
    }
  }

  // Retrieve subscription details
  async getSubscription(subscriptionId) {
    try {
      return await this.client.subscriptions.retrieve(subscriptionId);
    } catch (error) {
      logger.error('Stripe get subscription error:', error);
      throw error;
    }
  }

  // Cancel subscription
  async cancelSubscription(subscriptionId) {
    try {
      return await this.client.subscriptions.update(subscriptionId, {
        cancel_at_period_end: true
      });
    } catch (error) {
      logger.error('Stripe cancel subscription error:', error);
      throw error;
    }
  }

  // Create a promotional coupon
  async createCoupon({ code, discountType, discountValue, duration = 'once', durationInMonths = null }) {
    try {
      const coupon = await this.client.coupons.create({
        percent_off: discountType === 'percentage' ? discountValue : null,
        amount_off: discountType === 'fixed' ? Math.round(discountValue * 100) : null,
        currency: discountType === 'fixed' ? 'usd' : null,
        duration,
        duration_in_months: durationInMonths,
        name: code,
        code: code.toUpperCase()
      });

      return coupon;
    } catch (error) {
      logger.error('Stripe create coupon error:', error);
      throw error;
    }
  }

  // Apply coupon to subscription
  async applyCoupon(subscriptionId, couponId) {
    try {
      const subscription = await this.getSubscription(subscriptionId);
      
      const updatedSubscription = await this.client.subscriptions.update(subscriptionId, {
        discount: {
          coupon: couponId
        }
      });

      return updatedSubscription;
    } catch (error) {
      logger.error('Stripe apply coupon error:', error);
      throw error;
    }
  }

  // Create invoice
  async createInvoice(customerId) {
    try {
      const invoice = await this.client.invoices.create({
        customer: customerId
      });

      return invoice;
    } catch (error) {
      logger.error('Stripe create invoice error:', error);
      throw error;
    }
  }

  // Retrieve invoice details
  async getInvoice(invoiceId) {
    try {
      return await this.client.invoices.retrieve(invoiceId);
    } catch (error) {
      logger.error('Stripe get invoice error:', error);
      throw error;
    }
  }
}

module.exports = new StripeService();
