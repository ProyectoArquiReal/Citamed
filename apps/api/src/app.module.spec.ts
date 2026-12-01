import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('AppModule', () => {
  it('registra la composición modular del API con el secreto JWT configurado', async () => {
    vi.stubEnv('JWT_SECRET', 'test-secret-for-module');
    vi.stubEnv('DATABASE_URL', 'postgres://agenda_app:unused@localhost:5432/citamed');
    vi.stubEnv('AUTH_DATABASE_URL', 'postgres://agenda_auth:unused@localhost:5432/citamed');
    vi.resetModules();
    const { createApp } = await import('./create-app');
    const app = await createApp();

    try {
      await app.init();
      expect(app.getHttpServer()).toBeDefined();
    } finally {
      await app.close();
    }
  }, 60_000);
});
