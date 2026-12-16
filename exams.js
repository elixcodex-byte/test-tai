/* Exámenes oficiales TAI 2025: usa el motor común de tests e historial. */
async function openExamsView() {
  closeMobileMenu();
  ['view-setup','view-quiz','view-results','view-errors','view-documents','view-latest','view-agenda','view-commands','view-relational-study','view-protocols'].forEach(id => { const el=document.getElementById(id); if(el) el.classList.add('hidden'); });
  document.getElementById('view-exams').classList.remove('hidden');
  document.getElementById('btn-home-nav').classList.remove('hidden');
  document.getElementById('btn-documents-nav').classList.add('hidden');
  document.getElementById('btn-commands-nav').classList.add('hidden');
  document.getElementById('btn-relational-study-nav').classList.add('hidden');
  document.getElementById('header-block-name').textContent='Exámenes oficiales';
  document.getElementById('header-theme-name').textContent='2025';
  window.scrollTo({top:0,behavior:'smooth'});
}
async function startOfficialExam(model) {
  const status=document.getElementById('official-exam-status');
  const buttons=[...document.querySelectorAll('#view-exams button[onclick^="startOfficialExam"]')];
  buttons.forEach(b=>b.disabled=true); status.textContent='Cargando el examen y sus opciones...';
  try {
    const codes=model==='ALL'?['TAI-2025-A','TAI-2025-B']:['TAI-2025-'+model];
    const {data:exams,error:ee}=await sb.from('examenes').select('id,codigo,titulo,modelo').in('codigo',codes); if(ee)throw ee;
    if(!exams||exams.length!==codes.length)throw new Error('No se han encontrado todos los modelos seleccionados.');
    const {data:occ,error:oe}=await sb.from('examen_preguntas').select('examen_id,pregunta_id,numero,es_reserva,anulada,respuesta_oficial').in('examen_id',exams.map(e=>e.id)); if(oe)throw oe;
    const ordered=(occ||[]).slice().sort((a,b)=>a.examen_id-b.examen_id||Number(a.es_reserva)-Number(b.es_reserva)||a.numero-b.numero);
    if(!ordered.length)throw new Error('Este examen todavía no tiene preguntas vinculadas.');
    const ids=ordered.map(x=>x.pregunta_id);
    const [{data:questions,error:qe},{data:options,error:ope},{data:sections,error:se}]=await Promise.all([
      sb.from('preguntas').select('id,apartado_id,enunciado,explicacion,anulada').in('id',ids),
      sb.from('opciones').select('id,pregunta_id,texto,es_correcta,orden').in('pregunta_id',ids).order('orden'),
      sb.from('apartados').select('id,codigo,nombre,tema_id').in('id',[...new Set((await sb.from('preguntas').select('apartado_id').in('id',ids)).data||[]).map(x=>x.apartado_id)])
    ]);
    if(qe)throw qe;if(ope)throw ope;if(se)throw se;
    const qBy=Object.fromEntries((questions||[]).map(q=>[q.id,q])); const oBy={}; (options||[]).forEach(o=>(oBy[o.pregunta_id]||=[]).push(o));
    const aBy=Object.fromEntries((sections||[]).map(a=>[a.id,a])); const tBy=Object.fromEntries(THEMES.map(t=>[t.id,t])); const bBy=Object.fromEntries(BLOCKS.map(b=>[b.id,b]));
    SUBTOPICS=(sections||[]).map(a=>({id:a.codigo+'-'+a.tema_id,code:a.codigo,title:a.nombre,desc:'',_dbId:a.id}));
    ACTIVE_THEME_IDS=[...new Set((sections||[]).map(a=>a.tema_id))]; TEMA_ID=ACTIVE_THEME_IDS.length===1?ACTIVE_THEME_IDS[0]:null; CURRENT_THEME=TEMA_ID?THEMES.find(t=>t.id===TEMA_ID):null;
    const pool=ordered.map(item=>{
      const q=qBy[item.pregunta_id],ap=q&&aBy[q.apartado_id]; if(!q||!ap)throw new Error('Falta una pregunta o su apartado.');
      const theme=tBy[ap.tema_id],block=theme&&bBy[theme.bloque_id],opts=(oBy[q.id]||[]).slice().sort((a,b)=>a.orden-b.orden),ann=!!item.anulada||!!q.anulada;
      if(opts.length!==4)throw new Error('La pregunta '+item.numero+' no tiene cuatro opciones.');
      if(!ann&&opts.filter(o=>o.es_correcta).length!==1)throw new Error('La pregunta '+item.numero+' no tiene una única respuesta oficial.');
      if(ann&&opts.some(o=>o.es_correcta))throw new Error('La pregunta anulada '+item.numero+' tiene respuesta marcada.');
      const modelLabel=exams.find(e=>e.id===item.examen_id)?.modelo||model;
      return {id:'exam-'+item.examen_id+'-'+(item.es_reserva?'R':'P')+'-'+item.numero,_dbId:q.id,apartadoDbId:ap.id,subtopic:ap.codigo+'-'+ap.tema_id,subtopicName:ap.nombre,themeId:theme?.id||null,blockId:theme?.bloque_id||null,question:'Modelo '+modelLabel+' · '+(item.es_reserva?'Reserva ':'Pregunta ')+item.numero+'. '+q.enunciado,options:opts.map(o=>o.texto),optionIds:opts.map(o=>o.id),correctIndex:opts.findIndex(o=>o.es_correcta),explanation:q.explicacion,anulada:ann};
    });
    state.shuffleQuestions=false;state.shuffleOptions=false;state.useTimer=false;
    launchQuizSession(pool,document.getElementById('official-exam-mode').value);
    status.textContent='Examen cargado: '+pool.length+' apariciones.';
  } catch(error) { console.error(error);status.textContent='No se pudo iniciar el examen: '+(error.message||error); }
  finally { buttons.forEach(b=>b.disabled=false); }
}
