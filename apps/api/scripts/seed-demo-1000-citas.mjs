#!/usr/bin/env node
/**
 * Carga sintética e histórica para la demo local de Citamed.
 *
 * Uso desde apps/api:
 *   node scripts/seed-demo-1000-citas.mjs --database citamed --dry-run
 *   node scripts/seed-demo-1000-citas.mjs --database citamed --apply
 *
 * No toca seed.sql, migraciones ni código de la API. Requiere que DATABASE_URL
 * de apps/api/.env use localhost:5432 y verifica el contenedor Docker local
 * citamed-postgres-dev antes de conectarse. Por defecto solo prepara una vista
 * previa; --apply es obligatorio para escribir.
 *
 * El esquema de este repositorio no define consultorio_secuencias. La secuencia
 * real asociada a citas.codigo es public.citas_codigo_seq y se sincroniza para
 * que la próxima cita automática continúe después de esta carga.
 */

import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { Pool } from 'pg';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: resolve(SCRIPT_DIR, '../.env') });

const DATABASE = 'citamed';
const CONTAINER = 'citamed-postgres-dev';
const CONSULTORIO_ID = '01935a00-0000-7000-8000-000000000001';
const ZONA = 'America/Guayaquil';
const DIAS_LABORABLES = 150;
const CITAS_POR_DIA = 7;
const CODIGOS_SERVICIO = ['VAL-001', 'VAL-002', 'PRO-001', 'PRO-002'];
const SKUS_SIN_REPOSICION = new Set(['OD-ENDO-HIPO', 'OD-ENDO-GUTTA']);
const MARCA_EMAIL = 'citamed.hist.';

function argumento(nombre) {
  const indice = process.argv.indexOf(nombre);
  return indice < 0 ? undefined : process.argv[indice + 1];
}

function mostrarAyuda() {
  console.log(`Uso:\n  node scripts/seed-demo-1000-citas.mjs --database citamed --dry-run\n  node scripts/seed-demo-1000-citas.mjs --database citamed --apply\n  node scripts/seed-demo-1000-citas.mjs --database citamed --verify\n\nLa carga inserta exactamente 1.050 citas sintéticas en 150 días laborables pasados.`);
}

function comandoLocal(comando, args) {
  try {
    return execFileSync(comando, args, { encoding: 'utf8', windowsHide: true }).trim();
  } catch {
    throw new Error(`No se pudo verificar/usar Docker local (${comando}). No se modificó la base.`);
  }
}

function verificarDestinoLocal() {
  if (argumento('--database') !== DATABASE) {
    throw new Error('Indica explícitamente --database citamed; el script solo permite esa BD local.');
  }
  if (!process.env.DATABASE_URL) throw new Error('Falta DATABASE_URL en apps/api/.env.');

  const connection = new URL(process.env.DATABASE_URL);
  if (!['localhost', '127.0.0.1', '::1'].includes(connection.hostname) || connection.port !== '5432') {
    throw new Error('Destino rechazado: DATABASE_URL debe apuntar a localhost:5432.');
  }

  const running = comandoLocal('docker', ['inspect', '--format={{.State.Running}}', CONTAINER]);
  if (running !== 'true') throw new Error(`El contenedor local ${CONTAINER} no está activo.`);

  const ports = JSON.parse(comandoLocal('docker', ['inspect', '--format={{json .NetworkSettings.Ports}}', CONTAINER]));
  const loopbackBinding = (ports['5432/tcp'] ?? []).some((binding) =>
    ['127.0.0.1', '::1'].includes(binding.HostIp) && binding.HostPort === '5432',
  );
  if (!loopbackBinding) throw new Error('El contenedor no publica PostgreSQL exclusivamente en el puerto local 5432.');

  const containerDatabase = comandoLocal('docker', [
    'exec', CONTAINER, 'sh', '-lc',
    'psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT current_database()"',
  ]);
  if (containerDatabase !== DATABASE) throw new Error('La base POSTGRES_DB del contenedor no es citamed.');

  // El .env local declara clinica_saas, que en este contenedor está vacío. Se
  // conserva host/usuario/clave y se dirige explícitamente a la BD verificada.
  connection.pathname = `/${DATABASE}`;
  return connection.toString();
}

