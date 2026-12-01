const request = require('supertest');

jest.setTimeout(15000);

describe('Production Hardening (Cookies, CORS, Swagger, 500 Masking)', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.resetModules();
  });

  test('logout clears auth cookies with matching Secure + SameSite=Strict + HttpOnly + Path=/ on HTTPS', async () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'test_production_jwt_secret_key_with_at_least_32_chars';
    process.env.COOKIE_SECURE = 'true';

    jest.resetModules();
    const app = require('../../app');

    const res = await request(app)
      .post('/api/v1/auth/logout')
      .set('x-forwarded-proto', 'https');

    expect(res.status).toBe(200);
    const setCookies = res.headers['set-cookie'] || [];
    const tokenClear = setCookies.find((c) => c.startsWith('token=;'));
    const refreshClear = setCookies.find((c) => c.startsWith('refreshToken=;'));

    expect(tokenClear).toBeDefined();
    expect(refreshClear).toBeDefined();
    expect(tokenClear).toMatch(/Path=\//i);
    expect(tokenClear).toMatch(/HttpOnly/i);
    expect(tokenClear).toMatch(/Secure/i);
    expect(tokenClear).toMatch(/SameSite=Strict/i);
    expect(refreshClear).toMatch(/Secure/i);
    expect(refreshClear).toMatch(/SameSite=Strict/i);
  });

  test('Swagger UI (/api-docs) is disabled (404) by default in NODE_ENV=production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'test_production_jwt_secret_key_with_at_least_32_chars';
    delete process.env.ENABLE_SWAGGER;

    jest.resetModules();
    const app = require('../../app');

    const res = await request(app).get('/api-docs');
    expect(res.status).toBe(404);
  });

  test('CORS blocks untrusted cross-origin with 403 Forbidden and allows same-origin proxy host in production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'test_production_jwt_secret_key_with_at_least_32_chars';
    delete process.env.ALLOWED_ORIGINS;

    jest.resetModules();
    const app = require('../../app');

    const blocked = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', 'https://evil.example.com')
      .set('x-forwarded-host', 'erp.company.com');

    expect(blocked.status).toBe(403);
    expect(blocked.body.success).toBe(false);

    const sameOriginAllowed = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', 'https://erp.company.com')
      .set('x-forwarded-host', 'erp.company.com');

    expect(sameOriginAllowed.status).toBe(200);
    expect(sameOriginAllowed.headers['access-control-allow-origin']).toBe(
      'https://erp.company.com'
    );
  });

  test('CORS strictly enforces ALLOWED_ORIGINS when explicitly configured', async () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'test_production_jwt_secret_key_with_at_least_32_chars';
    process.env.ALLOWED_ORIGINS = 'https://erp.company.com/';

    jest.resetModules();
    const app = require('../../app');

    const allowed = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', 'https://erp.company.com');

    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://erp.company.com'
    );

    const blocked = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', 'https://other.company.com')
      .set('x-forwarded-host', 'other.company.com');

    expect(blocked.status).toBe(403);
  });
});
