import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import swaggerUi from 'swagger-ui-express';
import env from './config/env.js';
import { openApiSpec } from './config/openapi.js';
import { requestContextMiddleware } from './middleware/requestContext.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { sanitizeRequestMiddleware } from './utils/sanitize.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { ForbiddenError } from './utils/errors.js';

import authRoutes from './modules/auth/auth.routes.js';
import organizationRoutes from './modules/organizations/organization.routes.js';
import branchRoutes from './modules/branches/branch.routes.js';
import userRoutes from './modules/users/user.routes.js';
import vehicleRoutes from './modules/vehicles/vehicle.routes.js';
import driverRoutes from './modules/drivers/driver.routes.js';
import assignmentRoutes from './modules/assignments/assignment.routes.js';
import tripRoutes from './modules/trips/trip.routes.js';
import mapRoutes from './modules/maps/map.routes.js';
import fuelRoutes from './modules/fuel/fuel.routes.js';
import maintenanceRoutes from './modules/maintenance/maintenance.routes.js';
import incidentRoutes from './modules/incidents/incident.routes.js';
import expenseRoutes from './modules/expenses/expense.routes.js';
import documentRoutes from './modules/documents/document.routes.js';
import analyticsRoutes from './modules/analytics/analytics.routes.js';
import notificationRoutes from './modules/notifications/notification.routes.js';
import auditLogRoutes from './modules/auditLogs/auditLog.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = env.CLIENT_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return cb(null, true);
        }
        return cb(new ForbiddenError('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser());
  app.use(requestContextMiddleware);
  app.use(sanitizeRequestMiddleware);
  app.use('/api/v1', apiRateLimiter);

  app.get('/api/v1/health/live', (_req, res) => {
    return res.status(200).json({
      success: true,
      data: {
        service: 'fleetsphere-api',
        status: 'alive',
        uptimeSeconds: Math.round(process.uptime()),
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.get('/api/v1/health/ready', (_req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    return res.status(dbReady ? 200 : 503).json({
      success: dbReady,
      data: {
        service: 'fleetsphere-api',
        status: dbReady ? 'ready' : 'degraded',
        database: dbReady ? 'connected' : 'disconnected',
        storageProvider: env.STORAGE_PROVIDER,
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.get('/api/v1/health', (_req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    return res.status(dbReady ? 200 : 503).json({
      success: dbReady,
      data: {
        service: 'fleetsphere-api',
        status: dbReady ? 'healthy' : 'degraded',
        database: dbReady ? 'connected' : 'disconnected',
        timestamp: new Date().toISOString(),
      },
    });
  });

  if (env.ENABLE_SWAGGER) {
    app.get('/api/v1/openapi.json', (_req, res) => res.json(openApiSpec));
    app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  }

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/organizations', organizationRoutes);
  app.use('/api/v1/branches', branchRoutes);
  app.use('/api/v1/users', userRoutes);
  app.use('/api/v1/vehicles', vehicleRoutes);
  app.use('/api/v1/drivers', driverRoutes);
  app.use('/api/v1/assignments', assignmentRoutes);
  app.use('/api/v1/trips', tripRoutes);
  app.use('/api/v1/maps', mapRoutes);
  app.use('/api/v1/fuel', fuelRoutes);
  app.use('/api/v1/maintenance', maintenanceRoutes);
  app.use('/api/v1/incidents', incidentRoutes);
  app.use('/api/v1/expenses', expenseRoutes);
  app.use('/api/v1/documents', documentRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);
  app.use('/api/v1/notifications', notificationRoutes);
  app.use('/api/v1/audit-logs', auditLogRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
