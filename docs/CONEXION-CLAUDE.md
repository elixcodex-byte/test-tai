# Conectar Claude a Supabase (acceso de administrador al proyecto TAI)

## Objetivo
Dar a Claude acceso administrativo al mismo proyecto Supabase `tai-tests` que utiliza la plataforma, con los grupos de herramientas de base de datos, depuración, desarrollo, funciones, branching, documentación, Storage, notebooks y feedback. El parámetro `project_ref` limita el acceso a este proyecto y desactiva las herramientas de administración de toda la cuenta/organización; no se activa el modo de solo lectura.

## URL del servidor MCP
Usar el servidor oficial alojado de Supabase, limitado al proyecto TAI y sin activar el modo de solo lectura:

```
https://mcp.supabase.com/mcp?project_ref=jjneavehwdeihqyqyrmj&features=database,debugging,development,functions,branching,docs,storage,notebooks,feedback
```

Importante:
- No añadir `read_only=true`: la usuaria ha solicitado expresamente permisos de escritura/administración.
- Mantener `project_ref=jjneavehwdeihqyqyrmj` para que Claude trabaje como administrador del proyecto TAI, no de todos los proyectos de la cuenta.
- Se mantienen las confirmaciones de operaciones destructivas disponibles en el cliente; no añadir `skip_elicitations`.
- La conexión usa OAuth oficial de Supabase. La usuaria inicia sesión en su propia cuenta y autoriza el cliente Claude; no debe copiar ni compartir una `service_role` key ni un Personal Access Token en el chat.
- Las herramientas disponibles dependen del conjunto de funcionalidades habilitado por Supabase MCP. Database incluye consulta SQL y migraciones; debugging permite revisar logs/advisors; development ofrece URL, claves publicables y tipos; functions permite gestionar Edge Functions; storage permite consultar/configurar Storage. El MCP oficial no necesariamente expone una operación directa para subir bytes de archivos PDF.

## Instalación en Claude
En una cuenta individual de Claude, abrir **Customize → Connectors → Add custom connector**, introducir un nombre (por ejemplo, `Supabase TAI`) y pegar la URL MCP anterior. Continuar y completar el inicio de sesión OAuth de Supabase. Elegir la organización que contiene el proyecto `tai-tests` y aceptar los permisos solicitados. Después, comprobar que el conector aparece conectado y pedirle que liste las tablas del proyecto.

En planes Team/Enterprise, un Owner o Primary Owner puede tener que añadir primero el conector en **Organization settings → Connectors**; después cada usuario lo conecta desde Customize → Connectors. La disponibilidad de conectores remotos y los menús exactos pueden variar con el cliente/plan. Documentación oficial: https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp. No inventar una clave ni pegar la publishable key en el campo OAuth.

## Alcance y riesgos aceptados
La usuaria quiere que Claude y ChatGPT sean administradores del proyecto. Esto permite que Claude pueda ejecutar SQL de escritura, aplicar migraciones, desplegar Edge Functions y cambiar configuraciones que el MCP exponga. Una acción errónea podría borrar datos, alterar el historial de tests o dejar la aplicación sin servicio.

Medidas acordadas:
- Limitar la conexión al proyecto TAI mediante `project_ref`.
- Mantener confirmación manual de operaciones destructivas en el cliente cuando esté disponible.
- Antes de borrar datos, reemplazar tablas o cambiar permisos, revisar el SQL y crear respaldo cuando proceda.
- No poner claves secretas en el frontend, GitHub público ni conversaciones.
- No usar la conexión MCP administrativa para la aplicación pública.

Supabase recomienda usar MCP para desarrollo y pruebas y no conectarlo a datos de producción sin asumir sus riesgos. La usuaria acepta el acceso administrativo sobre el proyecto actual; por tanto, se debe ser especialmente cuidadoso con cambios destructivos.

## PDF y Storage
El bucket `temario-pdfs` ya está creado como privado y solo admite PDF hasta 100 MiB. El acceso MCP administrativo permite trabajar con las herramientas de Storage que exponga el servidor (por ejemplo, configuración y listado de buckets), pero la carga binaria de archivos puede requerir el Dashboard de Supabase o una interfaz propia. El texto extraído por páginas se guardará en `documentos_paginas` y quedará disponible para ambos asistentes mediante consultas de base de datos.

## Verificación inicial
Pedir a Claude:
1. Lista los proyectos accesibles y confirma que está conectado al proyecto `jjneavehwdeihqyqyrmj`.
2. Lista las tablas del esquema `public`.
3. Confirma que existen `documentos`, `documentos_paginas` y el bucket `temario-pdfs`.
4. No ejecutes ninguna modificación durante esta comprobación.
