const reportingService = require('../../services/reporting/reporting.service');
const logger = require('../../config/logger');

class ReportingController {
  // Get user usage report
  async getUserUsageReport(req, res) {
    try {
      const { userId } = req.params;
      const { period = 'month', startDate, endDate } = req.query;

      const report = await reportingService.getUserUsageReport(userId, period, {
        startDate,
        endDate
      });

      res.json(report);
    } catch (error) {
      logger.error('Error generating user usage report:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get model usage report
  async getModelUsageReport(req, res) {
    try {
      const { modelId } = req.params;
      const { period = 'month', startDate, endDate } = req.query;

      const report = await reportingService.getModelUsageReport(modelId, period, {
        startDate,
        endDate
      });

      res.json(report);
    } catch (error) {
      logger.error('Error generating model usage report:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get feature usage report
  async getFeatureUsageReport(req, res) {
    try {
      const { featureType } = req.params;
      const { period = 'month', startDate, endDate } = req.query;

      const report = await reportingService.getFeatureUsageReport(featureType, period, {
        startDate,
        endDate
      });

      res.json(report);
    } catch (error) {
      logger.error('Error generating feature usage report:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get system usage report
  async getSystemUsageReport(req, res) {
    try {
      const { period = 'month', startDate, endDate } = req.query;

      const report = await reportingService.getSystemUsageReport(period, {
        startDate,
        endDate
      });

      res.json(report);
    } catch (error) {
      logger.error('Error generating system usage report:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get revenue report
  async getRevenueReport(req, res) {
    try {
      const { period = 'month', startDate, endDate } = req.query;

      const report = await reportingService.getRevenueReport(period, {
        startDate,
        endDate
      });

      res.json(report);
    } catch (error) {
      logger.error('Error generating revenue report:', error);
      res.status(500).json({ error: error.message });
    }
  }

  // Get all reports for a specific period
  async getAllReports(req, res) {
    try {
      const { period = 'month', startDate, endDate } = req.query;

      const [systemReport, revenueReport] = await Promise.all([
        reportingService.getSystemUsageReport(period, { startDate, endDate }),
        reportingService.getRevenueReport(period, { startDate, endDate })
      ]);

      res.json({
        period,
        system: systemReport,
        revenue: revenueReport
      });
    } catch (error) {
      logger.error('Error generating all reports:', error);
      res.status(500).json({ error: error.message });
    }
  }
}

module.exports = new ReportingController();
