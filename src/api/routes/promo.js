const express = require('express');
const promoController = require('../controllers/promo.controller');

const router = express.Router();

// Create promotional code
router.post('/', promoController.createPromoCode);

// Get promotional code by ID
router.get('/:promoId', promoController.getPromoCodeById);

// Get promotional code by code
router.get('/code/:code', promoController.getPromoCodeByCode);

// Get all promotional codes
router.get('/', promoController.getAllPromoCodes);

// Update promotional code
router.put('/:promoId', promoController.updatePromoCode);

// Delete promotional code
router.delete('/:promoId', promoController.deletePromoCode);

// Deactivate promotional code
router.post('/:promoId/deactivate', promoController.deactivatePromoCode);

// Get promo code statistics
router.get('/:promoId/statistics', promoController.getPromoCodeStatistics);

module.exports = router;
