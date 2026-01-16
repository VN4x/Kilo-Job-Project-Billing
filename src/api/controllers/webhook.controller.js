const webhookService = require('../../services/stripe/webhook.service');
const logger = require('../../config/logger');

class WebhookController {
  // Handle Stripe webhook events
  async handleStripeWebhook(req, res) {
    try {
      const signature = req.headers['stripe-signature'];
      
      if (!signature) {
        logger.warn('Missing Stripe signature');
        return res.status(400).json({ error: 'Missing signature' });
      }

      // Verify and parse webhook event
      const event = webhookService.verifyWebhookSignature(
        req.rawBody || JSON.stringify(req.body),
        signature
      );

      // Process the event
      logger.info(`Processing Stripe webhook event: ${event.id} (${event.type})`);
      const result = await webhookService.processWebhookEvent(event);

      res.json({
        success: true,
        message: result.message
      });
    } catch (error) {
      logger.error('Error handling Stripe webhook:', error);
      
      if (error.message === 'Webhook signature verification failed') {
        return res.status(400).json({ error: 'Invalid signature' });
      }

      res.status(500).json({ error: 'Failed to process webhook event' });
    }
  }
}

module.exports = new WebhookController();
