import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../../shared/database/database.service';
import { EstadoApiRepository } from '../../domain/repositories/estado-api.repository';

@Injectable()
export class PostgresEstadoApiRepository implements EstadoApiRepository {
  constructor(private readonly db: DatabaseService) {}

  consultarHoraActualBaseDatos(): Promise<Date> {
    return this.db.withPublicClient(async (client) => {
      const result = await client.query<{ now: Date }>('SELECT NOW() AS now');
      return result.rows[0].now;
    });
  }
}
