import { describe, expect, it, vi } from 'vitest';
import { StreamableFile } from '@nestjs/common';
import { CitasController } from './citas.controller';

describe('CitasController', () => {
  it('mantiene las rutas existentes de consulta, reserva y estado', async () => {
    const listar = { execute: vi.fn().mockResolvedValue(['cita']) };
    const reservar = { execute: vi.fn().mockResolvedValue({ id: 'cita-1' }) };
    const estado = { execute: vi.fn().mockResolvedValue({ estado: 'CANCELADA' }) };
    const adjunto = { execute: vi.fn(), abrir: vi.fn() };
    const controller = new CitasController(listar as never, reservar as never, estado as never, adjunto as never);
    const usuario = { consultorioId: 'clinic', sub: 'user' } as never;

    await expect(controller.listar(usuario, '2026-11-30')).resolves.toEqual({ data: ['cita'] });
    await controller.reservar(usuario, { servicioId: 's', especialistaId: 'e' } as never);
    await controller.cambiarEstado(usuario, 'cita-1', { estado: 'CANCELADA' } as never);
    expect(listar.execute).toHaveBeenCalledWith('clinic', '2026-11-30');
    expect(reservar.execute).toHaveBeenCalledWith('clinic', 'user', expect.any(Object));
    expect(estado.execute).toHaveBeenCalledWith('clinic', 'cita-1', expect.any(Object));
  });

  it('consulta por rango y reenvía filtros al caso de uso', async () => {
    const rango = { execute: vi.fn().mockResolvedValue(['citas-del-rango']) };
    const controller = new CitasController(
      { execute: vi.fn() } as never,
      {} as never,
      {} as never,
      {} as never,
      rango as never,
    );

    await expect(
      controller.listar(
        { consultorioId: 'clinic' } as never,
        undefined,
        '2026-12-01',
        '2026-12-07',
        'especialista-1',
        'servicio-1',
        'reservada',
        ' Ana ',
      ),
    ).resolves.toEqual({ data: ['citas-del-rango'] });
    expect(rango.execute).toHaveBeenCalledWith('clinic', {
      desde: '2026-12-01',
      hasta: '2026-12-07',
      especialistaId: 'especialista-1',
      servicioId: 'servicio-1',
      estado: 'reservada',
      busqueda: ' Ana ',
    });
  });

  it('sube PDF y descarga como StreamableFile con identidad de consultorio', async () => {
    const stream = {};
    const adjunto = {
      execute: vi.fn().mockResolvedValue({ objectKey: 'key', downloadPath: '/api/citas/id/adjunto' }),
      abrir: vi.fn().mockResolvedValue(stream),
    };
    const controller = new CitasController({} as never, {} as never, {} as never, adjunto as never);
    const usuario = { consultorioId: 'clinic' } as never;
    const file = { buffer: Buffer.from('%PDF-1.4'), mimetype: 'application/pdf' } as Express.Multer.File;

    await expect(controller.cargarAdjunto(usuario, 'cita-1', file)).resolves.toEqual({
      data: { objectKey: 'key', downloadPath: '/api/citas/id/adjunto' },
    });
    expect(adjunto.execute).toHaveBeenCalledWith('clinic', 'cita-1', file.buffer, file.mimetype);
    const descarga = await controller.descargarAdjunto(usuario, 'cita-1');
    expect(descarga).toBeInstanceOf(StreamableFile);
    expect(adjunto.abrir).toHaveBeenCalledWith('clinic', 'cita-1');
  });

  it('rechaza upload sin archivo', async () => {
    const controller = new CitasController({} as never, {} as never, {} as never, {} as never);
    await expect(
      controller.cargarAdjunto({ consultorioId: 'clinic' } as never, 'cita-1', undefined),
    ).rejects.toMatchObject({ code: 'INVALID_CITA_ATTACHMENT' });
  });
});
