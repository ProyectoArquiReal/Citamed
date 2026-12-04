import { afterEach, describe, expect, it, vi } from 'vitest';

async function cargarServicio(usandoMocks = false) {
  vi.resetModules();
  vi.stubEnv('VITE_USE_MOCKS', String(usandoMocks));
  vi.stubGlobal('setTimeout', (tarea: () => void) => queueMicrotask(tarea));
  const { api } = await import('./api');
  const service = await import('./adminService');
  return { api, service };
}

describe('adminService', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('actualiza el horario por el endpoint dedicado y envía el contrato esperado', async () => {
    const { api, service } = await cargarServicio();
    const horarioLaboral = { dias: [1, 3, 5], inicio: '09:00', fin: '17:00' };
    const especialista = {
      id: 'especialista-1',
      registroProfesional: 'MSP-OD-10248',
      nombreCompleto: 'Dra. Camila Morales',
      especialidad: 'Odontología general',
      sillonOCabina: 'Sillón 1',
      horarioLaboral,
      activo: true,
    };
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: especialista } } as never);

    await expect(
      service.actualizarHorarioEspecialistaAdmin('id con espacio', horarioLaboral),
    ).resolves.toEqual(especialista);

    expect(patch).toHaveBeenCalledWith(
      '/admin/especialistas/id%20con%20espacio/horario',
      { horarioLaboral },
    );
  }, 15_000);

  it('cubre altas, cambios, bajas y validaciones del modo de datos de prueba', async () => {
    const { service } = await cargarServicio(true);
    const usuariosIniciales = await service.listarUsuariosAdmin();
    expect(usuariosIniciales.length).toBeGreaterThan(0);
    expect(await service.listarPermisosCatalogo()).toEqual(service.CATALOGO_PERMISOS_LOCAL);

    const usuario = await service.crearUsuarioAdmin({
      nombreCompleto: '  Andrea Cedeño  ',
      email: '  ANDREA@CITAMED.TEST  ',
      password: 'clave-segura',
      rol: 'RECEPCION',
    });
    expect(usuario).toMatchObject({
      id: expect.any(String),
      nombreCompleto: 'Andrea Cedeño',
      email: 'andrea@citamed.test',
      rol: 'RECEPCION',
      permisos: ['agenda:ver', 'agenda:gestionar', 'citas:agendar', 'inventario:ver', 'horarios:gestionar'],
      activo: true,
    });
    await expect(
      service.actualizarUsuarioAdmin(usuario.id, { nombreCompleto: 'Andrea Cedeño M.', permisos: [] }),
    ).resolves.toMatchObject({ nombreCompleto: 'Andrea Cedeño M.', permisos: [] });
    await expect(
      service.actualizarUsuarioAdmin(usuario.id, { password: 'corta' }),
    ).rejects.toThrow('8 caracteres');
    await expect(
      service.actualizarUsuarioAdmin(usuario.id, { password: 'nueva-password-segura' }),
    ).resolves.toMatchObject({ id: usuario.id });
    await expect(service.actualizarUsuarioAdmin('ausente', {})).rejects.toThrow('Usuario no encontrado');
    await expect(service.desactivarUsuarioAdmin(usuario.id)).resolves.toEqual({ id: usuario.id });
    await expect(service.desactivarUsuarioAdmin('ausente')).resolves.toEqual({ id: 'ausente' });

    const especialistas = await service.listarEspecialistasAdmin();
    const especialista = especialistas[0];
    expect(especialistas.length).toBeGreaterThan(0);
    const nuevoEspecialista = await service.crearEspecialistaAdmin({
      registroProfesional: ' msp-100 ',
      nombreCompleto: ' Dra. Nueva ',
      especialidad: ' Ortodoncia ',
      sillonOCabina: '   ',
      horarioLaboral: { dias: [1, 3, 5], inicio: '09:00', fin: '17:00' },
    });
    expect(nuevoEspecialista).toMatchObject({
      registroProfesional: 'MSP-100',
      nombreCompleto: 'Dra. Nueva',
      especialidad: 'Ortodoncia',
      sillonOCabina: null,
    });
    await expect(
      service.actualizarEspecialistaAdmin(especialista.id, { nombreCompleto: 'Dra. Actualizada' }),
    ).resolves.toMatchObject({ nombreCompleto: 'Dra. Actualizada', sillonOCabina: especialista.sillonOCabina });
    await expect(
      service.actualizarEspecialistaAdmin(nuevoEspecialista.id, { sillonOCabina: '' }),
    ).resolves.toMatchObject({ sillonOCabina: null });
    await expect(service.actualizarEspecialistaAdmin('ausente', {})).rejects.toThrow('Especialista no encontrado');
    await expect(
      service.actualizarHorarioEspecialistaAdmin(especialista.id, {
        dias: [2, 4], inicio: '10:00', fin: '18:00',
      }),
    ).resolves.toMatchObject({ horarioLaboral: { dias: [2, 4], inicio: '10:00', fin: '18:00' } });
    await expect(
      service.actualizarHorarioEspecialistaAdmin('ausente', { dias: [], inicio: '10:00', fin: '18:00' }),
    ).rejects.toThrow('No se encontró el especialista');
    await expect(service.desactivarEspecialistaAdmin(nuevoEspecialista.id)).resolves.toEqual({
      id: nuevoEspecialista.id,
    });
    await expect(service.desactivarEspecialistaAdmin('ausente')).resolves.toEqual({ id: 'ausente' });

    const servicios = await service.listarServiciosAdmin();
    expect(servicios.length).toBeGreaterThan(0);
    const nuevoServicio = await service.crearServicioAdmin({
      codigo: ' val-009 ',
      nombre: ' Valoración nueva ',
      descripcion: '   ',
      tipo: 'PROCEDIMIENTO',
      duracionMinutos: 45,
      precioBase: 35.5,
    });
    expect(nuevoServicio).toMatchObject({
      codigo: 'VAL-009',
      nombre: 'Valoración nueva',
      descripcion: null,
      duracionMinutos: 45,
      precioBase: 35.5,
      requiereInsumos: true,
    });
    await expect(
      service.actualizarServicioAdmin(nuevoServicio.id, { nombre: 'Procedimiento', descripcion: '' }),
    ).resolves.toMatchObject({ nombre: 'Procedimiento', descripcion: null });
    await expect(service.actualizarServicioAdmin('ausente', {})).rejects.toThrow('Servicio no encontrado');
    await expect(service.desactivarServicioAdmin(nuevoServicio.id)).resolves.toEqual({ id: nuevoServicio.id });
    await expect(service.desactivarServicioAdmin('ausente')).resolves.toEqual({ id: 'ausente' });
  }, 15_000);

  it('mantiene las rutas y contratos de administración con API real', async () => {
    const { api, service } = await cargarServicio(false);
    const usuario = {
      id: 'usr-api', email: 'api@citamed.test', nombreCompleto: 'Usuario API', rol: 'ADMIN',
      permisos: ['usuarios:gestionar'], activo: true, ultimoAcceso: null, createdAt: '2026-12-03',
    };
    const especialista = {
      id: 'esp-api', registroProfesional: 'MSP-API', nombreCompleto: 'Dra. API',
      especialidad: 'Odontología', sillonOCabina: null,
      horarioLaboral: { dias: [1, 2, 3, 4, 5], inicio: '08:00', fin: '16:00' }, activo: true,
    };
    const servicioClinico = {
      id: 'srv-api', codigo: 'SRV-API', nombre: 'Control', descripcion: null,
      tipo: 'VALORACION', duracionMinutos: 30, precioBase: 20, requiereInsumos: false, activo: true,
    };
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { data: [] } });
    const post = vi.spyOn(api, 'post').mockImplementation(async (ruta: string) => ({
      data: { data: ruta.includes('usuarios') ? usuario : ruta.includes('especialistas') ? especialista : servicioClinico },
    } as never));
    const patch = vi.spyOn(api, 'patch').mockImplementation(async () => ({
      data: { data: especialista },
    } as never));
    const remove = vi.spyOn(api, 'delete').mockResolvedValue({ data: { data: { id: 'resource-id' } } });

    await service.listarPermisosCatalogo();
    await service.listarUsuariosAdmin();
    await service.listarEspecialistasAdmin();
    await service.listarServiciosAdmin();
    expect(get.mock.calls.map(([ruta]) => ruta)).toEqual([
      '/admin/permisos', '/admin/usuarios', '/admin/especialistas', '/admin/servicios',
    ]);

    await service.crearUsuarioAdmin({ nombreCompleto: 'Usuario API', email: 'api@citamed.test', password: 'clave', rol: 'ADMIN' });
    await service.actualizarUsuarioAdmin('usr / 1', { rol: 'ADMIN', password: '   ' });
    await service.actualizarUsuarioAdmin('usr / 1', { nombreCompleto: 'Usuario Editado', password: 'nuevaClave123' });
    await service.desactivarUsuarioAdmin('usr / 1');
    expect(post).toHaveBeenCalledWith('/admin/usuarios', expect.any(Object));
    expect(patch).toHaveBeenCalledWith('/admin/usuarios/usr%20%2F%201', { rol: 'ADMIN' });
    expect(patch).toHaveBeenCalledWith('/admin/usuarios/usr%20%2F%201', {
      nombreCompleto: 'Usuario Editado',
      password: 'nuevaClave123',
    });
    expect(remove).toHaveBeenCalledWith('/admin/usuarios/usr%20%2F%201');

    await service.crearEspecialistaAdmin({
      registroProfesional: 'MSP-API', nombreCompleto: 'Dra. API', especialidad: 'Odontología',
      horarioLaboral: especialista.horarioLaboral,
    });
    await service.actualizarEspecialistaAdmin('esp-api', { activo: false });
    await service.actualizarHorarioEspecialistaAdmin('esp-api', especialista.horarioLaboral);
    await service.desactivarEspecialistaAdmin('esp-api');
    expect(post).toHaveBeenCalledWith('/admin/especialistas', expect.any(Object));
    expect(patch).toHaveBeenCalledWith('/admin/especialistas/esp-api', { activo: false });
    expect(patch).toHaveBeenCalledWith('/admin/especialistas/esp-api/horario', {
      horarioLaboral: especialista.horarioLaboral,
    });
    expect(remove).toHaveBeenCalledWith('/admin/especialistas/esp-api');

    await service.crearServicioAdmin({
      codigo: 'SRV-API', nombre: 'Control', tipo: 'VALORACION', duracionMinutos: 30, precioBase: 20,
    });
    await service.actualizarServicioAdmin('srv-api', { nombre: 'Control anual' });
    await service.desactivarServicioAdmin('srv-api');
    expect(post).toHaveBeenCalledWith('/admin/servicios', expect.any(Object));
    expect(patch).toHaveBeenCalledWith('/admin/servicios/srv-api', { nombre: 'Control anual' });
    expect(remove).toHaveBeenCalledWith('/admin/servicios/srv-api');
  }, 15_000);
});
