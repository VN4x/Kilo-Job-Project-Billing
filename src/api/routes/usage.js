const express = require('express');
const usageController = require('../controllers/usage.controller');

const router = express.Router();

// Create usage event
router.post('/', usageController.createUsageEvent);

// Get usage events by user
router.get('/users/:userId', usageController.getUsageEventsByUser);

// Get usage aggregation by user and period
router.get('/users/:userId/aggregation', usageController.getUsageAggregationByUser);

// Get model usage statistics
router.get('/models/:modelId', usageController.getModelUsageStatistics);

// Get cloud feature usage statistics
router.get('/features/:featureType', usageController.getFeatureUsageStatistics);

// Get usage trend data
router.get('/trend', usageController.getUsageTrend);

module.exports = router;
