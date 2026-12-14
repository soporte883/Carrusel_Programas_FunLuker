# Centro de capacitación · Fundación Luker

Portal responsive de formación construido con React, TypeScript, Vite y Supabase. Presenta únicamente SISPAR, ALMERA y Mesa de Servicio mediante carruseles de programas y guías.

> Este portal enseña a usar esos sistemas; no reemplaza ni implementa sus funciones operativas.

## Funcionalidad implementada

- Inicio/cierre de sesión por correo y contraseña, recuperación y cambio de contraseña con Supabase Auth. No hay autorregistro desde el portal.
- Roles `admin`, `coordinador` y `aplicador`; equipos ATAL (Lenguaje) y ATM (Matemáticas) como membresías, no como programas visibles; rutas asignadas y protegidas por RLS.
- Catálogo y progreso compartidos desde Supabase cuando está configurado; demo local sin Supabase solo para desarrollo.
- Guías secuenciales: la siguiente guía se desbloquea al completar la anterior. Sin cuestionario, se completa al registrar al menos el 90 % del video; si la guía tiene preguntas, requiere además aprobar la comprobación.
- Comprobación opcional de 1–2 preguntas por guía: se habilita tras ver el 90 % del video, aprueba con al menos una respuesta correcta y permite intentos ilimitados. Las respuestas correctas se guardan en una tabla privada y se validan en una función SQL; el catálogo solo entrega preguntas y opciones.
- Administración de aplicaciones, guías, pasos, preguntas de comprensión, publicación y videos. Los videos pueden subirse al bucket privado `videos` (MP4/WebM hasta 50 MB) o enlazarse desde YouTube, Vimeo o una URL HTTPS MP4/WebM.
- Administración de cuentas, roles, equipos, rutas, activación y recuperación de contraseña mediante la Edge Function `manage-users`.
- Los coordinadores gestionan aplicadores y rutas solo dentro de sus equipos autorizados.
- Seguimiento por usuario/guía, filtros por equipo/programa, última actividad y descarga CSV compatible con Excel.
- Auditoría de inicio/reanudación/cierre de sesión y descarga de reportes. Los administradores ven todos los eventos; los coordinadores solo los de personas de sus equipos. El historial no incluye contraseñas ni posiciones de video.
- RLS en Supabase para perfiles, catálogo, asignaciones, progreso, actividad y archivos privados.

El catálogo visible contiene solo SISPAR, ALMERA y Mesa de Servicio. SISPAR y Mesa de Servicio muestran las mismas guías a ambos equipos; ALMERA puede tener guías comunes y otras limitadas a ATAL o ATM. Los nombres de los equipos no aparecen como aplicaciones separadas.

## Roles y rutas

- **Aplicador:** guías de SISPAR, ALMERA y Mesa de Servicio que tenga asignadas.
- **Coordinador:** puede asignar rutas a aplicadores activos que pertenezcan a sus equipos. Solo puede asignar aplicaciones que el administrador también le haya asignado; el seguimiento queda limitado a sus equipos.
- **Administrador:** acceso al catálogo, todas las rutas, usuarios, asignaciones y reportes.

Los permisos efectivos están en RLS y en una RPC validada en servidor, no solo en la interfaz. En Usuarios y aplicaciones el administrador asigna equipos y aplicaciones por separado. Para que un coordinador gestione aplicadores debe asignarle al menos un equipo y las aplicaciones que puede administrar. En el gestor de contenido, una guía sin equipos seleccionados es común; una guía con ATAL o ATM seleccionado solo aparece a personas de ese equipo.

La carga masiva acepta archivos `.xlsx` de hasta 100 personas y 5 MB. Cada fila debe incluir nombre, correo, rol (`aplicador` o `coordinador`), equipo (`ATAL` o `ATM`) y aplicaciones (`SISPAR`, `ALMERA` o `Mesa de Servicio`; separa varias con `|`). Para aplicadores, `coordinador_aplicacion` puede enlazarlos a un coordinador activo; crea primero los coordinadores. Descarga la plantilla CSV desde Usuarios y aplicaciones, ábrela en Excel y guárdala como libro `.xlsx`. El archivo se valida antes de crear cuentas; los errores se muestran por fila y las cuentas se procesan una por una. No incluyas cédulas, celulares, contraseñas ni datos escolares: no se necesitan en el portal. Configura SMTP antes de importar lotes para asegurar que las personas reciban el enlace de contraseña.

