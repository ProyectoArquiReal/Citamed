import { describe, expect, it, vi } from 'vitest';
import { ApplicationError } from '../../../../shared/application/application-error';
import { GuardarAdjuntoCitaUseCase } from './guardar-adjunto-cita.use-case';

const pdf = Buffer.from('%PDF-1.4\ncontenido');

function crearCaso(overrides: Record<string, unknown> = {}) {
  const repositorio = {
    reemplazarClaveAdjunto: vi.fn().mockResolvedValue(null),
    obtenerClaveAdjunto: vi.fn().mockResolvedValue('consultorios/x/old.pdf'),
    ...overrides,
  };
  const almacen = {
    guardar: vi.fn().mockResolvedValue(undefined),
    abrir: vi.fn().mockResolvedValue(pdf),
    eliminar: vi.fn().mockResolvedValue(undefined),
  };
  return { caso: new GuardarAdjuntoCitaUseCase(repositorio, almacen), repositorio, almacen };
}

describe('GuardarAdjuntoCitaUseCase', () => {
  it('sube un PDF válido y persiste una clave tenant-scoped', async () => {
    const { caso, repositorio, almacen } = crearCaso();
    const resultado = await caso.execute('clinica-1', 'cita-1', pdf, 'application/pdf');

    expect(resultado).toMatchObject({ downloadPath: '/api/citas/cita-1/adjunto' });
    expect(resultado.objectKey).toMatch(/^consultorios\/clinica-1\/citas\/cita-1\/.+\.pdf$/);
    expect(almacen.guardar).toHaveBeenCalledWith(
      resultado.objectKey,
      pdf,
      'application/pdf',
    );
    expect(repositorio.reemplazarClaveAdjunto).toHaveBeenCalledWith(
      'clinica-1',
      'cita-1',
      resultado.objectKey,
    );
  });

  it.each([
    [Buffer.from('no pdf'), 'application/pdf'],
    [pdf, 'text/plain'],
    [Buffer.alloc(10 * 1024 * 1024 + 1, 1), 'application/pdf'],
  ])('rechaza contenido o MIME inválido antes de escribir', async (contenido, tipo) => {
    const { caso, almacen } = crearCaso();
    await expect(caso.execute('clinica-1', 'cita-1', contenido, tipo)).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_CITA_ATTACHMENT',
    });
    expect(almacen.guardar).not.toHaveBeenCalled();
  });

  it('elimina el nuevo objeto si la cita no existe', async () => {
    const { caso, repositorio, almacen } = crearCaso({
      reemplazarClaveAdjunto: vi.fn().mockResolvedValue(undefined),
    });
    await expect(caso.execute('clinica-1', 'cita-1', pdf, 'application/pdf')).rejects.toMatchObject({
      code: 'CITA_NOT_FOUND',
    });
    expect(almacen.eliminar).toHaveBeenCalledOnce();
    expect(repositorio.reemplazarClaveAdjunto).toHaveBeenCalledOnce();
  });

  it('compensa un fallo de persistencia y limpia el adjunto reemplazado', async () => {
    const fallo = new Error('db down');
    const { caso, almacen } = crearCaso({
      reemplazarClaveAdjunto: vi.fn().mockRejectedValue(fallo),
    });
    await expect(caso.execute('clinica-1', 'cita-1', pdf, 'application/pdf')).rejects.toBe(fallo);
    expect(almacen.eliminar).toHaveBeenCalledOnce();

    const reemplazo = crearCaso({
      reemplazarClaveAdjunto: vi.fn().mockResolvedValue('consultorios/x/old.pdf'),
    });
    await reemplazo.caso.execute('clinica-1', 'cita-1', pdf, 'application/pdf');
    expect(reemplazo.almacen.eliminar).toHaveBeenCalledWith('consultorios/x/old.pdf');
  });

  it('devuelve un stream solo para citas con adjunto', async () => {
    const { caso, repositorio, almacen } = crearCaso();
    await expect(caso.abrir('clinica-1', 'cita-1')).resolves.toBe(pdf);
    expect(almacen.abrir).toHaveBeenCalledWith('consultorios/x/old.pdf');

    repositorio.obtenerClaveAdjunto.mockResolvedValue(undefined);
    await expect(caso.abrir('clinica-1', 'cita-ausente')).rejects.toMatchObject({
      code: 'CITA_NOT_FOUND',
    });
    repositorio.obtenerClaveAdjunto.mockResolvedValue(null);
    await expect(caso.abrir('clinica-1', 'cita-sin-adjunto')).rejects.toMatchObject({
      code: 'CITA_ATTACHMENT_NOT_FOUND',
    });
  });
});
