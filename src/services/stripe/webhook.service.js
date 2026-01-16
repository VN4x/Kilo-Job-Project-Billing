const config = require('../../config');
const logger = require('../../config/logger');
const prisma = require('../../models/prisma');
const stripeService = require('./stripe.service');
const billingService = require('../billing/billing.service');

class StripeWebhookService {
  // Verify Stripe webhook signature
  verifyWebhookSignature(rawBody, signature) {
    try {
      const event = stripeService.client.webhooks.constructEvent(
        rawBody,
        signature,
        config.stripe.webhookSecret
      );

      return event;
    } catch (error) {
      logger.error('Stripe webhook signature verification failed:', error);
      throw new Error('Webhook signature verification failed');
    }
  }

  // Process Stripe webhook event with idempotency
  async processWebhookEvent(event) {
    // Check if event has already been processed
    const existingWebhookEvent = await prisma.webhookEvent.findFirst({
      where: { stripeEventId: event.id }
    });

    if (existingWebhookEvent) {
      if (existingWebhookEvent.processed) {
        logger.info(`Webhook event ${event.id} already processed`);
        return { success: true, message: 'Event already processed', existing: true };
      } else {
        logger.warn(`Webhook event ${event.id} exists but not processed, retrying...`);
      }
    }

    // Create or update webhook event record
    const webhookEvent = await prisma.webhookEvent.upsert({
      where: { stripeEventId: event.id },
      update: {
        processAttempts: { increment: 1 },
        lastProcessedAt: new Date()
      },
      create: {
        stripeEventId: event.id,
        eventType: event.type,
        payload: event.data.object,
        processAttempts: 1,
        lastProcessedAt: new Date()
      }
    });

    try {
      // Process different event types
      switch (event.type) {
        case 'checkout.session.completed':
          await this.handleCheckoutSessionCompleted(event.data.object);
          break;
        case 'invoice.payment_succeeded':
          await this.handleInvoicePaymentSucceeded(event.data.object);
          break;
        case 'invoice.payment_failed':
          await this.handleInvoicePaymentFailed(event.data.object);
          break;
        case 'customer.subscription.updated':
          await this.handleSubscriptionUpdated(event.data.object);
          break;
        case 'customer.subscription.deleted':
          await this.handleSubscriptionDeleted(event.data.object);
          break;
        case 'payment_intent.succeeded':
          await this.handlePaymentIntentSucceeded(event.data.object);
          break;
        case 'payment_intent.payment_failed':
          await this.handlePaymentIntentFailed(event.data.object);
          break;
        default:
          logger.warn(`Unhandled Stripe event type: ${event.type}`);
      }

      // Mark event as processed
      await prisma.webhookEvent.update({
        where: { id: webhookEvent.id },
        data: { processed: true }
      });

      logger.info(`Webhook event ${event.id} processed successfully`);
      return { success: true, message: 'Event processed successfully' };
    } catch (error) {
      logger.error(`Error processing webhook event ${event.id}:`, error);
      
      // Update event record with error information
      await prisma.webhookEvent.update({
        where: { id: webhookEvent.id },
        data: {
          payload: {
            ...webhookEvent.payload,
            processingError: error.message
          }
        }
      });

      throw error;
    }
  }

  // Handle checkout session completed
  async handleCheckoutSessionCompleted(session) {
    const customerEmail = session.customer_details.email;
    const subscriptionId = session.subscription;
    const userId = session.client_reference_id; // Should be set when creating session

    // Find or create user
    let user = await prisma.user.findFirst({
      where: { email: customerEmail }
    });

    if (!user && userId) {
      user = await prisma.user.findUnique({
        where: { id: userId }
      });
    }

    if (!user) {
      throw new Error(`User not found for email: ${customerEmail}`);
    }

    // Create or update subscription
    await prisma.subscription.upsert({
      where: { stripeSubscriptionId: subscriptionId },
      update: {
        status: 'active',
        currentPeriodStart: new Date(session.current_period_start * 1000),
        currentPeriodEnd: new Date(session.current_period_end * 1000),
        trialStart: session.trial_start ? new Date(session.trial_start * 1000) : null,
        trialEnd: session.trial_end ? new Date(session.trial_end * 1000) : null
      },
      create: {
        userId: user.id,
        stripeSubscriptionId: subscriptionId,
        planId: session.metadata?.planId || 'default',
        status: 'active',
        currentPeriodStart: new Date(session.current_period_start * 1000),
        currentPeriodEnd: new Date(session.current_period_end * 1000),
        trialStart: session.trial_start ? new Date(session.trial_start * 1000) : null,
        trialEnd: session.trial_end ? new Date(session.trial_end * 1000) : null
      }
    });

    logger.info(`Subscription created for user ${user.id}: ${subscriptionId}`);
  }

