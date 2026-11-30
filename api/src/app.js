const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
let morgan;
try {
  morgan = require('morgan');
} catch {
  morgan = () => (req, res, next) => next();
}
const cookieParser = require('cookie-parser');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');
const db = require('./config/database');
const logger = require('./utils/logger');
const ApiError = require('./utils/api-error');
const HttpStatus = require('./utils/http-status');
const { apiGeneralRateLimiter } = require('./infrastructure/web/middlewares/rate-limit.middleware');

// Routes
const authRoutes = require('./infrastructure/web/routes/auth.routes');
const userRoutes = require('./infrastructure/web/routes/user.routes');
const roleRoutes = require('./infrastructure/web/routes/role.routes');
const customerRoutes = require('./infrastructure/web/routes/customer.routes');
const fileRoutes = require('./infrastructure/web/routes/file.routes');
const contractRoutes = require('./infrastructure/web/routes/contract.routes');
const scopeItemRoutes = require('./infrastructure/web/routes/scope-item.routes');
const changeRequestRoutes = require('./infrastructure/web/routes/change-request.routes');
const installmentRoutes = require('./infrastructure/web/routes/installment.routes');
const amExpenseRoutes = require('./infrastructure/web/routes/am-expense.routes');
const amTaskRoutes = require('./infrastructure/web/routes/am-task.routes');
const dashboardRoutes = require('./infrastructure/web/routes/dashboard.routes');
const auditLogRoutes = require('./infrastructure/web/routes/audit-log.routes');

const app = express();

// Trust proxy when running behind Nginx / Docker
app.set('trust proxy', 1);

// Security & Parsing Middlewares
app.use(helmet());

const isProduction = process.env.NODE_ENV === 'production';

const configuredAllowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  : [];

const allowedOrigins =
  configuredAllowedOrigins.length > 0
    ? configuredAllowedOrigins
    : ['http://localhost:3001', 'http://127.0.0.1:3001'];

if (isProduction && configuredAllowedOrigins.length === 0) {
  logger.warn(
    '[SECURITY WARN] ALLOWED_ORIGINS chưa được cấu hình ở môi trường production — chỉ cho phép request cùng host (same-origin) hoặc localhost.'
  );
}

function isSameOriginProxyRequest(req, origin) {
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const rawForwardedHost = String(req.headers['x-forwarded-host'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const rawHost = String(req.headers.host || '').trim().toLowerCase();
    return Boolean(
      originHost && (originHost === rawForwardedHost || originHost === rawHost)
    );
  } catch {
    return false;
  }
}

app.use(
  cors((req, callback) => {
    const rawOrigin = req.headers.origin;
    const baseOptions = {
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    };

    if (!rawOrigin) {
      return callback(null, { ...baseOptions, origin: true });
    }

    const normalizedOrigin = String(rawOrigin).trim().replace(/\/+$/, '');
    if (allowedOrigins.includes(normalizedOrigin)) {
      return callback(null, { ...baseOptions, origin: true });
    }

    if (
      configuredAllowedOrigins.length === 0 &&
      (!isProduction || isSameOriginProxyRequest(req, normalizedOrigin))
    ) {
      return callback(null, { ...baseOptions, origin: true });
    }

    return callback(
      new ApiError(
        HttpStatus.FORBIDDEN,
        `Origin ${normalizedOrigin} is not allowed by CORS policy`,
        'cors'
      )
    );
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());
app.use(morgan(isProduction ? 'combined' : 'dev'));

// Swagger Documentation (ẩn mặc định ở Production trừ khi bật ENABLE_SWAGGER=true)
if (!isProduction || process.env.ENABLE_SWAGGER === 'true') {
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}

// Health Check Endpoint
app.get('/api/v1/health', async (req, res) => {
  try {
    const dbCheck = await db.query('SELECT NOW()');
    return res.status(HttpStatus.OK).json({
      success: true,
      message: 'ERP-AM Backend Service is healthy',
      timestamp: dbCheck.rows[0].now,
    });
  } catch (error) {
    logger.error('Database healthcheck failed:', error);
    return res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      success: false,
      message: 'Database connection failed',
      ...(isProduction ? {} : { error: error.message }),
    });
  }
});

// Global API Rate Limiter (chống flood / DoS nhẹ, bỏ qua /health)
app.use('/api/v1', apiGeneralRateLimiter);

// Mount API v1 Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/roles', roleRoutes);
app.use('/api/v1/customers', customerRoutes);
app.use('/api/v1/files', fileRoutes);
app.use('/api/v1/contracts', contractRoutes);
app.use('/api/v1/scope-items', scopeItemRoutes);
app.use('/api/v1/change-requests', changeRequestRoutes);
app.use('/api/v1/installments', installmentRoutes);
app.use('/api/v1/am-expenses', amExpenseRoutes);
app.use('/api/v1/am-tasks', amTaskRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);
app.use('/api/v1/audit-logs', auditLogRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(HttpStatus.NOT_FOUND).json({
    success: false,
    data: null,
    errors: [
      {
        field: 'path',
        message: `Endpoint không tồn tại: ${req.method} ${req.originalUrl}`,
      },
    ],
    timestamp: new Date().toISOString(),
  });
});

// Global Error Handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  logger.error('Unhandled Error:', {
    message: err.message,
    code: err.code,
    stack: err.stack,
    path: req.originalUrl,
    method: req.method,
  });

  const statusCode =
    err.statusCode || err.status || HttpStatus.INTERNAL_SERVER_ERROR;
  const shouldMaskInternalError =
    isProduction && statusCode >= 500 && !(err instanceof ApiError);
  const safeMessage = shouldMaskInternalError
    ? 'Lỗi hệ thống nội bộ, vui lòng thử lại sau.'
    : err.message || 'Lỗi hệ thống nội bộ, vui lòng thử lại sau.';
  const safeCode = shouldMaskInternalError
    ? 'INTERNAL_SERVER_ERROR'
    : err.code || 'INTERNAL_SERVER_ERROR';

  if (Array.isArray(err.errors) && err.errors.length > 0 && !shouldMaskInternalError) {
    return res.status(statusCode).json({
      success: false,
      data: null,
      errors: err.errors,
      timestamp: new Date().toISOString(),
    });
  }

  return res.status(statusCode).json({
    success: false,
    data: null,
    error: {
      code: safeCode,
      message: safeMessage,
    },
    errors: [
      {
        field: shouldMaskInternalError ? 'general' : err.field || 'general',
        message: safeMessage,
      },
    ],
    timestamp: new Date().toISOString(),
  });
});

module.exports = app;
