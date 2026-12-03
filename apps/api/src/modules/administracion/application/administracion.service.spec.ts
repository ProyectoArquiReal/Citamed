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
});
