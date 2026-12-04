import { describe, expect, it, vi } from 'vitest';
import { RegistrarUsuarioUseCase } from './registrar-usuario.use-case';
import { Usuario } from '../../domain/entities/usuario';
import { CorreoElectronico } from '../../domain/value-objects/correo-electronico';
import { RolUsuario } from '../../domain/value-objects/rol-usuario';

describe('RegistrarUsuarioUseCase', () => {
  it('registra un usuario en la clínica única, genera hash Argon2id y emite JWT con permisos', async () => {
    const usuarioCreado = new Usuario(
      '01935a00-0000-7000-8000-000000000099',
      '01935a00-0000-7000-8000-000000000001',
      CorreoElectronico.from('nueva@sonrisaintegral.ec'),
      'hash-argon2',
      'María José Paz',
      RolUsuario.desdePersistencia('RECEPCIONISTA'),
      false,
      [
        'agenda:ver',
        'agenda:gestionar',
        'citas:agendar',
        'inventario:ver',
        'horarios:gestionar',
      ],
    );

    const repo = {
      buscarUsuariosActivosPorCorreo: vi.fn(),
      registrarAccesoSiConsultorioActivo: vi.fn(),
      registrarUsuarioClinicaUnica: vi.fn().mockResolvedValue(usuarioCreado),
    };
    const verificador = {
      verificar: vi.fn(),
      hashear: vi.fn().mockResolvedValue('hash-argon2'),
    };
    const emisor = {
      emitir: vi.fn().mockResolvedValue('jwt-registrado'),
    };

    const useCase = new RegistrarUsuarioUseCase(repo, verificador, emisor);
    const res = await useCase.execute({
      nombreCompleto: 'María José Paz',
      correoElectronico: 'nueva@sonrisaintegral.ec',
      contrasena: 'PasswordSeguro2026!',
    });

    expect(verificador.hashear).toHaveBeenCalledWith('PasswordSeguro2026!');
    expect(repo.registrarUsuarioClinicaUnica).toHaveBeenCalledTimes(1);
    expect(repo.registrarUsuarioClinicaUnica).toHaveBeenCalledWith(
      expect.objectContaining({
        permisos: expect.arrayContaining(['horarios:gestionar']),
      }),
    );
    expect(res.accessToken).toBe('jwt-registrado');
    expect(res.usuario.rol).toBe('RECEPCION');
    expect(res.usuario.permisos).toContain('citas:agendar');
  });

  it('rechaza contraseñas menores a 8 caracteres o nombres muy cortos', async () => {
    const useCase = new RegistrarUsuarioUseCase(
      { buscarUsuariosActivosPorCorreo: vi.fn(), registrarAccesoSiConsultorioActivo: vi.fn() },
      { verificar: vi.fn(), hashear: vi.fn() },
      { emitir: vi.fn() },
    );

    await expect(
      useCase.execute({
        nombreCompleto: 'Ab',
        correoElectronico: 'a@b.com',
        contrasena: 'PasswordSeguro2026!',
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_NAME' });

    await expect(
      useCase.execute({
        nombreCompleto: 'Ana Torres',
        correoElectronico: 'a@b.com',
        contrasena: '123',
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'WEAK_PASSWORD' });
  });

  it('informa cuando el repositorio o el hasher no ofrecen registro', async () => {
    const useCase = new RegistrarUsuarioUseCase(
      {
        buscarUsuariosActivosPorCorreo: vi.fn(),
        registrarAccesoSiConsultorioActivo: vi.fn(),
      },
      { verificar: vi.fn() },
      { emitir: vi.fn() },
    );

    await expect(
      useCase.execute({
        nombreCompleto: 'Ana Torres',
        correoElectronico: 'ana@clinica.ec',
        contrasena: 'PasswordSegura123',
      }),
    ).rejects.toMatchObject({
      statusCode: 501,
      code: 'REGISTRATION_UNAVAILABLE',
    });
  });
});
