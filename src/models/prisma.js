const { PrismaClient } = require('@prisma/client');
const logger = require('../config/logger');

let prisma;

// Create Prisma client instance
if (process.env.NODE_ENV === 'production') {
  prisma = new PrismaClient();
} else {
  // In development, use a global variable to preserve Prisma client across hot reloads
  if (!global.prisma) {
    global.prisma = new PrismaClient();
  }
  prisma = global.prisma;
}

// Log Prisma client initialization
logger.info('Prisma client initialized');

module.exports = prisma;
