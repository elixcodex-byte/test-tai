import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import * as pdfjsLib from "npm:pdfjs-dist@4.10.38/legacy/build/pdf.mjs";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-tai-admin-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SECRET_KEYS = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
const ADMIN_KEY = SECRET_KEYS.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ADMIN_TOKEN = Deno.env.get("TAI_DOCUMENT_UPLOAD_TOKEN") || "";
const BUCKET = "temario-pdfs";
const MAX_BYTES = 100 * 1024 * 1024;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function safeEqual(a: string, b: string) {
  const aa = new TextEncoder().encode(a);
  const bb = new TextEncoder().encode(b);
  if (aa.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < aa.length; i++) diff |= aa[i] ^ bb[i];
  return diff === 0;
}

const ADMIN_SESSION_SECONDS = 30 * 24 * 60 * 60;
const encoder = new TextEncoder();

function base64UrlEncode(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function base64UrlDecode(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function getSessionSigningKey() {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(ADMIN_TOKEN),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function createAdminSession() {
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + ADMIN_SESSION_SECONDS;
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = base64UrlEncode(encoder.encode(JSON.stringify({
    iss: "tai-documents",
    aud: "tai-admin",
    iat: now,
    exp: expiresAt,
    jti: crypto.randomUUID(),
  })));
  const signingInput = header + "." + payload;
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await getSessionSigningKey(), encoder.encode(signingInput)));
  return { sessionToken: signingInput + "." + base64UrlEncode(signature), expiresAt: new Date(expiresAt * 1000).toISOString() };
}

async function verifyAdminSession(token: string) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0])));
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1])));
    if (header.alg !== "HS256" || header.typ !== "JWT") return false;
    const now = Math.floor(Date.now() / 1000);
    if (payload.iss !== "tai-documents" || payload.aud !== "tai-admin" ||
        !Number.isInteger(payload.exp) || payload.exp <= now ||
        !Number.isInteger(payload.iat) || payload.iat > now + 60) return false;
    // Recalcular y comparar la firma en formato base64url evita diferencias
    // de interpretación de BufferSource entre runtimes de Edge.
    const expectedSignature = new Uint8Array(await crypto.subtle.sign(
      "HMAC",
      await getSessionSigningKey(),
      encoder.encode(parts[0] + "." + parts[1]),
    ));
    return safeEqual(base64UrlEncode(expectedSignature), parts[2]);
  } catch (_) {
    return false;
  }
}

function cleanFileName(name: string) {
  return name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(-100) || "apuntes.pdf";
}

function hasMeaningfulText(page: { texto: string }) {
  // Ignore page-number headers and other very short fragments that are not useful study content.
  return (page.texto || "").replace(/\s/g, "").length >= 40;
}

async function extractPdfPages(bytes: Uint8Array) {
  const task = pdfjsLib.getDocument({
    data: bytes,
    useSystemFonts: true,
    isEvalSupported: false,
    disableFontFace: true,
  });
  const pdf = await task.promise;
  const pages: { numero_pagina: number; texto: string }[] = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let line = "";
    for (const item of content.items as any[]) {
      if (!("str" in item)) continue;
      line += item.str || "";
      if (item.hasEOL) {
        lines.push(line);
        line = "";
      } else {
        line += " ";
      }
    }
    if (line.trim()) lines.push(line);
    pages.push({ numero_pagina: pageNumber, texto: lines.join("\n").replace(/[ \t]+\n/g, "\n").trim() });
  }
  await pdf.destroy();
  return pages;
}

