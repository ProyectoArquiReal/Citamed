# Persistencia poliglota del backend

Los casos de uso y puertos viven en `application/`; adaptadores NestJS, Redis, MinIO y PostgreSQL viven en `infrastructure/`. Los archivos de `domain/` conservan entidades y contratos puros, sin dependencias de NestJS ni `pg`.

## Redis

`GET /api/servicios` y `GET /api/especialistas` cachean sus resultados por `consultorioId` con un TTL de 60 segundos. El login usa una ventana fija atómica en Redis para admitir cinco intentos por correo cada 15 minutos; el contador se borra después de una autenticación correcta. Las claves de login contienen un SHA-256 del correo normalizado, no el correo sin procesar. Si Redis no está configurado o no responde, la caché se omite y el rate limit funciona en memoria dentro de ese proceso.

La configuración es `REDIS_URL`, `AUTH_LOGIN_RATE_LIMIT_MAX` y `AUTH_LOGIN_RATE_LIMIT_WINDOW_SECONDS`. Docker Compose local publica Redis solo en `127.0.0.1:6379`; producción lo mantiene dentro de la red privada de Compose.

## MinIO / S3-compatible

`POST /api/citas/:id/adjunto` acepta un PDF en el campo multipart `archivo` (máximo 10 MB), verifica MIME y firma `%PDF-`, lo guarda bajo una clave aleatoria por consultorio y cita y responde con esa clave más la ruta de descarga. `GET /api/citas/:id/adjunto` verifica el tenant en PostgreSQL y transmite el objeto desde el servicio S3-compatible. En PostgreSQL se guarda únicamente `citas.adjunto_objeto_key`; el binario permanece en el bucket privado. Si se reemplaza un archivo, el objeto anterior se elimina después de confirmar la nueva clave SQL.

Configura `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY` y `MINIO_BUCKET`. El adaptador usa el SDK MinIO compatible con S3 y crea el bucket al primer upload si todavía no existe. Los Compose usan Silo, un fork compatible con MinIO/S3; la API puede conectarse también a un servicio MinIO u otro endpoint S3 compatible.

## Búsqueda full-text: PostgreSQL FTS

`GET /api/busqueda?q=...` busca códigos `CITA-XXX` con comparación exacta insensible a mayúsculas y texto de paciente con `plainto_tsquery('spanish', ...)`. La migración `0005_persistencia_poliglota.sql` crea el índice GIN sobre el mismo `to_tsvector('spanish', ...)` y un índice B-tree sobre `lower(codigo)`. La búsqueda se ejecuta dentro del contexto RLS del consultorio y devuelve como máximo 50 citas.

Esta release consulta PostgreSQL FTS y no requiere Elasticsearch. El perfil Docker `search` conserva una instancia opcional; activarlo no cambia el motor del endpoint. Si el volumen local de PostgreSQL ya existía, aplica la migración `0005` una vez antes de llamar a la búsqueda.
