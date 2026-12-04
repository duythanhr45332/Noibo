const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  BOD: 'BOD',
  ACCOUNTANT: 'ACCOUNTANT',
  AM: 'AM',
  PM: 'PM',
});

const ALL_ROLES = Object.freeze(Object.values(ROLES));
const ROLE_PRIORITY = Object.freeze([
  ROLES.ADMIN,
  ROLES.BOD,
  ROLES.ACCOUNTANT,
  ROLES.AM,
  ROLES.PM,
]);

const ROLE_DEFINITIONS = Object.freeze([
  {
    code: ROLES.ADMIN,
    name: 'Quản trị hệ thống (Admin)',
    description: 'Quản trị tài khoản, phân quyền hệ thống và cấu hình toàn cục.',
  },
  {
    code: ROLES.BOD,
    name: 'Ban Giám Đốc (BOD)',
    description: 'Phê duyệt ngoại lệ Kick-off, giám sát tổng hợp lãi/lỗ dự án và quyết toán KPI.',
  },
  {
    code: ROLES.ACCOUNTANT,
    name: 'Kế toán (Accountant)',
    description: 'Đối soát công nợ thu tiền (PAID), xuất hóa đơn VAT và hoàn ứng chi phí AM.',
  },
  {
    code: ROLES.AM,
    name: 'Account Manager (AM)',
    description: 'Quản lý khách hàng, hợp đồng, chia Limit/Target Mandays, CR và toàn bộ nghiệp vụ Kế toán (thu tiền PAID, xuất VAT, chi thưởng 50%, hoàn ứng, kiểm toán).',
  },
  {
    code: ROLES.PM,
    name: 'Project Manager (PM)',
    description: 'Ước tính Mandays, ghi nhận tiến độ ngày công định kỳ, hoàn thành/reopen mốc.',
  },
]);

function isValidRole(role) {
  return ALL_ROLES.includes(role);
}

/**
 * Chuẩn hóa danh sách quyền từ string, array hoặc object { role, roles }
 * thành mảng không trùng lặp, sắp theo thứ tự ưu tiên ROLE_PRIORITY.
 */
function normalizeRoles(input, fallbackRole = null) {
  let raw = [];
  if (Array.isArray(input)) {
    raw = input;
  } else if (typeof input === 'string' && input.trim()) {
    raw = [input.trim()];
  } else if (input && typeof input === 'object') {
    if (Array.isArray(input.roles) && input.roles.length > 0) {
      raw = input.roles;
    } else if (typeof input.role === 'string' && input.role.trim()) {
      raw = [input.role.trim()];
    }
  }

  const uniqueValid = new Set(
    raw.map((r) => String(r || '').trim().toUpperCase()).filter((r) => ALL_ROLES.includes(r))
  );

  if (uniqueValid.size === 0 && fallbackRole && ALL_ROLES.includes(fallbackRole)) {
    uniqueValid.add(fallbackRole);
  }

  return ROLE_PRIORITY.filter((r) => uniqueValid.has(r));
}

function getPrimaryRole(input, fallbackRole = ROLES.AM) {
  const list = normalizeRoles(input, fallbackRole);
  return list[0] || fallbackRole;
}

function hasAnyRole(userOrRoles, allowedRoles = []) {
  const list = normalizeRoles(userOrRoles);
  if (list.length === 0 || !Array.isArray(allowedRoles) || allowedRoles.length === 0) {
    return false;
  }
  return list.some((r) => allowedRoles.includes(r));
}

/**
 * Chỉ coi là "PM thuần" (bị che trường tiền VNĐ) khi tài khoản CHỈ có quyền PM
 * và không kiêm bất kỳ quyền tài chính/quản trị nào khác (ADMIN, BOD, ACCOUNTANT, AM).
 */
function isPmOnlyRole(userOrRoles) {
  const list = normalizeRoles(userOrRoles);
  return list.length > 0 && list.every((r) => r === ROLES.PM);
}

module.exports = {
  ROLES,
  ALL_ROLES,
  ROLE_PRIORITY,
  ROLE_DEFINITIONS,
  isValidRole,
  normalizeRoles,
  getPrimaryRole,
  hasAnyRole,
  isPmOnlyRole,
};
