import { describe, expect, it, vi } from 'vitest';
import { DatabaseService } from '../../shared/database/database.service';
import { AuthService } from './auth.service';

function crearServicio(mfaHabilitado: boolean) {
  const usuario = {
    id: 'usuario-1',
    consultorio_id: 'consultorio-1',
    email: 'bodega@sonrisaintegral.ec',
    password_hash: 'hash',
    nombre_completo: 'Andrés Mendoza',
    rol: 'ADMIN_BODEGA',
    activo: true,
    mfa_habilitado: mfaHabilitado,
  };
  const authClient = {
    query: vi.fn().mockResolvedValue({ rows: [usuario], rowCount: 1 }),
  };
  const appClient = {
    query: vi.fn(async (sql: string) =>
      sql.startsWith('SELECT activo')
        ? { rows: [{ activo: true }], rowCount: 1 }
        : { rows: [], rowCount: 1 },
    ),
  };
  const db = {
    withAuthClient: vi.fn(async (execute: (client: typeof authClient) => unknown) =>
      execute(authClient),
    ),
    withTenantTx: vi.fn(async (_tenant: string, execute: (client: typeof appClient) => unknown) =>
      execute(appClient),
    ),
  };
  const jwt = { signAsync: vi.fn().mockResolvedValue('access-token') };
  const service = new AuthService(db as unknown as DatabaseService, jwt as never);
  vi.spyOn(
    service as unknown as { passwordMatches: (hash: string, password: string) => Promise<boolean> },
    'passwordMatches',
  ).mockResolvedValue(true);
  return { service, db, jwt };
}

describe('AuthService', () => {
  it('rechaza cuentas con MFA habilitado mientras el flujo MFA no esté implementado', async () => {
    const { service, db, jwt } = crearServicio(true);

    await expect(service.login('bodega@sonrisaintegral.ec', 'password')).rejects.toMatchObject({
      response: { code: 'MFA_REQUIRED' },
    });
    expect(db.withTenantTx).not.toHaveBeenCalled();
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('permite ingresar al usuario de Bodega demo cuando su MFA está deshabilitado', async () => {
    const { service, jwt } = crearServicio(false);

    await expect(service.login('bodega@sonrisaintegral.ec', 'password')).resolves.toMatchObject({
      accessToken: 'access-token',
      user: { rol: 'ADMIN_BODEGA' },
    });
    expect(jwt.signAsync).toHaveBeenCalledOnce();
  });
});