## Desarrollo local

Requisitos: Node.js 18.18 o superior.

```powershell
npm ci
npm run dev
```

Para probar el backend local, crea `supabase/functions/.env` desde `supabase/functions/.env.example` (solo contiene el origen local y dominios permitidos; no añadas claves allí) y luego ejecuta `supabase start`. Este archivo configura `APP_BASE_URL` y `CORPORATE_DOMAINS` para la Edge Function `manage-users` y está ignorado por Git. Si lo cambias con Supabase ya iniciado, reinicia el stack con `supabase stop` y `supabase start`. Copia la URL y la clave `anon` que muestra el CLI en `.env.local` como `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`. Para aplicar el script completo (varias sentencias) a la base local, usa `psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/setup.sql`; `supabase db query` no acepta este archivo como una sola consulta preparada. La configuración local usa el puerto 5174 para Vite y mantiene desactivado el autorregistro. No uses esta conexión local ni el SQL contra producción. Detén los servicios al terminar con `supabase stop`.

### Probar recuperación de contraseña en local

Supabase local captura los correos de prueba; no los envía a la bandeja real. Si creas la cuenta desde **Usuarios y aplicaciones**, busca en Inbucket (`http://127.0.0.1:54324`) el enlace enviado al correo de prueba. Si creas una cuenta ficticia desde Supabase Studio (`http://127.0.0.1:54323` → Authentication → Users), inicia el portal (`npm run dev`, `http://localhost:5174`), selecciona **Olvidé mi contraseña** e ingresa el mismo correo. Abre el mensaje en Inbucket y sigue el enlace. El portal mostrará **Define una nueva contraseña**; guárdala y vuelve a iniciar sesión.

La app admite ambos retornos locales (`localhost:5174` y `127.0.0.1:5174`). Si el correo no aparece, confirma que la cuenta existe y que usaste su dirección exacta. En producción, configura un proveedor SMTP y la URL pública del portal en Supabase Auth; el correo local de prueba no llegará a cuentas reales.

Sin variables Supabase, el portal usa cuentas ficticias solo en desarrollo:

| Rol | Correo |
| --- | --- |
| Aplicador | `aplicador.prueba@fundacionluker.org.co` |
| Coordinador | `coordinador.prueba@fundacionluker.org.co` |
| Administrador | `admin.prueba@fundacionluker.org.co` |

Contraseña demo: `Demo-1234!`. Nunca uses estas cuentas ni datos reales en un despliegue. El modo demo no se incluye en builds de producción.
El usuario demo aplicador representa ATAL y el usuario demo coordinador representa ATM para probar la visibilidad de las guías de ALMERA.

Validaciones disponibles:

```powershell
npm run typecheck
npm run build
```

## Preparar Supabase

Primero usa un proyecto de **pruebas** y respalda cualquier base que ya tenga datos. La configuración permite `cpdcaldas.org`, `fundacionluker.org.co`, `funluker.org`, `funluker.org.co` y, temporalmente, `gmail.com`. El autorregistro debe permanecer desactivado; las cuentas Gmail solo se crean desde la administración por un administrador autenticado. No ejecutes el SQL contra producción sin revisión y respaldo.

1. Revisa las políticas y ejecuta `supabase/setup.sql` desde el SQL Editor del proyecto correcto. Crea/actualiza tablas, RLS, Storage, equipos ATAL/ATM y las tres rutas visibles, incluida la tabla nueva de auditoría. Si ya configuraste Supabase, vuelve a ejecutar este SQL actualizado en staging antes de iniciar sesión con esta versión. Las guías antiguas con nombre específico de ATM/ATAL se retiran de ALMERA y las guías restantes quedan comunes a ambos equipos; las asignaciones antiguas `atal`/`atm` se convierten en acceso a SISPAR, ALMERA y Mesa de Servicio. Conserva los registros de avance históricos.
2. En Supabase Auth, desactiva el autorregistro, configura un SMTP autorizado por la organización y registra la URL pública exacta del portal en `Site URL` y en las URLs de redirección permitidas. Para personalizar la recuperación en el proyecto remoto, abre **Authentication → Email Templates → Reset Password**, configura el asunto “Restablece tu contraseña | Centro de capacitación - Fundación Luker” y pega el contenido de `supabase/templates/recovery.html`. Despliega también `public/img/logo-fundacion-luker.png` en el mismo dominio del portal; la plantilla lo carga desde `{{ .SiteURL }}/img/logo-fundacion-luker.png`. Configura allí el SMTP con una dirección remitente institucional verificada y el nombre “Fundación Luker - Centro de capacitación”; no uses una cuenta personal ni guardes credenciales SMTP en el repositorio. Configura `APP_BASE_URL` con esa misma URL pública y `CORPORATE_DOMAINS` como secretos de la Edge Function `manage-users`; despliega la función en el proyecto correcto. En el frontend de producción usa la URL y la clave pública `anon`/publishable de ese proyecto, nunca la clave `service_role`. Sin proyecto remoto, SMTP y URL pública, los correos no llegarán a bandejas reales.
3. Crea el primer usuario administrador desde un canal confiable, confirma su UUID y asígnale el rol en SQL Editor:

   ```sql
   update public.profiles
   set role = 'admin', active = true
   where user_id = 'UUID-REAL-DEL-USUARIO';
   ```

   Confirma que la fila modificada corresponde al usuario esperado. Después, los administradores podrán crear y administrar cuentas desde el portal.
