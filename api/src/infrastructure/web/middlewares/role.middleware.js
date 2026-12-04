const HttpStatus = require('../../../utils/http-status');
const { hasAnyRole, normalizeRoles } = require('../../../domain/constants/roles');

/**
 * Role-Based Access Control (RBAC) Middleware (supports multi-role users)
 * Usage: router.get('/users', authMiddleware, authorizeRoles('ADMIN', 'BOD'), ...)
 */
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    const userRoles = normalizeRoles(req.user);
    if (!req.user || userRoles.length === 0) {
      return res.status(HttpStatus.UNAUTHORIZED).json({
        success: false,
        data: null,
        errors: [
          {
            field: 'auth',
            code: 'UNAUTHORIZED',
            message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn',
          },
        ],
        timestamp: new Date().toISOString(),
      });
    }

    if (!hasAnyRole(userRoles, allowedRoles)) {
      return res.status(HttpStatus.FORBIDDEN).json({
        success: false,
        data: null,
        errors: [
          {
            field: 'auth',
            code: 'FORBIDDEN',
            message: 'Bạn không có quyền thực hiện thao tác này',
          },
        ],
        timestamp: new Date().toISOString(),
      });
    }

    next();
  };
};

module.exports = { authorizeRoles };
