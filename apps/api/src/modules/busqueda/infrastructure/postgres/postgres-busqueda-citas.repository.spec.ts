import { describe, expect, it, vi } from 'vitest';
import { PostgresBusquedaCitasRepository } from './postgres-busqueda-citas.repository';

describe('PostgresBusquedaCitasRepository', () => {
  it('usa el contexto RLS y combina la búsqueda exacta del código con FTS español', async () => {
    const filas = [{ id: 'cita-1', codigo: 'CITA-001' }];
    const client = { query: vi.fn().mockResolvedValue({ rows: filas }) };
    const db = {
      withTenantTx: vi.fn((_tenant: string, work: (cliente: typeof client) => unknown) =>
        work(client),
      ),
    };
    const repository = new PostgresBusquedaCitasRepository(db as never);
    await expect(repository.buscar('clinica-1', 'CITA-001')).resolves.toEqual(filas);
    expect(db.withTenantTx).toHaveBeenCalledWith('clinica-1', expect.any(Function));
    expect(client.query.mock.calls[0][0]).toContain("plainto_tsquery('spanish', $1)");
    expect(client.query.mock.calls[0][0]).toContain('lower(c.codigo) = lower($1)');
    expect(client.query.mock.calls[0][1]).toEqual(['CITA-001']);
  });
});
