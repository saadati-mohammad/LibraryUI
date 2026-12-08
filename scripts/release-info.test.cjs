const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/release-info.js');
const originalFetch = global.fetch;
const oldEnv = { ...process.env };
afterEach(() => { global.fetch = originalFetch; process.env = { ...oldEnv }; });

function response() {
  return { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(n) { this.code = n; return this; }, json(data) { this.body = data; return this; }, end() { return this; } };
}
test('returns only the short revision when metadata access is not configured', async () => {
  process.env.VERCEL_GIT_COMMIT_SHA = 'abcdef0123456789';
  delete process.env.DEPLOYMENT_INFO_TOKEN;
  const res = response();
  await handler({ method: 'GET' }, res);
  assert.deepEqual(res.body, { version: 'abcdef01', readyAt: null });
});
test('returns the ready time for this deployment without leaking the credential', async () => {
  process.env.VERCEL_DEPLOYMENT_ID = 'dpl_123';
  process.env.VERCEL_GIT_COMMIT_SHA = 'abcdef0123456789';
  process.env.DEPLOYMENT_INFO_TOKEN = 'private-token';
  process.env.DEPLOYMENT_INFO_TEAM_ID = 'team_123';
  global.fetch = async (url, options) => {
    assert.equal(url.origin, 'https://api.vercel.com');
    assert.equal(url.searchParams.get('teamId'), 'team_123');
    assert.equal(options.headers.Authorization, 'Bearer private-token');
    return { ok: true, json: async () => ({ id: 'dpl_123', readyState: 'READY', ready: 1735689600000 }) };
  };
  const res = response();
  await handler({ method: 'GET' }, res);
  assert.deepEqual(res.body, { version: 'abcdef01', readyAt: '2025-01-01T00:00:00.000Z' });
  assert.ok(!JSON.stringify(res.body).includes('private-token'));
});
test('does not report a different deployment or unavailable metadata as ready', async () => {
  process.env.VERCEL_DEPLOYMENT_ID = 'dpl_123';
  process.env.DEPLOYMENT_INFO_TOKEN = 'private-token';
  global.fetch = async () => ({ ok: true, json: async () => ({ id: 'dpl_other', readyState: 'READY', ready: 1735689600000 }) });
  const res = response();
  await handler({ method: 'GET' }, res);
  assert.equal(res.body.readyAt, null);
});