4. Copia `.env.example` como `.env.local` para Vite (`npm run dev`) o como `.env` si usas Docker Compose, y define:

   ```dotenv
   VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
   VITE_SUPABASE_ANON_KEY=TU_ANON_KEY_PUBLICA
   VITE_ALLOWED_DOMAINS=cpdcaldas.org,fundacionluker.org.co,funluker.org,funluker.org.co,gmail.com
   ```

   `VITE_ALLOWED_DOMAINS` acepta una lista separada por comas y solo mejora la validación de interfaz; la protección real también está en SQL y la Edge Function. No pongas `service_role` ni otros secretos en variables `VITE_*`.
5. Despliega la función de gestión de usuarios con Supabase CLI desde el proyecto vinculado:

   ```powershell
   supabase login
   supabase link --project-ref TU_PROJECT_REF
   supabase secrets set APP_BASE_URL=https://TU-PORTAL CORPORATE_DOMAINS=cpdcaldas.org,fundacionluker.org.co,funluker.org,funluker.org.co,gmail.com
   supabase functions deploy manage-users
   ```

   Comprueba en Supabase que `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` estén disponibles para la Edge Function. La clave `service_role` solo puede residir en el entorno seguro del servidor.
6. Desde Usuarios y aplicaciones, asigna equipo y rutas a coordinadores/aplicadores. La carga masiva lee la primera hoja y admite `Asesor`, `Tutor` y `Coordinador`; las filas activas con correo y equipo válidos se pueden importar juntas. Crea primero a los coordinadores y luego enlaza cada aplicador con `coordinador_aplicacion` (la coincidencia de nombre debe ser única). Un coordinador importado queda autorizado para gestionar SISPAR, ALMERA y Mesa de Servicio; eso no asigna automáticamente esas rutas a los aplicadores. En “Mis equipos y rutas” ve todo su equipo o filtra sus aplicadores asignados y activa/retira rutas individualmente. Valida ambos equipos y los tres roles antes de cargar información real.

### Publicar la interfaz en Vercel (staging)

El repositorio de GitHub puede seguir siendo privado; Vercel puede importarlo al autorizar el acceso. Primero publica una versión de pruebas y elige una URL estable de Vercel para staging; usa exactamente ese origen en `Site URL`, las URLs de redirección y `APP_BASE_URL` en los pasos anteriores.

