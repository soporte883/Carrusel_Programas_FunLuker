# Plantilla de guion para videos de capacitación

Duración objetivo: **2–4 minutos**. La aplicación no verifica la duración automáticamente.

## Ficha del video

- Sistema:
- ID y título de la guía:
- Audiencia: aplicador / coordinador / ambos
- Equipo, si aplica: ATAL / ATM / común
- Responsable del procedimiento:
- Responsable de grabación:
- Persona que aprueba el contenido:
- Versión y fecha:
- Enlace a la guía de origen o procedimiento aprobado:

## Estructura sugerida

1. **Objetivo (10–15 s):** qué podrá hacer la persona al terminar.
2. **Contexto y requisitos (15–25 s):** aplicación, pantalla o permiso requerido; evita mostrar credenciales.
3. **Demostración (1–2.5 min):** realiza el procedimiento en orden, explicando una acción por vez.
4. **Validación y error frecuente (20–40 s):** muestra cómo confirmar el resultado y qué revisar si no aparece.
5. **Cierre (10–15 s):** resume el resultado y señala el siguiente paso o canal de soporte aprobado.

Adapta los tiempos a la duración total y al número de pasos. No agregues procedimientos que el dueño del sistema no haya validado.

## Lista antes de grabar

- [ ] Confirmar el procedimiento y las pantallas con el responsable del sistema.
- [ ] Usar únicamente cuentas, nombres, códigos, muestras y registros ficticios.
- [ ] Cerrar correo, chats, notificaciones y pestañas que puedan mostrar datos personales.
- [ ] Grabar la audiencia correcta; separar una guía si aplicadores y coordinadores tienen procesos distintos.
- [ ] Verificar que la narración se entienda y que los textos en pantalla sean legibles.

## Revisión y publicación

- [ ] El responsable del procedimiento aprobó los pasos y el resultado mostrado.
- [ ] El video dura entre 2 y 4 minutos y no expone datos personales, contraseñas ni claves.
- [ ] Se definió si el video es común o restringido por rol/equipo.
- [ ] Si se usa YouTube, se habilitó la inserción y se entiende que “No listado” permite compartir el enlace.
- [ ] Si se necesita restringir acceso por rol/equipo, se cargó al bucket privado `videos` de Supabase.
- [ ] Un administrador cargó el enlace o archivo en la guía correcta, comprobó la vista previa y probó el acceso con una cuenta autorizada.

## Nombre recomendado del archivo

`SISTEMA_ORDEN_AUDIENCIA_tema_v01_YYYYMMDD.mp4`

Ejemplo: `SISPAR_01_APLICADOR_aplicar-instrumento_v01_20261214.mp4`
