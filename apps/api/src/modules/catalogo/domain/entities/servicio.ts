import { TipoServicio } from '../value-objects/tipo-servicio';

export class Servicio {
  constructor(
    readonly id: string,
    readonly codigo: string,
    readonly nombre: string,
    readonly descripcion: string | null,
    readonly tipo: TipoServicio,
    readonly duracionMinutos: number,
    readonly precioBase: number,
    readonly requiereInsumos: boolean,
  ) {}
}
