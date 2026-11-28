const db = require('../../config/database');
const PostgresAmTaskRepository = require('../../infrastructure/database/PostgresAmTaskRepository');

jest.mock('../../config/database', () => ({
  query: jest.fn(),
  pool: { connect: jest.fn() },
}));

describe('PostgresAmTaskRepository (DB persistence)', () => {
  let repo;

  beforeEach(() => {
    jest.clearAllMocks();
    repo = new PostgresAmTaskRepository();
  });

  test('lists active AM manual tasks ordered by pending first', async () => {
    db.query.mockResolvedValueOnce({
      rows: [
        {
          task_id: '11111111-1111-4111-8111-111111111111',
          contract_id: null,
          label: 'Gửi biên bản nghiệm thu khách hàng',
          assignee_name: 'AM Test',
          is_done: false,
        },
      ],
    });

    const items = await repo.list();
    expect(items).toHaveLength(1);
    expect(items[0].label).toBe('Gửi biên bản nghiệm thu khách hàng');
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  test('creates AM manual task and writes audit log', async () => {
    const taskId = '22222222-2222-4222-8222-222222222222';
    db.query
      .mockResolvedValueOnce({
        rows: [
          {
            task_id: taskId,
            contract_id: null,
            label: 'Nhắc khách chuyển khoản đợt 2',
            assignee_name: 'AM Test',
            is_done: false,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    const created = await repo.create({
      contractId: null,
      label: 'Nhắc khách chuyển khoản đợt 2',
      assigneeName: 'AM Test',
      actorId: '33333333-3333-4333-8333-333333333333',
    });

    expect(created.task_id).toBe(taskId);
    expect(db.query).toHaveBeenCalledTimes(2);
    expect(db.query.mock.calls[1][0]).toContain('INSERT INTO audit_logs');
  });

  test('toggles task completion status in PostgreSQL', async () => {
    const taskId = '22222222-2222-4222-8222-222222222222';
    db.query
      .mockResolvedValueOnce({
        rows: [{ task_id: taskId, is_done: true }],
      })
      .mockResolvedValueOnce({ rows: [] });

    const updated = await repo.update(
      taskId,
      { is_done: true },
      { actorId: '33333333-3333-4333-8333-333333333333' }
    );

    expect(updated.is_done).toBe(true);
    expect(db.query.mock.calls[0][0]).toContain('completed_at = NOW()');
  });

  test('soft deletes task in PostgreSQL', async () => {
    const taskId = '22222222-2222-4222-8222-222222222222';
    db.query
      .mockResolvedValueOnce({
        rows: [{ task_id: taskId, label: 'Việc cũ' }],
      })
      .mockResolvedValueOnce({ rows: [] });

    const removed = await repo.softDelete(taskId, {
      actorId: '33333333-3333-4333-8333-333333333333',
    });

    expect(removed.task_id).toBe(taskId);
    expect(db.query.mock.calls[0][0]).toContain('SET deleted_at = NOW()');
  });
});
