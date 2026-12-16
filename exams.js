/* Exámenes oficiales TAI 2025: usa el motor común de tests e historial. */
async function openExamsView() {
  closeMobileMenu();
  ['view-setup','view-quiz','view-results','view-errors','view-documents','view-latest','view-agenda','view-commands','view-relational-study','view-protocols'].forEach(id => {
    const el = document.getElementById(id); if (el) el.classList.add('hidden');
  });
  document.getElementById('view-exams').classList.remove('hidden');
  document.getElementById('btn-home-nav').classList.remove('hidden');
  document.getElementById('btn-documents-nav').classList.add('hidden');
  document.getElementById('btn-commands-nav').classList.add('hidden');
  document.getElementById('btn-relational-study-nav').classList.add('hidden');
  document.getElementById('header-block-name').textContent = 'Exámenes oficiales';
  document.getElementById('header-theme-name').textContent = '2025';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function startOfficialExam(model) {
  const status = document.getElementById('official-exam-status');
  const buttons = [...document.querySelectorAll('#view-exams button[onclick^="startOfficialExam"]')];
  buttons.forEach(b => b.disabled = true);
  status.textContent = 'Cargando el examen y sus opciones...';
  try {
    const codes = model === 'ALL' ? ['TAI-2025-A','TAI-2025-B'] : ['TAI-2025-' + model];
    const { data: exams, error: examError } = await sb.from('examenes')
      .select('id,codigo,titulo,modelo').in('codigo', codes);
    if (examError) throw examError;
    if (!exams || exams.length !== codes.length) throw new Error('No se han encontrado todos los modelos seleccionados.');
    const examIds = exams.map(e => e.id);
    const { data: occurrences, error: occurrenceError } = await sb.from('examen_preguntas')
      .select('examen_id,pregunta_id,numero,es_reserva,anulada,respuesta_oficial')
      .in('examen_id', examIds);
    if (occurrenceError) throw occurrenceError;
    const ordered = (occurrences || []).slice().sort((a,b) =>
      a.examen_id - b.examen_id || Number(a.es_reserva) - Number(b.es_reserva) || a.numero - b.numero
    );
    if (!ordered.length) throw new Error('Este examen todavía no tiene preguntas vinculadas.');
    const questionIds = ordered.map(x => x.pregunta_id);
    const { data: questions, error: questionError } = await sb.from('preguntas')
      .select('id,apartado_id,enunciado,explicacion,anulada').in('id', questionIds);
    if (questionError) throw questionError;
    const { data: options, error: optionError } = await sb.from('opciones')
      .select('id,pregunta_id,texto,es_correcta,orden').in('pregunta_id', questionIds).order('orden');
    if (optionError) throw optionError;
    const { data: sections, error: sectionError } = await sb.from('apartados')
      .select('id,codigo,nombre,tema_id').in('id', [...new Set((questions || []).map(q => q.apartado_id))]);
    if (sectionError) throw sectionError;
    const questionById = Object.fromEntries((questions || []).map(q => [q.id,q]));
    const optionsById = {};
    (options || []).forEach(o => (optionsById[o.pregunta_id] ||= []).push(o));
    const sectionById = Object.fromEntries((sections || []).map(a => [a.id,a]));
    const themeById = Object.fromEntries(THEMES.map(t => [t.id,t]));
    const blockById = Object.fromEntries(BLOCKS.map(b => [b.id,b]));
    SUBTOPICS = (sections || []).map(a => ({id:a.codigo,code:a.codigo,title:a.nombre,desc:'',_dbId:a.id}));
    ACTIVE_THEME_IDS = [...new Set((sections || []).map(a => a.tema_id))];
    TEMA_ID = ACTIVE_THEME_IDS.length === 1 ? ACTIVE_THEME_IDS[0] : null;
    CURRENT_THEME = TEMA_ID ? THEMES.find(t => t.id === TEMA_ID) : null;
    const pool = ordered.map(item => {
      const q = questionById[item.pregunta_id], ap = sectionById[q?.apartado_id];
      if (!q || !ap) throw new Error('Falta una pregunta o su apartado en el modelo ' + model + '.');
      const theme = themeById[ap.tema_id], block = theme && blockById[theme.bloque_id];
      const opts = (optionsById[q.id] || []).slice().sort((a,b) => a.orden-b.orden);
      const annulled = !!item.anulada || !!q.anulada;
      if (opts.length !== 4) throw new Error('La pregunta ' + item.numero + ' del modelo ' + model + ' no tiene cuatro opciones.');
      if (!annulled && opts.filter(o => o.es_correcta).length !== 1) throw new Error('La pregunta ' + item.numero + ' del modelo ' + model + ' no tiene una única respuesta oficial.');
      if (annulled && opts.some(o => o.es_correcta)) throw new Error('La pregunta anulada ' + item.numero + ' tiene una opción marcada como correcta.');
      return {
        id:'exam-'+item.examen_id+'-'+(item.es_reserva?'R':'P')+'-'+item.numero,
        _dbId:q.id, apartadoDbId:ap.id, subtopic:ap.codigo, subtopicName:ap.nombre,
        themeId:theme?.id || null, blockId:theme?.bloque_id || null,
        question:'Modelo '+(item.examen_id===exams.find(e=>e.modelo==='A')?.id?'A':'B')+' · '+(item.es_reserva?'Reserva ':'Pregunta ')+item.numero+'. '+q.enunciado,
        options:opts.map(o=>o.texto), optionIds:opts.map(o=>o.id),
        correctIndex:opts.findIndex(o=>o.es_correcta), explanation:q.explicacion,
        anulada:annulled
      };
    });
    state.shuffleQuestions = false;
    state.shuffleOptions = false;
    state.useTimer = false;
    launchQuizSession(pool, document.getElementById('official-exam-mode').value);
    status.textContent = 'Examen cargado: '+pool.length+' apariciones.';
  } catch (error) {
    console.error(error);
    status.textContent = 'No se pudo iniciar el examen: '+(error.message || error);
  } finally {
    buttons.forEach(b => b.disabled = false);
  }
}
