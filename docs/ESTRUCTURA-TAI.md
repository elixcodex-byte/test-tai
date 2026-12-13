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
Los dos asistentes podrán consultar el mismo texto extraído mediante herramientas de consulta. ChatGPT ya dispone de acceso al proyecto en este entorno. Antes de conectar Claude al servidor MCP oficial de Supabase hay que tener en cuenta que su rol de solo lectura hereda `pg_read_all_data` y, por tanto, puede leer todas las tablas del proyecto, no solo las documentales. No se debe presentar ese modo como acceso limitado a documentos. La opción preferida es preparar un MCP propio que exponga únicamente herramientas de lectura documental. El acceso a las tablas no equivale a acceso automático al archivo binario privado: para analizar visualmente tablas, gráficos, capturas o esquemas del PDF original habrá que facilitar el archivo original al asistente que vaya a revisarlo.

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
1. Subir el PDF original al bucket privado `temario-pdfs`, dentro de una ruta ordenada por bloque y tema.
2. Registrar el documento en `documentos`, asociándolo al tema y, si procede, al apartado.
3. Extraer el texto página por página y guardarlo en `documentos_paginas`; verificar que el número de páginas coincide con el original.
4. Revisar visualmente las páginas con tablas, diagramas, capturas o texto escaneado, porque la extracción de texto por sí sola puede perder información.
5. Solo después de comprobar el documento, utilizarlo para crear preguntas y relacionarlas con su fuente y página.

La carga de archivos y la extracción todavía no están automatizadas desde la interfaz de la plataforma. Hasta que se implemente ese flujo, la incorporación se hará de forma controlada y asistida, sin abrir permisos de escritura públicos.

## Preparación para tests de varios temas
- `intentos.bloque_id` permite identificar tests de bloque.
- `intento_temas` y `intento_apartados` permiten registrar tests que abarquen varios temas o apartados.
- La interfaz actual propuesta en la rama dinámica todavía ejecuta tests de un solo tema. La ampliación a tests de varios temas queda como siguiente fase técnica.

## Seguridad
- Nunca incluir `service_role` en el frontend.
- El frontend utiliza únicamente la publishable/anon key.
- Las tablas nuevas de fuentes y alcance de intentos tienen lectura pública mediante RLS; no se han concedido permisos anónimos de escritura a las tablas nuevas.
- Las tablas del repositorio documental tienen RLS activado y no tienen permisos públicos de acceso. El rol estándar `supabase_read_only_user` del MCP alojado de Supabase hereda `pg_read_all_data`; el parámetro `read_only=true` impide escrituras, pero no limita la lectura a unas tablas concretas. No conectar Claude a ese MCP en este proyecto hasta disponer de una pasarela MCP propia con alcance documental limitado.
- La aplicación no tiene autenticación de usuario por decisión de la usuaria. No almacenar secretos ni documentos privados en un repositorio público.

## Estado de desarrollo
- La versión publicada debe seguir siendo utilizable.
- La carga dinámica Bloque → Tema y la selección Tema completo / Por apartados están preparadas en la rama `feature/temario-dinamico-v2` y en el PR borrador correspondiente.
- No incorporar ese cambio a `main` ni desplegarlo hasta probarlo en navegador.
- El siguiente trabajo de contenido depende de los PDF originales: extraer índice completo, verificar tablas/esquemas/imágenes y solo entonces crear preguntas con página de referencia.
