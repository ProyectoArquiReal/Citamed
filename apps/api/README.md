# Arquitectura de la API

La API se organiza como un monolito modular. Cada contexto de negocio vive bajo `src/modules/<contexto>` y separa sus reglas, casos de uso y adaptadores:

- `domain/`: entidades, objetos de valor, errores e interfaces de repositorio. No depende de NestJS ni de PostgreSQL.
- `application/`: casos de uso y DTO sin dependencias de infraestructura.
- `infrastructure/http/`: controladores y DTO de entrada. Los controladores traducen HTTP a llamadas de aplicación.
- `infrastructure/postgres/`: implementaciones de repositorio y todo el SQL. Los módulos de Nest que conectan puertos y adaptadores también viven en `infrastructure/`.

Los contextos actuales son `auth` (acceso), `citas` (agendamiento), `catalogo` y `health` (comprobación técnica). En Agendamiento, `Cita` es el agregado principal y `EstadoCita`, `CodigoCita` y `RangoHorario` son objetos de valor. `Servicio` usa `TipoServicio`; Acceso modela al operador como `Usuario`.

Los casos de uso mantienen los verbos del lenguaje ubicuo: `ReservarCitaUseCase`, `CambiarEstadoCitaUseCase`, `ListarServiciosUseCase` y `ListarEspecialistasUseCase`. El adaptador de acceso traduce el rol persistido `RECEPCIONISTA` al nombre oficial `RECEPCION`. `shared/` contiene infraestructura transversal, como los pools PostgreSQL, la autenticación JWT y el filtro HTTP de errores de aplicación y dominio.

Los errores de dominio se propagan desde los casos de uso y `ApiExceptionFilter` los traduce a respuestas HTTP; por ejemplo, `HorarioSolapadoError` y `TransicionEstadoInvalidaError` se convierten en `409`.

Las operaciones con datos de un consultorio usan `DatabaseService.withTenantTx`, que inicia la transacción y fija el contexto de RLS antes de ejecutar el repositorio. Las interfaces de dominio exponen el límite transaccional sin exponer `PoolClient` ni tipos de NestJS.
