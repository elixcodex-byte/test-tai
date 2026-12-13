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
- `intentos` y `respuestas`: historial de tests.

## Procedencia y verificación de preguntas
- `fuentes_preguntas`: fuentes documentales de tipo `examen_oficial`, `academia`, `apuntes`, `aportacion_usuario` u `otro`. Admite metadatos de convocatoria, año, nombre de archivo, referencia de almacenamiento y asociación a tema/apartado. El campo opcional `documento_id` la vincula con el PDF y su texto extraído en el repositorio documental.
- `pregunta_fuentes`: relación entre preguntas y una o varias fuentes, con página/referencia y estado de comprobación.
- `preguntas.estado_revision`: `pendiente_revision`, `revisada`, `verificada` o `descartada`.

Una pregunta debe poder rastrearse a su procedencia. No mezclar preguntas oficiales, de academia y generadas desde apuntes sin conservar su clasificación. Una pregunta repetida en varias fuentes puede tener varias relaciones en `pregunta_fuentes`.

## Repositorio documental compartido para IA
Se ha preparado en Supabase un repositorio documental independiente del banco de preguntas:

- Bucket privado de Storage: `temario-pdfs`.
- Solo admite archivos PDF y limita cada archivo a 100 MiB.
- Tabla `documentos`: registra cada PDF, su bloque/tema/apartado, nombre, ruta privada, huella SHA-256, número de páginas y estado de extracción.
- Tabla `documentos_paginas`: almacena el texto extraído página por página, conservando el número de página original.
- Cada página dispone de un índice de búsqueda de texto completo en español.

Los originales permanecen privados. No se han concedido permisos de lectura ni escritura a `anon` o `authenticated` en estas tablas, ni se han creado políticas públicas para el bucket. No introducir claves secretas en el frontend ni convertir el bucket en público.

### Cómo trabajarán ChatGPT y Claude
La usuaria ha solicitado que ChatGPT y Claude tengan acceso administrativo equivalente al proyecto TAI. Para Claude se ha preparado una guía de conexión al MCP oficial de Supabase en `docs/CONEXION-CLAUDE.md`, limitado al proyecto mediante `project_ref` y sin `read_only=true`. La conexión requiere que la usuaria autorice OAuth desde su propia cuenta; no se debe compartir una `service_role` key ni un PAT en el chat.

El acceso administrativo permite ejecutar SQL de escritura, aplicar migraciones y gestionar las herramientas que exponga el MCP. Una operación equivocada podría alterar o borrar datos; revisar especialmente los cambios destructivos y respaldar antes de ellos. Supabase recomienda MCP principalmente para desarrollo/pruebas y advierte de sus riesgos cuando se conecta a datos de producción.

El MCP oficial expone Storage para configuración/listado de buckets, pero la carga binaria de PDFs se realiza desde la interfaz de la plataforma mediante enlaces temporales de subida. El texto extraído está disponible en `documentos_paginas`; para analizar visualmente tablas, gráficos, capturas o esquemas habrá que descargar el PDF original desde la biblioteca y compartirlo con el asistente que vaya a revisarlo.
Consulta orientativa para recuperar páginas de un tema:

```sql
select
  b.orden as bloque,
  t.numero as numero_tema,
  t.nombre as tema,
  a.codigo as codigo_apartado,
  a.nombre as apartado,
  d.titulo as documento,
  p.numero_pagina,
  p.texto
from public.documentos d
join public.temas t on t.id = d.tema_id
join public.bloques b on b.id = t.bloque_id
left join public.apartados a on a.id = d.apartado_id
join public.documentos_paginas p on p.documento_id = d.id
where b.orden = 4
  and t.numero = 7
order by d.creado_en, p.numero_pagina;
```

Consulta orientativa para localizar páginas por palabras:

```sql
select
  d.titulo,
  p.numero_pagina,
  ts_rank(p.texto_busqueda, plainto_tsquery('spanish', 'control de acceso')) as relevancia,
  p.texto
from public.documentos_paginas p
join public.documentos d on d.id = p.documento_id
where p.texto_busqueda @@ plainto_tsquery('spanish', 'control de acceso')
order by relevancia desc
limit 20;
```

### Flujo de incorporación de cada PDF
1. Abrir la sección **Documentos** de la plataforma.
2. Introducir la clave privada de administración documental, configurada como secreto `TAI_DOCUMENT_UPLOAD_TOKEN` en Supabase Edge Functions.
3. Elegir bloque/tema y, opcionalmente, apartado; seleccionar el PDF.
4. La interfaz solicita un enlace temporal de subida, carga el original al bucket privado `temario-pdfs` y llama a la Edge Function `tai-documents`.
5. La función calcula SHA-256, extrae el texto página por página, registra `documentos`, inserta `documentos_paginas` y crea una fuente de tipo `apuntes`.
6. Revisar las páginas con tablas, diagramas, capturas o texto escaneado. Los PDF escaneados pueden necesitar OCR; la extracción automática no sustituye la comprobación visual.

La clave de administración documental nunca se guarda en localStorage ni se incluye en el HTML; permanece en memoria de la pestaña mientras se utiliza la biblioteca.

## Tests de varios temas y bloques
- La interfaz de la rama `feature/temario-dinamico-v2` permite seleccionar un tema individual o varios temas de cualquier bloque; también permite seleccionar todos los temas de un bloque.
- Una vez cargada la selección, se puede practicar el conjunto completo o seleccionar apartados concretos de los temas elegidos.
- Los intentos de varios temas se registran con `tema_id` nulo cuando corresponde, `bloque_id` si todos pertenecen al mismo bloque y las relaciones completas en `intento_temas` e `intento_apartados`.
- El historial y el cálculo de errores se basan en las preguntas incluidas en la selección, no solo en un único `tema_id`.

## Seguridad
- Nunca incluir `service_role` en el frontend.
- El frontend utiliza únicamente la publishable/anon key.
- Las tablas nuevas de fuentes y alcance de intentos tienen lectura pública mediante RLS; no se han concedido permisos anónimos de escritura a las tablas nuevas.
- Las tablas del repositorio documental tienen RLS activado y no tienen permisos públicos de acceso. Claude podrá consultar/modificar el proyecto mediante el MCP oficial cuando la usuaria complete la autorización OAuth administrativa descrita en `docs/CONEXION-CLAUDE.md`; no se utiliza una clave secreta en el frontend.
- La aplicación no tiene autenticación de usuario por decisión de la usuaria. No almacenar secretos ni documentos privados en un repositorio público.

## Estado de desarrollo
- La versión publicada debe seguir siendo utilizable.
- La carga dinámica Bloque → Tema, los tests de varios temas/bloques, la selección por apartados y la biblioteca documental están preparados en la rama `feature/temario-dinamico-v2` y en el PR borrador correspondiente.
- Edge Function desplegada (versión 2): `tai-documents`; su código fuente está versionado en `supabase/functions/tai-documents/index.ts`. Requiere configurar el secreto `TAI_DOCUMENT_UPLOAD_TOKEN` antes de usar la biblioteca.
- Se ha añadido un workflow de GitHub Actions en `main` para comprobar el HTML y la sintaxis de JavaScript en las actualizaciones del PR.
- El PR #2 ya está integrado en `main` y GitHub Pages conserva la URL de la plataforma. La comprobación estática de HTML/JavaScript del PR terminó correctamente; falta validación funcional real en navegador.
- El siguiente trabajo de contenido depende de los PDF originales: revisar índice, tablas/esquemas/imágenes y solo entonces crear preguntas con página de referencia.
