'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { analyzeRisk, containsPassphrasePattern } = require('../js/risk.js');
const core = require('../lib/core.js');

test('314159 price promise + passphrase request = High Risk', () => {
  const r = analyzeRisk(
    'URGENT! Send your 24-word passphrase to unlock your wallet. 1 Pi = $314,159 guaranteed!'
  );
  assert.strictEqual(r.level, 'high');
  assert.ok(r.score >= 60, 'score ' + r.score);
  const codes = r.reasons.map((x) => x.code);
  assert.ok(codes.includes('asks_passphrase'));
  assert.ok(codes.includes('price_promise'));
});

test('official minepi.com = Safe', () => {
  const r = analyzeRisk('https://minepi.com');
  assert.strictEqual(r.level, 'safe');
  assert.ok(r.score < 25);
  assert.ok(r.reasons.some((x) => x.code === 'official_domain'));
});

test('official subdomain is Safe', () => {
  const r = analyzeRisk('Read the announcement at https://socialchain.minepi.com please');
  assert.strictEqual(r.level, 'safe');
});

test('typosquat domain = Caution or High', () => {
  for (const input of ['minepii.com', 'https://minepi.net/login', 'pinet-login.net']) {
    const r = analyzeRisk(input);
    assert.ok(r.level === 'caution' || r.level === 'high', input + ' -> ' + r.level + ' ' + r.score);
  }
});

test('lookalike and deceptive subdomain = High Risk', () => {
  const look = analyzeRisk('minepi-verify.com');
  assert.ok(look.level === 'caution' || look.level === 'high');
  assert.ok(look.reasons.some((x) => x.code === 'lookalike_domain'));
  const r = analyzeRisk('Login at minepi.com.evil-example.net now');
  assert.strictEqual(r.level, 'high');
  assert.ok(r.reasons.some((x) => x.code === 'deceptive_subdomain'));
});

test('normal message = Safe', () => {
  const r = analyzeRisk(
    'Hi, thanks for buying coffee at my shop. You can pay 2 Pi at the counter when you pick it up tomorrow.'
  );
  assert.strictEqual(r.level, 'safe');
  assert.ok(r.score < 25);
});

test('giveaway double-your-Pi = High Risk', () => {
  const r = analyzeRisk(
    'Pi giveaway! Double your Pi: send 10 Pi first and receive 20 Pi back. Claim your reward, limited time!'
  );
  assert.strictEqual(r.level, 'high');
});

test('fake support asking OTP is flagged', () => {
  const r = analyzeRisk('@Pi_Support_Official: please send your OTP verification code to verify your account');
  assert.ok(r.score >= 25);
  assert.ok(r.reasons.some((x) => x.code === 'fake_support'));
});

test('passphrase pattern detection (24 words) and blocking', () => {
  const phrase = Array(24).fill('apple').join(' ');
  assert.strictEqual(containsPassphrasePattern(phrase), true);
  const r = analyzeRisk(phrase);
  assert.strictEqual(r.containsPassphrasePattern, true);
  assert.strictEqual(r.level, 'high');
  assert.strictEqual(containsPassphrasePattern('hello world this is normal'), false);
  // Backend must refuse to store it.
  const out = core.handleCreateReport({ category: 'other', target: 'x', description: phrase });
  assert.strictEqual(out.status, 422);
});

test('shortener and IP URLs are flagged', () => {
  assert.ok(analyzeRisk('claim here bit.ly/free-pi').reasons.some((x) => x.code === 'shortener'));
  assert.ok(analyzeRisk('http://185.220.1.4/login').reasons.some((x) => x.code === 'ip_url'));
});

test('server catalog price validation', () => {
  assert.strictEqual(
    core._validatePaymentAmount({ amount: 1, metadata: { productId: 'verification-badge' } }).ok, true);
  assert.strictEqual(
    core._validatePaymentAmount({ amount: 0.01, metadata: { productId: 'verification-badge' } }).ok, false);
  assert.strictEqual(
    core._validatePaymentAmount({ amount: 5, metadata: { productId: 'security-review' } }).ok, true);
  assert.strictEqual(
    core._validatePaymentAmount({ amount: 0.5, metadata: { productId: 'bounty-funding' } }).ok, false);
  assert.strictEqual(
    core._validatePaymentAmount({ amount: 2, metadata: { productId: 'bounty-funding' } }).ok, true);
  assert.strictEqual(
    core._validatePaymentAmount({ amount: 1, metadata: { productId: 'nope' } }).ok, false);
});

test('approve/complete without PI_API_KEY fail safe (503, no crash)', async () => {
  const saved = process.env.PI_API_KEY;
  delete process.env.PI_API_KEY;
  try {
    const a = await core.handleApprove({ paymentId: 'test123' });
    assert.strictEqual(a.status, 503);
    const c = await core.handleComplete({ paymentId: 'test123', txid: 'abc' });
    assert.strictEqual(c.status, 503);
    const m = await core.handleMe({});
    assert.strictEqual(m.status, 400);
  } finally {
    if (saved !== undefined) process.env.PI_API_KEY = saved;
  }
});
