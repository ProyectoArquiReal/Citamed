import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { createClient } from 'redis';
import { CacheDistribuida } from '../../application/ports/cache-distribuida';

// Script Lua ejecutado atómicamente en Redis: evita condiciones de carrera entre INCR y EXPIRE
// al aplicar rate-limiting en /api/auth/login.
const INCREMENTAR_VENTANA = `
  local total = redis.call('INCR', KEYS[1])
  if total == 1 or redis.call('TTL', KEYS[1]) < 0 then
    redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
  end
  return total
`;

type VentanaLocal = { cantidad: number; venceEn: number };

// Adaptador de persistencia políglota (NoSQL Key-Value): cachea catálogos por consultorio
// y controla intentos de login con fallback local en memoria si Redis no está disponible.
@Injectable()
export class RedisService implements CacheDistribuida, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client?: ReturnType<typeof createClient>;
  private readonly ventanasLocales = new Map<string, VentanaLocal>();
  private ultimoAviso = 0;

  constructor() {
    const url = process.env.REDIS_URL?.trim();
    if (!url) return;

    this.client = createClient({
      url,
      socket: {
        connectTimeout: 1_000,
        reconnectStrategy: (reintentos) => Math.min(reintentos * 250, 2_000),
      },
    });
    this.client.on('error', () => this.advertirIndisponibilidad());
    void this.client.connect().catch(() => this.advertirIndisponibilidad());
  }

  async obtener<T>(clave: string): Promise<T | undefined> {
    if (!this.client?.isReady) return undefined;
    try {
      const valor = await this.client.get(clave);
      return valor === null ? undefined : (JSON.parse(valor) as T);
    } catch {
      this.advertirIndisponibilidad();
      return undefined;
    }
  }

  async guardar(clave: string, valor: unknown, ttlSegundos: number): Promise<void> {
    if (!this.client?.isReady) return;
    try {
      await this.client.set(clave, JSON.stringify(valor), {
        EX: Math.max(1, Math.floor(ttlSegundos)),
      });
    } catch {
      this.advertirIndisponibilidad();
    }
  }

  async incrementarVentana(clave: string, ventanaSegundos: number): Promise<number> {
    const ventana = Math.max(1, Math.floor(ventanaSegundos));
    if (this.client?.isReady) {
      try {
        const total = await this.client.eval(INCREMENTAR_VENTANA, {
          keys: [clave],
          arguments: [String(ventana)],
        });
        const numerico = Number(total);
        if (Number.isFinite(numerico)) return numerico;
      } catch {
        this.advertirIndisponibilidad();
      }
    }
    return this.incrementarLocal(clave, ventana);
  }

  async eliminar(clave: string): Promise<void> {
    this.ventanasLocales.delete(clave);
    if (!this.client?.isReady) return;
    try {
      await this.client.del(clave);
    } catch {
      this.advertirIndisponibilidad();
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client?.isOpen) await this.client.close().catch(() => undefined);
  }

  private incrementarLocal(clave: string, ventanaSegundos: number): number {
    const ahora = Date.now();
    let ventana = this.ventanasLocales.get(clave);
    if (!ventana || ventana.venceEn <= ahora) {
      ventana = { cantidad: 0, venceEn: ahora + ventanaSegundos * 1_000 };
    }
    ventana.cantidad += 1;
    this.ventanasLocales.set(clave, ventana);

    if (this.ventanasLocales.size > 5_000) {
      for (const [claveCandidata, candidata] of this.ventanasLocales) {
        if (candidata.venceEn <= ahora) this.ventanasLocales.delete(claveCandidata);
      }
    }
    return ventana.cantidad;
  }

  private advertirIndisponibilidad(): void {
    if (Date.now() - this.ultimoAviso < 30_000) return;
    this.ultimoAviso = Date.now();
    this.logger.warn('Redis no disponible; se usa el fallback local para login.');
  }
}
