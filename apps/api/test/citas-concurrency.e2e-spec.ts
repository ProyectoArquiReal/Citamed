import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const CANTIDAD_PETICIONES = 10;
const CONSULTORIO_TZ = 'America/Guayaquil';
const ESTADOS_QUE_RESERVAN = new Set([
  'PENDIENTE_CONFIRMACION',
  'RESERVADA',
  'EN_ATENCION',
]);

type CitaListada = {
  estado: string;
  fechaInicio: string;
  fechaFin: string;
  especialista?: { id: string };
};

type ServicioCatalogo = {
  id: string;
  tipo: string;
  duracionMinutos: number;
};

type HorarioLaboral = {
  dias: number[];
  inicio: string;
  fin: string;
};

type EspecialistaCatalogo = {
  id: string;
  horarioLaboral: HorarioLaboral;
};

function parsePdf(
  response: NodeJS.ReadableStream,
  callback: (error: Error | null, body?: Buffer) => void,
): void {
  const chunks: Buffer[] = [];
  response.on('data', (chunk: Buffer | string) =>
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)),
  );
  response.on('end', () => callback(null, Buffer.concat(chunks)));
  response.on('error', (error: Error) => callback(error));
}

function exigirVariablesDeBase(): void {
  const faltantes = ['DATABASE_URL', 'AUTH_DATABASE_URL'].filter(
    (nombre) => !process.env[nombre],
  );
  if (faltantes.length > 0) {
    throw new Error(
      `Faltan ${faltantes.join(', ')}. Ejecuta "npm run test:integration:docker" o configura una base PostgreSQL de prueba.`,
    );
  }
  process.env.JWT_SECRET ??= 't17-integration-test-secret-only';
}

function fechaLocalDeHoy(): Date {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: CONSULTORIO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const valor = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((parte) => parte.type === tipo)?.value;
  const year = Number(valor('year'));
  const month = Number(valor('month'));
  const day = Number(valor('day'));
  return new Date(Date.UTC(year, month - 1, day));
}

