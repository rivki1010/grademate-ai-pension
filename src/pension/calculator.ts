import { PensionAssumptions, PensionCalculationResult, ProjectionYear, TaxConfig, UnifiedYearRecord } from './types';

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const average = (values: number[]): number => {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
};

const calculateAverageReturn = (records: UnifiedYearRecord[]): number => {
  const weighted: Array<{ weight: number; returnPercent: number }> = [];
  for (const row of records) {
    if (row.returnPercent === undefined) continue;
    const weight = (row.openingBalance ?? 0) + (row.contributions ?? 0) / 2;
    weighted.push({
      returnPercent: row.returnPercent,
      weight: weight > 0 ? weight : 1
    });
  }
  if (weighted.length === 0) return 0;

  const totalWeight = weighted.reduce((sum, v) => sum + v.weight, 0);
  return weighted.reduce((sum, v) => sum + (v.returnPercent * v.weight) / totalWeight, 0);
};

const inferStartingBalance = (records: UnifiedYearRecord[]): number => {
  if (records.length === 0) return 0;
  const last = records[records.length - 1];
  if (last.closingBalance !== undefined) return last.closingBalance;
  if (last.openingBalance !== undefined && last.contributions !== undefined && last.returnPercent !== undefined) {
    return (last.openingBalance + last.contributions) * (1 + last.returnPercent / 100);
  }
  return records
    .slice()
    .reverse()
    .find((row) => row.openingBalance !== undefined)?.openingBalance ?? 0;
};

const calculateMonthlyTax = (grossMonthlyPension: number, tax: TaxConfig): number => {
  const exemptShare = clamp(tax.pensionExemptionPercent, 0, 100) / 100;
  const taxableMonthly = grossMonthlyPension * (1 - exemptShare);
  if (taxableMonthly <= 0) return 0;

  let remaining = taxableMonthly;
  let previousLimit = 0;
  let grossTax = 0;

  for (const bracket of tax.brackets) {
    if (remaining <= 0) break;
    const slice = Math.min(remaining, bracket.upToMonthly - previousLimit);
    if (slice > 0) {
      grossTax += slice * (bracket.ratePercent / 100);
      remaining -= slice;
    }
    previousLimit = bracket.upToMonthly;
  }

  const credit = Math.max(0, tax.creditPoints) * Math.max(0, tax.creditPointValueMonthly);
  return Math.max(0, grossTax - credit);
};

export const calculatePensionProjection = (
  yearlyRecords: UnifiedYearRecord[],
  assumptions: PensionAssumptions,
  taxConfig: TaxConfig
): PensionCalculationResult => {
  const inferredAverageReturnPercent = calculateAverageReturn(yearlyRecords);
  const inferredAverageFeePercent = average(
    yearlyRecords.map((row) => row.managementFeePercent).filter((n): n is number => n !== undefined)
  );
  const startingBalance = assumptions.startingBalanceOverride ?? inferStartingBalance(yearlyRecords);

  const usedReturn = assumptions.expectedAnnualReturnPercentOverride ?? inferredAverageReturnPercent;
  const netAnnualReturnPercent = usedReturn - assumptions.annualManagementFeePercent;
  const realAnnualReturnPercent =
    ((1 + netAnnualReturnPercent / 100) / (1 + assumptions.annualInflationPercent / 100) - 1) * 100;
  const netReturnFactor = 1 + netAnnualReturnPercent / 100;
  const yearsToRetirement = Math.max(0, assumptions.retirementAge - assumptions.currentAge);

  let balance = Math.max(0, startingBalance);
  const projection: ProjectionYear[] = [];

  for (let year = 1; year <= yearsToRetirement; year++) {
    const annualContribution =
      assumptions.annualContribution * Math.pow(1 + assumptions.annualContributionGrowthPercent / 100, year - 1);
    const startBalance = balance;
    balance = Math.max(0, (balance + annualContribution) * netReturnFactor);
    projection.push({
      yearIndex: year,
      age: assumptions.currentAge + year,
      annualContribution,
      startBalance,
      endBalance: balance
    });
  }

  const annuityFactor = Math.max(1, assumptions.annuityFactor);
  const grossMonthlyPension = balance / annuityFactor;
  const estimatedMonthlyTax = calculateMonthlyTax(grossMonthlyPension, taxConfig);
  const netMonthlyPension = Math.max(0, grossMonthlyPension - estimatedMonthlyTax);
  const effectiveTaxRatePercent = grossMonthlyPension > 0 ? (estimatedMonthlyTax / grossMonthlyPension) * 100 : 0;

  return {
    yearsToRetirement,
    inferredStartingBalance: startingBalance,
    inferredAverageReturnPercent,
    inferredAverageFeePercent,
    usedAnnualReturnPercent: usedReturn,
    realAnnualReturnPercent,
    netAnnualReturnPercent,
    projectedFinalBalance: balance,
    grossMonthlyPension,
    estimatedMonthlyTax,
    netMonthlyPension,
    effectiveTaxRatePercent,
    projection
  };
};
