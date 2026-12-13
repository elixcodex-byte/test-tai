# Estructura de la plataforma TAI

## Objetivo
Plataforma personal de preparación de la oposición TAI. El frontend actual es un HTML estático publicado mediante GitHub Pages y utiliza Supabase como base de datos. Los tests normales deben seleccionar preguntas ya guardadas; no deben depender de una llamada a IA en tiempo real.

## Temario cargado
La base de datos contiene el catálogo oficial facilitado por la usuaria:
- 4 bloques.
- 33 temas.
- Los apartados se extraerán de la primera página de cada PDF y se conservarán con sus códigos y orden originales (por ejemplo, 01, 02, 03).
- No crear ni completar apartados por deducción. Un tema sin PDF puede existir en el catálogo, pero no tendrá apartados ni preguntas hasta verificar su documentación.

## Estado actual de los datos (13-12-2026)
- Bloques: 4.
- Temas: 33.
- Apartados: 7 (todos del Tema 7 del Bloque IV).
- Preguntas: 63.
- Opciones: 252.
- Las 63 preguntas existentes tienen `estado_revision = 'pendiente_revision'`: siguen disponibles para practicar, pero no se consideran contrastadas contra el PDF original.

## Modelo de datos principal
- `bloques`: bloques del temario.
- `temas`: temas asociados a un bloque. El número de tema se repite entre bloques; la clave lógica es `(bloque_id, numero)`.
- `apartados`: apartados asociados a un tema; clave lógica `(tema_id, codigo)`.
- `preguntas` y `opciones`: banco de preguntas.
- `intentos` y `respuestas`: historial de tests y respuestas.

## Procedencia y verificación de preguntas
- `fuentes_preguntas`: fuentes documentales de tipo `examen_oficial`, `academia`, `apuntes`, `aportacion_usuario` u `otro`. Admite metadatos de convocatoria, año, nombre de archivo, referencia de almacenamiento y asociación a tema/apartado.
- `pregunta_fuentes`: relación entre preguntas y una o varias fuentes, con página/referencia y estado de comprobación.
- `preguntas.estado_revision`: `pendiente_revision`, `revisada`, `verificada` o `descartada`.

Una pregunta debe poder rastrearse a su procedencia. No mezclar preguntas oficiales, de academia y generadas desde apuntes sin conservar su clasificación. Una pregunta repetida en varias fuentes puede tener varias relaciones en `pregunta_fuentes`.

## Preparación para tests de varios temas
- `intentos.bloque_id` permite identificar tests de bloque.
- `intento_temas` y `intento_apartados` permiten registrar tests que abarquen varios temas o apartados.
- La interfaz actual propuesta en la rama dinámica todavía ejecuta tests de un solo tema. La ampliación a tests de varios temas queda como siguiente fase técnica.

## Seguridad
- Nunca incluir `service_role` en el frontend.
- El frontend utiliza únicamente la publishable/anon key.
- Las tablas nuevas de fuentes y alcance de intentos tienen lectura pública mediante RLS; no se han concedido permisos anónimos de escritura a las tablas nuevas.
- La aplicación no tiene autenticación de usuario por decisión de la usuaria. No almacenar secretos ni documentos privados en un repositorio público.

## Estado de desarrollo
- La versión publicada debe seguir siendo utilizable.
- La carga dinámica Bloque → Tema y la selección Tema completo / Por apartados están preparadas en la rama `feature/temario-dinamico-v2` y en el PR borrador correspondiente.
- No incorporar ese cambio a `main` ni desplegarlo hasta probarlo en navegador.
- El siguiente trabajo de contenido depende de los PDF originales: extraer índice completo, verificar tablas/esquemas/imágenes y solo entonces crear preguntas con página de referencia.
