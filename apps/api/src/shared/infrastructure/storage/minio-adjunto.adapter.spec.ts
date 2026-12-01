import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApplicationError } from '../../application/application-error';

const { cliente } = vi.hoisted(() => ({
  cliente: {
    bucketExists: vi.fn(),
    makeBucket: vi.fn(),
    putObject: vi.fn(),
    getObject: vi.fn(),
    removeObject: vi.fn(),
  },
}));
vi.mock('minio', () => ({ Client: vi.fn(function MinioClientMock() { return cliente; }) }));

import { MinioAdjuntoAdapter } from './minio-adjunto.adapter';

afterEach(() => {
  vi.unstubAllEnvs();
  cliente.bucketExists.mockReset();
  cliente.makeBucket.mockReset();
  cliente.putObject.mockReset();
  cliente.getObject.mockReset();
  cliente.removeObject.mockReset();
});

describe('MinioAdjuntoAdapter', () => {
  it('crea el bucket si falta, sube, lee y elimina objetos', async () => {
    vi.stubEnv('MINIO_ENDPOINT', 'http://localhost:9000');
    vi.stubEnv('MINIO_ACCESS_KEY', 'test-access');
    vi.stubEnv('MINIO_SECRET_KEY', 'test-secret');
    cliente.bucketExists.mockResolvedValue(false);
    cliente.makeBucket.mockResolvedValue(undefined);
    cliente.putObject.mockResolvedValue(undefined);
    const contenido = Buffer.from('%PDF-1.4');
    const stream = {};
    cliente.getObject.mockResolvedValue(stream);
    const adapter = new MinioAdjuntoAdapter();

    await adapter.guardar('key.pdf', contenido, 'application/pdf');
    await expect(adapter.abrir('key.pdf')).resolves.toBe(stream);
    await adapter.eliminar('key.pdf');
    expect(cliente.makeBucket).toHaveBeenCalledWith('citamed-comprobantes');
    expect(cliente.putObject).toHaveBeenCalledWith(
      'citamed-comprobantes',
      'key.pdf',
      contenido,
      contenido.length,
      { 'Content-Type': 'application/pdf' },
    );
    expect(cliente.removeObject).toHaveBeenCalledWith('citamed-comprobantes', 'key.pdf');
  });

  it('reutiliza bucket existente y tolera que otra instancia lo cree primero', async () => {
    vi.stubEnv('MINIO_ENDPOINT', 'https://storage.example.test');
    vi.stubEnv('MINIO_ACCESS_KEY', 'access');
    vi.stubEnv('MINIO_SECRET_KEY', 'secret');
    cliente.bucketExists.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    cliente.makeBucket.mockRejectedValue({ code: 'BucketAlreadyOwnedByYou' });
    const first = new MinioAdjuntoAdapter();
    await first.guardar('one.pdf', Buffer.from('1'), 'application/pdf');
    const second = new MinioAdjuntoAdapter();
    await second.guardar('two.pdf', Buffer.from('2'), 'application/pdf');
    expect(cliente.makeBucket).toHaveBeenCalledOnce();
  });

  it('responde con error de configuración cuando faltan credenciales', async () => {
    const adapter = new MinioAdjuntoAdapter();
    await expect(adapter.abrir('key')).rejects.toMatchObject({
      code: 'OBJECT_STORAGE_NOT_CONFIGURED',
    });
  });

  it('mapea errores del servicio a error de aplicación 503', async () => {
    vi.stubEnv('MINIO_ENDPOINT', 'http://localhost:9000');
    vi.stubEnv('MINIO_ACCESS_KEY', 'access');
    vi.stubEnv('MINIO_SECRET_KEY', 'secret');
    cliente.bucketExists.mockRejectedValue(new Error('offline'));
    const adapter = new MinioAdjuntoAdapter();
    await expect(adapter.guardar('key', Buffer.from('x'), 'application/pdf')).rejects.toBeInstanceOf(
      ApplicationError,
    );
  });
});
