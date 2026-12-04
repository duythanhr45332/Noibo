const {
  computeTaxBreakdownFromItems,
  computeContractCredit,
  computeTotalContractCreditAndRate,
  resolvePostFinishBonusState,
  computeInstallmentVatParts,
  validateScopeLimits,
  stripFinancialFieldsForRole,
} = require('./contract-finance.service');

describe('contract-finance.service', () => {
  it('computes 3-part VAT breakdown and grand total correctly', () => {
    const breakdown = computeTaxBreakdownFromItems([
      { amount_before_vat: 200_000_000, vat_category: 'NON_VAT' },
      { amount_before_vat: 100_000_000, vat_category: 'VAT_10' },
      { amount_before_vat: 50_000_000, vat_category: 'VAT_8' },
    ]);

    expect(breakdown.nonVatTotal).toBe(200_000_000);
    expect(breakdown.vatTaxableBaseTotal).toBe(150_000_000);
    expect(breakdown.vatTaxTotal).toBe(14_000_000); // 10M + 4M
    expect(breakdown.grandTotalWithTax).toBe(364_000_000);
  });

  it('computes Credit Y and initialMaxMandays accurately', () => {
    const credit = computeContractCredit({
      baseContractValue: 500_000_000,
      fixedCostAllocation: 65_000_000,
      salesCommissionAmount: 25_000_000,
      riskReservePercent: 20, // 100_000_000
      standardMandayRate: 2_500_000,
    });

    expect(credit.riskReserveAmount).toBe(100_000_000);
    expect(credit.creditY).toBe(310_000_000);
    expect(credit.initialMaxMandays).toBe(124);
  });

  it('splits installment into 3 BIGINT VAT parts consistently', () => {
    const breakdown = computeTaxBreakdownFromItems([
      { amount_before_vat: 200_000_000, vat_category: 'NON_VAT' },
      { amount_before_vat: 100_000_000, vat_category: 'VAT_10' },
    ]);
    const part = computeInstallmentVatParts({ percentage: 40, taxBreakdown: breakdown });

    expect(part.non_vat_base_amount).toBe(80_000_000);
    expect(part.vat_taxable_base_amount).toBe(40_000_000);
    expect(part.vat_tax_amount).toBe(4_000_000);
    expect(part.amount_total).toBe(124_000_000);
  });

  it('rejects scope limits exceeding contract max mandays or target > limit', () => {
    const overLimit = validateScopeLimits(
      [
        { title: 'M1', limit_mandays: 60, target_mandays: 50 },
        { title: 'M2', limit_mandays: 50, target_mandays: 40 },
      ],
      100
    );
    expect(overLimit.valid).toBe(false);

    const badTarget = validateScopeLimits(
      [{ title: 'M1', limit_mandays: 40, target_mandays: 45 }],
      100
    );
    expect(badTarget.valid).toBe(false);
  });

  it('strips VNĐ fields for PM and hides BOD cost structure for AM', () => {
    const sample = {
      contract_id: 'ct-1',
      base_contract_value: 500_000_000,
      fixed_cost_allocation: 65_000_000,
      sales_commission_amount: 25_000_000,
      risk_reserve_percent: 20,
      initial_max_mandays: 120,
      scope_items: [{ scope_item_id: 's1', amount_before_vat: 200_000_000, limit_mandays: 50 }],
      installments: [{ installment_id: 'i1', amount_total: 100_000_000, non_vat_base_amount: 100_000_000 }],
    };

    const forAm = stripFinancialFieldsForRole(sample, 'AM');
    expect(forAm.base_contract_value).toBe(500_000_000);
    expect(forAm.fixed_cost_allocation).toBeNull();
    expect(forAm.sales_commission_amount).toBeNull();

    const forPm = stripFinancialFieldsForRole(sample, 'PM');
    expect(forPm.base_contract_value).toBeNull();
    expect(forPm.initial_max_mandays).toBe(120);
    expect(forPm.scope_items[0].amount_before_vat).toBeNull();
    expect(forPm.scope_items[0].limit_mandays).toBe(50);
    expect(forPm.installments[0].amount_total).toBeNull();
  });

  it('computes unified dynamic MD rate including approved Upsell credit without double-counting upsell MD', () => {
    // Base: 500M - 65M - 25M - 20%(100M) = 310M Credit Y (100 base MD)
    // Upsell: 50M * (1 - 20%) = 40M Credit Y (+10 upsell MD)
    // Total Credit Y = 350M / 110 total MD = 3,181,818 VNĐ/MD; initial_max_mandays stays 100
    const res = computeTotalContractCreditAndRate({
      baseContractValue: 500_000_000,
      approvedUpsellValue: 50_000_000,
      fixedCostAllocation: 65_000_000,
      salesCommissionAmount: 25_000_000,
      riskReservePercent: 20,
      totalLimitMandays: 110,
      upsellAddedMandays: 10,
    });

    expect(res.baseCreditY).toBe(310_000_000);
    expect(res.upsellCreditY).toBe(40_000_000);
    expect(res.totalCreditY).toBe(350_000_000);
    expect(res.initialMaxMandays).toBe(100);
    expect(res.dynamicMandayRate).toBe(Number((350_000_000 / 110).toFixed(2)));
  });

  it('prevents double 50% bonus payout after Reopen -> Re-Finish and preserves CLAWBACK_PENDING when eroded', () => {
    // 1. Normal first-time finish with surplus & linked paid -> ELIGIBLE
    const firstFinish = resolvePostFinishBonusState({
      previousStatus: 'LOCKED',
      previousPaidAmount: 0,
      bonusDisbursedAt: null,
      surplusMandays: 8,
      computedBonusVnd: 10_000_000,
      allLinkedPaid: true,
    });
    expect(firstFinish).toEqual({
      bonusPayoutStatus: 'ELIGIBLE',
      bonusPaidAmount: 10_000_000,
    });

    // 2. Previously DISBURSED (10M) -> Reopen (CLAWBACK_PENDING) -> Re-Finish with no erosion (still 10M)
    // MUST return DISBURSED (NOT ELIGIBLE) so it cannot be paid twice!
    const reFinishSame = resolvePostFinishBonusState({
      previousStatus: 'CLAWBACK_PENDING',
      previousPaidAmount: 10_000_000,
      bonusDisbursedAt: '2026-11-20T00:00:00Z',
      surplusMandays: 8,
      computedBonusVnd: 10_000_000,
      allLinkedPaid: true,
    });
    expect(reFinishSame).toEqual({
      bonusPayoutStatus: 'DISBURSED',
      bonusPaidAmount: 10_000_000,
    });

    // 3. Previously DISBURSED (10M) -> Reopen -> Dev logged extra MD -> Re-Finish surplus shrank to 6M
    // MUST stay CLAWBACK_PENDING and preserve historical 10M paid amount for accountant reconciliation!
    const reFinishEroded = resolvePostFinishBonusState({
      previousStatus: 'CLAWBACK_PENDING',
      previousPaidAmount: 10_000_000,
      bonusDisbursedAt: '2026-11-20T00:00:00Z',
      surplusMandays: 5,
      computedBonusVnd: 6_000_000,
      allLinkedPaid: true,
    });
    expect(reFinishEroded).toEqual({
      bonusPayoutStatus: 'CLAWBACK_PENDING',
      bonusPaidAmount: 10_000_000,
    });
  });

  test('stripFinancialFieldsForRole zeroes overdue_installment_count for PM summary', () => {
    const sample = {
      base_contract_value: 500_000_000,
      standard_manday_rate: 2_500_000,
      overdue_installment_count: 2,
      over_limit_scope_count: 1,
    };
    const pmView = stripFinancialFieldsForRole(sample, 'PM');
    expect(pmView.base_contract_value).toBeNull();
    expect(pmView.standard_manday_rate).toBeNull();
    expect(pmView.overdue_installment_count).toBe(0);
    expect(pmView.over_limit_scope_count).toBe(1);

    const amView = stripFinancialFieldsForRole(sample, 'AM');
    expect(amView.overdue_installment_count).toBe(2);
  });

  test('stripFinancialFieldsForRole supports multi-role arrays (additive permissions)', () => {
    const sample = {
      base_contract_value: 500_000_000,
      fixed_cost_allocation: 60_000_000,
      sales_commission_amount: 40_000_000,
      risk_reserve_percent: 25,
      standard_manday_rate: 2_500_000,
      overdue_installment_count: 2,
    };

    // PM thuần -> che toàn bộ VNĐ và chi phí nội bộ
    const pmOnly = stripFinancialFieldsForRole(sample, ['PM']);
    expect(pmOnly.base_contract_value).toBeNull();
    expect(pmOnly.fixed_cost_allocation).toBeNull();
    expect(pmOnly.overdue_installment_count).toBe(0);

    // AM + PM -> thấy VNĐ (do có quyền AM), vẫn ẩn chi phí nội bộ BOD
    const amPm = stripFinancialFieldsForRole(sample, ['AM', 'PM']);
    expect(amPm.base_contract_value).toBe(500_000_000);
    expect(amPm.fixed_cost_allocation).toBeNull();
    expect(amPm.overdue_installment_count).toBe(2);

    // BOD + PM -> thấy đầy đủ cả VNĐ lẫn cấu trúc chi phí BOD
    const bodPm = stripFinancialFieldsForRole(sample, ['BOD', 'PM']);
    expect(bodPm.base_contract_value).toBe(500_000_000);
    expect(bodPm.fixed_cost_allocation).toBe(60_000_000);
    expect(bodPm.risk_reserve_percent).toBe(25);
  });
});
