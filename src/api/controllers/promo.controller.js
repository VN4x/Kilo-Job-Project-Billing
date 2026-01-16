const prisma = require('../../models/prisma');
const logger = require('../../config/logger');
const billingService = require('../../services/billing/billing.service');
const auditService = require('../../services/billing/audit.service');

class PromoController {
  // Create promotional code
  async createPromoCode(req, res) {
    try {
      const { code, description, discountType, discountValue, validFrom, validUntil, maxUses } = req.body;

      if (!code || !discountType || !discountValue || !validFrom || !validUntil) {
        return res.status(400).json({
          error: 'Missing required fields: code, discountType, discountValue, validFrom, and validUntil'
        });
      }

      const promotion = await prisma.promotion.create({
        data: {
          code: code.toUpperCase(),
          description,
          discountType,
          discountValue,
          validFrom: new Date(validFrom),
          validUntil: new Date(validUntil),
          maxUses,
          currentUses: 0,
          isActive: true
        }
      });

      logger.info(`Promo code created: ${promotion.id}`);

      // Log audit entry
      await auditService.logSystemAction('promo_code_created', 'promotion', promotion.id, {
        code,
        discountType,
        discountValue,
        validFrom,
        validUntil,
        maxUses
      });

      res.json(promotion);
    } catch (error) {
      logger.error('Error creating promo code:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get promotional code by ID
  async getPromoCodeById(req, res) {
    try {
      const { promoId } = req.params;

      const promotion = await prisma.promotion.findUnique({
        where: { id: promoId }
      });

      if (!promotion) {
        return res.status(404).json({ error: 'Promotional code not found' });
      }

      res.json(promotion);
    } catch (error) {
      logger.error('Error fetching promo code:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get promotional code by code
  async getPromoCodeByCode(req, res) {
    try {
      const { code } = req.params;

      const promotion = await prisma.promotion.findFirst({
        where: {
          code: code.toUpperCase(),
          isActive: true,
          validFrom: { lte: new Date() },
          validUntil: { gte: new Date() }
        }
      });

      if (!promotion) {
        return res.status(404).json({ error: 'Promotional code not found or is expired' });
      }

      res.json(promotion);
    } catch (error) {
      logger.error('Error fetching promo code:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get all promotional codes
  async getAllPromoCodes(req, res) {
    try {
      const { limit = 50, offset = 0, isActive, code } = req.query;

      const where = {};
      
      if (isActive) {
        where.isActive = isActive === 'true';
      }
      
      if (code) {
        where.code = { contains: code.toUpperCase() };
      }

      const [promotions, total] = await Promise.all([
        prisma.promotion.findMany({
          where,
          take: parseInt(limit),
          skip: parseInt(offset),
          orderBy: { createdAt: 'desc' }
        }),
        prisma.promotion.count({ where })
      ]);

      res.json({
        promotions,
        total,
        limit: parseInt(limit),
        offset: parseInt(offset)
      });
    } catch (error) {
      logger.error('Error fetching promo codes:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Update promotional code
  async updatePromoCode(req, res) {
    try {
      const { promoId } = req.params;
      const { code, description, discountType, discountValue, validFrom, validUntil, maxUses, isActive } = req.body;

      const promotion = await prisma.promotion.update({
        where: { id: promoId },
        data: {
          code: code ? code.toUpperCase() : undefined,
          description,
          discountType,
          discountValue,
          validFrom: validFrom ? new Date(validFrom) : undefined,
          validUntil: validUntil ? new Date(validUntil) : undefined,
          maxUses,
          isActive
        }
      });

      logger.info(`Promo code updated: ${promotion.id}`);

      // Log audit entry
      await auditService.logSystemAction('promo_code_updated', 'promotion', promotion.id, {
        changes: req.body
      });

      res.json(promotion);
    } catch (error) {
      logger.error('Error updating promo code:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Delete promotional code
  async deletePromoCode(req, res) {
    try {
      const { promoId } = req.params;

      const promotion = await prisma.promotion.delete({
        where: { id: promoId }
      });

      logger.info(`Promo code deleted: ${promotion.id}`);

      // Log audit entry
      await auditService.logSystemAction('promo_code_deleted', 'promotion', promotion.id);

      res.json({ success: true, message: 'Promotional code deleted successfully' });
    } catch (error) {
      logger.error('Error deleting promo code:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Deactivate promotional code
  async deactivatePromoCode(req, res) {
    try {
      const { promoId } = req.params;

      const promotion = await prisma.promotion.update({
        where: { id: promoId },
        data: { isActive: false }
      });

      logger.info(`Promo code deactivated: ${promotion.id}`);

      // Log audit entry
      await auditService.logSystemAction('promo_code_deactivated', 'promotion', promotion.id);

      res.json(promotion);
    } catch (error) {
      logger.error('Error deactivating promo code:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get promo code statistics
  async getPromoCodeStatistics(req, res) {
    try {
      const { promoId } = req.params;

      const promotion = await prisma.promotion.findUnique({
        where: { id: promoId }
      });

      if (!promotion) {
        return res.status(404).json({ error: 'Promotional code not found' });
      }

      // Get usage count by user
      const usesByUser = await prisma.trialExtension.groupBy({
        by: ['userId'],
        where: {
          reason: { contains: promotion.code }
        },
        _count: {
          id: true
        }
      });

      res.json({
        ...promotion,
        usageCount: usesByUser.length,
        usesByUser: usesByUser.map(user => ({
          userId: user.userId,
          uses: user._count.id
        }))
      });
    } catch (error) {
      logger.error('Error fetching promo code statistics:', error);
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new PromoController();
