const express = require('express');
const userRoutes = require('./user');
const subscriptionRoutes = require('./subscription');
const usageRoutes = require('./usage');
const billingRoutes = require('./billing');
const promoRoutes = require('./promo');
const webhookRoutes = require('./webhooks');
const reportingRoutes = require('./reporting');

const router = express.Router();

// API versioning
const apiVersion = 'v1';

// User routes
router.use(`/${apiVersion}/users`, userRoutes);

// Subscription routes
router.use(`/${apiVersion}/subscriptions`, subscriptionRoutes);

// Usage tracking routes
router.use(`/${apiVersion}/usage`, usageRoutes);

// Billing routes
router.use(`/${apiVersion}/billing`, billingRoutes);

// Promotional code routes
router.use(`/${apiVersion}/promotions`, promoRoutes);

// Stripe webhook routes
router.use(`/${apiVersion}/webhooks`, webhookRoutes);

// Reporting routes
router.use(`/${apiVersion}/reporting`, reportingRoutes);

// Test endpoint
router.get(`/${apiVersion}/test`, (req, res) => {
  res.json({
    message: 'Kilo Code Billing API v1 is running',
    timestamp: new Date().toISOString()
  });
});

module.exports = router;
