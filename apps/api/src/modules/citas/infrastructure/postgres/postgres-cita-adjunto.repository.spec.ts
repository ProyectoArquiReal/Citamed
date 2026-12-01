import { describe, expect, it, vi } from 'vitest';
import { PostgresCitaAdjuntoRepository } from './postgres-cita-adjunto.repository';

describe('PostgresCitaAdjuntoRepository', () => {
  it('reemplaza la clave dentro de una transacción tenant y devuelve la anterior', async () => {
    const client = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [{ adjuntoObjetoKey: 'old.pdf' }] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const db = {
      withTenantTx: vi.fn((_tenant: string, work: (cliente: typeof client) => unknown) =>
        work(client),
      ),
    };
    const repository = new PostgresCitaAdjuntoRepository(db as never);
    await expect(repository.reemplazarClaveAdjunto('clinic', 'cita', 'new.pdf'))
      .resolves.toBe('old.pdf');
    expect(db.withTenantTx).toHaveBeenCalledWith('clinic', expect.any(Function));
    expect(client.query.mock.calls[0][0]).toContain('FOR UPDATE');
    expect(client.query.mock.calls[1][1]).toEqual(['new.pdf', 'cita']);
  });

  it('reporta una cita ausente y lee su clave opcional', async () => {
    const client = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ adjuntoObjetoKey: null }] })
        .mockResolvedValueOnce({ rows: [] }),
    };
    const db = { withTenantTx: vi.fn((_tenant: string, work: (c: typeof client) => unknown) => work(client)) };
    const repository = new PostgresCitaAdjuntoRepository(db as never);
    await expect(repository.reemplazarClaveAdjunto('clinic', 'missing', 'new.pdf'))
      .resolves.toBeUndefined();
    await expect(repository.obtenerClaveAdjunto('clinic', 'empty')).resolves.toBeNull();
    await expect(repository.obtenerClaveAdjunto('clinic', 'missing')).resolves.toBeUndefined();
    expect(client.query).toHaveBeenCalledTimes(3);
  });
});
