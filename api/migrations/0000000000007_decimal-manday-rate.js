exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE contracts
      ALTER COLUMN standard_manday_rate TYPE NUMERIC(16,4) USING standard_manday_rate::numeric(16,4),
      ALTER COLUMN internal_unit_price TYPE NUMERIC(16,4) USING internal_unit_price::numeric(16,4);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE contracts
      ALTER COLUMN standard_manday_rate TYPE BIGINT USING ROUND(standard_manday_rate)::bigint,
      ALTER COLUMN internal_unit_price TYPE BIGINT USING ROUND(internal_unit_price)::bigint;
  `);
};
