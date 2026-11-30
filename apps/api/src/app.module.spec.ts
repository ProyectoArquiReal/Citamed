import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('AppModule', () => {
  it('registra la composición modular del API con el secreto JWT configurado', async () => {
    vi.stubEnv('JWT_SECRET', 'test-secret-for-module');
    vi.resetModules();
    const { AppModule } = await import('./app.module');

    expect(AppModule).toBeDefined();
  }, 20_000);
});
