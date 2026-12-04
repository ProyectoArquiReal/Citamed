import { afterEach, describe, expect, it, vi } from 'vitest';
import { hoy, sumarDias } from '../utils/fechas';
import type { CitaResumen, CrearCitaRequest } from '../types/agenda';

async function cargar(usandoMocks: boolean, erroresMock = false) {
  vi.resetModules();
  vi.stubEnv('VITE_USE_MOCKS', String(usandoMocks));
  vi.stubEnv('VITE_MOCK_ERRORES', String(erroresMock));
  vi.stubGlobal('setTimeout', (tarea: () => void) => queueMicrotask(tarea));
  const { api } = await import('./api');
  const servicio = await import('./citasService');
  return { api, servicio };
}

const cita: CitaResumen = {
  id: 'cita-1',
  codigo: 'CITA-001',
  fechaInicio: '2026-12-03T09:00:00-05:00',
  fechaFin: '2026-12-03T09:30:00-05:00',
  pacienteNombre: 'Laura Gómez',
  pacienteTelefono: '+593991112222',
  pacienteDocumento: null,
  estado: 'RESERVADA',
  servicio: { id: 'srv-001', nombre: 'Valoración', tipo: 'VALORACION' },
  especialista: { id: 'esp-001', nombreCompleto: 'Dra. Camila Morales' },
};

const payload: CrearCitaRequest = {
  fechaInicio: '2026-12-03T09:00:00-05:00',
  pacienteNombre: 'Laura Gómez',
  pacienteTelefono: '+593991112222',
  servicioId: 'srv-001',
  especialistaId: 'esp-001',
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('citasService con API', () => {
  it('consulta catálogos, día y rango, y serializa solo los filtros presentes', async () => {
    const { api, servicio } = await cargar(false);
    const get = vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url === '/servicios') return { data: { data: [{ id: 'srv-001' }] } } as never;
      if (url === '/especialistas') return { data: { data: [{ id: 'esp-001' }] } } as never;
      return { data: { data: [cita] } } as never;
    });

    await expect(servicio.listarServicios()).resolves.toEqual([{ id: 'srv-001' }]);
    await expect(servicio.listarEspecialistas()).resolves.toEqual([{ id: 'esp-001' }]);
    await expect(servicio.listarCitasPorFecha('2026-12-03')).resolves.toEqual([cita]);
    expect(get).toHaveBeenLastCalledWith('/citas', { params: { fecha: '2026-12-03' } });
    await expect(
      servicio.listarCitasPorRango('2026-12-01', '2026-12-05', {
        especialistaId: 'esp-001',
        servicioId: 'srv-001',
        estado: 'RESERVADA',
        q: ' Laura ',
      }),
    ).resolves.toEqual([cita]);
    expect(get).toHaveBeenLastCalledWith('/citas', {
      params: {
        desde: '2026-12-01',
        hasta: '2026-12-05',
        especialistaId: 'esp-001',
        servicioId: 'srv-001',
        estado: 'RESERVADA',
        q: 'Laura',
      },
    });
  }, 15_000);

  it('crea y cambia el estado de citas por los endpoints del contrato', async () => {
    const { api, servicio } = await cargar(false);
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: cita } });
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: { ...cita, estado: 'COMPLETADA' } } });

    await expect(servicio.crearCita(payload)).resolves.toEqual(cita);
    expect(post).toHaveBeenCalledWith('/citas', payload);
    await expect(servicio.cambiarEstadoCita('id / 1', { estado: 'COMPLETADA' })).resolves.toMatchObject({
      id: 'cita-1',
      estado: 'COMPLETADA',
    });
    expect(patch).toHaveBeenCalledWith('/citas/id%20%2F%201/estado', { estado: 'COMPLETADA' });
  }, 15_000);

  it('traduce conflictos de agenda y fallos de reserva sin ocultar el motivo', async () => {
    const { api, servicio } = await cargar(false);
    const post = vi.spyOn(api, 'post');

    post.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 409, data: { message: 'Horario ocupado' } },
    });
    await expect(servicio.crearCita(payload)).rejects.toMatchObject({
      name: 'ConflictoAgendaError',
      status: 409,
      message: 'Horario ocupado',
    });

    post.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 409, data: {} },
    });
    await expect(servicio.crearCita(payload)).rejects.toMatchObject({
      name: 'ConflictoAgendaError',
      message: 'No se pudo reservar la cita por conflicto de horario o disponibilidad de insumos.',
    });

    post.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 422, data: { message: 'Documento inválido' } },
    });
    await expect(servicio.crearCita(payload)).rejects.toMatchObject({
      name: 'ReservaNoRegistradaError',
      message: 'No se registró la cita: Documento inválido',
    });

    post.mockRejectedValueOnce(new Error('sin conexión'));
    await expect(servicio.crearCita(payload)).rejects.toMatchObject({
      name: 'ReservaNoRegistradaError',
      message: 'No se pudo conectar con el servidor. Revisa la agenda de ese día antes de intentarlo otra vez.',
    });
  }, 15_000);

  it('traduce errores HTTP a mensajes de interfaz', async () => {
    const { servicio } = await cargar(false);
    const errorHttp = (status: number, data: unknown = {}) => ({
      isAxiosError: true,
      response: { status, data },
    });

    expect(servicio.mensajeDeError(new Error('offline'))).toContain('No se pudo conectar');
    expect(servicio.mensajeDeError(errorHttp(401))).toContain('sesión expiró');
    expect(servicio.mensajeDeError(errorHttp(403))).toContain('No tienes permiso');
    expect(servicio.mensajeDeError(errorHttp(404))).toContain('ya no existe');
    expect(servicio.mensajeDeError(errorHttp(409))).toContain('modificó esta cita');
    expect(servicio.mensajeDeError(errorHttp(409, { message: 'Insumo en uso en receta' }))).toBe(
      'Insumo en uso en receta',
    );
    expect(servicio.mensajeDeError(new servicio.ErrorMock(409, 'Receta bloqueada'))).toBe(
      'Receta bloqueada',
    );
    expect(servicio.mensajeDeError(errorHttp(422, { message: 'Revisa la cédula' }))).toBe('Revisa la cédula');
    expect(servicio.mensajeDeError(errorHttp(422, {}))).toBe('Revisa los datos ingresados.');
    expect(servicio.mensajeDeError(errorHttp(503))).toContain('servidor tuvo un problema');
    expect(servicio.mensajeDeError(errorHttp(418))).toBe('Ocurrió un error (418).');
    expect(servicio.mensajeDeError(errorHttp(404), { 404: 'Especialista no encontrado' })).toBe(
      'Especialista no encontrado',
    );
    expect(servicio.mensajeDeError(new servicio.ErrorMock(422, 'Cantidad inválida'))).toBe(
      'Cantidad inválida',
    );
  }, 15_000);
});