  // Handle invoice payment succeeded
  async handleInvoicePaymentSucceeded(invoice) {
    const customerId = invoice.customer;
    const invoiceId = invoice.id;
    const amountPaid = invoice.amount_paid / 100; // Convert from cents to dollars

    // Find user by Stripe customer ID
    const user = await prisma.user.findFirst({
      where: { stripeCustomerId: customerId }
    });

    if (!user) {
      logger.error(`User not found for Stripe customer: ${customerId}`);
      return;
    }

    // Find or create invoice record
    let invoiceRecord = await prisma.invoice.findFirst({
      where: { stripeInvoiceId: invoiceId }
    });

    if (!invoiceRecord) {
      // Find active subscription
      const subscription = await prisma.subscription.findFirst({
        where: {
          userId: user.id,
          status: 'active'
        }
      });

      if (!subscription) {
        logger.error(`User ${user.id} has no active subscription`);
        return;
      }

      invoiceRecord = await prisma.invoice.create({
        data: {
          userId: user.id,
          subscriptionId: subscription.id,
          stripeInvoiceId: invoiceId,
          amountDue: invoice.amount_due / 100,
          amountPaid,
          status: 'paid',
          invoiceDate: new Date(invoice.created * 1000),
          dueDate: new Date(invoice.due_date * 1000),
          paidDate: new Date(invoice.paid_at * 1000)
        }
      });
    } else {
      // Update existing invoice record
      invoiceRecord = await prisma.invoice.update({
        where: { id: invoiceRecord.id },
        data: {
          amountPaid,
          status: 'paid',
          paidDate: new Date(invoice.paid_at * 1000)
        }
      });
    }

    logger.info(`Invoice ${invoiceId} paid for user ${user.id}`);
  }

  // Handle invoice payment failed
  async handleInvoicePaymentFailed(invoice) {
    const customerId = invoice.customer;
    const invoiceId = invoice.id;

    // Find user by Stripe customer ID
    const user = await prisma.user.findFirst({
      where: { stripeCustomerId: customerId }
    });

    if (!user) {
      logger.error(`User not found for Stripe customer: ${customerId}`);
      return;
    }

    // Find invoice record
    const invoiceRecord = await prisma.invoice.findFirst({
      where: { stripeInvoiceId: invoiceId }
    });

    if (invoiceRecord) {
      await prisma.invoice.update({
        where: { id: invoiceRecord.id },
        data: {
          status: 'failed'
        }
      });

      logger.warn(`Invoice ${invoiceId} payment failed for user ${user.id}`);
    }
  }

  // Handle subscription updated
  async handleSubscriptionUpdated(subscription) {
    const subscriptionId = subscription.id;
    const status = subscription.status;

    // Update subscription record
    const updatedSubscription = await prisma.subscription.update({
      where: { stripeSubscriptionId: subscriptionId },
      data: {
        status,
        currentPeriodStart: new Date(subscription.current_period_start * 1000),
        currentPeriodEnd: new Date(subscription.current_period_end * 1000),
        trialStart: subscription.trial_start ? new Date(subscription.trial_start * 1000) : null,
        trialEnd: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null
      }
    });

    logger.info(`Subscription ${subscriptionId} updated to status: ${status}`);
  }

  // Handle subscription deleted
  async handleSubscriptionDeleted(subscription) {
    const subscriptionId = subscription.id;

    // Update subscription status to cancelled
    const updatedSubscription = await prisma.subscription.update({
      where: { stripeSubscriptionId: subscriptionId },
      data: {
        status: 'cancelled',
        currentPeriodEnd: new Date(subscription.current_period_end * 1000)
      }
    });

    logger.info(`Subscription ${subscriptionId} cancelled`);
  }

  // Handle payment intent succeeded
  async handlePaymentIntentSucceeded(paymentIntent) {
    const customerId = paymentIntent.customer;
    const amount = paymentIntent.amount / 100;
    const paymentMethod = paymentIntent.payment_method_types[0];

    logger.info(`Payment intent succeeded for customer ${customerId}: $${amount}`);
  }

  // Handle payment intent failed
  async handlePaymentIntentFailed(paymentIntent) {
    const customerId = paymentIntent.customer;
    const error = paymentIntent.last_payment_error;

    logger.error(`Payment intent failed for customer ${customerId}: ${error?.message}`);
  }
}

module.exports = new StripeWebhookService();
