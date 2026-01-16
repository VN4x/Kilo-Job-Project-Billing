const prisma = require('../../models/prisma');
const logger = require('../../config/logger');
const auditService = require('../../services/billing/audit.service');

class UserController {
  // Create user
  async createUser(req, res) {
    try {
      const { email, name, stripeCustomerId } = req.body;

      if (!email || !name) {
        return res.status(400).json({ error: 'Missing required fields: email and name' });
      }

      const user = await prisma.user.create({
        data: {
          email,
          name,
          stripeCustomerId
        }
      });

      logger.info(`User created: ${user.id}`);

      // Log audit entry
      await auditService.logUserAction(null, 'user_created', 'user', user.id, {
        email,
        name
      });

      res.json(user);
    } catch (error) {
      logger.error('Error creating user:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get user by ID
  async getUserById(req, res) {
    try {
      const { userId } = req.params;

      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: {
          subscriptions: true
        }
      });

      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      res.json(user);
    } catch (error) {
      logger.error('Error fetching user:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get all users
  async getAllUsers(req, res) {
    try {
      const { limit = 50, offset = 0, email } = req.query;

      const where = email ? { email: { contains: email } } : {};

      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where,
          include: {
            subscriptions: true
          },
          take: parseInt(limit),
          skip: parseInt(offset),
          orderBy: { createdAt: 'desc' }
        }),
        prisma.user.count({ where })
      ]);

      res.json({
        users,
        total,
        limit: parseInt(limit),
        offset: parseInt(offset)
      });
    } catch (error) {
      logger.error('Error fetching users:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Update user
  async updateUser(req, res) {
    try {
      const { userId } = req.params;
      const { email, name, stripeCustomerId } = req.body;

      const user = await prisma.user.update({
        where: { id: userId },
        data: {
          email,
          name,
          stripeCustomerId
        }
      });

      logger.info(`User updated: ${user.id}`);

      // Log audit entry
      await auditService.logUserAction(null, 'user_updated', 'user', user.id, {
        changes: req.body
      });

      res.json(user);
    } catch (error) {
      logger.error('Error updating user:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Delete user
  async deleteUser(req, res) {
    try {
      const { userId } = req.params;

      const user = await prisma.user.delete({
        where: { id: userId }
      });

      logger.info(`User deleted: ${user.id}`);

      // Log audit entry
      await auditService.logUserAction(null, 'user_deleted', 'user', user.id);

      res.json({ success: true, message: 'User deleted successfully' });
    } catch (error) {
      logger.error('Error deleting user:', error);
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new UserController();
