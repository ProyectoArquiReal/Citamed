# Citamed — Contexto de Proyecto e Integraciones

Este archivo define el vínculo del repositorio **Citamed** con **Jira**, **Confluence** y **GitHub** para que Antigravity (y cualquier agente en este workspace) pueda visualizar e interactuar automáticamente con tareas, documentación, Pull Requests y READMEs.

## 1. Atlassian (Jira y Confluence)

- **Sitio:** `https://uce-team-zvbuh0am.atlassian.net`
- **Cloud ID:** `1b7a6a66-a62d-4772-b1a2-2ec9da1a7bbe`
- **Perfil CLI (`twg`):** `citamed`
- **Uso obligatorio en comandos `twg`:** establecer `TWG_AGENT_DEFAULTS=1` y pasar siempre `-p citamed` (para no mezclar con otros sitios Atlassian configurados en el equipo).

### Jira — Agendamiento de Citas Médicas
- **Proyecto:** Agendamiento de Citas Médicas
- **Clave:** `ACM`
- **ID:** `10035`
- **URL:** `https://uce-team-zvbuh0am.atlassian.net/jira/software/projects/ACM`

Comandos habituales:
- Listar/buscar tareas con JQL: `twg -p citamed jira workitem query --jql "project = ACM ORDER BY updated DESC" -o json`
- Ver detalle de una tarea: `twg -p citamed jira workitem get ACM-<N> -o json`
- Crear, actualizar, comentar o transicionar tareas: consultar `twg help jira workitem` antes de ejecutar escrituras.

### Confluence — Agendamiento de Citas Médicas
- **Espacio:** Agendamiento de Citas Médicas
- **Clave:** `ADCM`
- **Space ID:** `9437205`
- **Homepage ID:** `9437381`
- **URL:** `https://uce-team-zvbuh0am.atlassian.net/wiki/spaces/ADCM`

Comandos habituales:
- Listar páginas del espacio: `twg -p citamed confluence content list --space ADCM -o json`
- Leer una página: `twg -p citamed confluence content get <page-id> -o json`
- Crear, editar o comentar páginas: consultar `twg help confluence content` antes de ejecutar escrituras.

## 2. GitHub (PRs, Ramas y READMEs)

- **Repositorio:** `ProyectoArquiReal/Citamed`
- **URL:** `https://github.com/ProyectoArquiReal/Citamed`
- **Rama principal:** `main`
- **CLI:** `gh` (usar `-R ProyectoArquiReal/Citamed` si es necesario).

Comandos habituales:
- Listar PRs: `gh pr list -R ProyectoArquiReal/Citamed --state open`
- Ver detalle o diff de una PR: `gh pr view <num> -R ProyectoArquiReal/Citamed` / `gh pr diff <num> -R ProyectoArquiReal/Citamed`
- Comentar/revisar/crear PRs: `gh pr comment`, `gh pr review`, `gh pr create`

### Convención de trazabilidad Jira ↔ GitHub
- **Ramas:** `feature/ACM-<N>-descripcion-corta`
- **Commits / PRs:** `feat(ACM-<N>): descripción` (incluir siempre la clave `ACM-<N>` para vincular con Jira).

## 3. Reglas de seguridad para interacciones
- **Lectura libre:** se puede consultar Jira, Confluence y GitHub libremente para responder preguntas, auditar PRs o contrastar requisitos.
- **Confirmación antes de escribir:** antes de crear/modificar/eliminar tareas en Jira, editar páginas en Confluence o publicar comentarios/merges en PRs de GitHub, confirmar la acción con el usuario (salvo que el usuario haya pedido explícitamente ejecutar esa escritura).
- **Credenciales:** nunca guardar tokens ni contraseñas en el repositorio.
