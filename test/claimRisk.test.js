import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateClaimRiskRequest,
  buildClaimRiskInput,
  runClaimRules,
  riskLevelFor,
  parseClaimRiskResponse,
  createClaimRiskHandler,
  splitCptCodes,
  MAX_CLAIM_LENGTH,
  CLAIM_RISK_LABEL,
} from '../server/claimRisk.js';
import { requireRole } from '../server/auth.js';
import { claimRiskRuleLabel, riskLevelMeta } from '../src/lib/claimRisk.js';

function fakeReq(body, role) {
  return {
    body: body || {},
    session: role
      ? { sub: 'u-1', role, email: 'billing@demo.demo', name: 'Billing' }
      : undefined,
    ip: '127.0.0.1',
  };
}

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    _json: null,
    setHeader(key, value) {
      this.headers[key] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this._json = data;
      return this;
    },
  };
}

function fakeAi(payload, { calls, usage } = {}) {
  return {
    models: {
      generateContent: async (args) => {
        calls?.push(args);
        return {
          text: typeof payload === 'string' ? payload : JSON.stringify(payload),
          usageMetadata: usage || { promptTokenCount: 180, candidatesTokenCount: 80 },
        };
      },
    },
  };
}

function fakeLogger() {
  const entries = { log: [], error: [] };
  return {
    entries,
    logger: {
      log: (line) => entries.log.push(String(line)),
      error: (line) => entries.error.push(String(line)),
    },
  };
}

const VALID_BODY = {
  cpt: '99214',
  icd: 'M76.31',
  insurer: 'BlueCross BlueShield',
  visitType: 'Office visit - follow-up',
  priorAuthOnFile: false,
  serviceDate: '2026-12-05',
};

async function runHandler(body, { role = 'Billing Staff', ai = null } = {}) {
  const req = fakeReq(body, role);
  const res = fakeRes();
  const { entries, logger } = fakeLogger();
  const handler = createClaimRiskHandler({ getAi: () => ai, logger });
  await handler(req, res);
  return { res, entries };
}

function runRole(role) {
  const req = role ? { session: { role } } : {};
  const res = fakeRes();
  let nextCalled = false;
  requireRole('Doctor', 'Billing Staff', 'Practice Admin', 'Admin')(req, res, () => {
    nextCalled = true;
  });
  return { res, nextCalled };
}

// ---------------------------------------------------------------------------
// Input validation
// ---------------------------------------------------------------------------

test('validation accepts a valid draft and defaults the service date', () => {
  const parsed = validateClaimRiskRequest({ cpt: '99214', icd: 'M76.31' });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.draft.priorAuthOnFile, false);
  assert.match(parsed.draft.serviceDate, /^\d{4}-\d{2}-\d{2}$/);
});

test('validation requires a CPT code', () => {
  const parsed = validateClaimRiskRequest({ icd: 'M76.31' });
  assert.equal(parsed.ok, false);
  assert.match(parsed.error, /CPT/);
});

test('validation requires an ICD-10 code', () => {
  const parsed = validateClaimRiskRequest({ cpt: '99214', icd: '   ' });
  assert.equal(parsed.ok, false);
  assert.match(parsed.error, /ICD-10/);
});

test('validation rejects a non-boolean prior authorization flag', () => {
  const parsed = validateClaimRiskRequest({
    cpt: '99214',
    icd: 'M76.31',
    priorAuthOnFile: 'yes',
  });
  assert.equal(parsed.ok, false);
});

test('validation rejects a malformed service date', () => {
  const parsed = validateClaimRiskRequest({
    cpt: '99214',
    icd: 'M76.31',
    serviceDate: '12/05/2026',
  });
  assert.equal(parsed.ok, false);
});

test('validation limits the draft to 4,000 characters', () => {
  const parsed = validateClaimRiskRequest({
    cpt: '99214',
    icd: 'M76.31',
    visitType: 'x'.repeat(MAX_CLAIM_LENGTH),
  });
  assert.equal(parsed.ok, false);
  assert.match(parsed.error, /limited to 4,000 characters/);
});

// ---------------------------------------------------------------------------
// Rule 1: prior authorization missing
// ---------------------------------------------------------------------------

test('rule 1 fires when a CPT needs prior auth and none is on file', () => {
  const issues = runClaimRules({
    cpt: '73721, 99214',
    icd: 'M76.31',
    priorAuthOnFile: false,
    serviceDate: '2026-12-05',
  });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].rule, 'prior_auth_missing');
  assert.match(issues[0].detail, /73721/);
});

test('rule 1 stays quiet when prior auth is on file', () => {
  const issues = runClaimRules({
    cpt: '73721',
    icd: 'M76.31',
    priorAuthOnFile: true,
    serviceDate: '2026-12-05',
  });
  assert.equal(issues.length, 0);
});

