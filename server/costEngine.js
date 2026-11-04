/**
 * Nevrossa Health AI — Deterministic Cost & Billing Engine
 * Rule-based pricing engine. The LLM does NOT generate pricing data.
 */

const BASE_COSTS = {
  'primary care': { low: 85, high: 220 },
  'urgent care': { low: 150, high: 350 },
  'emergency': { low: 900, high: 3500 },
  'telehealth': { low: 40, high: 90 },
};

const REGION_MULTIPLIERS = {
  urban: 1.0,
  suburban: 0.9,
  rural: 1.15,
};

const COVERAGE_PERCENTAGES = {
  none: 0,
  'basic-hmo': 60,
  'standard-ppo': 80,
  'premium-ppo': 90,
  government: 70,
};

const TIER_NAMES = {
  none: 'Uninsured (Self-Pay)',
  'basic-hmo': 'Basic HMO Network',
  'standard-ppo': 'Standard PPO Plan',
  'premium-ppo': 'Premium Comprehensive PPO',
  government: 'Government (Medicare / Medicaid)',
};

const BILLING_CODES = {
  emergency: [
    { code: 'CPT 99285', description: 'Emergency department visit, high severity / immediate clinical threat' },
    { code: 'CPT 99284', description: 'Emergency department evaluation, moderate-to-high severity' },
    { code: 'REV 0450', description: 'Hospital emergency room facility charge' },
  ],
  'urgent care': [
    { code: 'CPT 99214', description: 'Office / urgent care visit, established patient, moderate complexity' },
    { code: 'CPT 99203', description: 'Office / urgent care evaluation, new patient, low-to-moderate complexity' },
    { code: 'S9088', description: 'Urgent care center global service facility surcharge' },
  ],
  'primary care': [
    { code: 'CPT 99213', description: 'Office or outpatient visit, low-to-moderate medical decision making' },
    { code: 'CPT 99442', description: 'Telephone/virtual clinical assessment (11–20 min)' },
  ],
};

const FINANCIAL_DISCLAIMER =
  'Estimated expenses are computed using 2026 regional healthcare charge benchmarks. Actual patient out-of-pocket cost varies based on individual annual deductible status, copay structures, co-insurance clauses, and in-person laboratory or imaging orders.';

/**
 * Deterministically computes estimated healthcare visit cost and insurance coverage breakdown.
 * @param {Object} clinical - The parsed clinical triage response from the model
 * @param {string} insuranceTier - none | basic-hmo | standard-ppo | premium-ppo | government
 * @param {string} region - urban | suburban | rural
 * @returns {Object} financial breakdown matching the API schema
 */
export function computeCostEstimate(clinical, insuranceTier = 'standard-ppo', region = 'urban') {
  const urgency = clinical?.urgency || 'see-a-doctor-soon';

  let visitCategory = 'primary care';
  let visitType = 'Primary care visit';

  if (urgency === 'emergency') {
    visitCategory = 'emergency';
    visitType = 'Emergency department visit';
  } else if (urgency === 'see-a-doctor-soon') {
    visitCategory = 'urgent care';
    visitType = 'Urgent care visit';
  } else {
    visitCategory = 'primary care';
    visitType = 'Primary care visit';
  }

  const base = BASE_COSTS[visitCategory] || BASE_COSTS['primary care'];
  const regionMultiplier = REGION_MULTIPLIERS[region] ?? 1.0;
  const coveragePercent = COVERAGE_PERCENTAGES[insuranceTier] ?? 80;

  // Compute total pre-insurance cost adjusted by geographic provider index
  const rawCostLow = Math.round(base.low * regionMultiplier);
  const rawCostHigh = Math.round(base.high * regionMultiplier);

  // Round to nearest $5
  const costLow = Math.round(rawCostLow / 5) * 5;
  const costHigh = Math.round(rawCostHigh / 5) * 5;

  // Compute out-of-pocket estimate: cost * (1 - coveragePercent / 100)
  const discountFactor = (100 - coveragePercent) / 100;
  const outOfPocketLow = Math.max(0, Math.round((costLow * discountFactor) / 5) * 5);
  const outOfPocketHigh = Math.max(0, Math.round((costHigh * discountFactor) / 5) * 5);

  const tierLabel = TIER_NAMES[insuranceTier] || insuranceTier;
  const regionLabel = region.charAt(0).toUpperCase() + region.slice(1);

  let coverageExplanation = '';
  if (coveragePercent === 0) {
    coverageExplanation = `Under ${tierLabel} in a ${regionLabel} area, no commercial or statutory insurance coverage applies. You will be responsible for the full estimated charge of $${costLow}–$${costHigh}. Ask the facility about self-pay prompt payment discounts or financial assistance hardship policies.`;
  } else {
    coverageExplanation = `With ${tierLabel} in a ${regionLabel} setting, approximately ${coveragePercent}% of approved in-network charges are covered after applicable copay/deductible requirements. Your anticipated out-of-pocket responsibility is between $${outOfPocketLow} and $${outOfPocketHigh} for standard evaluation and management services.`;
  }

  const billingCodes = BILLING_CODES[visitCategory] || BILLING_CODES['primary care'];

  return {
    visitType,
    costLow,
    costHigh,
    insuranceCoversPercent: coveragePercent,
    outOfPocketLow,
    outOfPocketHigh,
    coverageExplanation,
    billingCodes,
    financialDisclaimer: FINANCIAL_DISCLAIMER,
  };
}
