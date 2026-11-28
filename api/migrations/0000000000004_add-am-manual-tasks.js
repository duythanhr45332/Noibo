exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS am_manual_tasks (
      task_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
      contract_id UUID NULL REFERENCES contracts(contract_id) ON DELETE CASCADE,
      label VARCHAR(500) NOT NULL,
      assignee_name VARCHAR(150) NOT NULL DEFAULT 'AM',
      is_done BOOLEAN NOT NULL DEFAULT false,
      completed_at TIMESTAMPTZ NULL,
      created_by UUID NULL REFERENCES users(user_id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      deleted_at TIMESTAMPTZ NULL
    );

    CREATE INDEX IF NOT EXISTS idx_am_manual_tasks_active
      ON am_manual_tasks (created_at DESC)
      WHERE deleted_at IS NULL;

    CREATE INDEX IF NOT EXISTS idx_am_manual_tasks_contract
      ON am_manual_tasks (contract_id)
      WHERE deleted_at IS NULL;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TABLE IF EXISTS am_manual_tasks CASCADE;
  `);
};
