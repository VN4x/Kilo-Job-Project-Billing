const express = require('express');
const subscriptionController = require('../controllers/subscription.controller');

const router = express.Router();

// Create subscription
router.post('/', subscriptionController.createSubscription);

// Get subscription by ID
router.get('/:subscriptionId', subscriptionController.getSubscriptionById);

// Get user's subscriptions
router.get('/users/:userId', subscriptionController.getSubscriptionsByUser);

// Update subscription
router.put('/:subscriptionId', subscriptionController.updateSubscription);

// Cancel subscription
router.delete('/:subscriptionId', subscriptionController.cancelSubscription);

// Get active subscriptions count
router.get('/count/active', subscriptionController.getActiveSubscriptionsCount);

module.exports = router;
