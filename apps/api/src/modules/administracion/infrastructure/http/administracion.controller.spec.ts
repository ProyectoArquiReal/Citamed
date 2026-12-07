import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AdministracionController } from './administracion.controller';

describe('AdministracionController — horarios de especialistas', () => {
  const consultorioId = '01935a00-0000-7000-8000-000000000001';
  const especialistaId = '01935a00-0000-7000-8000-000000000021';
  const horarioLaboral = { dias: [1, 3, 5], inicio: '08:30', fin: '16:30' };

  function crearController() {
    const service = {
      listarUsuarios: vi.fn().mockResolvedValue([]),
      crearUsuario: vi.fn().mockResolvedValue({ id: 'usuario-1' }),
      actualizarUsuario: vi.fn().mockResolvedValue({ id: 'usuario-1' }),
      desactivarUsuario: vi.fn().mockResolvedValue({ id: 'usuario-1' }),
      listarEspecialistas: vi.fn().mockResolvedValue([{ id: especialistaId }]),
      crearEspecialista: vi.fn().mockResolvedValue({ id: especialistaId }),
      actualizarEspecialista: vi.fn().mockResolvedValue({ id: especialistaId }),
      actualizarHorarioEspecialista: vi
        .fn()
        .mockResolvedValue({ id: especialistaId, horarioLaboral }),
      desactivarEspecialista: vi.fn().mockResolvedValue({ id: especialistaId }),
      listarServicios: vi.fn().mockResolvedValue([]),
      crearServicio: vi.fn().mockResolvedValue({ id: 'servicio-1' }),
      actualizarServicio: vi.fn().mockResolvedValue({ id: 'servicio-1' }),
      desactivarServicio: vi.fn().mockResolvedValue({ id: 'servicio-1' }),
    };
    return { controller: new AdministracionController(service as never), service };
  }

  it('permite a recepción consultar especialistas con el permiso de horarios', async () => {
    const { controller, service } = crearController();
    const user = {
      sub: 'usuario-recepcion',
      consultorioId,
      rol: 'RECEPCION',
      permisos: ['horarios:gestionar'],
    };

    await expect(controller.listarEspecialistas(user)).resolves.toEqual({
      data: [{ id: especialistaId }],
    });
    expect(service.listarEspecialistas).toHaveBeenCalledWith(consultorioId);
  });

  it('rechaza listar especialistas cuando faltan ambos permisos', async () => {
    const { controller, service } = crearController();

    await expect(
      controller.listarEspecialistas({
        sub: 'usuario-bodega',
        consultorioId,
        rol: 'ADMIN_BODEGA',
        permisos: ['inventario:ver'],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(service.listarEspecialistas).not.toHaveBeenCalled();
  });

  it('permite a recepción actualizar únicamente el horario dentro de su consultorio', async () => {
    const { controller, service } = crearController();
    const user = {
      sub: 'usuario-recepcion',
      consultorioId,
      rol: 'RECEPCION',
      permisos: ['horarios:gestionar'],
    };

    await expect(
      controller.actualizarHorarioEspecialista(user, especialistaId, {
        horarioLaboral,
      }),
    ).resolves.toEqual({ data: { id: especialistaId, horarioLaboral } });
    expect(service.actualizarHorarioEspecialista).toHaveBeenCalledWith(
      consultorioId,
      especialistaId,
      horarioLaboral,
    );
  });

  it('rechaza actualizar horarios si solo tiene permiso para gestionar especialistas', async () => {
    const { controller, service } = crearController();

    await expect(
      controller.actualizarHorarioEspecialista(
        {
          sub: 'usuario-clinica',
          consultorioId,
          rol: 'RECEPCION',
          permisos: ['especialistas:gestionar'],
        },
        especialistaId,
        { horarioLaboral },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(service.actualizarHorarioEspecialista).not.toHaveBeenCalled();
  });

  it('mantiene las rutas de administración disponibles para ADMIN con el tenant autenticado', async () => {
    const { controller, service } = crearController();
    const user = {
      sub: 'usuario-admin',
      consultorioId,
      rol: 'ADMIN',
      permisos: [],
    };
    const userInput = {
      email: 'recepcion@clinica.ec',
      password: 'PasswordTemporal123',
      nombreCompleto: 'Ana Recepción',
      rol: 'RECEPCION' as const,
    };
    const specialistInput = {
      registroProfesional: 'MSP-001',
      nombreCompleto: 'Dra. Ana Ruiz',
      especialidad: 'Odontología',
      horarioLaboral,
    };
    const serviceInput = {
      codigo: 'PRO-001',
      nombre: 'Profilaxis',
      tipo: 'PROCEDIMIENTO' as const,
      duracionMinutos: 45,
      precioBase: 35,
    };

    expect(controller.listarCatalogoPermisos().data.length).toBeGreaterThan(0);
    await controller.listarUsuarios(user);
    await controller.crearUsuario(user, userInput);
    await controller.actualizarUsuario(user, especialistaId, { activo: false });
    await controller.desactivarUsuario(user, especialistaId);
    await controller.listarEspecialistas(user);
    await controller.crearEspecialista(user, specialistInput);
    await controller.actualizarEspecialista(user, especialistaId, { horarioLaboral });
    await controller.desactivarEspecialista(user, especialistaId);
    await controller.listarServicios(user);
    await controller.crearServicio(user, serviceInput);
    await controller.actualizarServicio(user, especialistaId, { precioBase: 40 });
    await controller.desactivarServicio(user, especialistaId);

    expect(service.listarUsuarios).toHaveBeenCalledWith(consultorioId);
    expect(service.crearUsuario).toHaveBeenCalledWith(consultorioId, userInput);
    expect(service.actualizarUsuario).toHaveBeenCalledWith(
      consultorioId,
      'usuario-admin',
      especialistaId,
      { activo: false },
    );
    expect(service.crearEspecialista).toHaveBeenCalledWith(
      consultorioId,
      specialistInput,
    );
    expect(service.actualizarServicio).toHaveBeenCalledWith(
      consultorioId,
      especialistaId,
      { precioBase: 40 },
    );
    expect(service.listarServicios).toHaveBeenCalledWith(consultorioId);
  });
});
