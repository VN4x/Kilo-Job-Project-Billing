const express = require('express');
const reportingController = require('../controllers/reporting.controller');

const router = express.Router();

// Get user usage report
router.get('/usage/users/:userId', reportingController.getUserUsageReport);

// Get model usage report
router.get('/usage/models/:modelId', reportingController.getModelUsageReport);

// Get feature usage report
router.get('/usage/features/:featureType', reportingController.getFeatureUsageReport);

// Get system usage report
router.get('/usage/system', reportingController.getSystemUsageReport);

// Get revenue report
router.get('/revenue', reportingController.getRevenueReport);

// Get all reports
router.get('/all', reportingController.getAllReports);

module.exports = router;