function fechaComoTexto(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

function minutosDeHora(hora: string): number | undefined {
  const coincidencia = /^(\d{2}):(\d{2})$/.exec(hora);
  if (!coincidencia) return undefined;
  const horas = Number(coincidencia[1]);
  const minutos = Number(coincidencia[2]);
  if (horas > 23 || minutos > 59) return undefined;
  return horas * 60 + minutos;
}

function diaIsoDeFecha(fecha: Date): number {
  const diaSemana = fecha.getUTCDay();
  return diaSemana === 0 ? 7 : diaSemana;
}

async function buscarHorarioLibre(
  consultarCitas: (fecha: string) => Promise<{ status: number; body: { data: unknown } }>,
  especialista: EspecialistaCatalogo,
  duracionMinutos: number,
): Promise<{ fecha: string; fechaInicio: string }> {
  const hoy = fechaLocalDeHoy();
  const inicioMinutos = 14 * 60;
  const inicioEspecialista = minutosDeHora(especialista.horarioLaboral.inicio);
  const finEspecialista = minutosDeHora(especialista.horarioLaboral.fin);
  if (
    inicioEspecialista === undefined ||
    finEspecialista === undefined ||
    inicioMinutos < inicioEspecialista ||
    inicioMinutos + duracionMinutos > finEspecialista
  ) {
    throw new Error(
      `El especialista ${especialista.id} no tiene una franja que incluya las 14:00.`,
    );
  }
  const inicioUtc = (fecha: string) =>
    new Date(`${fecha}T14:00:00-05:00`).getTime();

  for (let desplazamiento = 30; desplazamiento < 395; desplazamiento += 1) {
    const fecha = new Date(hoy.getTime() + desplazamiento * 86_400_000);
    const diaIso = diaIsoDeFecha(fecha);
    if (
      diaIso === 6 ||
      diaIso === 7 ||
      !especialista.horarioLaboral.dias.includes(diaIso)
    ) {
      continue;
    }

    const fechaTexto = fechaComoTexto(fecha);
    const citasResponse = await consultarCitas(fechaTexto);
    expect(citasResponse.status).toBe(200);
    const citas = citasResponse.body.data as CitaListada[];
    const inicio = inicioUtc(fechaTexto);
    const fin = inicio + duracionMinutos * 60_000;
    const horarioOcupado = citas.some((cita) => {
      if (
        cita.especialista?.id !== especialista.id ||
        !ESTADOS_QUE_RESERVAN.has(cita.estado)
      ) {
        return false;
      }
      return (
        new Date(cita.fechaInicio).getTime() < fin &&
        new Date(cita.fechaFin).getTime() > inicio
      );
    });

    if (!horarioOcupado && inicioMinutos + duracionMinutos <= 17 * 60 + 30) {
      return {
        fecha: fechaTexto,
        fechaInicio: new Date(inicio).toISOString(),
      };
    }
  }

  throw new Error('No se encontró una franja laboral libre en los próximos 395 días.');
}

describe('Concurrencia PostgreSQL de citas', () => {
  let app: INestApplication | undefined;
  let accessToken: string;
  let citaGanadoraId: string | undefined;
  let citaGanadoraCodigo: string | undefined;

  const getApi = (path: string) =>
    request(app!.getHttpServer())
      .get(path)
      .set('Authorization', `Bearer ${accessToken}`);
  const postApi = (path: string) =>
    request(app!.getHttpServer())
      .post(path)
      .set('Authorization', `Bearer ${accessToken}`);
  const patchApi = (path: string) =>
    request(app!.getHttpServer())
      .patch(path)
      .set('Authorization', `Bearer ${accessToken}`);

  beforeAll(async () => {
    exigirVariablesDeBase();
    const { createApp } = await import('../src/create-app');
    app = await createApp();
    await app.init();
    const login = await request(app.getHttpServer()).post('/api/auth/login').send({
      email: 'recepcion@sonrisaintegral.ec',
      password: 'ClinicaDemo2026!',
    });
    expect(login.status).toBe(200);
    expect(login.body.accessToken).toEqual(expect.any(String));
    accessToken = login.body.accessToken as string;
  }, 90_000);

  afterAll(async () => {
    if (citaGanadoraId && app && accessToken) {
      await patchApi(`/api/citas/${citaGanadoraId}/estado`)
        .send({ estado: 'CANCELADA', motivoCancelacion: 'Limpieza prueba T1.7' })
        .catch(() => undefined);
    }
    await app?.close();
  });

  it('acepta una sola de diez reservas simultáneas para el mismo horario', async () => {
    const [serviciosResponse, especialistasResponse] = await Promise.all([
      getApi('/api/servicios'),
      getApi('/api/especialistas'),
    ]);
    expect(serviciosResponse.status).toBe(200);
    expect(especialistasResponse.status).toBe(200);

    const servicios = serviciosResponse.body.data as ServicioCatalogo[];
    const servicio = servicios.find((item) => item.tipo === 'VALORACION');
    const especialistas = especialistasResponse.body.data as EspecialistaCatalogo[];
    if (!servicio) {
      throw new Error('La base de prueba debe incluir un servicio VALORACION.');
    }
    const especialista = especialistas.find((item) => {
      const inicio = minutosDeHora(item.horarioLaboral.inicio);
      const fin = minutosDeHora(item.horarioLaboral.fin);
      return (
        item.horarioLaboral.dias.some((dia) => dia >= 1 && dia <= 5) &&
        inicio !== undefined &&
        fin !== undefined &&
        inicio <= 14 * 60 &&
        fin >= 14 * 60 + servicio.duracionMinutos
      );
    });
    if (!especialista) {
      throw new Error(
        'La base de prueba debe incluir un especialista activo con horario laborable que cubra las 14:00.',
      );
    }

    const horario = await buscarHorarioLibre(
      (fecha) => getApi(`/api/citas?fecha=${fecha}`),
      especialista,
      servicio.duracionMinutos,
    );
    const respuestas = await Promise.all(
      Array.from({ length: CANTIDAD_PETICIONES }, (_, indice) =>
        postApi('/api/citas').send({
          especialistaId: especialista.id,
          servicioId: servicio.id,
          pacienteNombre: `T17 ${Date.now()} ${indice}`,
          fechaInicio: horario.fechaInicio,
        }),
      ),
    );

    const codigos = respuestas.map((respuesta) => respuesta.status);
    const ganadora = respuestas.find((respuesta) => respuesta.status === 201);
    citaGanadoraId = ganadora?.body.data?.id;
    expect(codigos.filter((codigo) => codigo === 201)).toHaveLength(1);
    expect(codigos.filter((codigo) => codigo === 409)).toHaveLength(9);
    expect(codigos.every((codigo) => codigo === 201 || codigo === 409)).toBe(true);

    expect(citaGanadoraId).toEqual(expect.any(String));
    citaGanadoraCodigo = ganadora?.body.data?.codigo;
    expect(ganadora?.body.data).toMatchObject({
      especialista: { id: especialista.id },
      servicio: { id: servicio.id },
    });
  }, 90_000);

  it('busca la cita ganadora por su código CITA-XXX en PostgreSQL FTS', async () => {
    expect(citaGanadoraCodigo).toEqual(expect.any(String));
    const resultado = await getApi(
      `/api/busqueda?q=${encodeURIComponent(citaGanadoraCodigo!)}`,
    );

    expect(resultado.status).toBe(200);
    expect(resultado.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ codigo: citaGanadoraCodigo }),
      ]),
    );
  });

  it('guarda y descarga el PDF de la cita desde MinIO', async () => {
    expect(citaGanadoraId).toEqual(expect.any(String));
    const pdf = Buffer.from('%PDF-1.4\nT1.8 adjunto de prueba\n%%EOF');
    const upload = await request(app!.getHttpServer())
      .post(`/api/citas/${citaGanadoraId}/adjunto`)
      .set('Authorization', `Bearer ${accessToken}`)
      .attach('archivo', pdf, {
        filename: 'comprobante.pdf',
        contentType: 'application/pdf',
      });

    expect(upload.status).toBe(201);
    expect(upload.body.data).toMatchObject({
      downloadPath: `/api/citas/${citaGanadoraId}/adjunto`,
    });
    expect(upload.body.data.objectKey).toMatch(
      /^consultorios\/.+\/citas\/.+\/.+\.pdf$/,
    );

    const download = await request(app!.getHttpServer())
      .get(`/api/citas/${citaGanadoraId}/adjunto`)
      .set('Authorization', `Bearer ${accessToken}`)
      .buffer(true)
      .parse(parsePdf);

    expect(download.status).toBe(200);
    expect(download.headers['content-type']).toMatch(/application\/pdf/);
    expect(download.body).toEqual(pdf);
  }, 90_000);

  it('limita intentos de login concurrentes con el contador atómico de Redis', async () => {
    const email = `limite-${Date.now()}@example.test`;
    const intentos = await Promise.all(
      Array.from({ length: 6 }, () =>
        request(app!.getHttpServer())
          .post('/api/auth/login')
          .send({ email, password: 'incorrecta' }),
      ),
    );

    expect(intentos.filter((intento) => intento.status === 401)).toHaveLength(5);
    expect(intentos.filter((intento) => intento.status === 429)).toHaveLength(1);
  }, 90_000);
});
