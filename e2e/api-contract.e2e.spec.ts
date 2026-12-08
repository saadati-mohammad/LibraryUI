import { expect, test } from '@playwright/test';

// This suite creates staff/device records: enable ONLY on an isolated test database.
test.describe('real backend contracts', () => {
  test.skip(process.env['ALLOW_MUTATING_API_CONTRACT_TESTS'] !== '1',
    'Requires an explicitly enabled disposable backend database');

  test('catalog relevance, staff authorization, device provisioning and phone relay', async ({ request }) => {
    const catalog = await request.get('/api/public/books?q=library&sort=relevance&page=0&size=12');
    expect(catalog.status()).toBe(200);
    expect(Array.isArray((await catalog.json()).content)).toBe(true);
    expect((await request.get('/api/admin/staff-accounts')).status()).toBe(401);
    expect((await request.get('/api/admin/input-devices/types')).status()).toBe(401);
    const login = await request.post('/api/auth/login', { data: { username: 'admin', password: 'admin' } });
    expect(login.status()).toBe(200);
    const { token } = await login.json() as { token: string };
    const headers = { Authorization: `Bearer ${token}` };
    expect((await request.get('/api/admin/staff-accounts', { headers })).status()).toBe(200);
    const username = `contract-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
    const staffResponse = await request.post('/api/admin/staff-accounts', { headers, data: {
      username, displayName: 'Contract Librarian', email: `${username}@example.test`,
      password: 'contract-password-123', role: 'LIBRARIAN',
    } });
    expect(staffResponse.status()).toBe(201);
    const staff = await staffResponse.json() as { id: number };
    try {
      const librarianLogin = await request.post('/api/auth/login', { data: { username, password: 'contract-password-123' } });
      expect(librarianLogin.status()).toBe(200);
      const librarian = await librarianLogin.json() as { token: string };
      const librarianHeaders = { Authorization: `Bearer ${librarian.token}` };
      expect((await request.get('/api/admin/staff-accounts', { headers: librarianHeaders })).status()).toBe(403);
      expect((await request.get('/api/admin/input-devices/types', { headers: librarianHeaders })).status()).toBe(403);
    } finally {
      await request.delete(`/api/admin/staff-accounts/${staff.id}`, { headers });
    }
    const types = await request.get('/api/admin/input-devices/types', { headers });
    expect(types.status()).toBe(200);
    expect((await types.json() as { key: string }[]).map(type => type.key)).toContain('PHONE_CAMERA');

    const created = await request.post('/api/admin/input-devices', { headers, data: {
      name: 'Contract test phone', typeKey: 'PHONE_CAMERA', ownerUsername: 'admin', station: 'test',
      config: { cameraFacing: 'environment' },
    } });
    expect(created.status()).toBe(201);
    const provisioned = await created.json() as { device: { id: number }; token: string };
    const deviceUrl = `/api/admin/input-devices/${provisioned.device.id}`;
    const sessionResponse = await request.post('/api/book/scanner-sessions', { headers });
    expect(sessionResponse.status()).toBe(200);
    const session = await sessionResponse.json() as { sessionId: string; pairingToken: string };
    const staffUrl = `/api/book/scanner-sessions/${session.sessionId}`;
    const phoneUrl = `/api/phone-scanner/sessions/${session.sessionId}/scans`;
    const scan = { pairingToken: session.pairingToken, barcode: '9780306406157',
      deviceId: provisioned.device.id, deviceToken: provisioned.token };
    try {
      expect((await request.post(phoneUrl, { data: { ...scan, deviceToken: 'invalid' } })).status()).toBe(401);
      expect((await request.post(phoneUrl, { data: { ...scan, barcode: 'invalid' } })).status()).toBe(400);
      const accepted = await request.post(phoneUrl, { data: scan });
      expect(accepted.status()).toBe(200);
      const result = await accepted.json() as { barcode: string; sequence: number };
      expect(result.barcode).toBe(scan.barcode);
      const poll = await request.get(`${staffUrl}/scans?afterSequence=0`, { headers });
      expect(poll.status()).toBe(200);
      expect(await poll.json()).toEqual(expect.arrayContaining([expect.objectContaining({ barcode: scan.barcode, sequence: result.sequence })]));
      expect((await request.delete(deviceUrl, { headers })).status()).toBe(200);
      expect((await request.post(phoneUrl, { data: scan })).status()).toBe(401);
    } finally {
      await request.delete(staffUrl, { headers });
      await request.delete(deviceUrl, { headers });
    }
  });
});
