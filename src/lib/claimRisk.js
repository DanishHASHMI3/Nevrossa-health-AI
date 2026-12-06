/** Shared claim-risk presentation helpers (frontend and tests). */

export const RISK_LEVELS = ['low', 'medium', 'high'];

export const RISK_LEVEL_META = {
  low: {
    label: 'Low risk',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    description: 'No rule issues were found in this draft.',
  },
  medium: {
    label: 'Medium risk',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    description: 'Review the issues below before submitting.',
  },
  high: {
    label: 'High risk',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    description: 'Fix these issues before submitting this claim.',
  },
};

/** Human labels for the three deterministic rule ids. */
export const CLAIM_RISK_RULE_LABELS = {
  prior_auth_missing: 'Prior authorization missing',
  diagnosis_cpt_mismatch: 'Diagnosis may not support the CPT level',
  duplicate_claim: 'Possible duplicate claim',
};

/** Never let an unknown risk level render an unstyled badge. */
export function riskLevelMeta(level) {
  return RISK_LEVEL_META[level] || RISK_LEVEL_META.medium;
}

export function claimRiskRuleLabel(rule) {
  return CLAIM_RISK_RULE_LABELS[rule] || 'Claim rule issue';
}
