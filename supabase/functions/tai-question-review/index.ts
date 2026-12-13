import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
const corsHeaders = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-tai-admin-token","Access-Control-Allow-Methods":"POST, OPTIONS"};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SECRET_KEYS = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
const ADMIN_KEY = SECRET_KEYS.default || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ADMIN_TOKEN = Deno.env.get("TAI_DOCUMENT_UPLOAD_TOKEN") || "";
function json(data: unknown, status = 200) { return new Response(JSON.stringify(data), {status,headers:{...corsHeaders,"Content-Type":"application/json"}}); }
function safeEqual(a:string,b:string) { const aa=new TextEncoder().encode(a),bb=new TextEncoder().encode(b); if(aa.length!==bb.length)return false; let diff=0; for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i]; return diff===0; }
function adminClient() { if(!ADMIN_KEY)throw new Error("No está configurada la clave administrativa de Supabase."); const adminFetch:typeof fetch=(input,init={})=>{const headers=new Headers(init.headers);headers.set("apikey",ADMIN_KEY);headers.delete("Authorization");return fetch(input,{...init,headers});}; return createClient(SUPABASE_URL,ADMIN_KEY,{global:{fetch:adminFetch},auth:{persistSession:false,autoRefreshToken:false}}); }
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
 if(req.method!=="POST")return json({error:"Método no permitido."},405);
 if(!ADMIN_TOKEN)return json({error:"Falta configurar TAI_DOCUMENT_UPLOAD_TOKEN."},503);
 if(!safeEqual(req.headers.get("x-tai-admin-token")||"",ADMIN_TOKEN))return json({error:"La autorización ha caducado o no es válida. Vuelve a conectar desde Documentos."},401);
 try {
  const body=await req.json(); const admin=adminClient();
  if(body.action==="list"){
   let query=admin.from("preguntas").select("id,apartado_id,enunciado,explicacion,dificultad,activa,estado_revision,creada_en,apartados(id,codigo,nombre,temas(id,bloque_id,numero,nombre,bloques(orden,nombre))),opciones(id,texto,es_correcta,orden),pregunta_fuentes(pagina,referencia,estado_verificacion,fuentes_preguntas(id,titulo,tipo))").order("creada_en",{ascending:false});
   if(body.apartadoId)query=query.eq("apartado_id",Number(body.apartadoId));
   const {data,error}=await query;if(error)return json({error:error.message},500);return json({questions:data||[]});
  }
  if(body.action==="update"){
   const id=Number(body.id),question=String(body.enunciado||"").trim(),explanation=String(body.explicacion||"").trim(),options=Array.isArray(body.options)?body.options:[],status=String(body.estado_revision||"revisada");
   if(!Number.isInteger(id)||id<=0||!question||!explanation)return json({error:"Completa el enunciado y la explicación."},400);
   if(!["pendiente_revision","revisada","verificada","descartada"].includes(status))return json({error:"Estado de revisión no válido."},400);
   if(options.length!==4||options.some((o:any)=>!String(o.texto||"").trim())||options.filter((o:any)=>o.es_correcta===true).length!==1)return json({error:"La pregunta debe tener cuatro opciones y exactamente una respuesta correcta."},400);
   const {data:existing,error:existingError}=await admin.from("preguntas").select("id").eq("id",id).single();if(existingError||!existing)return json({error:"No se encontró la pregunta."},404);
   const {data:currentOptions,error:optionsError}=await admin.from("opciones").select("id,orden").eq("pregunta_id",id).order("orden");if(optionsError||!currentOptions||currentOptions.length!==4)return json({error:"No se han encontrado exactamente cuatro opciones para esta pregunta."},409);
   const {error:questionError}=await admin.from("preguntas").update({enunciado:question,explicacion:explanation,estado_revision:status,activa:status!=="descartada"}).eq("id",id);if(questionError)return json({error:questionError.message},500);
   for(let i=0;i<4;i++){const {error}=await admin.from("opciones").update({texto:String(options[i].texto).trim(),es_correcta:options[i].es_correcta===true,orden:i+1}).eq("id",currentOptions[i].id).eq("pregunta_id",id);if(error)return json({error:"La pregunta se guardó, pero falló una opción: "+error.message},500);}
   return json({success:true,id,estado_revision:status,activa:status!=="descartada"});
  }
  return json({error:"Acción no reconocida."},400);
 }catch(error){return json({error:"Error interno al revisar preguntas.",detail:String(error)},500);}
});