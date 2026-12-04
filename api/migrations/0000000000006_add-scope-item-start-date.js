exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE scope_items
      ADD COLUMN IF NOT EXISTS start_date DATE NULL;

    ALTER TABLE scope_items DROP CONSTRAINT IF EXISTS chk_scope_items_date_range;
    ALTER TABLE scope_items
      ADD CONSTRAINT chk_scope_items_date_range
      CHECK (start_date IS NULL OR due_date IS NULL OR due_date >= start_date);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE scope_items DROP CONSTRAINT IF EXISTS chk_scope_items_date_range;
    ALTER TABLE scope_items DROP COLUMN IF EXISTS start_date;
  `);
};
