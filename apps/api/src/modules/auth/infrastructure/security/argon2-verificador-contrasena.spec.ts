import { describe, expect, it } from 'vitest';
import { Argon2VerificadorContrasena } from './argon2-verificador-contrasena';

describe('Argon2VerificadorContrasena', () => {
  it('genera un hash Argon2id que verifica la contraseña original', async () => {
    const verificador = new Argon2VerificadorContrasena();

    const hash = await verificador.hashear('PasswordSeguro2026!');

    expect(hash).toMatch(/^\$argon2id\$/);
    await expect(
      verificador.verificar(hash, 'PasswordSeguro2026!'),
    ).resolves.toBe(true);
    await expect(
      verificador.verificar(hash, 'otra-contraseña'),
    ).resolves.toBe(false);
  });

  it('devuelve false si el hash almacenado no tiene formato válido', async () => {
    const verificador = new Argon2VerificadorContrasena();

    await expect(verificador.verificar('hash-corrupto', 'password')).resolves.toBe(
      false,
    );
  });
});
