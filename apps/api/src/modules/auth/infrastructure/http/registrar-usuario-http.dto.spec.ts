import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { RegistrarUsuarioHttpDto } from './registrar-usuario-http.dto';

describe('RegistrarUsuarioHttpDto', () => {
  it('acepta datos válidos y deja opcional el rol', async () => {
    const dto = plainToInstance(RegistrarUsuarioHttpDto, {
      nombreCompleto: 'Ana Torres',
      email: 'ana@clinica.ec',
      password: 'PasswordSeguro123!',
    });

    await expect(validate(dto)).resolves.toEqual([]);
  });

  it('rechaza nombre, correo, contraseña y rol inválidos', async () => {
    const dto = plainToInstance(RegistrarUsuarioHttpDto, {
      nombreCompleto: 'Al',
      email: 'correo-inválido',
      password: '123',
      rol: 'OWNER',
    });

    const errores = await validate(dto);

    expect(errores.map((error) => error.property)).toEqual(
      expect.arrayContaining(['nombreCompleto', 'email', 'password', 'rol']),
    );
  });
});
