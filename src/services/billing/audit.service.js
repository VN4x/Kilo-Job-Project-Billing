const prisma = require('../../models/prisma');
const logger = require('../../config/logger');

class AuditService {
  // Create audit log entry
  async createAuditLog(data) {
    try {
      const auditLog = await prisma.auditLog.create({
        data: {
          ...data,
          createdAt: new Date()
        }
      });

      logger.debug(`Audit log created: ${auditLog.id}`);
      return auditLog;
    } catch (error) {
      logger.error('Error creating audit log:', error);
      // Continue execution even if audit logging fails
      return null;
    }
  }

  // Log user actions
  async logUserAction(userId, action, resourceType, resourceId, details = {}) {
    return this.createAuditLog({
      userId,
      action,
      resourceType,
      resourceId,
      details
    });
  }

  // Log system actions
  async logSystemAction(action, resourceType, resourceId, details = {}) {
    return this.createAuditLog({
      action,
      resourceType,
      resourceId,
      details
    });
  }

  // Log API requests
  async logApiRequest(userId, ipAddress, userAgent, endpoint, method, statusCode) {
    return this.createAuditLog({
      userId,
      action: 'api_request',
      resourceType: 'api',
      details: {
        ipAddress,
        userAgent,
        endpoint,
        method,
        statusCode
      }
    });
  }

  // Log billing events
  async logBillingEvent(userId, eventType, details = {}) {
    return this.createAuditLog({
      userId,
      action: `billing_${eventType}`,
      resourceType: 'billing',
      details
    });
  }

  // Log security events
  async logSecurityEvent(userId, eventType, details = {}) {
    return this.createAuditLog({
      userId,
      action: `security_${eventType}`,
      resourceType: 'security',
      details
    });
  }

  // Get audit logs with filtering
  async getAuditLogs(options = {}) {
    const {
      userId,
      action,
      resourceType,
      startDate,
      endDate,
      limit = 100,
      offset = 0
    } = options;

    const where = {};

    if (userId) {
      where.userId = userId;
    }

    if (action) {
      where.action = action;
    }

    if (resourceType) {
      where.resourceType = resourceType;
    }

    if (startDate) {
      where.createdAt = { ...where.createdAt, gte: new Date(startDate) };
    }

    if (endDate) {
      where.createdAt = { ...where.createdAt, lte: new Date(endDate) };
    }

    try {
      const [logs, total] = await Promise.all([
        prisma.auditLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: limit,
          skip: offset,
          include: {
            user: {
              select: {
                id: true,
                email: true,
                name: true
              }
            }
          }
        }),
        prisma.auditLog.count({ where })
      ]);

      return {
        logs,
        total,
        limit,
        offset
      };
    } catch (error) {
      logger.error('Error fetching audit logs:', error);
      throw error;
    }
  }

  // Get audit log by ID
  async getAuditLogById(id) {
    try {
      return await prisma.auditLog.findUnique({
        where: { id },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              name: true
            }
          }
        }
      });
    } catch (error) {
      logger.error('Error fetching audit log:', error);
      throw error;
    }
  }

  // Clean up old audit logs (for data retention)
  async cleanupOldLogs(retentionDays = 365) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

    try {
      const deletedCount = await prisma.auditLog.deleteMany({
        where: {
          createdAt: {
            lt: cutoffDate
          }
        }
      });

      logger.info(`Deleted ${deletedCount.count} old audit logs`);
      return deletedCount.count;
    } catch (error) {
      logger.error('Error cleaning up old audit logs:', error);
      throw error;
    }
  }

  // Get audit statistics
  async getAuditStatistics(startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)) {
    try {
      const [totalLogs, userActions, systemActions, billingEvents, securityEvents] = await Promise.all([
        prisma.auditLog.count({
          where: {
            createdAt: { gte: startDate }
          }
        }),
        prisma.auditLog.count({
          where: {
            createdAt: { gte: startDate },
            userId: { not: null }
          }
        }),
        prisma.auditLog.count({
          where: {
            createdAt: { gte: startDate },
            userId: null
          }
        }),
        prisma.auditLog.count({
          where: {
            createdAt: { gte: startDate },
            resourceType: 'billing'
          }
        }),
        prisma.auditLog.count({
          where: {
            createdAt: { gte: startDate },
            resourceType: 'security'
          }
        })
      ]);

      return {
        totalLogs,
        userActions,
        systemActions,
        billingEvents,
        securityEvents,
        period: {
          startDate: startDate.toISOString(),
          endDate: new Date().toISOString()
        }
      };
    } catch (error) {
      logger.error('Error fetching audit statistics:', error);
      throw error;
    }
  }

  // Export audit logs
  async exportAuditLogs(options = {}) {
    const logs = await this.getAuditLogs({
      ...options,
      limit: 10000, // Maximum export size
      offset: 0
    });

    return logs.logs.map(log => ({
      id: log.id,
      userId: log.userId,
      userEmail: log.user?.email,
      user_name: log.user?.name,
      action: log.action,
      resourceType: log.resourceType,
      resourceId: log.resourceId,
      details: JSON.stringify(log.details),
      ipAddress: log.ipAddress,
      userAgent: log.userAgent,
      createdAt: log.createdAt.toISOString()
    }));
  }
}

module.exports = new AuditService();