test('rule 1 stays quiet for a CPT that does not need prior auth', () => {
  const issues = runClaimRules({
    cpt: '99214',
    icd: 'M76.31',
    priorAuthOnFile: false,
    serviceDate: '2026-12-05',
  });
  assert.equal(issues.length, 0);
});

// ---------------------------------------------------------------------------
// Rule 2: diagnosis does not support the CPT level
// ---------------------------------------------------------------------------

test('rule 2 fires for a high-level E/M code with only Z diagnoses', () => {
  const issues = runClaimRules({
    cpt: '99215',
    icd: 'Z00.00',
    priorAuthOnFile: true,
    serviceDate: '2026-12-05',
  });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].rule, 'diagnosis_cpt_mismatch');
  assert.match(issues[0].detail, /99215/);
});

test('rule 2 stays quiet when a supporting diagnosis is present', () => {
  const issues = runClaimRules({
    cpt: '99215',
    icd: 'Z00.00, M76.31',
    priorAuthOnFile: true,
    serviceDate: '2026-12-05',
  });
  assert.equal(issues.length, 0);
});

test('rule 2 stays quiet for lower-level E/M codes', () => {
  const issues = runClaimRules({
    cpt: '99213',
    icd: 'Z00.00',
    priorAuthOnFile: true,
    serviceDate: '2026-12-05',
  });
  assert.equal(issues.length, 0);
});

// ---------------------------------------------------------------------------
// Rule 3: duplicate claim for the same visit and code
// ---------------------------------------------------------------------------

test('rule 3 fires for the same service date and CPT on file', () => {
  const issues = runClaimRules(
    { cpt: '99214', icd: 'M76.31', priorAuthOnFile: true, serviceDate: '2026-12-05' },
    [{ cpt: '99214', serviceDate: '2026-12-05', status: 'Paid' }]
  );
  assert.equal(issues.length, 1);
  assert.equal(issues[0].rule, 'duplicate_claim');
  assert.match(issues[0].detail, /2026-12-05/);
});

test('rule 3 stays quiet for a different service date', () => {
  const issues = runClaimRules(
    { cpt: '99214', icd: 'M76.31', priorAuthOnFile: true, serviceDate: '2026-12-05' },
    [{ cpt: '99214', service_date: '2026-11-20', status: 'Paid' }]
  );
  assert.equal(issues.length, 0);
});

test('rule 3 stays quiet for a different CPT code', () => {
  const issues = runClaimRules(
    { cpt: '99214', icd: 'M76.31', priorAuthOnFile: true, serviceDate: '2026-12-05' },
    [{ cpt: '99213', serviceDate: '2026-12-05', status: 'Paid' }]
  );
  assert.equal(issues.length, 0);
});

test('rule 3 ignores denied claims on file', () => {
  const issues = runClaimRules(
    { cpt: '99214', icd: 'M76.31', priorAuthOnFile: true, serviceDate: '2026-12-05' },
    [{ cpt: '99214', serviceDate: '2026-12-05', status: 'Denied' }]
  );
  assert.equal(issues.length, 0);
});

// ---------------------------------------------------------------------------
// Risk level
// ---------------------------------------------------------------------------

test('risk level is high for authorization or duplicate findings', () => {
  assert.equal(riskLevelFor([{ rule: 'prior_auth_missing' }]), 'high');
  assert.equal(riskLevelFor([{ rule: 'duplicate_claim' }]), 'high');
  assert.equal(riskLevelFor([{ rule: 'diagnosis_cpt_mismatch' }]), 'medium');
  assert.equal(riskLevelFor([]), 'low');
});

test('code splitting reads multiple codes and ignores parenthetical text', () => {
  assert.deepEqual(splitCptCodes('99214, 73721 (MRI knee)'), ['99214', '73721']);
});

test('the label tells the team to verify with the payer', () => {
  assert.equal(CLAIM_RISK_LABEL, 'AI and rule-based check. Verify with the payer before submitting.');
});

test('frontend rule labels cover every rule', () => {
  assert.match(claimRiskRuleLabel('prior_auth_missing'), /Prior authorization/);
  assert.match(claimRiskRuleLabel('diagnosis_cpt_mismatch'), /Diagnosis/);
  assert.match(claimRiskRuleLabel('duplicate_claim'), /duplicate/i);
  assert.equal(riskLevelMeta('high').label, 'High risk');
});

// ---------------------------------------------------------------------------
// Role checks
// ---------------------------------------------------------------------------

test('billing staff, doctors and admins can run the check', () => {
  for (const role of ['Billing Staff', 'Doctor', 'Practice Admin', 'Admin']) {
    const { res, nextCalled } = runRole(role);
    assert.equal(nextCalled, true, `${role} should be allowed`);
    assert.equal(res.statusCode, 200);
  }
});

