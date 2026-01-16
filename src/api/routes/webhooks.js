const express = require('express');
const webhookController = require('../controllers/webhook.controller');

const router = express.Router();

// Handle Stripe webhook events
// This route must not use body-parser to preserve raw request body for signature verification
router.post('/stripe', express.raw({ type: 'application/json' }), webhookController.handleStripeWebhook);

module.exports = router;
