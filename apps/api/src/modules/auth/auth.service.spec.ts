import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { IniciarSesionUseCase } from './application/use-cases/iniciar-sesion.use-case';
import { Usuario } from './domain/entities/usuario';
import { CorreoElectronico } from './domain/value-objects/correo-electronico';
import { RolUsuario } from './domain/value-objects/rol-usuario';
import { AccesoController } from './infrastructure/http/acceso.controller';

function crearFlujoAcceso(
  mfaHabilitado: boolean,
  rol: 'ADMIN_BODEGA' | 'RECEPCIONISTA' = 'ADMIN_BODEGA',
) {
  const correo =
    rol === 'RECEPCIONISTA'
      ? 'recepcion@sonrisaintegral.ec'
      : 'bodega@sonrisaintegral.ec';
  const usuario = new Usuario(
    'usuario-1',
    'consultorio-1',
    CorreoElectronico.from(correo),
    'hash',
    rol === 'RECEPCIONISTA' ? 'Valeria Cevallos' : 'Andrés Mendoza',
    RolUsuario.desdePersistencia(rol),
    mfaHabilitado,
  );
  const usuarioRepository = {
    buscarUsuariosActivosPorCorreo: vi.fn().mockResolvedValue([usuario]),
    registrarAccesoSiConsultorioActivo: vi.fn().mockResolvedValue(true),
  };
  const verificadorContrasena = {
    verificar: vi.fn().mockResolvedValue(true),
  };
  const emisorToken = {
    emitir: vi.fn().mockResolvedValue('access-token'),
  };
  const intentosInicioSesion = {
    incrementar: vi.fn().mockResolvedValue(1),
    limpiar: vi.fn().mockResolvedValue(undefined),
  };
  const useCase = new IniciarSesionUseCase(
    usuarioRepository,
    verificadorContrasena,
    emisorToken,
    intentosInicioSesion,
  );
  const controller = new AccesoController(useCase);
  return { useCase, controller, usuarioRepository, emisorToken, intentosInicioSesion };
}

describe('IniciarSesionUseCase y AccesoController', () => {
  it('rechaza cuentas con MFA habilitado mientras el flujo MFA no esté implementado', async () => {
    const { useCase, usuarioRepository, emisorToken } = crearFlujoAcceso(true);

    await expect(
      useCase.execute({
        correoElectronico: 'bodega@sonrisaintegral.ec',
        contrasena: 'password',
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'MFA_REQUIRED',
    });
    expect(usuarioRepository.registrarAccesoSiConsultorioActivo).not.toHaveBeenCalled();
    expect(emisorToken.emitir).not.toHaveBeenCalled();
  });

  it('permite ingresar al usuario de Bodega demo cuando su MFA está deshabilitado y mantiene contrato user', async () => {
    const { controller, emisorToken, intentosInicioSesion } = crearFlujoAcceso(false);

    await expect(
      controller.iniciarSesionUsuario({
        email: 'bodega@sonrisaintegral.ec',
        password: 'password',
      }),
    ).resolves.toMatchObject({
      accessToken: 'access-token',
      user: {
        rol: 'ADMIN_BODEGA',
        permisos: expect.arrayContaining(['inventario:ver']),
      },
    });
    expect(emisorToken.emitir).toHaveBeenCalledOnce();
    expect(intentosInicioSesion.limpiar).toHaveBeenCalledWith('bodega@sonrisaintegral.ec');
  });

  it('permite ingresar a RECEPCIONISTA con permiso de lectura de inventario', async () => {
    const { controller, emisorToken } = crearFlujoAcceso(false, 'RECEPCIONISTA');

    await expect(
      controller.iniciarSesionUsuario({
        email: 'recepcion@sonrisaintegral.ec',
        password: 'password',
      }),
    ).resolves.toMatchObject({
      accessToken: 'access-token',
      user: {
        rol: 'RECEPCION',
        permisos: expect.arrayContaining(['inventario:ver']),
      },
    });
    expect(emisorToken.emitir).toHaveBeenCalledWith(
      expect.objectContaining({
        rol: 'RECEPCION',
        permisos: expect.arrayContaining(['inventario:ver']),
      }),
    );
  });

  it('bloquea el registro público de personal', () => {
    const { controller } = crearFlujoAcceso(false);

    expect(() => controller.registrarUsuarioClinica()).toThrow(ForbiddenException);
  });

  it('rechaza el sexto intento antes de consultar usuarios', async () => {
    const { useCase, usuarioRepository, intentosInicioSesion } = crearFlujoAcceso(false);
    intentosInicioSesion.incrementar.mockResolvedValue(6);

    await expect(
      useCase.execute({ correoElectronico: 'login@example.test', contrasena: 'wrong' }),
    ).rejects.toMatchObject({ statusCode: 429, code: 'LOGIN_RATE_LIMITED' });
    expect(usuarioRepository.buscarUsuariosActivosPorCorreo).not.toHaveBeenCalled();
  });
});
