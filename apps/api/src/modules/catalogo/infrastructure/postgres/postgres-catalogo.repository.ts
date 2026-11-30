import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../../shared/database/database.service';
import { Especialista } from '../../domain/entities/especialista';
import { CatalogoRepository } from '../../domain/repositories/catalogo.repository';
import { Servicio } from '../../domain/entities/servicio';
import { TipoServicio } from '../../domain/value-objects/tipo-servicio';

interface ServicioRow {
  id: string;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  tipo: TipoServicio;
  duracionMinutos: number;
  precioBase: number;
  requiereInsumos: boolean;
}

interface EspecialistaRow {
  id: string;
  registroProfesional: string;
  nombreCompleto: string;
  especialidad: string;
  sillonOCabina: string | null;
  horarioLaboral: Record<string, unknown>;
}

@Injectable()
export class PostgresCatalogoRepository implements CatalogoRepository {
  constructor(private readonly db: DatabaseService) {}

  listarServiciosActivos(consultorioId: string): Promise<Servicio[]> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const result = await client.query<ServicioRow>(
        `SELECT
           id,
           codigo,
           nombre,
           descripcion,
           tipo,
           duracion_minutos AS "duracionMinutos",
           precio_base::FLOAT AS "precioBase",
           requiere_insumos AS "requiereInsumos"
         FROM servicios
         WHERE activo = TRUE
         ORDER BY tipo ASC, codigo ASC`,
      );
      return result.rows.map(
        (row) =>
          new Servicio(
            row.id,
            row.codigo,
            row.nombre,
            row.descripcion,
            row.tipo,
            row.duracionMinutos,
            row.precioBase,
            row.requiereInsumos,
          ),
      );
    });
  }

  listarEspecialistasActivos(consultorioId: string): Promise<Especialista[]> {
    return this.db.withTenantTx(consultorioId, async (client) => {
      const result = await client.query<EspecialistaRow>(
        `SELECT
           id,
           registro_profesional AS "registroProfesional",
           nombre_completo AS "nombreCompleto",
           especialidad,
           sillon_o_cabina AS "sillonOCabina",
           horario_laboral AS "horarioLaboral"
         FROM especialistas
         WHERE activo = TRUE
         ORDER BY nombre_completo ASC`,
      );
      return result.rows.map(
        (row) =>
          new Especialista(
            row.id,
            row.registroProfesional,
            row.nombreCompleto,
            row.especialidad,
            row.sillonOCabina,
            row.horarioLaboral,
          ),
      );
    });
  }
}
