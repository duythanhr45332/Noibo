const bcrypt = require('bcrypt');
const ApiError = require('../../utils/api-error');
const HttpStatus = require('../../utils/http-status');
const {
  ROLES,
  isValidRole,
  normalizeRoles,
  getPrimaryRole,
  hasAnyRole,
} = require('../../domain/constants/roles');

class UpdateUser {
  constructor({ userRepository, auditLogRepository, logger }) {
    this.userRepository = userRepository;
    this.auditLogRepository = auditLogRepository;
    this.logger = logger;
  }

  async execute(
    userId,
    { full_name, department, role, roles, new_password, actorId = null, actorRole = null }
  ) {
    const existing = await this.userRepository.findById(userId);
    if (!existing) {
      throw new ApiError(HttpStatus.NOT_FOUND, 'Không tìm thấy người dùng', 'userId');
    }

    const hasNewPassword = Boolean(new_password && String(new_password).trim().length > 0);
    if (hasNewPassword && !hasAnyRole(actorRole, [ROLES.ADMIN])) {
      throw new ApiError(
        HttpStatus.FORBIDDEN,
        'Chỉ tài khoản ADMIN mới có quyền đổi hoặc đặt lại mật khẩu',
        'new_password'
      );
    }

    const isUpdatingRoles = roles !== undefined || role !== undefined;
    let nextRoles = null;
    let nextPrimaryRole = null;

    if (isUpdatingRoles) {
      const rawRoles = Array.isArray(roles) ? roles : role !== undefined ? [role] : [];
      if (rawRoles.length === 0 || rawRoles.some((r) => !isValidRole(r))) {
        throw new ApiError(
          HttpStatus.BAD_REQUEST,
          'Vai trò không hợp lệ (ADMIN, BOD, ACCOUNTANT, AM, PM)',
          'role'
        );
      }
      nextRoles = normalizeRoles(rawRoles);
      nextPrimaryRole = getPrimaryRole(nextRoles);
    }

    const existingIsAdmin = hasAnyRole(existing, [ROLES.ADMIN]);
    const nextHasAdmin = nextRoles ? hasAnyRole(nextRoles, [ROLES.ADMIN]) : existingIsAdmin;

    if (existingIsAdmin && isUpdatingRoles && !nextHasAdmin) {
      if (String(actorId) === String(userId)) {
        throw new ApiError(
          HttpStatus.BAD_REQUEST,
          'Không thể tự hạ quyền ADMIN của chính mình',
          'role'
        );
      }
      const adminCount = await this.userRepository.countActiveByRole(ROLES.ADMIN);
      if (adminCount <= 1) {
        throw new ApiError(
          HttpStatus.BAD_REQUEST,
          'Hệ thống phải còn ít nhất 1 tài khoản ADMIN đang hoạt động',
          'role'
        );
      }
    }

    const patch = {};
    if (full_name !== undefined) patch.full_name = String(full_name).trim();
    if (department !== undefined) {
      patch.department = department ? String(department).trim() : null;
    }
    if (isUpdatingRoles) {
      patch.role = nextPrimaryRole;
      patch.roles = nextRoles;
    }
    if (hasNewPassword) {
      patch.password_hash = await bcrypt.hash(String(new_password), 10);
    }

    const updated = await this.userRepository.update(userId, patch);
    const safeUpdated = updated.toSafeObject ? updated.toSafeObject() : updated;

    if (this.auditLogRepository) {
      try {
        await this.auditLogRepository.create({
          entity_name: 'users',
          entity_id: userId,
          action: patch.password_hash ? 'UPDATE_USER_AND_RESET_PASSWORD' : 'UPDATE_USER',
          old_values: {
            full_name: existing.full_name,
            department: existing.department,
            role: existing.role,
            roles: existing.roles || normalizeRoles(existing),
          },
          new_values: {
            full_name: safeUpdated.full_name,
            department: safeUpdated.department,
            role: safeUpdated.role,
            roles: safeUpdated.roles || normalizeRoles(safeUpdated),
            password_reset: Boolean(patch.password_hash),
          },
          changed_by: actorId,
        });
      } catch (auditErr) {
        if (this.logger) {
          this.logger.warn('Audit log failed on UpdateUser:', auditErr);
        }
      }
    }

    return safeUpdated;
  }
}

module.exports = UpdateUser;
