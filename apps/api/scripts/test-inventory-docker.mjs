import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const apiDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(apiDir, '../..');
const composeFile = resolve(repoRoot, 'infra/docker/docker-compose.inventory-test.yml');
const project = 'citamed-inventory-test';
const consultorioId = '01935a00-0000-7000-8000-000000000001';

function run(command, args, cwd = repoRoot, env = process.env) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    stdio: 'inherit',
    windowsHide: true,
  });
  return result.status ?? 1;
}

function compose(args) {
  return run('docker', ['compose', '-p', project, '-f', composeFile, ...args]);
}

function composeCapture(args) {
  const result = spawnSync(
    'docker',
    ['compose', '-p', project, '-f', composeFile, ...args],
    { cwd: repoRoot, encoding: 'utf8', windowsHide: true },
  );
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

async function esperarSeedInicializado() {
  const consulta = `SELECT
    (SELECT COUNT(*) FROM insumos WHERE consultorio_id = '${consultorioId}') = 14
    AND (SELECT COUNT(*) FROM receta_items WHERE consultorio_id = '${consultorioId}') = 14
    AND (SELECT COUNT(*) FROM citas WHERE consultorio_id = '${consultorioId}') = 12`;

  for (let intento = 0; intento < 60; intento += 1) {
    const resultado = composeCapture([
      'exec', '-T', 'postgres', 'psql', '-qAt', '-v', 'ON_ERROR_STOP=1',
      '-U', 'postgres', '-d', 'citamed_inventory_test', '-c', consulta,
    ]);
    if (resultado.status === 0 && resultado.stdout.trim() === 't') return true;
    await new Promise((resolveWait) => setTimeout(resolveWait, 1000));
  }
  return false;
}

function obtenerSnapshotSeed() {
  const consulta = `SELECT jsonb_build_object(
    'stock', COALESCE((
      SELECT jsonb_agg(jsonb_build_array(id, stock_fisico, stock_comprometido) ORDER BY id)
      FROM insumos WHERE consultorio_id = '${consultorioId}'
    ), '[]'::jsonb),
    'citas', COALESCE((
      SELECT jsonb_agg(jsonb_build_array(id, especialista_id, servicio_id, fecha_inicio, fecha_fin, estado) ORDER BY id)
      FROM citas WHERE consultorio_id = '${consultorioId}'
    ), '[]'::jsonb),
    'reservas', COALESCE((
      SELECT jsonb_agg(jsonb_build_array(id, cita_id, insumo_id, cantidad, estado) ORDER BY cita_id, insumo_id)
      FROM cita_insumo_reservas WHERE consultorio_id = '${consultorioId}'
    ), '[]'::jsonb),
    'movimientos', COALESCE((
      SELECT jsonb_agg(jsonb_build_array(id, insumo_id, cita_id, tipo, cantidad, motivo) ORDER BY id)
      FROM movimientos_insumo WHERE consultorio_id = '${consultorioId}'
    ), '[]'::jsonb),
    'recetas', COALESCE((
      SELECT jsonb_agg(jsonb_build_array(servicio_id, insumo_id, cantidad_requerida, es_obligatorio) ORDER BY servicio_id, insumo_id)
      FROM receta_items WHERE consultorio_id = '${consultorioId}'
    ), '[]'::jsonb)
  )::text`;
  const resultado = composeCapture([
    'exec', '-T', 'postgres', 'psql', '-qAt', '-v', 'ON_ERROR_STOP=1',
    '-U', 'postgres', '-d', 'citamed_inventory_test', '-c', consulta,
  ]);
  if (resultado.status !== 0) {
    console.error(resultado.stderr || 'No se pudo obtener el snapshot de idempotencia.');
    return undefined;
  }
  return resultado.stdout.trim();
}

let exitCode = 0;
let started = false;
let snapshotAntes;
try {
  exitCode = compose(['up', '-d', '--wait', '--wait-timeout', '120']);
  started = exitCode === 0;
  if (exitCode !== 0) {
    console.error('\nNo se pudo iniciar PostgreSQL de integración. Revisando logs del servicio:');
    compose(['logs', '--no-color', 'postgres']);
    process.exitCode = exitCode;
  } else {
    console.log('\nEsperando a que las migraciones y el seed inicial terminen...');
    const seedListo = await esperarSeedInicializado();
    if (!seedListo) {
      console.error('PostgreSQL no terminó de aplicar las migraciones y el seed.');
      compose(['logs', '--no-color', 'postgres']);
      exitCode = 1;
      process.exitCode = exitCode;
    }
  }
  if (exitCode === 0) {
    snapshotAntes = obtenerSnapshotSeed();
    if (!snapshotAntes) {
      exitCode = 1;
      process.exitCode = exitCode;
    }
  }
  if (exitCode === 0) {
    console.log('\nReejecutando seed.sql para comprobar que no duplica insumos ni recetas...');
    exitCode = compose([
      'exec', '-T', 'postgres', 'psql', '-v', 'ON_ERROR_STOP=1',
      '-U', 'postgres', '-d', 'citamed_inventory_test', '-f', '/seeds/seed.sql',
    ]);
    if (exitCode === 0) {
      const snapshotDespues = obtenerSnapshotSeed();
      if (snapshotDespues !== snapshotAntes) {
        console.error('\nEl snapshot agregado cambió al reejecutar seed.sql.');
        exitCode = 1;
      } else {
        console.log('\nSnapshot estable: stock, citas, reservas, movimientos y recetas no cambiaron.');
      }
    }
    if (exitCode === 0) {
      console.log('\nConteos persistidos después de ejecutar el seed dos veces:');
      exitCode = compose([
        'exec', '-T', 'postgres', 'psql', '-U', 'postgres',
        '-d', 'citamed_inventory_test', '-c',
        "SELECT 'insumos=' || COUNT(*) FROM insumos; SELECT 'receta_items=' || COUNT(*) FROM receta_items;",
      ]);
    }
    if (exitCode === 0) {
      const env = {
        ...process.env,
        DATABASE_URL: 'postgres://agenda_app:inventory_test_app_password@127.0.0.1:55433/citamed_inventory_test',
        AUTH_DATABASE_URL: 'postgres://agenda_auth:inventory_test_auth_password@127.0.0.1:55433/citamed_inventory_test',
        JWT_SECRET: 'inventory-integration-test-secret-long-enough-for-jwt-signing',
        NODE_ENV: 'test',
      };
      console.log('\nEjecutando integración HTTP y de persistencia con Vitest...');
      exitCode = run(
        process.execPath,
        ['node_modules/vitest/vitest.mjs', 'run', '--config', 'vitest.inventory.config.mts'],
        apiDir,
        env,
      );
    }
    process.exitCode = exitCode;
  }
} finally {
  if (started || exitCode !== 0) {
    console.log('\nEliminando el contenedor y volumen aislados de pruebas...');
    const cleanupCode = compose(['down', '--volumes', '--remove-orphans']);
    if (cleanupCode !== 0 && exitCode === 0) process.exitCode = cleanupCode;
  }
}