function fechaLocalHoy() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function sumarDias(fecha, cantidad) {
  const d = new Date(`${fecha}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + cantidad);
  return d.toISOString().slice(0, 10);
}

function diaIso(fecha) {
  const dia = new Date(`${fecha}T12:00:00.000Z`).getUTCDay();
  return dia === 0 ? 7 : dia;
}

function ultimosDiasLaborables(hoy) {
  const fechas = [];
  let cursor = sumarDias(hoy, -1);
  while (fechas.length < DIAS_LABORABLES) {
    if (diaIso(cursor) <= 6) fechas.push(cursor); // lunes a sábado
    cursor = sumarDias(cursor, -1);
  }
  return fechas.reverse();
}

function minutosHora(hora) {
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(hora ?? '');
  if (!match) throw new Error(`Horario inválido en especialistas.horario_laboral: ${hora}`);
  return Number(match[1]) * 60 + Number(match[2]);
}

function horaMinutos(minutos) {
  return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}:00`;
}

function mezclarDeterminista(items, semilla) {
  const resultado = [...items];
  let estado = semilla >>> 0;
  for (let i = resultado.length - 1; i > 0; i -= 1) {
    estado = (Math.imul(1664525, estado) + 1013904223) >>> 0;
    const j = estado % (i + 1);
    [resultado[i], resultado[j]] = [resultado[j], resultado[i]];
  }
  return resultado;
}

function cedulaEcuatoriana(indice) {
  const provincia = String((indice % 24) + 1).padStart(2, '0');
  const base = `${provincia}${indice % 6}${String(100000 + indice).padStart(6, '0')}`;
  const pesos = [2, 1, 2, 1, 2, 1, 2, 1, 2];
  const suma = [...base].reduce((total, caracter, i) => {
    const producto = Number(caracter) * pesos[i];
    return total + (producto > 9 ? producto - 9 : producto);
  }, 0);
  return `${base}${(10 - (suma % 10)) % 10}`;
}

const NOMBRES = [
  'María José', 'José Luis', 'Camila', 'Mateo', 'Valentina', 'Sebastián',
  'Daniela', 'Andrés', 'Doménica', 'Nicolás', 'Sofía', 'Juan Pablo',
  'Gabriela', 'Diego', 'Emily', 'David', 'Isabel', 'Martín', 'Lucía', 'Fernando',
];
const APELLIDOS = [
  'Cárdenas', 'Mendoza', 'Viteri', 'Paredes', 'Benítez', 'Acosta', 'Molina',
  'Zambrano', 'Cevallos', 'Chávez', 'Salazar', 'Aguirre', 'López', 'Vargas',
  'Quishpe', 'Ponce', 'Mera', 'Espinosa', 'Andrade', 'Yánez',
];
const NOTAS = {
  'VAL-001': [
    'Valoración integral, revisión de tejidos y plan preventivo acordado.',
    'Control odontológico general; se indicó higiene y seguimiento periódico.',
    'Evaluación inicial, registro de sensibilidad y recomendaciones de cuidado.',
  ],
  'VAL-002': [
    'Valoración endodóntica con pruebas de sensibilidad y revisión radiográfica.',
    'Evaluación especializada del dolor; se explicó el plan de tratamiento.',
    'Control endodóntico y registro de evolución clínica.',
  ],
  'PRO-001': [
    'Procedimiento endodóntico realizado; se dieron indicaciones posteriores.',
    'Tratamiento de conducto completado y control de tolerancia registrado.',
    'Atención endodóntica concluida; se recomendó revisión de seguimiento.',
  ],
  'PRO-002': [
    'Restauración con resina completada; se verificó ajuste y mordida.',
    'Procedimiento restaurador finalizado con recomendaciones de cuidado.',
    'Restauración realizada; se indicó evitar alimentos duros por el resto del día.',
  ],
};
const MOTIVOS_CANCELACION = [
  'La persona solicitó cambio de fecha por motivos laborales.',
  'No pudo asistir; pidió coordinar una nueva fecha.',
  'Cancelación solicitada por dificultad de traslado.',
  'Reprogramación solicitada por un compromiso familiar.',
  'La persona avisó que no podría llegar a la cita.',
  'Cancelación preventiva; queda pendiente una nueva fecha.',
];

function pacienteSintetico(indice) {
  const nombre = NOMBRES[indice % NOMBRES.length];
  const apellido1 = APELLIDOS[(indice * 7) % APELLIDOS.length];
  const apellido2 = APELLIDOS[(indice * 11 + 3) % APELLIDOS.length];
  const celular = String(10000000 + ((indice * 7919) % 89999999)).padStart(8, '0');
  const slug = `${nombre}-${apellido1}-${apellido2}`
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.');
  return {
    nombre: `${nombre} ${apellido1} ${apellido2}`,
    documento: cedulaEcuatoriana(indice),
    telefono: `+593 9${celular}`,
    email: `${MARCA_EMAIL}${String(indice + 1).padStart(3, '0')}.${slug}@example.test`,
  };
}

function validarJornadas(especialistas) {
  return especialistas.map((especialista) => {
    let horario = especialista.horario_laboral;
    if (typeof horario === 'string') horario = JSON.parse(horario);
    if (!horario || !Array.isArray(horario.dias) || !horario.dias.length) {
      throw new Error(`El especialista ${especialista.id} no tiene días laborales configurados.`);
    }
    const inicio = minutosHora(horario.inicio);
    const fin = minutosHora(horario.fin);
    if (fin <= inicio || horario.dias.some((dia) => !Number.isInteger(dia) || dia < 1 || dia > 6)) {
      throw new Error(`Jornada inválida para el especialista ${especialista.id}.`);
    }
    return { ...especialista, horario: { dias: horario.dias, inicio, fin } };
  });
}

function construirConteoServicios(indiceDia, extras) {
  const conteo = { 'VAL-001': 1, 'VAL-002': 1, 'PRO-001': 1, 'PRO-002': 1 };
  const adicionalesP1 = 1 + (indiceDia < 13 ? 1 : 0);
  conteo['PRO-001'] += adicionalesP1;
  const adicionalesValoracion = 3 - adicionalesP1;
  for (let i = 0; i < adicionalesValoracion; i += 1) {
    const puedeV1 = extras.val1 < 144;
    const puedeV2 = extras.val2 < 143;
    const codigo = !puedeV2 || (puedeV1 && extras.val1 <= extras.val2) ? 'VAL-001' : 'VAL-002';
    conteo[codigo] += 1;
    if (codigo === 'VAL-001') extras.val1 += 1;
    else extras.val2 += 1;
  }
  return conteo;
}

function construirPlan(contexto) {
  const hoy = fechaLocalHoy();
  const fechas = ultimosDiasLaborables(hoy);
  const especialistas = validarJornadas(contexto.especialistas);
  const porCodigo = new Map(contexto.servicios.map((servicio) => [servicio.codigo, servicio]));
  const citas = [];
  const extras = { val1: 0, val2: 0 };
  const endodoncista = especialistas.find((x) => /endodoncia/i.test(x.especialidad));

  fechas.forEach((fecha, indiceDia) => {
    const diaSemana = diaIso(fecha);
    const disponibles = especialistas.filter((x) => x.horario.dias.includes(diaSemana));
    if (!disponibles.length) throw new Error(`No hay especialista activo disponible el ${fecha}.`);

    const conteo = construirConteoServicios(indiceDia, extras);
    const serviciosDelDia = Object.entries(conteo).flatMap(([codigo, cantidad]) =>
      Array.from({ length: cantidad }, () => ({ codigo })),
    );
    if (serviciosDelDia.length !== CITAS_POR_DIA) throw new Error('El plan diario no suma siete citas.');

    const asignadas = new Map(disponibles.map((x) => [x.id, []]));
    for (const cita of serviciosDelDia) {
      let responsable;
      if (disponibles.length === 1) {
        responsable = disponibles[0];
      } else if (['PRO-001', 'VAL-002'].includes(cita.codigo) && endodoncista && asignadas.has(endodoncista.id)) {
        responsable = endodoncista;
      } else {
        responsable = disponibles.find((x) => x.id !== endodoncista?.id) ?? disponibles[0];
      }
      asignadas.get(responsable.id).push(cita);
    }

    const porDoctor = [...disponibles].sort((a, b) => a.id.localeCompare(b.id));
    for (const especialista of porDoctor) {
      const agenda = mezclarDeterminista(asignadas.get(especialista.id), indiceDia * 31 + especialista.id.charCodeAt(0));
      let cursor = especialista.horario.inicio + ((indiceDia * 7) % 5) * 10;
      agenda.forEach((entrada, indiceSlot) => {
        const servicio = porCodigo.get(entrada.codigo);
        const fin = cursor + servicio.duracion_minutos;
        if (cursor < especialista.horario.inicio || fin > especialista.horario.fin) {
          throw new Error(`El plan excede el horario de ${especialista.nombre_completo} el ${fecha}.`);
        }
        citas.push({
          id: randomUUID(),
          fecha,
          hora: horaMinutos(cursor),
          duracionMinutos: servicio.duracion_minutos,
          especialistaId: especialista.id,
          servicioId: servicio.id,
          servicioCodigo: servicio.codigo,
          estado: null,
          diaAnticipacion: 1 + ((citas.length * 7) % 14),
          slot: indiceSlot,
        });
        cursor = fin + 10 + ((indiceDia + indiceSlot) % 3) * 5;
      });
    }

    const delDia = citas.slice(-CITAS_POR_DIA);
    const cancelarUno = (codigo) => {
      const candidata = delDia.find((x) => x.servicioCodigo === codigo && x.estado === null);
      if (!candidata) throw new Error(`No se encontró una cita ${codigo} para cerrar el día ${fecha}.`);
      candidata.estado = 'CANCELADA';
    };

    // Distribución cerrada y determinista: 63 cancelaciones PRO-001, 30 PRO-002
    // y 117 valoraciones, para 210 canceladas y 840 completadas en total.
    if (indiceDia < 25) cancelarUno('PRO-001');
    else if (indiceDia < 45) cancelarUno('PRO-002');
    else cancelarUno(indiceDia % 2 === 0 ? 'VAL-001' : 'VAL-002');

    if (indiceDia >= 25 && indiceDia <= 62) cancelarUno('PRO-001');
    else if (indiceDia >= 63 && indiceDia <= 72) cancelarUno('PRO-002');
    else if (indiceDia >= 73 && indiceDia <= 84) {
      cancelarUno(indiceDia % 2 === 0 ? 'VAL-002' : 'VAL-001');
    }
  });

  if (extras.val1 !== 144 || extras.val2 !== 143) throw new Error('No se alcanzó la distribución determinista de servicios.');
  if (citas.length !== 1050) throw new Error(`Cantidad inesperada de citas: ${citas.length}.`);

  const contadorCanceladas = citas.filter((x) => x.estado === 'CANCELADA').length;
  if (contadorCanceladas !== 210) throw new Error(`Cancelaciones inesperadas: ${contadorCanceladas}.`);
  for (const cita of citas) if (!cita.estado) cita.estado = 'COMPLETADA';

  const rangoCitas = new Map();
  for (const cita of citas) {
    const llave = `${cita.especialistaId}|${cita.fecha}`;
    const rango = rangoCitas.get(llave) ?? [];
    const inicio = minutosHora(cita.hora);
    rango.push({ inicio, fin: inicio + cita.duracionMinutos });
    rangoCitas.set(llave, rango);
  }
  for (const rango of rangoCitas.values()) {
    rango.sort((a, b) => a.inicio - b.inicio);
    for (let i = 1; i < rango.length; i += 1) {
      if (rango[i].inicio < rango[i - 1].fin) throw new Error('El plan contiene citas superpuestas.');
    }
  }

  citas.forEach((cita, indice) => {
    cita.codigo = `CITA-${String(contexto.primerNumero + indice).padStart(3, '0')}`;
    const paciente = pacienteSintetico(indice % 90);
    cita.pacienteNombre = paciente.nombre;
    cita.pacienteDocumento = paciente.documento;
    cita.pacienteTelefono = paciente.telefono;
    cita.pacienteEmail = paciente.email;
    cita.notas = cita.estado === 'COMPLETADA'
      ? NOTAS[cita.servicioCodigo][(indice + cita.slot) % NOTAS[cita.servicioCodigo].length]
      : `Atención ${cita.servicioCodigo} no realizada; se registró la cancelación.`;
    cita.motivoCancelacion = cita.estado === 'CANCELADA'
      ? MOTIVOS_CANCELACION[(indice * 3 + cita.slot) % MOTIVOS_CANCELACION.length]
      : null;
  });

  const recetas = new Map();
  for (const item of contexto.receta) {
    const lineas = recetas.get(item.codigo) ?? [];
    lineas.push({ id: item.insumo_id, sku: item.sku, cantidad: Number(item.cantidad_requerida) });
    recetas.set(item.codigo, lineas);
  }

  const reservas = [];
  const movimientos = [];
  const necesidades = new Map();
  const movimientosReposicion = [];
  for (const cita of citas) {
    if (!['PRO-001', 'PRO-002'].includes(cita.servicioCodigo)) continue;
    const estadoReserva = cita.estado === 'COMPLETADA' ? 'CONSUMIDO' : 'LIBERADO';
    const lineas = recetas.get(cita.servicioCodigo) ?? [];
    if (!lineas.length) throw new Error(`El procedimiento ${cita.servicioCodigo} no tiene receta.`);
    for (const item of lineas) {
      reservas.push({
        cita_id: cita.id,
        insumo_id: item.id,
        cantidad: item.cantidad.toFixed(3),
        estado: estadoReserva,
        fecha: cita.fecha,
        hora: cita.hora,
        duracion_minutos: cita.duracionMinutos,
      });
      movimientos.push({
        cita_id: cita.id,
        insumo_id: item.id,
        cantidad: item.cantidad.toFixed(3),
        tipo: 'COMPROMISO',
        fecha: cita.fecha,
        hora: cita.hora,
        duracion_minutos: cita.duracionMinutos,
        ajuste_minutos: -15,
        motivo: 'Compromiso histórico de insumo para cita demo',
      });
      movimientos.push({
        cita_id: cita.id,
        insumo_id: item.id,
        cantidad: item.cantidad.toFixed(3),
        tipo: cita.estado === 'COMPLETADA' ? 'CONSUMO' : 'LIBERACION',
        fecha: cita.fecha,
        hora: cita.hora,
        duracion_minutos: cita.duracionMinutos,
        ajuste_minutos: cita.estado === 'COMPLETADA' ? cita.duracionMinutos + 5 : -5,
        motivo: cita.estado === 'COMPLETADA'
          ? 'Consumo histórico por procedimiento completado'
          : 'Liberación por cancelación de cita demo',
      });

      if (cita.estado === 'COMPLETADA') {
        const porMes = necesidades.get(cita.fecha.slice(0, 7)) ?? new Map();
        porMes.set(item.id, (porMes.get(item.id) ?? 0) + item.cantidad);
        necesidades.set(cita.fecha.slice(0, 7), porMes);
      }
    }
  }

  const fechaPorMes = new Map();
  for (const cita of citas) {
    const mes = cita.fecha.slice(0, 7);
    if (!fechaPorMes.has(mes) || cita.fecha < fechaPorMes.get(mes)) fechaPorMes.set(mes, cita.fecha);
  }

  const stockFinal = [];
  const saldoInicial = new Map(contexto.insumos.map((x) => [x.id, Number(x.stock_fisico)]));
  const consumoTotal = new Map(contexto.insumos.map((x) => [x.id, 0]));
  for (const byMonth of necesidades.values()) {
    for (const [insumoId, cantidad] of byMonth) consumoTotal.set(insumoId, (consumoTotal.get(insumoId) ?? 0) + cantidad);
  }

  const saldoSimulado = new Map(saldoInicial);
  for (const [mes, bySupply] of [...necesidades.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const fechaReposicion = fechaPorMes.get(mes);
    for (const [insumoId, cantidad] of bySupply) {
      const insumo = contexto.insumos.find((x) => x.id === insumoId);
      const saldo = saldoSimulado.get(insumoId) ?? 0;
      let reposicion = 0;
      if (!SKUS_SIN_REPOSICION.has(insumo.sku)) reposicion = cantidad;
      movimientosReposicion.push(...(reposicion > 0 ? [{
        cita_id: null,
        insumo_id: insumoId,
        cantidad: reposicion.toFixed(3),
        tipo: 'REPOSICION',
        fecha: fechaReposicion,
        hora: '07:30:00',
        duracion_minutos: 0,
        ajuste_minutos: 0,
        motivo: 'Reposición mensual programada de carga demo',
      }] : []));
      saldoSimulado.set(insumoId, saldo + reposicion - cantidad);
      if (saldo + reposicion - cantidad < -0.0001) {
        throw new Error(`La simulación deja stock negativo para ${insumo.sku} durante ${mes}.`);
      }
    }
  }

  for (const insumo of contexto.insumos) {
    const id = insumo.id;
    const saldo = saldoSimulado.get(id) ?? saldoInicial.get(id) ?? 0;
    if (saldo < 0) throw new Error(`Stock final negativo para ${insumo.sku}.`);
    stockFinal.push({ id, stock_final: saldo.toFixed(3) });
  }

  return {
    hoy,
    fechas,
    citas,
    reservas,
    movimientos: [...movimientos, ...movimientosReposicion],
    movimientosReposicion,
    stockFinal,
    consumoTotal: Object.fromEntries(contexto.insumos.map((x) => [x.sku, (consumoTotal.get(x.id) ?? 0).toFixed(3)])),
    primerNumero: contexto.primerNumero,
    ultimoNumero: contexto.primerNumero + citas.length - 1,
  };
}

async function prepararContexto(client) {
  const tenant = await client.query('SELECT id FROM public.consultorio_config WHERE id=$1', [CONSULTORIO_ID]);
  if (tenant.rowCount !== 1) throw new Error('No existe el consultorio demo esperado en la BD local.');

  const doctores = await client.query(
    `SELECT id, nombre_completo, especialidad, horario_laboral
     FROM public.especialistas WHERE consultorio_id=$1 AND activo=TRUE ORDER BY id`,
    [CONSULTORIO_ID],
  );
  if (!doctores.rowCount) throw new Error('No hay especialistas activos en el consultorio demo.');

  const servicios = await client.query(
    `SELECT id, codigo, tipo::text AS tipo, duracion_minutos
     FROM public.servicios
     WHERE consultorio_id=$1 AND activo=TRUE AND codigo=ANY($2::varchar[])
     ORDER BY codigo`,
    [CONSULTORIO_ID, CODIGOS_SERVICIO],
  );
  const porCodigo = new Map(servicios.rows.map((x) => [x.codigo, x]));
  if (CODIGOS_SERVICIO.some((codigo) => !porCodigo.has(codigo))) {
    throw new Error(`Falta uno de los servicios requeridos: ${CODIGOS_SERVICIO.join(', ')}.`);
  }
  for (const [codigo, servicio] of porCodigo) {
    const tipoEsperado = codigo.startsWith('PRO-') ? 'PROCEDIMIENTO' : 'VALORACION';
    if (servicio.tipo !== tipoEsperado || servicio.duracion_minutos < 1 || servicio.duracion_minutos > 480) {
      throw new Error(`Tipo o duración inesperados para ${codigo}.`);
    }
  }

  const receta = await client.query(
    `SELECT s.codigo, r.insumo_id, i.sku, r.cantidad_requerida::text AS cantidad_requerida, i.activo
     FROM public.receta_items r
     JOIN public.servicios s ON s.consultorio_id=r.consultorio_id AND s.id=r.servicio_id
     JOIN public.insumos i ON i.consultorio_id=r.consultorio_id AND i.id=r.insumo_id
     WHERE r.consultorio_id=$1 AND s.codigo=ANY($2::varchar[])
     ORDER BY s.codigo, i.sku`,
    [CONSULTORIO_ID, ['PRO-001', 'PRO-002']],
  );
  if (receta.rows.some((x) => !x.activo)) throw new Error('Una receta utiliza un insumo inactivo.');
  for (const codigo of ['PRO-001', 'PRO-002']) {
    if (!receta.rows.some((x) => x.codigo === codigo)) throw new Error(`La receta ${codigo} está vacía.`);
  }

  const insumos = await client.query(
    `SELECT id, sku, stock_fisico::text, stock_comprometido::text, stock_minimo::text
     FROM public.insumos WHERE consultorio_id=$1 AND activo=TRUE ORDER BY sku`,
    [CONSULTORIO_ID],
  );
  const idsReceta = new Set(receta.rows.map((x) => x.insumo_id));
  for (const id of idsReceta) if (!insumos.rows.some((x) => x.id === id)) throw new Error('La receta referencia un insumo no disponible.');
  if (insumos.rows.some((x) => Number(x.stock_comprometido) !== 0)) {
    throw new Error('Hay stock comprometido previo; no se alteró ninguna reserva existente.');
  }

  const reservasActivas = await client.query(
    `SELECT count(*)::int AS total FROM public.cita_insumo_reservas
     WHERE consultorio_id=$1 AND estado='COMPROMETIDO'`,
    [CONSULTORIO_ID],
  );
  if (reservasActivas.rows[0].total !== 0) throw new Error('Hay reservas activas previas; no se modificó la base.');

  const usuarios = await client.query(
    `SELECT id, rol::text AS rol FROM public.usuarios
     WHERE consultorio_id=$1 AND activo=TRUE
     ORDER BY CASE rol::text WHEN 'OWNER' THEN 0 WHEN 'ADMIN' THEN 1 WHEN 'RECEPCIONISTA' THEN 2 ELSE 3 END, id
     LIMIT 1`,
    [CONSULTORIO_ID],
  );
  if (!usuarios.rowCount) throw new Error('No hay un usuario activo para registrar como creador de las citas.');

  const existente = await client.query(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE fecha_inicio >= date_trunc('day', now() AT TIME ZONE $2) AT TIME ZONE $2
                              OR fecha_fin >= date_trunc('day', now() AT TIME ZONE $2) AT TIME ZONE $2)::int AS hoy_o_futuro,
            coalesce(max(substring(codigo FROM '^CITA-([0-9]+)$')::bigint),0)::bigint AS max_codigo,
            count(*) FILTER (WHERE paciente_email LIKE $3)::int AS carga_previa
     FROM public.citas WHERE consultorio_id=$1`,
    [CONSULTORIO_ID, ZONA, `${MARCA_EMAIL}%@example.test`],
  );
  if (existente.rows[0].hoy_o_futuro !== 0) {
    throw new Error('La BD ya contiene citas de hoy/futuras. No se insertó nada para conservar el día de demo libre.');
  }
  if (existente.rows[0].carga_previa !== 0) throw new Error('Ya existe una carga de este script; no se duplicará.');

  const secuencia = await client.query('SELECT last_value::bigint, is_called FROM public.citas_codigo_seq');
  const numeroSecuencia = secuencia.rows[0].is_called ? Number(secuencia.rows[0].last_value) : 0;
  const maxCodigo = Number(existente.rows[0].max_codigo);
  return {
    especialistas: doctores.rows,
    servicios: servicios.rows,
    receta: receta.rows,
    insumos: insumos.rows,
    creadorId: usuarios.rows[0].id,
    citasExistentes: existente.rows[0].total,
    maxCodigo,
    secuenciaAnterior: Number(secuencia.rows[0].last_value),
    secuenciaLlamada: secuencia.rows[0].is_called,
    primerNumero: Math.max(maxCodigo, numeroSecuencia) + 1,
  };
}

async function verificarEsquemaYConexion(client) {
  const identidad = await client.query(
    `SELECT current_user, current_database(), inet_server_addr()::text AS servidor,
            inet_server_port() AS puerto, current_setting('server_encoding') AS codificacion`,
  );
  const row = identidad.rows[0];
  if (row.current_database !== DATABASE || row.current_user !== 'agenda_app' || !row.servidor) {
    throw new Error('La conexión no corresponde al rol de app y BD Docker esperados.');
  }
  return row;
}

function serializarCita(cita, creadorId) {
  return {
    id: cita.id,
    codigo: cita.codigo,
    especialista_id: cita.especialistaId,
    servicio_id: cita.servicioId,
    creado_por: creadorId,
    paciente_nombre: cita.pacienteNombre,
    paciente_documento: cita.pacienteDocumento,
    paciente_telefono: cita.pacienteTelefono,
    paciente_email: cita.pacienteEmail,
    fecha: cita.fecha,
    hora: cita.hora,
    duracion_minutos: cita.duracionMinutos,
    estado: cita.estado,
    notas: cita.notas,
    motivo_cancelacion: cita.motivoCancelacion,
    dias_anticipacion: cita.diaAnticipacion,
  };
}

async function insertarPlan(client, contexto, plan) {
  const citas = plan.citas.map((x) => serializarCita(x, contexto.creadorId));
  await client.query(
    `INSERT INTO public.citas (
       id, consultorio_id, codigo, especialista_id, servicio_id, creado_por,
       paciente_nombre, paciente_documento, paciente_telefono, paciente_email,
       fecha_inicio, fecha_fin, estado, notas, motivo_cancelacion, created_at, updated_at
     )
     SELECT x.id, $1, x.codigo, x.especialista_id, x.servicio_id, x.creado_por,
            x.paciente_nombre, x.paciente_documento, x.paciente_telefono, x.paciente_email,
            (x.fecha + x.hora) AT TIME ZONE $3,
            ((x.fecha + x.hora) AT TIME ZONE $3) + x.duracion_minutos * interval '1 minute',
            x.estado::estado_cita, x.notas, x.motivo_cancelacion,
            ((x.fecha + x.hora) AT TIME ZONE $3) - x.dias_anticipacion * interval '1 day',
            CASE WHEN x.estado='COMPLETADA'
              THEN ((x.fecha + x.hora) AT TIME ZONE $3) + (x.duracion_minutos + 10) * interval '1 minute'
              ELSE ((x.fecha + x.hora) AT TIME ZONE $3) - interval '20 minutes'
            END
     FROM jsonb_to_recordset($2::jsonb) AS x(
       id uuid, codigo varchar(20), especialista_id uuid, servicio_id uuid, creado_por uuid,
       paciente_nombre varchar(150), paciente_documento varchar(30), paciente_telefono varchar(30),
       paciente_email varchar(150), fecha date, hora time, duracion_minutos integer, estado text,
       notas text, motivo_cancelacion text, dias_anticipacion integer
     )`,
    [CONSULTORIO_ID, JSON.stringify(citas), ZONA],
  );

  if (plan.reservas.length) {
    await client.query(
      `INSERT INTO public.cita_insumo_reservas (
         consultorio_id, cita_id, insumo_id, cantidad, estado, created_at, updated_at
       )
       SELECT $1, x.cita_id, x.insumo_id, x.cantidad, x.estado,
              ((x.fecha + x.hora) AT TIME ZONE $3) - interval '15 minutes',
              CASE WHEN x.estado='CONSUMIDO'
                THEN ((x.fecha + x.hora) AT TIME ZONE $3) + (x.duracion_minutos + 5) * interval '1 minute'
                ELSE ((x.fecha + x.hora) AT TIME ZONE $3) - interval '5 minutes'
              END
       FROM jsonb_to_recordset($2::jsonb) AS x(
         cita_id uuid, insumo_id uuid, cantidad numeric(12,3), estado varchar(12),
         fecha date, hora time, duracion_minutos integer
       )`,
      [CONSULTORIO_ID, JSON.stringify(plan.reservas), ZONA],
    );
  }

  if (plan.movimientos.length) {
    await client.query(
      `INSERT INTO public.movimientos_insumo (
         consultorio_id, insumo_id, cita_id, tipo, cantidad, motivo, created_at
       )
       SELECT $1, x.insumo_id, x.cita_id, x.tipo, x.cantidad, x.motivo,
              ((x.fecha + x.hora) AT TIME ZONE $3) + x.ajuste_minutos * interval '1 minute'
       FROM jsonb_to_recordset($2::jsonb) AS x(
         cita_id uuid, insumo_id uuid, cantidad numeric(12,3), tipo varchar(12),
         fecha date, hora time, duracion_minutos integer, ajuste_minutos integer, motivo varchar(120)
       )`,
      [CONSULTORIO_ID, JSON.stringify(plan.movimientos), ZONA],
    );
  }

  await client.query(
    `UPDATE public.insumos AS i
     SET stock_fisico=x.stock_final, version=i.version+1, updated_at=now()
     FROM jsonb_to_recordset($2::jsonb) AS x(id uuid, stock_final numeric(12,3))
     WHERE i.consultorio_id=$1 AND i.id=x.id`,
    [CONSULTORIO_ID, JSON.stringify(plan.stockFinal)],
  );
}

async function verificarCarga(client, plan) {
  const desde = `CITA-${String(plan.primerNumero).padStart(3, '0')}`;
  const hasta = `CITA-${String(plan.ultimoNumero).padStart(3, '0')}`;
  const resumen = await client.query(
    `WITH generadas AS (
       SELECT c.* FROM public.citas c
       WHERE c.consultorio_id=$1
         AND substring(c.codigo FROM '^CITA-([0-9]+)$')::bigint BETWEEN $2 AND $3
     ), por_dia AS (
       SELECT (fecha_inicio AT TIME ZONE $4)::date AS dia, count(*)::int AS total
       FROM generadas GROUP BY 1
     )
     SELECT
       (SELECT count(*)::int FROM public.citas WHERE consultorio_id=$1) AS citas_total,
       (SELECT count(*)::int FROM generadas) AS citas_generadas,
       (SELECT count(*)::int FROM public.cita_insumo_reservas WHERE consultorio_id=$1) AS reservas_total,
       (SELECT count(*)::int FROM public.movimientos_insumo WHERE consultorio_id=$1) AS movimientos_total,
       (SELECT to_char(min(fecha_inicio AT TIME ZONE $4), 'YYYY-MM-DD HH24:MI') FROM generadas) AS primera_cita_local,
       (SELECT to_char(max(fecha_fin AT TIME ZONE $4), 'YYYY-MM-DD HH24:MI') FROM generadas) AS ultima_cita_local,
       (SELECT bool_and(fecha_inicio < date_trunc('day', now() AT TIME ZONE $4) AT TIME ZONE $4
                         AND fecha_fin < date_trunc('day', now() AT TIME ZONE $4) AT TIME ZONE $4)
          FROM generadas) AS todo_antes_de_hoy,
       (SELECT min(total) FROM por_dia) AS min_citas_dia,
       (SELECT round(avg(total)::numeric,2) FROM por_dia) AS promedio_citas_dia,
       (SELECT max(total) FROM por_dia) AS max_citas_dia,
       (SELECT count(*)::int FROM por_dia) AS dias_con_citas,
       (SELECT json_object_agg(estado, total) FROM (
          SELECT estado::text estado,count(*)::int total FROM generadas GROUP BY estado ORDER BY estado
        ) s) AS por_estado,
       (SELECT count(*)::int FROM public.cita_insumo_reservas WHERE consultorio_id=$1 AND estado='COMPROMETIDO') AS reservas_activas,
       (SELECT count(*)::int FROM public.insumos WHERE consultorio_id=$1 AND (stock_comprometido<>0 OR stock_fisico<0)) AS stocks_invalidos,
       (SELECT count(*)::int FROM public.citas a JOIN public.citas b
          ON a.consultorio_id=b.consultorio_id AND a.especialista_id=b.especialista_id AND a.id<b.id
         AND tstzrange(a.fecha_inicio,a.fecha_fin,'[)') && tstzrange(b.fecha_inicio,b.fecha_fin,'[)')
         WHERE a.consultorio_id=$1) AS solapamientos,
       (SELECT count(*)::int FROM generadas c
          JOIN public.especialistas e ON e.consultorio_id=c.consultorio_id AND e.id=c.especialista_id
         WHERE NOT ((e.horario_laboral->'dias') @> jsonb_build_array(EXTRACT(ISODOW FROM (c.fecha_inicio AT TIME ZONE $4))::int))
            OR (c.fecha_inicio AT TIME ZONE $4)::time < (e.horario_laboral->>'inicio')::time
            OR (c.fecha_fin AT TIME ZONE $4)::time > (e.horario_laboral->>'fin')::time) AS horarios_invalidos,
       (SELECT count(*)::int FROM (
          SELECT d.dia, requerido.codigo
          FROM (SELECT DISTINCT dia FROM por_dia) d
          CROSS JOIN unnest($5::text[]) AS requerido(codigo)
          WHERE NOT EXISTS (
            SELECT 1 FROM generadas c JOIN public.servicios s ON s.consultorio_id=c.consultorio_id AND s.id=c.servicio_id
            WHERE (c.fecha_inicio AT TIME ZONE $4)::date=d.dia AND s.codigo=requerido.codigo
          )
        ) faltantes) AS servicios_faltantes_por_dia` ,
    [CONSULTORIO_ID, plan.primerNumero, plan.ultimoNumero, ZONA, CODIGOS_SERVICIO],
  );
  const inventario = await client.query(
    `SELECT sku, stock_fisico::text, stock_comprometido::text, stock_minimo::text
     FROM public.insumos WHERE consultorio_id=$1 ORDER BY sku`,
    [CONSULTORIO_ID],
  );
  const secuencia = await client.query('SELECT last_value::bigint, is_called FROM public.citas_codigo_seq');
  const maxima = await client.query(
    `SELECT max(substring(codigo FROM '^CITA-([0-9]+)$')::bigint)::bigint AS max_codigo
     FROM public.citas WHERE consultorio_id=$1`,
    [CONSULTORIO_ID],
  );

  const r = resumen.rows[0];
  const estados = r.por_estado ?? {};
  if (r.citas_generadas !== 1050 || r.dias_con_citas !== DIAS_LABORABLES
      || r.min_citas_dia !== 7 || r.max_citas_dia !== 7 || r.todo_antes_de_hoy !== true
      || Number(estados.COMPLETADA) !== 840 || Number(estados.CANCELADA) !== 210
      || Object.keys(estados).length !== 2 || r.horarios_invalidos !== 0 || r.servicios_faltantes_por_dia !== 0) {
    throw new Error(`Verificación de citas no aprobada: ${JSON.stringify(r)}`);
  }
  if (r.reservas_activas !== 0 || r.stocks_invalidos !== 0 || r.solapamientos !== 0) {
    throw new Error(`Verificación de inventario/agenda no aprobada: ${JSON.stringify(r)}`);
  }
  if (Number(secuencia.rows[0].last_value) !== plan.ultimoNumero || secuencia.rows[0].is_called !== true
      || Number(maxima.rows[0].max_codigo) !== plan.ultimoNumero) {
    throw new Error('citas_codigo_seq no quedó sincronizada con el último código generado.');
  }
  return {
    rango_codigos: { primero: desde, ultimo: hasta },
    resumen: r,
    inventario: inventario.rows,
    secuencia: { ...secuencia.rows[0], max_codigo: maxima.rows[0].max_codigo },
  };
}

async function sincronizarSecuencia(client, contexto, plan) {
  const primerValorPendiente = contexto.secuenciaLlamada ? contexto.secuenciaAnterior + 1 : 1;
  const cantidad = plan.ultimoNumero - primerValorPendiente + 1;
  if (cantidad < 1) throw new Error('La secuencia quedó por delante del rango de códigos generado.');
  const resultado = await client.query(
    `SELECT nextval('public.citas_codigo_seq')::bigint AS numero
     FROM generate_series(1, $1::bigint)`,
    [cantidad],
  );
  if (Number(resultado.rows.at(-1)?.numero) !== plan.ultimoNumero) {
    throw new Error('No se pudo sincronizar citas_codigo_seq con los códigos insertados.');
  }
}

async function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) return mostrarAyuda();
  const aplicar = process.argv.includes('--apply');
  const verificar = process.argv.includes('--verify');
  if (aplicar && verificar) throw new Error('Usa --apply o --verify, pero no ambos.');
  const connectionString = verificarDestinoLocal();
  const pool = new Pool({ connectionString, max: 1, application_name: 'citamed-seed-demo-historico-local' });

  try {
    const client = await pool.connect();
    let plan;
    let contexto;
    let confirmado = false;
    try {
      const identidad = await verificarEsquemaYConexion(client);
      await client.query(aplicar ? 'BEGIN ISOLATION LEVEL SERIALIZABLE' : 'BEGIN READ ONLY');
      await client.query("SELECT set_config('app.current_consultorio_id', $1, true)", [CONSULTORIO_ID]);

      if (verificar) {
        const marcador = await client.query(
          `SELECT count(*)::int AS total,
                  min(substring(codigo FROM '^CITA-([0-9]+)$')::bigint)::bigint AS primero,
                  max(substring(codigo FROM '^CITA-([0-9]+)$')::bigint)::bigint AS ultimo
           FROM public.citas
           WHERE consultorio_id=$1 AND paciente_email LIKE $2`,
          [CONSULTORIO_ID, `${MARCA_EMAIL}%@example.test`],
        );
        if (marcador.rows[0].total !== 1050) {
          throw new Error(`Se esperaban 1.050 citas de esta carga y se encontraron ${marcador.rows[0].total}.`);
        }
        const rango = {
          primerNumero: Number(marcador.rows[0].primero),
          ultimoNumero: Number(marcador.rows[0].ultimo),
        };
        const verificacion = await verificarCarga(client, rango);
        await client.query('ROLLBACK');
        console.log(JSON.stringify({
          modo: 'verificación de solo lectura',
          base_local: { contenedor: CONTAINER, base: DATABASE, usuario: identidad.current_user, servidor: identidad.servidor },
          codigos: verificacion.rango_codigos,
          verificaciones: verificacion,
        }, null, 2));
        return;
      }

      if (aplicar) {
        await client.query("SELECT pg_advisory_xact_lock(hashtext('citamed.seed-demo-1000-citas'), hashtext($1))", [CONSULTORIO_ID]);
        await client.query('LOCK TABLE public.citas, public.insumos, public.cita_insumo_reservas, public.movimientos_insumo IN SHARE ROW EXCLUSIVE MODE');
      }

      contexto = await prepararContexto(client);
      plan = construirPlan(contexto);
      if (plan.fechas.at(-1) >= plan.hoy || plan.fechas.length !== DIAS_LABORABLES) {
        throw new Error('El rango calculado no contiene exactamente 150 días laborables anteriores a hoy.');
      }

      if (aplicar) {
        await insertarPlan(client, contexto, plan);
        await sincronizarSecuencia(client, contexto, plan);
        const preCommit = await verificarCarga(client, plan);
        await client.query('COMMIT');
        confirmado = true;
        // set_config(..., true) es local a la transacción; volver a establecerlo
        // para que RLS permita verificar las filas después del commit.
        await client.query('BEGIN READ ONLY');
        await client.query("SELECT set_config('app.current_consultorio_id', $1, true)", [CONSULTORIO_ID]);
        const postCommit = await verificarCarga(client, plan);
        await client.query('ROLLBACK');
        console.log(JSON.stringify({
          modo: 'aplicado',
          base_local: { contenedor: CONTAINER, base: DATABASE, usuario: identidad.current_user, servidor: identidad.servidor },
          rango_fechas: { desde: plan.fechas[0], hasta: plan.fechas.at(-1), dias_laborables: plan.fechas.length },
          codigos: postCommit.rango_codigos,
          citas_por_servicio: Object.fromEntries(CODIGOS_SERVICIO.map((codigo) => [codigo, plan.citas.filter((x) => x.servicioCodigo === codigo).length])),
          citas_por_estado: postCommit.resumen.por_estado,
          reservas_insertadas: plan.reservas.length,
          movimientos_insertados: plan.movimientos.length,
          reposiciones_mensuales: plan.movimientosReposicion.length,
          consumo_historico: plan.consumoTotal,
          verificaciones: postCommit,
          secuencia_actualizada: true,
          pre_commit: preCommit.resumen,
        }, null, 2));
      } else {
        await client.query('ROLLBACK');
        const estados = {
          COMPLETADA: plan.citas.filter((x) => x.estado === 'COMPLETADA').length,
          CANCELADA: plan.citas.filter((x) => x.estado === 'CANCELADA').length,
        };
        console.log(JSON.stringify({
          modo: 'dry-run (sin escrituras)',
          base_local: { contenedor: CONTAINER, base: DATABASE, usuario: identidad.current_user, servidor: identidad.servidor },
          rango_fechas: { desde: plan.fechas[0], hasta: plan.fechas.at(-1), dias_laborables: plan.fechas.length },
          citas: plan.citas.length,
          citas_por_dia: CITAS_POR_DIA,
          codigos: { primero: `CITA-${String(plan.primerNumero).padStart(3, '0')}`, ultimo: `CITA-${String(plan.ultimoNumero).padStart(3, '0')}` },
          citas_por_servicio: Object.fromEntries(CODIGOS_SERVICIO.map((codigo) => [codigo, plan.citas.filter((x) => x.servicioCodigo === codigo).length])),
          citas_por_estado: estados,
          reservas: plan.reservas.length,
          movimientos: plan.movimientos.length,
          reposiciones_mensuales: plan.movimientosReposicion.length,
          consumo_historico: plan.consumoTotal,
          saldo_final_proyectado: plan.stockFinal,
        }, null, 2));
      }
    } catch (error) {
      if (!confirmado) {
        try { await client.query('ROLLBACK'); } catch { /* puede no haber transacción */ }
      } else {
        try { await client.query('ROLLBACK'); } catch { /* comprobación posterior ya finalizada */ }
      }
      throw error;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(`Carga detenida: ${error.message}`);
  process.exitCode = 1;
});
