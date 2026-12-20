/* Exámenes oficiales TAI 2019, 2023, 2024 y 2025: usa el motor común de tests e historial. */
let OFFICIAL_EXAM_SECTIONS = [];
let OFFICIAL_EXAM_FILTERS_READY = false;
let OFFICIAL_EXAM_EVENTS_READY = false;
let OFFICIAL_EXAM_YEAR = 2025;

async function openExamsView() {
  closeMobileMenu();
  ['view-setup','view-quiz','view-results','view-errors','view-documents','view-latest','view-agenda','view-commands','view-relational-study','view-protocols'].forEach(id => { const el=document.getElementById(id); if(el) el.classList.add('hidden'); });
  document.getElementById('view-exams').classList.remove('hidden');
  document.getElementById('btn-home-nav').classList.remove('hidden');
  document.getElementById('btn-documents-nav').classList.add('hidden');
  document.getElementById('btn-commands-nav').classList.add('hidden');
  document.getElementById('btn-relational-study-nav').classList.add('hidden');
  document.getElementById('header-block-name').textContent='Exámenes oficiales';
  document.getElementById('header-theme-name').textContent='2019, 2023, 2024 y 2025';
  await loadOfficialExamFilters();
  window.scrollTo({top:0,behavior:'smooth'});
}
async function loadOfficialExamFilters() {
  const summary=document.getElementById('official-filter-summary');
  OFFICIAL_EXAM_YEAR=Number(document.getElementById('official-filter-year')?.value)||OFFICIAL_EXAM_YEAR||2025;
  if (OFFICIAL_EXAM_FILTERS_READY) { updateOfficialSectionOptions(); return; }
  try {
    const {data:officialQuestions,error:questionsError}=await sb.from('preguntas').select('apartado_id').like('codigo_examen','TAI'+OFFICIAL_EXAM_YEAR+'-%');
    if(questionsError) throw questionsError;
    const sectionIds=[...new Set((officialQuestions||[]).map(q=>q.apartado_id).filter(Boolean))];
    const {data,error}=await sb.from('apartados').select('id,codigo,nombre,tema_id').in('id',sectionIds).order('orden');
    if(error) throw error;
    OFFICIAL_EXAM_SECTIONS=data||[];
    const block=document.getElementById('official-filter-block');
    block.innerHTML='<option value="">Todos los bloques</option>'+BLOCKS.map(b=>'<option value="'+b.id+'">'+b.nombre+'</option>').join('');
    const theme=document.getElementById('official-filter-theme');
    theme.innerHTML='<option value="">Todos los temas</option>';
    const section=document.getElementById('official-filter-section');
    section.innerHTML='<option value="">Todos los apartados</option>';
    if(!OFFICIAL_EXAM_EVENTS_READY) {
      block.addEventListener('change',()=>{theme.value='';updateOfficialThemeOptions();updateOfficialSectionOptions();});
      theme.addEventListener('change',()=>updateOfficialSectionOptions());
      section.addEventListener('change',updateOfficialFilterSummary);
      document.getElementById('official-filter-year').addEventListener('change',async()=>{
        OFFICIAL_EXAM_YEAR=Number(document.getElementById('official-filter-year').value)||2025;
        document.getElementById('official-filter-block').value='';
        document.getElementById('official-filter-theme').value='';
        document.getElementById('official-filter-section').value='';
        OFFICIAL_EXAM_FILTERS_READY=false;
        updateOfficialExamModelControls();
        await loadOfficialExamFilters();
      });
      OFFICIAL_EXAM_EVENTS_READY=true;
    }
    OFFICIAL_EXAM_FILTERS_READY=true;
    updateOfficialExamModelControls();
    updateOfficialThemeOptions();
    updateOfficialSectionOptions();
    summary.textContent='Filtros disponibles para los 4 bloques y sus temas y apartados.';
  } catch(error) {
    summary.textContent='No se pudieron cargar los filtros: '+(error.message||error);
  }
}
function updateOfficialExamModelControls() {
  const year=Number(document.getElementById('official-filter-year')?.value)||2025;
  const model=document.getElementById('official-filter-model');
  if(!model) return;
  if(year===2019) {
    model.innerHTML='<option value="LI">Modelo único (LI)</option>';
    model.value='LI';
  } else if(year===2023) {
    model.innerHTML='<option value="L">Modelo único (TAI-L)</option>';
    model.value='L';
  } else {
    model.innerHTML='<option value="ALL">A y B</option><option value="A">Solo A</option><option value="B">Solo B</option>';
    if(!['ALL','A','B'].includes(model.value)) model.value='ALL';
  }
  const single=[2019,2023].includes(year);
  ['a','b','all'].forEach(k=>{const el=document.getElementById('official-card-'+k);if(el)el.classList.toggle('hidden',single);});
  const l=document.getElementById('official-card-l');
  if(l) l.classList.toggle('hidden',year!==2023);
  const li=document.getElementById('official-card-li');
  if(li) li.classList.toggle('hidden',year!==2019);
}
function updateOfficialThemeOptions() {
  const blockId=Number(document.getElementById('official-filter-block').value)||null;
  const select=document.getElementById('official-filter-theme');
  const current=select.value;
  const rows=THEMES.filter(t=>!blockId||t.bloque_id===blockId);
  const compactName = value => {
    const first = String(value || '').split(/[.;]/)[0].trim();
    return first.length > 48 ? first.slice(0, 45).trimEnd() + '…' : first;
  };
  select.innerHTML='<option value="">Todos los temas</option>'+rows.map(t=>'<option value="'+t.id+'">Tema '+t.numero+' · '+compactName(t.nombre)+'</option>').join('');
  if(rows.some(t=>String(t.id)===current)) select.value=current;
}
function updateOfficialSectionOptions() {
  const blockId=Number(document.getElementById('official-filter-block').value)||null;
  const themeId=Number(document.getElementById('official-filter-theme').value)||null;
  const validThemes=THEMES.filter(t=>(!blockId||t.bloque_id===blockId)&&(!themeId||t.id===themeId));
  const ids=new Set(validThemes.map(t=>t.id));
  const rows=OFFICIAL_EXAM_SECTIONS.filter(a=>ids.has(a.tema_id));
  const select=document.getElementById('official-filter-section');
  const current=select.value;
  const themeById = Object.fromEntries(THEMES.map(t=>[t.id,t]));
  const sectionLabel = a => {
    if (String(a.codigo || '').startsWith('EX')) {
      const theme = themeById[a.tema_id];
      return 'Tema '+(theme?.numero || '')+' · Preguntas oficiales '+OFFICIAL_EXAM_YEAR;
    }
    return a.nombre;
  };
  select.innerHTML='<option value="">Todos los apartados</option>'+rows.map(a=>'<option value="'+a.id+'">'+sectionLabel(a)+'</option>').join('');
  if(rows.some(a=>String(a.id)===current)) select.value=current;
  updateOfficialFilterSummary();
}
function updateOfficialFilterSummary() {
  const blockId=Number(document.getElementById('official-filter-block').value)||null;
  const themeId=Number(document.getElementById('official-filter-theme').value)||null;
  const sectionId=Number(document.getElementById('official-filter-section').value)||null;
  const theme=THEMES.find(t=>t.id===themeId);
  const section=OFFICIAL_EXAM_SECTIONS.find(a=>a.id===sectionId);
  const bits=[];
  if(blockId){const b=BLOCKS.find(x=>x.id===blockId);if(b)bits.push(b.nombre);}
  if(theme)bits.push('Tema '+theme.numero);
  if(section) {
    const theme=THEMES.find(t=>t.id===section.tema_id);
    bits.push(String(section.codigo || '').startsWith('EX')
      ? 'Tema '+(theme?.numero || '')+' · Preguntas oficiales '+OFFICIAL_EXAM_YEAR
      : section.nombre);
  }
  document.getElementById('official-filter-summary').textContent=bits.length?'Filtro actual: '+bits.join(' · ') :'Sin filtros: se incluirán todas las preguntas oficiales de '+OFFICIAL_EXAM_YEAR+'.';
}
async function resetOfficialExamFilters() {
  document.getElementById('official-filter-year').value='2025';
  OFFICIAL_EXAM_YEAR=2025;
  updateOfficialExamModelControls();
  document.getElementById('official-filter-block').value='';
  document.getElementById('official-filter-theme').value='';
  document.getElementById('official-filter-section').value='';
  document.getElementById('official-filter-model').value='ALL';
  OFFICIAL_EXAM_FILTERS_READY=false;
  await loadOfficialExamFilters();
}
function startFilteredOfficialExam() {
  const filters={
    blockId:Number(document.getElementById('official-filter-block').value)||null,
    themeId:Number(document.getElementById('official-filter-theme').value)||null,
    sectionId:Number(document.getElementById('official-filter-section').value)||null
  };
  startOfficialExam(document.getElementById('official-filter-model').value,filters);
}
async function startOfficialExam(model, filters = null) {
  const status=document.getElementById('official-exam-status');
  const buttons=[...document.querySelectorAll('#view-exams button[onclick^="startOfficialExam"]')];
  buttons.forEach(b=>b.disabled=true); status.textContent='Cargando el examen y sus opciones...';
  try {
    const year=Number(document.getElementById('official-filter-year').value)||2025;
    OFFICIAL_EXAM_YEAR=year;
    const codes=year===2019?['TAI-2019-LI']:(year===2023?['TAI-2023-L']:(model==='ALL'?['TAI-'+year+'-A','TAI-'+year+'-B']:['TAI-'+year+'-'+model]));
    const {data:exams,error:ee}=await sb.from('examenes').select('id,codigo,titulo,modelo').in('codigo',codes); if(ee)throw ee;
    if(!exams||exams.length!==codes.length)throw new Error('No se han encontrado todos los modelos seleccionados.');
    const {data:occ,error:oe}=await sb.from('examen_preguntas').select('examen_id,pregunta_id,numero,es_reserva,anulada,respuesta_oficial').in('examen_id',exams.map(e=>e.id)); if(oe)throw oe;
    let ordered=(occ||[]).slice().sort((a,b)=>a.examen_id-b.examen_id||Number(a.es_reserva)-Number(b.es_reserva)||a.numero-b.numero);
    if(!ordered.length)throw new Error('Este examen todavía no tiene preguntas vinculadas.');
    const ids=ordered.map(x=>x.pregunta_id);
    const {data:questions,error:qe}=await sb.from('preguntas').select('id,apartado_id,enunciado,explicacion,anulada').in('id',ids);
    if(qe)throw qe;
    const questionIdsById=Object.fromEntries((questions||[]).map(q=>[q.id,q]));
    const apIds=[...new Set((questions||[]).map(q=>q.apartado_id))];
    const {data:sections,error:se}=await sb.from('apartados').select('id,codigo,nombre,tema_id').in('id',apIds);
    if(se)throw se;
    const aBy=Object.fromEntries((sections||[]).map(a=>[a.id,a]));
    const tBy=Object.fromEntries(THEMES.map(t=>[t.id,t]));
    const bBy=Object.fromEntries(BLOCKS.map(b=>[b.id,b]));
    ordered=ordered.filter(item=>{
      const q=questionIdsById[item.pregunta_id],ap=q&&aBy[q.apartado_id],theme=ap&&tBy[ap.tema_id];
      return !!q&&!!ap&&(!filters||(!filters.blockId||theme?.bloque_id===filters.blockId)&&(!filters.themeId||ap.tema_id===filters.themeId)&&(!filters.sectionId||ap.id===filters.sectionId));
    });
    if(!ordered.length)throw new Error('No hay preguntas oficiales de '+year+' para los filtros seleccionados.');
    const filteredQuestionIds=[...new Set(ordered.map(x=>x.pregunta_id))];
    const {data:options,error:ope}=await sb.from('opciones').select('id,pregunta_id,texto,es_correcta,orden').in('pregunta_id',filteredQuestionIds).order('orden');
    if(ope)throw ope;
    const qBy=Object.fromEntries((questions||[]).map(q=>[q.id,q]));
    const oBy={}; (options||[]).forEach(o=>(oBy[o.pregunta_id]||=[]).push(o));
    const usedSections=(sections||[]).filter(a=>ordered.some(item=>qBy[item.pregunta_id]?.apartado_id===a.id));
    SUBTOPICS=usedSections.map(a=>({id:a.codigo+'-'+a.tema_id,code:a.codigo,title:a.nombre,desc:'',_dbId:a.id}));
    ACTIVE_THEME_IDS=[...new Set(usedSections.map(a=>a.tema_id))];
    TEMA_ID=ACTIVE_THEME_IDS.length===1?ACTIVE_THEME_IDS[0]:null;
    CURRENT_THEME=TEMA_ID?THEMES.find(t=>t.id===TEMA_ID):null;
    const selectedBlock=filters?.blockId?BLOCKS.find(b=>b.id===filters.blockId):null;
    const selectedTheme=filters?.themeId?THEMES.find(t=>t.id===filters.themeId):null;
    document.getElementById('header-block-name').textContent=selectedBlock?selectedBlock.nombre:(ACTIVE_THEME_IDS.length===1?(BLOCKS.find(b=>b.id===CURRENT_THEME?.bloque_id)?.nombre||'Exámenes oficiales'):'Exámenes oficiales');
    document.getElementById('header-theme-name').textContent=selectedTheme?('Tema '+selectedTheme.numero):(TEMA_ID?'Tema '+CURRENT_THEME.numero :year+' · Selección');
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
