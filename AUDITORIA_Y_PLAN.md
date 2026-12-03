# Auditoría técnica y estado del plan

## Alcance implementado en el repositorio

- **Acceso:** Supabase Auth con correo/contraseña, recuperación y cambio de contraseña, perfiles activos y roles `admin`, `coordinador` y `aplicador`. No hay registro público.
- **Catálogo:** SISPAR, ALMERA y Mesa de Servicio con guías por rol. Las guías y sus pasos iniciales están marcados como pendientes de validación; no son instrucciones operativas aprobadas.
- **Equipos y asignaciones:** equipos separados ATAL (Lenguaje) y ATM (Matemáticas), miembros por usuario, rutas con equipo asociado y RPC segura para que coordinadores asignen rutas dentro de su propio equipo.
- **Experiencia de aprendizaje:** carruseles, navegación secuencial, progreso global y por programa, reproductor reanudable y regla del 90 %.
- **Administración:** CRUD de programas/guías, carga de video, cuentas/roles/equipos/rutas y seguimiento con filtros por equipo/programa y CSV. La creación y recuperación de cuentas usa `supabase/functions/manage-users`.
- **Actividad:** registro de ingreso y seguimiento por usuario/guía. Los coordinadores consultan únicamente integrantes de equipos asignados y no pueden administrar contenido ni cuentas.
- **Datos demo:** modo local con cuentas ficticias solo durante desarrollo; no se incluye en el build productivo.

## Alineación de rutas solicitadas

- **SISPAR – Aplicador:** aplicar instrumentos, liberar capturas, agenda, novedades y no asistencia.
- **SISPAR – Coordinador:** rutas de aplicador más gestión operativa, aplicaciones y equipo de jornada de campo.
- **ALMERA:** sincronización, muestras, instrumentos, caché/conexión/sesión, portal web, edición/modo lectura, descarga, filtros/orden/selección.
- **Mesa de Servicio:** solicitar apoyo, precarga de estudiantes y ajustes de muestras.

Estas rutas son capacitación dentro del portal. No se implementan las operaciones de SISPAR o ALMERA. Los procedimientos y videos deben ser entregados y aprobados por los responsables correspondientes.

## Verificación realizada

- `npm run build`: TypeScript y compilación Vite completados correctamente después de los cambios actuales.
- Catálogo de guías mock y semillas SQL coinciden en identificadores, roles y las tres aplicaciones.
- El script SQL y la Edge Function **no** se han aplicado/probado contra un proyecto Supabase. Requieren revisión en staging; no hay credenciales ni proyecto vinculados.
- No se ha desplegado `manage-users`, ejecutado pruebas de RLS ni realizado el piloto. SQL, cliente y función contemplan `cpdcaldas.org`, `fundacionluker.org.co`, `funluker.org`, `funluker.org.co` y `gmail.com` temporalmente; la configuración debe probarse en staging.

## Riesgos y pendientes antes del piloto/lanzamiento

1. **Entorno Supabase:** confirmar dominio corporativo, respaldar, ejecutar `supabase/setup.sql` en staging y comprobar migraciones, RLS, triggers, Storage y creación del primer administrador.
2. **Función administrativa:** configurar `APP_BASE_URL` y `CORPORATE_DOMAINS` como secretos, comprobar que el entorno de la Edge Function dispone de las variables Supabase requeridas, desplegar y probar creación/edición/desactivación/recuperación con cuentas no productivas de los dominios permitidos.
3. **Pruebas por rol:** verificar que ATAL/ATM separan integrantes, un coordinador no lista ni asigna en el otro equipo y un administrador puede filtrar reportes por equipo. Probar también usuarios inactivos, videos privados, avance y reportes.
4. **Avance:** la regla del 90 % y el desbloqueo son verificables en el flujo, pero el cliente informa la posición de reproducción. No es evidencia inviolable de que una persona vio el contenido.
5. **Videos y privacidad:** validar guiones, datos ficticios (especialmente SISPAR), duración de 5–10 minutos y privacidad del proveedor. Los enlaces no listados pueden compartirse fuera del portal.
6. **Cumplimiento y operación:** obtener aprobación jurídica del aviso de Ley 1581, realizar prueba responsive/piloto con 3–5 personas, corregir hallazgos, preparar el manual y monitorear el despliegue.

No ejecutar el SQL en producción ni cargar datos personales reales hasta completar las validaciones anteriores.
