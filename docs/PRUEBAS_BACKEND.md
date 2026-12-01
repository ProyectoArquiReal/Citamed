# Pruebas automatizadas del backend

La suite unitaria usa Vitest para reglas de dominio, casos de uso, puertos, repositorios y controladores. `npm run test:coverage` genera `apps/api/coverage/lcov.info` con umbral mínimo de 80% de líneas en el alcance configurado. La suite de integración también usa Vitest y Supertest contra PostgreSQL 16, Redis y almacenamiento S3 compatible desechables; PostgreSQL aplica todas las migraciones y el seed.

Desde `apps/api`:

```bash
npm ci
npm test
npm run test:coverage
npm run test:integration:docker
```

`test:integration:docker` levanta los servicios aislados de `infra/docker/docker-compose.test.yml`. Comprueba las diez reservas simultáneas (`1 × 201`, `9 × 409`), la búsqueda de la cita por código, la carga/descarga de un PDF en almacenamiento compatible con MinIO y el límite atómico de login en Redis. Al terminar, baja los contenedores y elimina exclusivamente los volúmenes de prueba.

Se requiere Docker Compose y los puertos locales `55432`, `56379`, `59000` y `59001` disponibles. El comando no requiere credenciales del entorno de desarrollo. Para apuntar `npm run test:integration` a servicios propios, configura `DATABASE_URL`, `AUTH_DATABASE_URL`, `REDIS_URL`, `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET` y `JWT_SECRET`; PostgreSQL debe tener las migraciones y semillas del repositorio.
