import { Injectable, Logger } from '@nestjs/common';
import { Client } from 'minio';
import { Readable } from 'node:stream';
import { ApplicationError } from '../../application/application-error';
import { AlmacenAdjuntos } from '../../../modules/citas/application/ports/almacen-adjuntos';

// Adaptador de almacenamiento de objetos S3/MinIO (Silo): guarda comprobantes PDF fuera
// de PostgreSQL para no inflar la BD relacional; SQL conserva únicamente la clave del objeto.
@Injectable()
export class MinioAdjuntoAdapter implements AlmacenAdjuntos {
  private readonly logger = new Logger(MinioAdjuntoAdapter.name);
  private readonly cliente?: Client;
  private readonly bucket: string;
  private preparacionBucket?: Promise<void>;

  constructor() {
    const endpoint = process.env.MINIO_ENDPOINT?.trim();
    const accessKey = process.env.MINIO_ACCESS_KEY?.trim();
    const secretKey = process.env.MINIO_SECRET_KEY?.trim();
    this.bucket = process.env.MINIO_BUCKET?.trim() || 'citamed-comprobantes';
    if (!endpoint || !accessKey || !secretKey) return;

    const url = new URL(endpoint);
    this.cliente = new Client({
      endPoint: url.hostname,
      port: url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80,
      useSSL: url.protocol === 'https:',
      accessKey,
      secretKey,
    });
  }

  async guardar(clave: string, contenido: Buffer, tipoContenido: string): Promise<void> {
    const cliente = this.exigirCliente();
    await this.asegurarBucket(cliente);
    try {
      await cliente.putObject(this.bucket, clave, contenido, contenido.length, {
        'Content-Type': tipoContenido,
      });
    } catch (error) {
      throw this.errorAlmacenamiento('guardar', error);
    }
  }

  async abrir(clave: string): Promise<Readable> {
    try {
      return await this.exigirCliente().getObject(this.bucket, clave);
    } catch (error) {
      if (error instanceof ApplicationError) throw error;
      throw this.errorAlmacenamiento('leer', error);
    }
  }

  async eliminar(clave: string): Promise<void> {
    try {
      await this.exigirCliente().removeObject(this.bucket, clave);
    } catch (error) {
      if (error instanceof ApplicationError) throw error;
      throw this.errorAlmacenamiento('eliminar', error);
    }
  }

  private exigirCliente(): Client {
    if (!this.cliente) {
      throw new ApplicationError(
        503,
        'OBJECT_STORAGE_NOT_CONFIGURED',
        'El almacenamiento de adjuntos no está configurado.',
      );
    }
    return this.cliente;
  }

  private async asegurarBucket(cliente: Client): Promise<void> {
    if (!this.preparacionBucket) {
      this.preparacionBucket = (async () => {
        if (await cliente.bucketExists(this.bucket)) return;
        try {
          await cliente.makeBucket(this.bucket);
        } catch (error) {
          const codigo =
            typeof error === 'object' && error !== null && 'code' in error
              ? String((error as { code?: unknown }).code)
              : '';
          if (!['BucketAlreadyExists', 'BucketAlreadyOwnedByYou'].includes(codigo)) throw error;
        }
      })();
    }
    try {
      await this.preparacionBucket;
    } catch (error) {
      this.preparacionBucket = undefined;
      throw this.errorAlmacenamiento('preparar el bucket', error);
    }
  }

  private errorAlmacenamiento(accion: string, _error: unknown): ApplicationError {
    this.logger.error(`Falló la operación de almacenamiento S3 al ${accion}.`);
    return new ApplicationError(
      503,
      'OBJECT_STORAGE_UNAVAILABLE',
      'El almacenamiento de adjuntos no está disponible.',
    );
  }
}
