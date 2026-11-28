const db = require('../../config/database');
const ApiError = require('../../utils/api-error');
const HttpStatus = require('../../utils/http-status');

class PostgresAmTaskRepository {
  async list({ contractId = null, includeDone = true } = {}) {
    const conditions = ['t.deleted_at IS NULL'];
    const params = [];

    if (contractId) {
      params.push(contractId);
      conditions.push(`t.contract_id = $${params.length}`);
    }
    if (!includeDone) {
      conditions.push('t.is_done = false');
    }

    const res = await db.query(
      `
        SELECT
          t.task_id,
          t.contract_id,
          t.label,
          t.assignee_name,
          t.is_done,
          t.completed_at,
          t.created_by,
          t.created_at,
          t.updated_at,
          u.full_name AS created_by_name
        FROM am_manual_tasks t
        LEFT JOIN users u ON u.user_id = t.created_by
        WHERE ${conditions.join(' AND ')}
        ORDER BY t.is_done ASC, t.created_at DESC
      `,
      params
    );

    return res.rows;
  }

  async create({ contractId = null, label, assigneeName = 'AM', actorId = null }) {
    if (contractId) {
      const checkRes = await db.query(
        `SELECT contract_id FROM contracts WHERE contract_id = $1 AND deleted_at IS NULL`,
        [contractId]
      );
      if (checkRes.rows.length === 0) {
        throw new ApiError(HttpStatus.NOT_FOUND, 'Không tìm thấy hợp đồng liên kết', 'contract_id');
      }
    }

    const res = await db.query(
      `
        INSERT INTO am_manual_tasks (contract_id, label, assignee_name, created_by)
        VALUES ($1, $2, $3, $4)
        RETURNING *
      `,
      [contractId || null, label, assigneeName || 'AM', actorId]
    );
    const created = res.rows[0];

    if (actorId && created) {
      await db.query(
        `INSERT INTO audit_logs (entity_name, entity_id, action, new_values, changed_by)
         VALUES ('am_manual_tasks', $1, 'CREATE_AM_TASK', $2::jsonb, $3)`,
        [
          created.task_id,
          JSON.stringify({
            contract_id: created.contract_id,
            label: created.label,
            assignee_name: created.assignee_name,
          }),
          actorId,
        ]
      );
    }

    return created;
  }

  async update(taskId, patch, { actorId = null } = {}) {
    const fields = [];
    const params = [];

    if (patch.label !== undefined) {
      params.push(patch.label);
      fields.push(`label = $${params.length}`);
    }
    if (patch.assignee_name !== undefined) {
      params.push(patch.assignee_name);
      fields.push(`assignee_name = $${params.length}`);
    }
    if (patch.contract_id !== undefined) {
      params.push(patch.contract_id || null);
      fields.push(`contract_id = $${params.length}`);
    }
    if (patch.is_done !== undefined) {
      params.push(Boolean(patch.is_done));
      fields.push(`is_done = $${params.length}`);
      fields.push(
        patch.is_done ? `completed_at = NOW()` : `completed_at = NULL`
      );
    }

    if (fields.length === 0) {
      const existing = await db.query(
        `SELECT * FROM am_manual_tasks WHERE task_id = $1 AND deleted_at IS NULL`,
        [taskId]
      );
      if (existing.rows.length === 0) {
        throw new ApiError(HttpStatus.NOT_FOUND, 'Không tìm thấy việc nhắc', 'taskId');
      }
      return existing.rows[0];
    }

    fields.push('updated_at = NOW()');
    params.push(taskId);

    const res = await db.query(
      `
        UPDATE am_manual_tasks
        SET ${fields.join(', ')}
        WHERE task_id = $${params.length} AND deleted_at IS NULL
        RETURNING *
      `,
      params
    );

    if (res.rows.length === 0) {
      throw new ApiError(HttpStatus.NOT_FOUND, 'Không tìm thấy việc nhắc', 'taskId');
    }

    if (actorId) {
      await db.query(
        `INSERT INTO audit_logs (entity_name, entity_id, action, new_values, changed_by)
         VALUES ('am_manual_tasks', $1, 'UPDATE_AM_TASK', $2::jsonb, $3)`,
        [taskId, JSON.stringify(patch), actorId]
      );
    }

    return res.rows[0];
  }

  async softDelete(taskId, { actorId = null } = {}) {
    const res = await db.query(
      `
        UPDATE am_manual_tasks
        SET deleted_at = NOW(), updated_at = NOW()
        WHERE task_id = $1 AND deleted_at IS NULL
        RETURNING task_id, label
      `,
      [taskId]
    );

    if (res.rows.length === 0) {
      throw new ApiError(HttpStatus.NOT_FOUND, 'Không tìm thấy việc nhắc', 'taskId');
    }

    if (actorId) {
      await db.query(
        `INSERT INTO audit_logs (entity_name, entity_id, action, old_values, changed_by)
         VALUES ('am_manual_tasks', $1, 'DELETE_AM_TASK', $2::jsonb, $3)`,
        [taskId, JSON.stringify(res.rows[0]), actorId]
      );
    }

    return res.rows[0];
  }
}

module.exports = PostgresAmTaskRepository;
