import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const apiDirectory = resolve(scriptDirectory, '..');
const repositoryDirectory = resolve(apiDirectory, '../..');
const composeFile = resolve(
  repositoryDirectory,
  'infra/docker/docker-compose.test.yml',
);

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: repositoryDirectory,
    stdio: 'inherit',
    ...options,
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

const compose = (args) =>
  run('docker', ['compose', '-f', composeFile, ...args]);

let exitCode = 1;
let composeStarted = false;
try {
  composeStarted = true;
  exitCode = compose(['up', '-d', '--wait', '--wait-timeout', '90']);
  if (exitCode !== 0) {
    compose(['logs', '--no-color', 'postgres-test', 'redis-test', 'minio-test']);
  }
  if (exitCode === 0) {
    exitCode = run(
      process.execPath,
      [
        resolve(apiDirectory, 'node_modules/vitest/vitest.mjs'),
        'run',
        '--config',
        resolve(apiDirectory, 'vitest.integration.config.mts'),
      ],
      {
        cwd: apiDirectory,
        env: {
          ...process.env,
          DATABASE_URL:
            'postgresql://agenda_app:t17_app_password@localhost:55432/agenda2_t17_test',
          AUTH_DATABASE_URL:
            'postgresql://agenda_auth:t17_auth_password@localhost:55432/agenda2_t17_test',
          REDIS_URL: 'redis://:t17_redis_password@localhost:56379',
          MINIO_ENDPOINT: 'http://localhost:59000',
          MINIO_ACCESS_KEY: 't17_minio_admin',
          MINIO_SECRET_KEY: 't17_minio_secret',
          MINIO_BUCKET: 'agenda2-t17-test',
          AUTH_LOGIN_RATE_LIMIT_MAX: '5',
          JWT_SECRET: 't17-integration-test-secret-only',
        },
      },
    );
  }
} finally {
  if (composeStarted) {
    const cleanupCode = compose(['down', '--volumes', '--remove-orphans']);
    if (cleanupCode !== 0 && exitCode === 0) exitCode = cleanupCode;
  }
}

process.exitCode = exitCode;