describe('citasService con datos de prueba', () => {
  it('filtra citas por fecha, rango, estado y búsqueda sin salir del tenant simulado', async () => {
    const { servicio } = await cargar(true);
    const fecha = hoy();
    const porDia = await servicio.listarCitasPorFecha(fecha);
    expect(porDia.length).toBeGreaterThan(0);
    expect(porDia.every((item) => item.fechaInicio.startsWith(fecha))).toBe(true);

    const reservadas = await servicio.listarCitasPorRango(fecha, sumarDias(fecha, 1), {
      estado: 'RESERVADA',
      q: '  ANDRADE  ',
    });
    expect(reservadas.every((item) => item.estado === 'RESERVADA')).toBe(true);
    expect(reservadas).toHaveLength(1);
    expect(reservadas[0].pacienteNombre).toBe('Luis Andrade');
    await expect(servicio.listarCitasPorRango(fecha, fecha, { especialistaId: 'inexistente' })).resolves.toEqual([]);
  }, 15_000);

  it('valida catálogos al crear y permite completar una cita reservada una sola vez', async () => {
    const { servicio } = await cargar(true);
    const creada = await servicio.crearCita(payload);
    expect(creada).toMatchObject({ pacienteNombre: payload.pacienteNombre, estado: 'RESERVADA' });
    await expect(
      servicio.crearCita({ ...payload, servicioId: 'desconocido' }),
    ).rejects.toThrow('No se encontró el servicio o especialista');

    const hoy = new Date().toISOString().slice(0, 10);
    const existentes = await servicio.listarCitasPorFecha(hoy);
    const reservada = existentes.find((item) => item.estado === 'RESERVADA');
    expect(reservada).toBeDefined();
    if (!reservada) throw new Error('El fixture debe incluir una cita reservada hoy.');

    await expect(servicio.cambiarEstadoCita(reservada.id, { estado: 'COMPLETADA' })).resolves.toMatchObject({
      id: reservada.id,
      estado: 'COMPLETADA',
    });
    await expect(servicio.cambiarEstadoCita(reservada.id, { estado: 'CANCELADA' })).rejects.toMatchObject({
      status: 409,
    });
    await expect(servicio.cambiarEstadoCita('no-existe', { estado: 'COMPLETADA' })).rejects.toMatchObject({
      status: 404,
    });
  }, 15_000);

  it('simula indisponibilidad en los catálogos y errores controlados', async () => {
    const { servicio } = await cargar(true, true);
    await expect(servicio.listarServicios()).rejects.toMatchObject({ status: 500 });
    await expect(servicio.listarEspecialistas()).rejects.toMatchObject({ status: 500 });
    await expect(servicio.listarCitasPorFecha(hoy())).rejects.toMatchObject({ status: 500 });
    await expect(servicio.listarCitasPorRango(hoy(), hoy())).rejects.toMatchObject({ status: 500 });
    await expect(servicio.crearCita(payload)).rejects.toMatchObject({ status: 500 });
    await expect(servicio.cambiarEstadoCita('cita-1', { estado: 'COMPLETADA' })).rejects.toMatchObject({
      status: 409,
    });
  }, 15_000);
});
