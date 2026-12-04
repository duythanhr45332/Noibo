exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE contracts
      ALTER COLUMN base_contract_value TYPE NUMERIC(18,2) USING base_contract_value::numeric(18,2),
      ALTER COLUMN approved_upsell_value TYPE NUMERIC(18,2) USING approved_upsell_value::numeric(18,2),
      ALTER COLUMN fixed_cost_allocation TYPE NUMERIC(18,2) USING fixed_cost_allocation::numeric(18,2),
      ALTER COLUMN sales_commission_amount TYPE NUMERIC(18,2) USING sales_commission_amount::numeric(18,2),
      ALTER COLUMN am_allocation_vnd TYPE NUMERIC(18,2) USING am_allocation_vnd::numeric(18,2),
      ALTER COLUMN am_advance_amount TYPE NUMERIC(18,2) USING am_advance_amount::numeric(18,2),
      ALTER COLUMN vat_portion_amount TYPE NUMERIC(18,2) USING vat_portion_amount::numeric(18,2),
      ALTER COLUMN non_vat_portion_amount TYPE NUMERIC(18,2) USING non_vat_portion_amount::numeric(18,2),
      ALTER COLUMN vat_rate_percent TYPE NUMERIC(6,2) USING vat_rate_percent::numeric(6,2);

    ALTER TABLE scope_items
      ALTER COLUMN amount_before_vat TYPE NUMERIC(18,2) USING amount_before_vat::numeric(18,2),
      ALTER COLUMN bonus_paid_amount TYPE NUMERIC(18,2) USING bonus_paid_amount::numeric(18,2);

    ALTER TABLE payment_installments
      ALTER COLUMN non_vat_base_amount TYPE NUMERIC(18,2) USING non_vat_base_amount::numeric(18,2),
      ALTER COLUMN vat_taxable_base_amount TYPE NUMERIC(18,2) USING vat_taxable_base_amount::numeric(18,2),
      ALTER COLUMN vat_tax_amount TYPE NUMERIC(18,2) USING vat_tax_amount::numeric(18,2),
      ALTER COLUMN amount_total TYPE NUMERIC(18,2) USING amount_total::numeric(18,2);

    ALTER TABLE change_requests
      ALTER COLUMN quoted_price_vnd TYPE NUMERIC(18,2) USING quoted_price_vnd::numeric(18,2);

    ALTER TABLE am_expenses
      ALTER COLUMN amount_vnd TYPE NUMERIC(18,2) USING amount_vnd::numeric(18,2);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE am_expenses
      ALTER COLUMN amount_vnd TYPE BIGINT USING ROUND(amount_vnd)::bigint;

    ALTER TABLE change_requests
      ALTER COLUMN quoted_price_vnd TYPE BIGINT USING ROUND(quoted_price_vnd)::bigint;

    ALTER TABLE payment_installments
      ALTER COLUMN non_vat_base_amount TYPE BIGINT USING ROUND(non_vat_base_amount)::bigint,
      ALTER COLUMN vat_taxable_base_amount TYPE BIGINT USING ROUND(vat_taxable_base_amount)::bigint,
      ALTER COLUMN vat_tax_amount TYPE BIGINT USING ROUND(vat_tax_amount)::bigint,
      ALTER COLUMN amount_total TYPE BIGINT USING ROUND(amount_total)::bigint;

    ALTER TABLE scope_items
      ALTER COLUMN amount_before_vat TYPE BIGINT USING ROUND(amount_before_vat)::bigint,
      ALTER COLUMN bonus_paid_amount TYPE BIGINT USING ROUND(bonus_paid_amount)::bigint;

    ALTER TABLE contracts
      ALTER COLUMN base_contract_value TYPE BIGINT USING ROUND(base_contract_value)::bigint,
      ALTER COLUMN approved_upsell_value TYPE BIGINT USING ROUND(approved_upsell_value)::bigint,
      ALTER COLUMN fixed_cost_allocation TYPE BIGINT USING ROUND(fixed_cost_allocation)::bigint,
      ALTER COLUMN sales_commission_amount TYPE BIGINT USING ROUND(sales_commission_amount)::bigint,
      ALTER COLUMN am_allocation_vnd TYPE BIGINT USING ROUND(am_allocation_vnd)::bigint,
      ALTER COLUMN am_advance_amount TYPE BIGINT USING ROUND(am_advance_amount)::bigint,
      ALTER COLUMN vat_portion_amount TYPE BIGINT USING ROUND(vat_portion_amount)::bigint,
      ALTER COLUMN non_vat_portion_amount TYPE BIGINT USING ROUND(non_vat_portion_amount)::bigint,
      ALTER COLUMN vat_rate_percent TYPE INT USING ROUND(vat_rate_percent)::int;
  `);
};
