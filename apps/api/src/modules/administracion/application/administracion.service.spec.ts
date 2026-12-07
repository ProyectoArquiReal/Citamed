import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import {
  AdministracionService,
  validarHorarioLaboral,
} from './administracion.service';
import { AdministracionRepository } from '../domain/administracion.types';

describe('AdministracionService', () => {
  const consultorioId = '01935a00-0000-7000-8000-000000000001';

  function crearRepo(): AdministracionRepository {
    return {
      listarUsuarios: vi.fn().mockResolvedValue([]),
      crearUsuario: vi.fn().mockResolvedValue({
        id: 'u-1',
        email: 'nuevo@clinica.ec',
        nombreCompleto: 'Carlos Ruiz',
        rol: 'RECEPCION',
        permisos: ['agenda:ver', 'citas:agendar'],
        activo: true,
        ultimoAcceso: null,
        createdAt: new Date().toISOString(),
      }),
      actualizarUsuario: vi.fn().mockResolvedValue({
        id: 'u-1',
        email: 'nuevo@clinica.ec',
        nombreCompleto: 'Carlos Ruiz',
        rol: 'ADMIN_BODEGA',
        permisos: ['inventario:ver', 'inventario:gestionar'],
        activo: true,
        ultimoAcceso: null,
        createdAt: new Date().toISOString(),
      }),
      desactivarUsuario: vi.fn().mockResolvedValue({ id: 'u-1' }),
      listarEspecialistas: vi.fn().mockResolvedValue([]),
      crearEspecialista: vi.fn().mockResolvedValue({
        id: 'e-1',
        registroProfesional: 'MSP-999',
        nombreCompleto: 'Dra. Elena Vera',
        especialidad: 'Ortodoncia',
        sillonOCabina: 'Sillón 3',
        horarioLaboral: { dias: [1, 2, 3, 4, 5], inicio: '09:00', fin: '17:00' },
        activo: true,
      }),
      actualizarEspecialista: vi.fn().mockResolvedValue({
        id: 'e-1',
        registroProfesional: 'MSP-999',
        nombreCompleto: 'Dra. Elena Vera',
        especialidad: 'Ortodoncia',
        sillonOCabina: 'Sillón 3',
        horarioLaboral: { dias: [1, 3, 5], inicio: '08:00', fin: '14:00' },
        activo: true,
      }),
      desactivarEspecialista: vi.fn().mockResolvedValue({ id: 'e-1' }),
      listarServicios: vi.fn().mockResolvedValue([]),
      crearServicio: vi.fn().mockResolvedValue({
        id: 's-1',
        codigo: 'PRO-009',
        nombre: 'Profilaxis Dental',
        descripcion: null,
        tipo: 'PROCEDIMIENTO',
        duracionMinutos: 45,
        precioBase: 45,
        requiereInsumos: true,
        activo: true,
      }),
      actualizarServicio: vi.fn().mockResolvedValue({
        id: 's-1',
        codigo: 'PRO-009',
        nombre: 'Profilaxis Avanzada',
        descripcion: null,
        tipo: 'PROCEDIMIENTO',
        duracionMinutos: 60,
        precioBase: 60,
        requiereInsumos: true,
        activo: true,
      }),
      desactivarServicio: vi.fn().mockResolvedValue({ id: 's-1' }),
    };
  }

  it('valida correctamente horarios laborales y rechaza rangos inválidos', () => {
    expect(
      validarHorarioLaboral({ dias: [5, 1, 3, 1], inicio: '08:30', fin: '17:30' }),
    ).toEqual({ dias: [1, 3, 5], inicio: '08:30', fin: '17:30' });

    expect(() =>
      validarHorarioLaboral({ dias: [], inicio: '08:30', fin: '17:30' }),
    ).toThrow();
    expect(() =>
      validarHorarioLaboral({ dias: [1, 2], inicio: '18:00', fin: '09:00' }),
    ).toThrow();
    expect(() =>
      validarHorarioLaboral({ dias: [7], inicio: '08:00', fin: '17:00' }),
    ).toThrow();
    expect(() =>
      validarHorarioLaboral({ dias: [1], inicio: '8:00', fin: '17:00' }),
    ).toThrow();
    expect(() =>
      validarHorarioLaboral({ dias: [1], inicio: '08:00', fin: '08:00' }),
    ).toThrow();
  });

  it.each([undefined, null, [], 'inválido'])(
    'responde 400 cuando el horario laboral no es un objeto válido (%s)',
    (horario) => {
      try {
        validarHorarioLaboral(horario);
        throw new Error('Se esperaba una excepción de validación.');
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
        expect((error as BadRequestException).getStatus()).toBe(400);
      }
    },
  );

  it('actualiza el horario validado, conserva el tenant y vacía la caché del catálogo', async () => {
    const repo = crearRepo();
    const cache = {
      obtener: vi.fn(),
      guardar: vi.fn(),
      eliminar: vi.fn().mockResolvedValue(undefined),
    };
    const service = new AdministracionService(repo, cache);
    const horario = { dias: [5, 1, 3, 1], inicio: '08:30', fin: '16:30' };

    await service.actualizarHorarioEspecialista(consultorioId, 'e-1', horario);

    expect(repo.actualizarEspecialista).toHaveBeenCalledWith(consultorioId, 'e-1', {
      horarioLaboral: { dias: [1, 3, 5], inicio: '08:30', fin: '16:30' },
    });
    expect(cache.eliminar).toHaveBeenCalledWith(
      `catalogo:${consultorioId}:especialistas`,
    );
  });

  it('invalida la caché de especialistas y servicios al crear o editar', async () => {
    const repo = crearRepo();
    const cache = {
      obtener: vi.fn(),
      guardar: vi.fn(),
      eliminar: vi.fn().mockResolvedValue(undefined),
    };
    const service = new AdministracionService(repo, cache);

    await service.crearEspecialista(consultorioId, {
      registroProfesional: 'msp-999',
      nombreCompleto: 'Dra. Elena Vera',
      especialidad: 'Ortodoncia',
      sillonOCabina: 'Sillón 3',
      horarioLaboral: { dias: [1, 2, 3, 4, 5], inicio: '09:00', fin: '17:00' },
    });
    expect(cache.eliminar).toHaveBeenCalledWith(
      `catalogo:${consultorioId}:especialistas`,
    );

    await service.crearServicio(consultorioId, {
      codigo: 'pro-009',
      nombre: 'Profilaxis Dental',
      tipo: 'PROCEDIMIENTO',
      duracionMinutos: 45,
      precioBase: 45,
    });
    expect(cache.eliminar).toHaveBeenCalledWith(
      `catalogo:${consultorioId}:servicios`,
    );
  });

  it('impide que el usuario autenticado se desactive a sí mismo', async () => {
    const service = new AdministracionService(crearRepo());
    await expect(
      service.desactivarUsuario(consultorioId, 'u-actual', 'u-actual'),
    ).rejects.toThrow();

    await expect(
      service.actualizarUsuario(consultorioId, 'u-actual', 'u-actual', {
        activo: false,
      }),
    ).rejects.toThrow();
  });

  it('lista y crea usuarios normalizando correo, nombre y permisos', async () => {
    const repo = crearRepo();
    const service = new AdministracionService(repo);

    await expect(service.listarUsuarios(consultorioId)).resolves.toEqual([]);
    await service.crearUsuario(consultorioId, {
      email: '  Nuevo@Clinica.EC ',
      password: 'ClaveSegura123',
      nombreCompleto: '  Ana Pérez  ',
      rol: 'RECEPCION',
      permisos: ['citas:agendar'],
    });

    expect(repo.listarUsuarios).toHaveBeenCalledWith(consultorioId);
    expect(repo.crearUsuario).toHaveBeenCalledWith(
      consultorioId,
      expect.objectContaining({
        email: 'nuevo@clinica.ec',
        nombreCompleto: 'Ana Pérez',
        rol: 'RECEPCION',
        permisos: ['citas:agendar'],
      }),
    );
    const datos = vi.mocked(repo.crearUsuario).mock.calls[0][1];
    expect(datos.passwordHash).not.toBe('ClaveSegura123');
    expect(datos.passwordHash).toMatch(/^\$argon2/);
  });

  it('actualiza usuarios limpiando campos opcionales y desactiva a otros usuarios', async () => {
    const repo = crearRepo();
    const service = new AdministracionService(repo);

    await service.actualizarUsuario(consultorioId, 'u-admin', 'u-1', {
      nombreCompleto: '  Ana Pérez  ',
      rol: 'ADMIN_BODEGA',
      permisos: ['inventario:ver'],
      activo: true,
    });
    expect(repo.actualizarUsuario).toHaveBeenCalledWith(consultorioId, 'u-1', {
      nombreCompleto: 'Ana Pérez',
      rol: 'ADMIN_BODEGA',
      permisos: ['inventario:ver'],
      activo: true,
    });

    await service.actualizarUsuario(consultorioId, 'u-admin', 'u-1', {});
    expect(repo.actualizarUsuario).toHaveBeenLastCalledWith(
      consultorioId,
      'u-1',
      {},
    );

    await service.actualizarUsuario(consultorioId, 'u-admin', 'u-1', {
      password: '  NuevaClave123  ',
    });
    const datosPassword = vi.mocked(repo.actualizarUsuario).mock.calls[2][2];
    expect(datosPassword.passwordHash).toBeDefined();
    expect(datosPassword.passwordHash).not.toBe('NuevaClave123');
    expect(datosPassword.passwordHash).toMatch(/^\$argon2/);

    await service.actualizarUsuario(consultorioId, 'u-admin', 'u-1', {
      password: '   ',
    });
    expect(repo.actualizarUsuario).toHaveBeenLastCalledWith(
      consultorioId,
      'u-1',
      {},
    );

    await expect(
      service.desactivarUsuario(consultorioId, 'u-admin', 'u-1'),
    ).resolves.toEqual({ id: 'u-1' });
    expect(repo.desactivarUsuario).toHaveBeenCalledWith(consultorioId, 'u-1');
  });

  it('lista, actualiza y desactiva especialistas invalidando su caché', async () => {
    const repo = crearRepo();
    const cache = {
      obtener: vi.fn(),
      guardar: vi.fn(),
      eliminar: vi.fn().mockResolvedValue(undefined),
    };
    const service = new AdministracionService(repo, cache);

    await expect(service.listarEspecialistas(consultorioId)).resolves.toEqual([]);
    await service.actualizarEspecialista(consultorioId, 'e-1', {
      registroProfesional: ' msp-888 ',
      nombreCompleto: ' Dra. Ana Pérez ',
      especialidad: ' Ortodoncia ',
      sillonOCabina: '   ',
      horarioLaboral: { dias: [2, 1, 2], inicio: '08:30', fin: '16:30' },
      activo: false,
    });

    expect(repo.actualizarEspecialista).toHaveBeenCalledWith(consultorioId, 'e-1', {
      registroProfesional: 'MSP-888',
      nombreCompleto: 'Dra. Ana Pérez',
      especialidad: 'Ortodoncia',
      sillonOCabina: null,
      horarioLaboral: { dias: [1, 2], inicio: '08:30', fin: '16:30' },
      activo: false,
    });
    await expect(
      service.desactivarEspecialista(consultorioId, 'e-1'),
    ).resolves.toEqual({ id: 'e-1' });
    expect(repo.desactivarEspecialista).toHaveBeenCalledWith(consultorioId, 'e-1');
    expect(cache.eliminar).toHaveBeenCalledTimes(2);
  });

  it('lista, crea, actualiza y desactiva servicios normalizando los datos', async () => {
    const repo = crearRepo();
    const cache = {
      obtener: vi.fn(),
      guardar: vi.fn(),
      eliminar: vi.fn().mockResolvedValue(undefined),
    };
    const service = new AdministracionService(repo, cache);

    await expect(service.listarServicios(consultorioId)).resolves.toEqual([]);
    await service.crearServicio(consultorioId, {
      codigo: ' pro-010 ',
      nombre: ' Profilaxis ',
      descripcion: '  Limpieza dental  ',
      tipo: 'PROCEDIMIENTO',
      duracionMinutos: 45,
      precioBase: 35,
    });
    expect(repo.crearServicio).toHaveBeenCalledWith(consultorioId, {
      codigo: 'PRO-010',
      nombre: 'Profilaxis',
      descripcion: 'Limpieza dental',
      tipo: 'PROCEDIMIENTO',
      duracionMinutos: 45,
      precioBase: 35,
      requiereInsumos: true,
    });

    await service.actualizarServicio(consultorioId, 's-1', {
      nombre: ' Profilaxis premium ',
      descripcion: '   ',
      tipo: 'VALORACION',
      duracionMinutos: 30,
      precioBase: 25,
      requiereInsumos: false,
      activo: false,
    });
    expect(repo.actualizarServicio).toHaveBeenCalledWith(consultorioId, 's-1', {
      nombre: 'Profilaxis premium',
      descripcion: null,
      tipo: 'VALORACION',
      duracionMinutos: 30,
      precioBase: 25,
      requiereInsumos: false,
      activo: false,
    });
    await expect(service.desactivarServicio(consultorioId, 's-1')).resolves.toEqual({
      id: 's-1',
    });
    expect(repo.desactivarServicio).toHaveBeenCalledWith(consultorioId, 's-1');
    expect(cache.eliminar).toHaveBeenCalledTimes(3);
  });
});