function createAdminClient() {
  if (!ADMIN_KEY) throw new Error("No se encontró SUPABASE_SECRET_KEYS.default ni la clave administrativa heredada.");
  // Supabase secret keys are sent only as apikey, never as Authorization: Bearer.
  const adminFetch: typeof fetch = (input, init = {}) => {
    const headers = new Headers(init.headers);
    headers.set("apikey", ADMIN_KEY);
    headers.delete("Authorization");
    return fetch(input, { ...init, headers });
  };
  return createClient(SUPABASE_URL, ADMIN_KEY, {
    global: { fetch: adminFetch },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);
  if (!ADMIN_TOKEN) return json({ error: "Falta configurar TAI_DOCUMENT_UPLOAD_TOKEN en los secretos de Edge Functions." }, 503);

  try {
    const body = await req.json();
    const action = String(body.action || "");

    // La contraseña solo se utiliza para emitir una sesión; nunca se almacena en el navegador.
    if (action === "login") {
      const password = String(body.password || "");
      if (!safeEqual(password, ADMIN_TOKEN)) return json({ error: "Clave de administración incorrecta." }, 401);
      return json(await createAdminSession());
    }

    const suppliedSession = req.headers.get("x-tai-admin-token") || "";
    if (!await verifyAdminSession(suppliedSession)) return json({ error: "La sesión administrativa ha caducado o no es válida. Vuelve a introducir la clave." }, 401);
    const admin = createAdminClient();

    if (action === "create-upload") {
      const themeId = Number(body.themeId);
      const subtopicId = body.subtopicId ? Number(body.subtopicId) : null;
      const fileName = cleanFileName(String(body.fileName || "apuntes.pdf"));
      if (!Number.isInteger(themeId) || themeId <= 0) return json({ error: "Tema no válido." }, 400);
      if (!fileName.toLowerCase().endsWith(".pdf")) return json({ error: "Solo se admiten archivos PDF." }, 400);
      const { data: theme, error: themeError } = await admin.from("temas")
        .select("id,numero,bloque_id,bloques(orden)").eq("id", themeId).single();
      if (themeError || !theme) return json({ error: "No se encontró el tema seleccionado." }, 404);
      if (subtopicId) {
        const { data: section, error: sectionError } = await admin.from("apartados")
          .select("id,tema_id").eq("id", subtopicId).single();
        if (sectionError || !section || section.tema_id !== themeId) return json({ error: "El apartado no pertenece al tema seleccionado." }, 400);
      }
      const blockOrder = (theme as any).bloques?.orden ?? 0;
      const path = `bloque-${blockOrder}/tema-${theme.numero}/${crypto.randomUUID()}-${fileName}`;
      const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
      if (error || !data) return json({ error: error?.message || "No se pudo preparar la subida." }, 500);
      return json({ path, token: data.token, themeId, subtopicId });
    }

    if (action === "process") {
      const path = String(body.path || "");
      const themeId = Number(body.themeId);
      const subtopicId = body.subtopicId ? Number(body.subtopicId) : null;
      const title = String(body.title || "Apuntes").trim().slice(0, 200);
      const fileName = cleanFileName(String(body.fileName || path.split("/").pop() || "apuntes.pdf"));
      if (!path.startsWith("bloque-") || !path.toLowerCase().endsWith(".pdf")) return json({ error: "Ruta de documento no válida." }, 400);
      const { data: theme, error: themeError } = await admin.from("temas")
        .select("id,numero,bloque_id,bloques(orden)").eq("id", themeId).single();
      if (themeError || !theme) return json({ error: "No se encontró el tema." }, 404);
      const expectedPrefix = `bloque-${(theme as any).bloques?.orden ?? 0}/tema-${theme.numero}/`;
      if (!path.startsWith(expectedPrefix)) return json({ error: "La ruta del PDF no corresponde al tema seleccionado." }, 400);
      if (subtopicId) {
        const { data: section, error: sectionError } = await admin.from("apartados")
          .select("id,tema_id").eq("id", subtopicId).single();
        if (sectionError || !section || section.tema_id !== themeId) return json({ error: "El apartado no pertenece al tema seleccionado." }, 400);
      }
      const { data: file, error: downloadError } = await admin.storage.from(BUCKET).download(path);
      if (downloadError || !file) return json({ error: downloadError?.message || "No se pudo leer el PDF subido." }, 404);
      if (file.size > MAX_BYTES) return json({ error: "El PDF supera el límite de 100 MB." }, 413);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      const sha256 = Array.from(new Uint8Array(digest)).map(v => v.toString(16).padStart(2, "0")).join("");
      let pages: { numero_pagina: number; texto: string }[];
      try {
        pages = await extractPdfPages(bytes);
      } catch (e) {
        return json({ error: "El archivo se ha subido, pero no se ha podido extraer su texto. Puede estar dañado o requerir OCR.", path, detail: String(e) }, 422);
      }
      const { data: document, error: documentError } = await admin.from("documentos").insert({
        tema_id: themeId,
        apartado_id: subtopicId,
        titulo: title,
        nombre_archivo: fileName,
        storage_path: path,
        sha256,
        total_paginas: pages.length,
        estado_extraccion: pages.every(hasMeaningfulText) ? "extraido" : pages.some(hasMeaningfulText) ? "parcial" : "requiere_revision",
      }).select("id").single();
      if (documentError || !document) return json({ error: documentError?.message || "No se pudo registrar el documento." }, 500);

      const batchSize = 50;
      for (let i = 0; i < pages.length; i += batchSize) {
        const batch = pages.slice(i, i + batchSize).map(p => ({ ...p, documento_id: document.id }));
        const { error: pageError } = await admin.from("documentos_paginas").insert(batch);
        if (pageError) {
          await admin.from("documentos").delete().eq("id", document.id);
          return json({ error: "No se pudieron guardar todas las páginas: " + pageError.message }, 500);
        }
      }
      const { error: sourceError } = await admin.from("fuentes_preguntas").insert({
        tipo: "apuntes",
        titulo: title,
        tema_id: themeId,
        apartado_id: subtopicId,
        nombre_archivo: fileName,
        storage_path: path,
        hash_archivo: sha256,
        documento_id: document.id,
      });
      if (sourceError) return json({ error: "PDF y texto guardados, pero no se pudo registrar su fuente: " + sourceError.message, documentId: document.id }, 500);
      return json({
        success: true,
        documentId: document.id,
        totalPages: pages.length,
        pagesWithText: pages.filter(hasMeaningfulText).length,
        status: pages.every(hasMeaningfulText) ? "extraido" : pages.some(hasMeaningfulText) ? "parcial" : "requiere_revision",
        pagesWithoutText: pages.filter(p => !hasMeaningfulText(p)).map(p => p.numero_pagina),
      });
    }

    if (action === "save-ocr") {
      const documentId = String(body.documentId || "");
      const pages = Array.isArray(body.pages) ? body.pages : [];
      if (!documentId || pages.length === 0 || pages.length > 40) return json({ error: "Solicitud OCR no válida." }, 400);
      const { data: document, error: documentError } = await admin.from("documentos")
        .select("id").eq("id", documentId).single();
      if (documentError || !document) return json({ error: "No se encontró el documento." }, 404);

      let saved = 0;
      for (const item of pages) {
        const pageNumber = Number(item.pageNumber);
        const text = String(item.text || "").slice(0, 150000).trim();
        const confidence = Number(item.confidence);
        if (!Number.isInteger(pageNumber) || pageNumber < 1) continue;
        const { data: existing, error: existingError } = await admin.from("documentos_paginas")
          .select("id,texto").eq("documento_id", documentId).eq("numero_pagina", pageNumber).single();
        if (existingError || !existing || hasMeaningfulText({ texto: existing.texto || "" })) continue;
        const meaningful = hasMeaningfulText({ texto: text });
        const { error: updateError } = await admin.from("documentos_paginas")
          .update({
            texto: text,
            metodo_extraccion: meaningful ? "ocr" : "ocr_sin_resultado",
            ocr_confianza: Number.isFinite(confidence) ? Math.max(0, Math.min(100, confidence)) : null,
          }).eq("id", existing.id);
        if (updateError) return json({ error: "No se pudo guardar el OCR de la página " + pageNumber + ": " + updateError.message }, 500);
        saved++;
      }

      const { data: pageRows, error: pageRowsError } = await admin.from("documentos_paginas")
        .select("numero_pagina,texto,metodo_extraccion").eq("documento_id", documentId);
      if (pageRowsError) return json({ error: "Se guardó el OCR, pero no se pudo comprobar el resultado: " + pageRowsError.message }, 500);
      const usefulPages = (pageRows || []).filter(p => hasMeaningfulText({ texto: p.texto || "" })).length;
      const totalPages = (pageRows || []).length;
      const status = usefulPages === totalPages && totalPages > 0 ? "extraido" : usefulPages > 0 ? "parcial" : "requiere_revision";
      const { error: statusError } = await admin.from("documentos").update({ estado_extraccion: status }).eq("id", documentId);
      if (statusError) return json({ error: "Se guardó el OCR, pero no se pudo actualizar el estado: " + statusError.message }, 500);
      return json({
        success: true,
        savedPages: saved,
        pagesWithText: usefulPages,
        totalPages,
        status,
        pagesWithoutText: (pageRows || []).filter(p => !hasMeaningfulText({ texto: p.texto || "" })).map(p => p.numero_pagina),
        pagesFromOcr: (pageRows || []).filter(p => p.metodo_extraccion === "ocr").map(p => p.numero_pagina),
      });
    }

    if (action === "list") {
      const { data, error } = await admin.from("documentos")
        .select("id,titulo,nombre_archivo,total_paginas,estado_extraccion,creado_en,storage_path,temas(numero,nombre,bloques(orden)),apartados(codigo,nombre),documentos_paginas(numero_pagina,texto,metodo_extraccion,ocr_confianza)")
        .order("creado_en", { ascending: false });
      if (error) return json({ error: error.message }, 500);
      return json({ documents: data || [] });
    }

    if (action === "download-url") {
      const path = String(body.path || "");
      if (!path.startsWith("bloque-") || !path.toLowerCase().endsWith(".pdf")) return json({ error: "Ruta no válida." }, 400);
      const { data, error } = await admin.storage.from(BUCKET).createSignedUrl(path, 120);
      if (error || !data) return json({ error: error?.message || "No se pudo generar el enlace." }, 500);
      return json({ url: data.signedUrl });
    }

    return json({ error: "Acción no reconocida." }, 400);
  } catch (error) {
    return json({ error: "Error interno al procesar el documento.", detail: String(error) }, 500);
  }
});
