exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS roles TEXT[] NOT NULL DEFAULT ARRAY['AM']::text[];

    UPDATE users
    SET roles = ARRAY[role]::text[]
    WHERE role IS NOT NULL
      AND (roles IS NULL OR cardinality(roles) = 0 OR roles = ARRAY['AM']::text[] AND role <> 'AM');

    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_users_roles_non_empty'
      ) THEN
        ALTER TABLE users
          ADD CONSTRAINT chk_users_roles_non_empty CHECK (cardinality(roles) >= 1);
      END IF;
    END $$;

    CREATE INDEX IF NOT EXISTS idx_users_roles_gin
      ON users USING GIN (roles)
      WHERE deleted_at IS NULL;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP INDEX IF EXISTS idx_users_roles_gin;
    ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_roles_non_empty;
    ALTER TABLE users DROP COLUMN IF EXISTS roles;
  `);
};
