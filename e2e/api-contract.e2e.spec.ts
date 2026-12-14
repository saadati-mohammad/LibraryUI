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
  test('physical copies reconcile and remain optional on loan records', async ({ request }) => {
    const login = await request.post('/api/auth/login', { data: { username: 'admin', password: 'admin' } });
    expect(login.status()).toBe(200);
    const { token } = await login.json() as { token: string };
    const headers = { Authorization: `Bearer ${token}` };
    const suffix = `${Date.now()}${Math.floor(Math.random() * 100000)}`;
    const jsonPart = (value: object) => ({ name: 'data.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)) });
    const bookResponse = await request.post('/api/book', { headers, multipart: { book: jsonPart({ title: `Contract ${suffix}`, author: 'Author', subject: 'Test', isbn13: '9780306406157', copyCount: 2 }) } });
    console.log(`COPY_CONTRACT:book-create,${bookResponse.status()}`);
    expect(bookResponse.status()).toBe(201);
    const book = await bookResponse.json() as { id: number };
    const personResponse = await request.post('/api/person', { headers, multipart: { person: jsonPart({ firstName: 'Test', lastName: 'Member', email: `copy-${suffix}@example.test`, nationalId: suffix }) } });
    console.log(`COPY_CONTRACT:person-create,${personResponse.status()}`);
    expect(personResponse.status()).toBe(201);
    const person = await personResponse.json() as { id: number };
    const reconcileUrl = `/api/book-items/book/${book.id}/reconcile`;
    const first = await request.post(reconcileUrl, { headers });
    console.log(`COPY_CONTRACT:reconcile,${first.status()}`);
    expect(first.status()).toBe(200);
    const copies = await first.json() as { id: number; barcode: string; status: string }[];
    console.log(`COPY_CONTRACT:copy-count,${copies.length}`);
    expect(copies).toHaveLength(2);
    expect(copies[0].status).toBe('AVAILABLE');
    const again = await request.post(reconcileUrl, { headers });
    console.log(`COPY_CONTRACT:reconcile-repeat,${again.status()}`);
    expect(again.status()).toBe(200);
    expect(await again.json()).toHaveLength(2);
    const loanResponse = await request.post('/api/loan', { headers, data: { personId: person.id, bookId: book.id, bookItemId: copies[0].id } });
    console.log(`COPY_CONTRACT:copy-loan,${loanResponse.status()}`);
    expect(loanResponse.status()).toBe(201);
    const loan = await loanResponse.json() as { id: number; bookItemId: number; bookItemBarcode: string };
    console.log(`COPY_CONTRACT:copy-binding,${loan.bookItemId === copies[0].id ? 1 : 0}`);
    expect(loan.bookItemId).toBe(copies[0].id);
    expect(loan.bookItemBarcode).toBe(copies[0].barcode);
    const checkedOut = await request.get(`/api/book-items/barcode/${encodeURIComponent(copies[0].barcode)}`, { headers });
    console.log(`COPY_CONTRACT:copy-lookup,${checkedOut.status()}`);
    expect((await checkedOut.json() as { status: string }).status).toBe('ON_LOAN');
    expect((await request.put(`/api/loan/${loan.id}/return`, { headers, data: {} })).status()).toBe(200);
    const returned = await request.get(`/api/book-items/barcode/${encodeURIComponent(copies[0].barcode)}`, { headers });
    expect((await returned.json() as { status: string }).status).toBe('AVAILABLE');
    const legacyResponse = await request.post('/api/loan', { headers, data: { personId: person.id, bookId: book.id } });
    console.log(`COPY_CONTRACT:legacy-loan,${legacyResponse.status()}`);
    expect(legacyResponse.status()).toBe(201);
    const legacy = await legacyResponse.json() as { id: number; bookItemId?: number | null; bookItemBarcode?: string | null };
    expect(legacy.bookItemId ?? null).toBeNull(); expect(legacy.bookItemBarcode ?? null).toBeNull();
    expect((await request.put(`/api/loan/${legacy.id}/return`, { headers, data: {} })).status()).toBe(200);
  });

  test('work edition linkage and null association follow the real multipart contract', async ({ request }) => {
    const login = await request.post('/api/auth/login', { data: { username: 'admin', password: 'admin' } });
    expect(login.status()).toBe(200);
    const { token } = await login.json() as { token: string };
    const headers = { Authorization: `Bearer ${token}` };
    const suffix = `${Date.now()}${Math.floor(Math.random() * 1000000)}`;
    const title = `WorkContract${suffix}`;
    const workResponse = await request.post('/api/works', { headers, data: { title, subject: 'Test' } });
    console.log(`COPY_CONTRACT:work-create,${workResponse.status()}`);
    expect(workResponse.status()).toBe(201);
    const work = await workResponse.json() as { id: number; title: string };
    const search = await request.get('/api/works', { headers, params: { q: title, page: 0, size: 10, sort: 'title,asc' } });
    expect(search.status()).toBe(200);
    expect((await search.json() as { content: { id: number }[] }).content.map(row => row.id)).toContain(work.id);
    const part = (value: object) => ({ name: 'book.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)) });
    const bookData = { title: `Edition${suffix}`, author: 'Author', subject: 'Test', isbn13: '9780306406157', active: true, copyCount: 1 };
    const create = await request.post('/api/book', { headers, multipart: { book: part(bookData), workId: String(work.id) } });
    console.log(`COPY_CONTRACT:edition-create,${create.status()}`);
    expect(create.status()).toBe(201);
    const edition = await create.json() as { id: number; workId: number; workTitle: string };
    expect(edition.workId).toBe(work.id); expect(edition.workTitle).toBe(title);
    const editions = await request.get(`/api/works/${work.id}/editions?page=0&size=10`, { headers });
    expect((await editions.json() as { content: { id: number }[] }).content.map(row => row.id)).toContain(edition.id);
    const copies = await request.post(`/api/book-items/book/${edition.id}/reconcile`, { headers });
    expect(copies.status()).toBe(200);
    const items = await request.get(`/api/works/${work.id}/items`, { headers });
    expect(await items.json()).toEqual(expect.arrayContaining([expect.objectContaining({ bookId: edition.id, workId: work.id, workTitle: title })]));
    const unlink = await request.put(`/api/book/${edition.id}`, { headers, multipart: { book: part(bookData), workId: '' } });
    console.log(`COPY_CONTRACT:edition-unlink,${unlink.status()}`);
    expect(unlink.status()).toBe(200);
    expect((await unlink.json() as { workId?: number | null }).workId ?? null).toBeNull();
    const preserve = await request.put(`/api/book/${edition.id}`, { headers, multipart: { book: part(bookData), workId: '' } });
    expect((await preserve.json() as { workId?: number | null }).workId ?? null).toBeNull();
    expect((await request.delete(`/api/works/${work.id}`, { headers })).status()).toBe(204);
  });

});
