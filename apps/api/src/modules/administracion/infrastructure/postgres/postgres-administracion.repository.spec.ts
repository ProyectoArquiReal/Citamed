import { describe, expect, it, vi } from 'vitest';
import { DatabaseService } from '../../../../shared/database/database.service';
import { PostgresAdministracionRepository } from './postgres-administracion.repository';

describe('PostgresAdministracionRepository — horario de especialista', () => {
  it('actualiza el horario dentro de la transacción tenant-scoped', async () => {
    const consultorioId = '01935a00-0000-7000-8000-000000000001';
    const especialistaId = '01935a00-0000-7000-8000-000000000021';
    const horarioLaboral = { dias: [1, 3, 5], inicio: '08:30', fin: '16:30' };
    const row = {
      id: especialistaId,
      registroProfesional: 'MSP-OD-10482',
      nombreCompleto: 'Dra. Camila Morales',
      especialidad: 'Endodoncia',
      sillonOCabina: 'Sillón 1',
      horarioLaboral,
      activo: true,
    };
    const client = {
      query: vi.fn().mockResolvedValue({ rows: [row] }),
    };
    const db = {
      withTenantTx: vi.fn(
        async (_tenantId: string, operation: (tx: typeof client) => unknown) =>
          operation(client),
      ),
    } as unknown as DatabaseService;
    const repository = new PostgresAdministracionRepository(db);

    await expect(
      repository.actualizarEspecialista(consultorioId, especialistaId, {
        horarioLaboral,
      }),
    ).resolves.toEqual(row);

    expect(db.withTenantTx).toHaveBeenCalledWith(
      consultorioId,
      expect.any(Function),
    );
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining('horario_laboral = COALESCE($6::jsonb, horario_laboral)'),
      [especialistaId, null, null, null, null, JSON.stringify(horarioLaboral), null],
    );
  });
});
