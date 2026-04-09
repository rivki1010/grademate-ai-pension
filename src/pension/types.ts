export interface PensionFileRecord {
  year: number;
  openingBalance?: number;
  contributions?: number;
  closingBalance?: number;
  returnPercent?: number;
  managementFeePercent?: number;
  monthlyContribution?: number;
}

export type Gender = 'male' | 'female' | 'unknown';

export interface PensionProfile {
  age?: number;
  gender?: Gender;
  currentBalance?: number;
  annualReturnPercent?: number;
  managementFeePercent?: number;
  monthlyContribution?: number;
}

export interface ParsedPensionFile {
  fileName: string;
  records: PensionFileRecord[];
  profile: PensionProfile;
  warnings: string[];
}

export type ParseMode = 'library' | 'ai';
export type AIProvider = 'gemini' | 'openai' | 'anthropic';

export interface AIParseConfig {
  provider: AIProvider;
  model: string;
  apiKey: string;
}

export interface UnifiedYearRecord {
  year: number;
  openingBalance?: number;
  contributions?: number;
  closingBalance?: number;
  returnPercent?: number;
  managementFeePercent?: number;
  monthlyContribution?: number;
  samples: number;
}

export interface UnifiedPensionInput {
  profile: PensionProfile;
  records: UnifiedYearRecord[];
}

export interface PensionAssumptions {
  currentAge: number;
  retirementAge: number;
  startingBalanceOverride?: number;
  annualContribution: number;
  annualContributionGrowthPercent: number;
  expectedAnnualReturnPercentOverride?: number;
  annualManagementFeePercent: number;
  annualInflationPercent: number;
  annuityFactor: number;
}

export interface TaxBracket {
  upToMonthly: number;
  ratePercent: number;
}

export interface TaxConfig {
  pensionExemptionPercent: number;
  creditPoints: number;
  creditPointValueMonthly: number;
  brackets: TaxBracket[];
}

export interface ProjectionYear {
  yearIndex: number;
  age: number;
  annualContribution: number;
  startBalance: number;
  endBalance: number;
}

export interface PensionCalculationResult {
  yearsToRetirement: number;
  inferredStartingBalance: number;
  inferredAverageReturnPercent: number;
  inferredAverageFeePercent: number;
  usedAnnualReturnPercent: number;
  realAnnualReturnPercent: number;
  netAnnualReturnPercent: number;
  projectedFinalBalance: number;
  grossMonthlyPension: number;
  estimatedMonthlyTax: number;
  netMonthlyPension: number;
  effectiveTaxRatePercent: number;
  projection: ProjectionYear[];
}

export const DEFAULT_TAX_BRACKETS: TaxBracket[] = [
  { upToMonthly: 6790, ratePercent: 10 },
  { upToMonthly: 9730, ratePercent: 14 },
  { upToMonthly: 15620, ratePercent: 20 },
  { upToMonthly: 21710, ratePercent: 31 },
  { upToMonthly: 45180, ratePercent: 35 },
  { upToMonthly: 58190, ratePercent: 47 },
  { upToMonthly: Number.POSITIVE_INFINITY, ratePercent: 50 }
];