test('patients cannot run the claim risk check', () => {
  const { res, nextCalled } = runRole('Patient');
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);
});

test('anonymous callers get a 401', () => {
  const { res, nextCalled } = runRole(null);
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

test('handler returns a 400 for an invalid draft', async () => {
  const { res } = await runHandler({ cpt: '', icd: 'M76.31' }, { role: 'Doctor' });
  assert.equal(res.statusCode, 400);
});

test('handler answers low risk without a model call when no rule fires', async () => {
  const { res } = await runHandler(VALID_BODY, { role: 'Doctor', ai: null });
  assert.equal(res.statusCode, 200);
  assert.equal(res._json.riskLevel, 'low');
  assert.deepEqual(res._json.issues, []);
  assert.equal(res._json.meta.modelId, null);
});

test('handler merges rule findings with the model explanations', async () => {
  const calls = [];
  const ai = fakeAi(
    {
      issues: [
        {
          rule: 'prior_auth_missing',
          explanation: 'The MRI usually needs approval before it is done.',
          suggestedFix: 'Request prior authorization and attach the approval number.',
        },
      ],
    },
    { calls }
  );

  const { res } = await runHandler(
    { ...VALID_BODY, cpt: '73721' },
    { role: 'Billing Staff', ai }
  );

  assert.equal(res.statusCode, 200);
  assert.equal(calls.length, 1);
  assert.equal(res._json.riskLevel, 'high');
  assert.equal(res._json.issues.length, 1);
  assert.equal(res._json.issues[0].rule, 'prior_auth_missing');
  assert.equal(res._json.meta.modelId, 'gemini-3.5-flash-lite');

  // The model input carries the draft codes and the fired finding only.
  const sentText = calls[0].contents.parts[0].text;
  assert.match(sentText, /73721/);
  assert.match(sentText, /prior_auth_missing/);
});

test('handler returns a 503 when the model is unavailable for findings', async () => {
  const { res } = await runHandler({ ...VALID_BODY, cpt: '73721' }, { role: 'Doctor' });
  assert.equal(res.statusCode, 503);
});

test('handler rejects an empty model reply', async () => {
  const ai = fakeAi('');
  const { res } = await runHandler(
    { ...VALID_BODY, cpt: '73721' },
    { role: 'Doctor', ai }
  );
  assert.equal(res.statusCode, 503);
});

test('handler rejects malformed JSON from the model', async () => {
  const ai = fakeAi('{ not json');
  const { res } = await runHandler(
    { ...VALID_BODY, cpt: '73721' },
    { role: 'Doctor', ai }
  );
  assert.equal(res.statusCode, 503);
});

test('handler rejects a model reply that skips a fired rule', async () => {
  const ai = fakeAi({
    issues: [
      {
        rule: 'duplicate_claim',
        explanation: 'A claim for this code was already submitted.',
        suggestedFix: 'Check the claim ledger before resubmitting.',
      },
    ],
  });
  const { res } = await runHandler(
    { ...VALID_BODY, cpt: '73721' },
    { role: 'Doctor', ai }
  );
  assert.equal(res.statusCode, 503);
});

test('the parser rejects an unknown rule id and a missing fix', () => {
  assert.throws(() =>
    parseClaimRiskResponse(
      JSON.stringify({
        issues: [{ rule: 'made_up_rule', explanation: 'x', suggestedFix: 'y' }],
      })
    )
  );
  assert.throws(() =>
    parseClaimRiskResponse(
      JSON.stringify({
        issues: [{ rule: 'prior_auth_missing', explanation: 'x', suggestedFix: '' }],
      })
    )
  );
});

test('handler logs metadata only, never the draft fields', async () => {
  const ai = fakeAi({
    issues: [
      {
        rule: 'prior_auth_missing',
        explanation: 'The MRI usually needs approval before it is done.',
        suggestedFix: 'Request prior authorization and attach the approval number.',
      },
    ],
  });
  const { entries } = await runHandler(
    { ...VALID_BODY, cpt: '73721' },
    { role: 'Doctor', ai }
  );

  const allLogs = [...entries.log, ...entries.error].join('\n');
  assert.match(allLogs, /claim_risk_request/);
  assert.doesNotMatch(allLogs, /BlueCross/);
  assert.doesNotMatch(allLogs, /Office visit/);
});

test('the model input keeps every supplied finding', () => {
  const input = buildClaimRiskInput(
    {
      cpt: '99215',
      icd: 'Z00.00',
      insurer: '',
      visitType: '',
      priorAuthOnFile: true,
      serviceDate: '2026-12-05',
    },
    [{ rule: 'diagnosis_cpt_mismatch', detail: 'detail text' }]
  );
  assert.match(input, /\[not provided\]/);
  assert.match(input, /diagnosis_cpt_mismatch: detail text/);
});