1. En Vercel, crea un proyecto e importa este repositorio de GitHub. Selecciona Vite, comando de instalación `npm ci`, comando de build `npm run build` y directorio de salida `dist`.
2. En el entorno de Vercel donde publicarás staging configura `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y `VITE_ALLOWED_DOMAINS` con los valores del proyecto Supabase de pruebas. La clave `anon`/publishable es pública para el navegador; nunca agregues `service_role`, claves SMTP ni contraseñas a variables `VITE_*`.
3. Despliega y elige el dominio estable de staging que asigna Vercel; no uses una URL efímera de un despliegue individual para los enlaces de correo. En Supabase Auth, permite ese origen como destino de redirección; configura `APP_BASE_URL` con el mismo origen en la Edge Function y vuelve a desplegar `manage-users`.
4. Prueba primero creación de cuenta, correo de definición de contraseña, recuperación, roles y permisos con cuentas ficticias. No conectes datos reales ni el proyecto de producción hasta que TI autorice hosting, SMTP y tratamiento de datos.

En Administración → Aplicaciones y contenido, edita una guía y añade hasta dos preguntas. Escribe entre 2 y 4 opciones y marca la respuesta correcta; la explicación es opcional. Al guardar, cualquier cambio en las preguntas reinicia los intentos y la aprobación previa de esa guía para que el nuevo contenido se vuelva a validar. Las guías sin preguntas mantienen el avance actual del 90 %.

## Política de videos y datos

La duración objetivo de cada video es **de 2 a 4 minutos**, según el cronograma. El gestor muestra esta pauta, pero no mide la duración automáticamente: revísala antes de publicar. La matriz editable de producción está en [PLAN_PRODUCCION_VIDEOS.csv](./PLAN_PRODUCCION_VIDEOS.csv) y la estructura sugerida del guion en [PLANTILLA_GUION_VIDEO.md](./PLANTILLA_GUION_VIDEO.md); los títulos de la matriz se basan en el catálogo actual y deben confirmarse con los responsables de cada sistema. Los archivos MP4/WebM subidos al bucket tienen un límite de 50 MB; el bucket `videos` es privado y Storage valida acceso por rol y equipo. Para YouTube, primero sube el video en YouTube, habilita la inserción y luego pega su enlace en el gestor; el portal no carga videos a YouTube. Los videos Públicos o No listados pueden reproducirse fuera del portal (un enlace No listado se puede compartir), así que usa el bucket privado cuando el acceso deba limitarse estrictamente por rol o equipo. Usa únicamente datos ficticios en guiones, grabaciones y capturas.

SISPAR puede manejar datos de niños: usa únicamente datos ficticios en guiones, grabaciones, capturas y ejemplos. El aviso de tratamiento de datos (Ley 1581 de 2012) requiere aprobación jurídica antes del piloto.

## Límites pendientes antes del lanzamiento

- El SQL, las políticas RLS y `manage-users` todavía requieren ejecución y prueba en un proyecto Supabase de pruebas; este repositorio no está conectado a una instancia.
- La comprobación de comprensión requiere volver a ejecutar el `setup.sql` actualizado en staging; las preguntas no se activan en Supabase hasta aplicar esa actualización.
- No se han cargado ni aprobado videos reales. Los equipos responsables deben validar los procedimientos y reemplazar los pasos provisionales.
- El avance se calcula a partir de eventos informados por el reproductor/cliente; el umbral del 90 % no es una certificación resistente a manipulación.
- La auditoría conserva los eventos sin borrado automático hasta que Jurídica apruebe un plazo de retención. Debe informarse a las personas antes de habilitar el uso real.
- Los eventos son registros operativos asociados a una cuenta autenticada, no una bitácora legal inmutable ni una prueba de que una persona vio el video completo.
- Faltan pruebas integrales con cuentas de cada rol, móvil, flujos de correo, RLS, creación/desactivación de usuarios, progreso y reporte.
- Pendientes: aviso jurídico, piloto con 3–5 colaboradores, correcciones, manual/capacitación y despliegue productivo.

No habilites usuarios reales hasta completar estos pasos y revisar la privacidad con las áreas responsables.

Si se deja de permitir Gmail, retira `gmail.com` de `VITE_ALLOWED_DOMAINS`, del secreto `CORPORATE_DOMAINS` y de `only_corp_email()` en el SQL, y vuelve a compilar/desplegar en staging. Supabase Auth no vuelve a validar automáticamente las cuentas que ya existan. Los dominios `hotmail.com` y `seedsforprogress.org` no están autorizados.

Si ya habías ejecutado una versión anterior del SQL, vuelve a ejecutar el `setup.sql` actualizado en staging para crear equipos y permisos, configura el secreto `CORPORATE_DOMAINS` y redespliega `manage-users`. Actualiza también las variables del hosting y reconstruye el frontend.

## Contraseñas y privacidad

No uses la cédula como contraseña ni la guardes en el portal. La función crea la cuenta con una contraseña aleatoria temporal no entregada al administrador y envía un enlace de Supabase para que cada persona defina su propia contraseña. Configura políticas de contraseñas y correo seguro en Auth. Gmail se acepta temporalmente a petición del proyecto; úsalo solo si un administrador conoce/verifica a la persona y nunca actives el registro público.
