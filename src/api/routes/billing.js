const express = require('express');
const billingController = require('../controllers/billing.controller');

const router = express.Router();

// Create checkout session for subscription
router.post('/checkout', billingController.createCheckoutSession);

// Create invoice
router.post('/invoices', billingController.createInvoice);

// Apply promotional code
router.post('/promo-codes', billingController.applyPromoCode);

// Extend trial period
router.post('/trial-extensions', billingController.extendTrialPeriod);

// Get billing history
router.get('/users/:userId/history', billingController.getBillingHistory);

// Mark invoice as paid
router.post('/invoices/:invoiceId/mark-paid', billingController.markInvoiceAsPaid);

// Get pricing information
router.get('/pricing', billingController.getPricing);

// Get subscription details
router.get('/users/:userId/subscription', billingController.getSubscriptionDetails);

// Update payment method
router.put('/users/:userId/payment-method', billingController.updatePaymentMethod);

// Cancel subscription
router.delete('/users/:userId/subscription', billingController.cancelSubscription);

module.exports = router;
