import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../../shared/database/database.service';
import { CitaAdjuntoRepository } from '../../application/ports/cita-adjunto.repository';

@Injectable()
export class PostgresCitaAdjuntoRepository implements CitaAdjuntoRepository {
  constructor(private readonly db: DatabaseService) {}

  reemplazarClaveAdjunto(
    consultorioId: string,
    citaId: string,
    claveNueva: string,
  ): Promise<string | null | undefined> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const actual = await client.query<{ adjuntoObjetoKey: string | null }>(
        `SELECT adjunto_objeto_key AS "adjuntoObjetoKey"
         FROM citas
         WHERE id = $1
         FOR UPDATE`,
        [citaId],
      );
      const fila = actual.rows[0];
      if (!fila) return undefined;
      await client.query(
        `UPDATE citas SET adjunto_objeto_key = $1 WHERE id = $2`,
        [claveNueva, citaId],
      );
      return fila.adjuntoObjetoKey;
    });
  }

  obtenerClaveAdjunto(consultorioId: string, citaId: string): Promise<string | null | undefined> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const resultado = await client.query<{ adjuntoObjetoKey: string | null }>(
        `SELECT adjunto_objeto_key AS "adjuntoObjetoKey" FROM citas WHERE id = $1`,
        [citaId],
      );
      return resultado.rows[0]?.adjuntoObjetoKey;
    });
  }
}
