import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const apiDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(apiDir, '../..');
const composeFile = resolve(repoRoot, 'infra/docker/docker-compose.inventory-test.yml');
const project = 'citamed-inventory-test';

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

let exitCode = 0;
let started = false;
try {
  exitCode = compose(['up', '-d', '--wait', '--wait-timeout', '120']);
  started = exitCode === 0;
  if (exitCode !== 0) {
    console.error('\nNo se pudo iniciar PostgreSQL de integración. Revisando logs del servicio:');
    compose(['logs', '--no-color', 'postgres']);
    process.exitCode = exitCode;
  } else {
    console.log('\nReejecutando seed.sql para comprobar que no duplica insumos ni recetas...');
    exitCode = compose([
      'exec', '-T', 'postgres', 'psql', '-v', 'ON_ERROR_STOP=1',
      '-U', 'postgres', '-d', 'citamed_inventory_test', '-f', '/seeds/seed.sql',
    ]);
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
