import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { ApplicationError } from '../../../../shared/application/application-error';
import { AlmacenAdjuntos } from '../ports/almacen-adjuntos';
import { CitaAdjuntoRepository } from '../ports/cita-adjunto.repository';

const TAMANO_MAXIMO_BYTES = 10 * 1024 * 1024;

// Caso de uso de adjuntos PDF (capa Application DDD): valida firma mágica %PDF- y límite de 10 MB,
// sube el binario al puerto S3/MinIO aislado por consultorio y persiste solo la clave en PostgreSQL.
export class GuardarAdjuntoCitaUseCase {
  constructor(
    private readonly repositorio: CitaAdjuntoRepository,
    private readonly almacen: AlmacenAdjuntos,
  ) {}

  async execute(
    consultorioId: string,
    citaId: string,
    contenido: Buffer,
    tipoContenido: string,
  ): Promise<{ objectKey: string; downloadPath: string }> {
    if (
      tipoContenido.toLowerCase() !== 'application/pdf' ||
      contenido.length < 5 ||
      contenido.length > TAMANO_MAXIMO_BYTES ||
      contenido.subarray(0, 5).toString('ascii') !== '%PDF-'
    ) {
      throw new ApplicationError(
        400,
        'INVALID_CITA_ATTACHMENT',
        'Adjunta un archivo PDF válido de hasta 10 MB.',
      );
    }

    const objectKey = `consultorios/${consultorioId}/citas/${citaId}/${randomUUID()}.pdf`;
    await this.almacen.guardar(objectKey, contenido, 'application/pdf');

    let claveAnterior: string | null | undefined;
    try {
      claveAnterior = await this.repositorio.reemplazarClaveAdjunto(
        consultorioId,
        citaId,
        objectKey,
      );
      if (claveAnterior === undefined) {
        throw new ApplicationError(
          404,
          'CITA_NOT_FOUND',
          'La cita especificada no existe en este consultorio.',
        );
      }
    } catch (error) {
      await this.almacen.eliminar(objectKey).catch(() => undefined);
      throw error;
    }

    if (claveAnterior) await this.almacen.eliminar(claveAnterior).catch(() => undefined);
    return { objectKey, downloadPath: `/api/citas/${citaId}/adjunto` };
  }

  async abrir(consultorioId: string, citaId: string): Promise<Readable> {
    const objectKey = await this.repositorio.obtenerClaveAdjunto(consultorioId, citaId);
    if (objectKey === undefined) {
      throw new ApplicationError(
        404,
        'CITA_NOT_FOUND',
        'La cita especificada no existe en este consultorio.',
      );
    }
    if (!objectKey) {
      throw new ApplicationError(
        404,
        'CITA_ATTACHMENT_NOT_FOUND',
        'La cita no tiene un adjunto guardado.',
      );
    }
    return this.almacen.abrir(objectKey);
  }
}
