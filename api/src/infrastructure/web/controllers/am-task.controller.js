const { z } = require('zod');
const HttpStatus = require('../../../utils/http-status');
const PostgresAmTaskRepository = require('../../database/PostgresAmTaskRepository');

const amTaskRepo = new PostgresAmTaskRepository();

const createAmTaskSchema = z.object({
  contract_id: z.string().uuid().nullable().optional(),
  label: z.string().trim().min(1, 'Nội dung công việc không được để trống').max(500),
  assignee_name: z.string().trim().min(1).max(150).optional().default('AM'),
});

const updateAmTaskSchema = z.object({
  contract_id: z.string().uuid().nullable().optional(),
  label: z.string().trim().min(1).max(500).optional(),
  assignee_name: z.string().trim().min(1).max(150).optional(),
  is_done: z.boolean().optional(),
});

function formatZodError(res, zodErr) {
  return res.status(HttpStatus.BAD_REQUEST).json({
    success: false,
    data: null,
    errors: zodErr.issues.map((i) => ({
      field: i.path.join('.') || 'general',
      message: i.message,
    })),
    timestamp: new Date().toISOString(),
  });
}

class AmTaskController {
  async list(req, res, next) {
    try {
      const contractId =
        typeof req.query.contract_id === 'string' && req.query.contract_id.trim()
          ? req.query.contract_id.trim()
          : null;
      const items = await amTaskRepo.list({ contractId });
      return res.status(HttpStatus.OK).json({
        success: true,
        data: items,
        errors: [],
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      next(error);
    }
  }

  async create(req, res, next) {
    try {
      const payload = createAmTaskSchema.parse(req.body || {});
      const data = await amTaskRepo.create({
        contractId: payload.contract_id || null,
        label: payload.label,
        assigneeName: payload.assignee_name || req.user?.full_name || 'AM',
        actorId: req.user?.user_id || null,
      });
      return res.status(HttpStatus.CREATED).json({
        success: true,
        data,
        errors: [],
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      if (error instanceof z.ZodError) return formatZodError(res, error);
      next(error);
    }
  }

  async update(req, res, next) {
    try {
      const payload = updateAmTaskSchema.parse(req.body || {});
      const data = await amTaskRepo.update(req.params.id, payload, {
        actorId: req.user?.user_id || null,
      });
      return res.status(HttpStatus.OK).json({
        success: true,
        data,
        errors: [],
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      if (error instanceof z.ZodError) return formatZodError(res, error);
      next(error);
    }
  }

  async remove(req, res, next) {
    try {
      const data = await amTaskRepo.softDelete(req.params.id, {
        actorId: req.user?.user_id || null,
      });
      return res.status(HttpStatus.OK).json({
        success: true,
        data,
        errors: [],
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AmTaskController();
