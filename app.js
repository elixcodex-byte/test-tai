/**
     * CONEXION A SUPABASE: el banco de preguntas y el historial de
     * errores viven en la base de datos, no en este archivo.
     */
    const SUPABASE_URL = 'https://jjneavehwdeihqyqyrmj.supabase.co';
    const SUPABASE_KEY = 'sb_publishable_giN9FmbfO4-PJj-VhoZQCg_sgk_0KW2';
    const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

    let BLOCKS = [];
    let THEMES = [];
    let CURRENT_THEME = null;
    let SUBTOPICS = [];
    let QUESTION_BANK = [];
    let TEMA_ID = null;
    let THEME_LOAD_TOKEN = 0;
    const ADMIN_ACCESS_STORAGE_KEY = 'tai_admin_session_v2';
    // Elimina la versión anterior, que guardaba la contraseña administrativa sin cifrar.
    localStorage.removeItem('tai_admin_access_v1');
    function restoreAdminAccess() {
      try {
        const saved = JSON.parse(localStorage.getItem(ADMIN_ACCESS_STORAGE_KEY) || 'null');
        if (saved && saved.token && saved.expiresAt > Date.now()) return saved.token;
        localStorage.removeItem(ADMIN_ACCESS_STORAGE_KEY);
      } catch (_) {
        localStorage.removeItem(ADMIN_ACCESS_STORAGE_KEY);
      }
      return '';
    }
    function rememberAdminAccess(token, expiresAt) {
      localStorage.setItem(ADMIN_ACCESS_STORAGE_KEY, JSON.stringify({
        token,
        expiresAt: Number(expiresAt)
      }));
    }
    function forgetAdminAccess() {
      DOCUMENT_ADMIN_TOKEN = '';
      localStorage.removeItem(ADMIN_ACCESS_STORAGE_KEY);
      const locked = document.getElementById('docs-admin-locked');
      const panel = document.getElementById('docs-admin-panel');
      const reviewLocked = document.getElementById('review-admin-locked');
      const reviewPanel = document.getElementById('review-admin-panel');
      if (locked) locked.classList.remove('hidden');
      if (panel) panel.classList.add('hidden');
      if (reviewLocked) reviewLocked.classList.remove('hidden');
      if (reviewPanel) reviewPanel.classList.add('hidden');
    }
    let DOCUMENT_ADMIN_TOKEN = restoreAdminAccess();
    let ACTIVE_THEME_IDS = [];

    let latestQuestionsPool = [];
    let latestQuestionsPage = 1;
    let latestQuestionsLoadToken = 0;
    const LATEST_QUESTIONS_PAGE_SIZE = 50;

    function openLatestQuestionsView() {
      closeMobileMenu();
      ['view-setup','view-quiz','view-results','view-errors','view-documents','view-agenda','view-exams'].forEach(id => document.getElementById(id).classList.add('hidden'));
      document.getElementById('view-latest').classList.remove('hidden');
      document.getElementById('view-commands').classList.add('hidden');
      document.getElementById('view-relational-study').classList.add('hidden');
      document.getElementById('btn-home-nav').classList.remove('hidden');
      document.getElementById('btn-documents-nav').classList.add('hidden');
      document.getElementById('btn-commands-nav').classList.remove('hidden');
      const blockSelect = document.getElementById('latest-block');
      if (blockSelect.options.length === 1) BLOCKS.forEach(b => {
        const option = document.createElement('option');
        option.value = String(b.id); option.textContent = 'Bloque ' + b.orden + ' · ' + b.nombre;
        blockSelect.appendChild(option);
      });
      updateLatestThemeFilter();
      loadLatestQuestionsView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function updateLatestThemeFilter() {
      const blockValue = document.getElementById('latest-block').value;
      const themeSelect = document.getElementById('latest-theme');
      const current = themeSelect.value;
      const filtered = blockValue === 'all' ? THEMES : THEMES.filter(t => String(t.bloque_id) === blockValue);
      themeSelect.innerHTML = '<option value="all">Todos los temas</option>';
      filtered.forEach(t => {
        const option = document.createElement('option');
        option.value = String(t.id); option.textContent = 'Tema ' + t.numero + ' · ' + t.nombre;
        themeSelect.appendChild(option);
      });
      if ([...themeSelect.options].some(o => o.value === current)) themeSelect.value = current;
    }

    function changeLatestQuestionsPage(direction) {
      const pages = Math.max(1, Math.ceil(latestQuestionsPool.length / LATEST_QUESTIONS_PAGE_SIZE));
      latestQuestionsPage = Math.max(1, Math.min(pages, latestQuestionsPage + direction));
      renderLatestQuestionsPage();
    }

    async function renderLatestQuestionsPage() {
      const list = document.getElementById('latest-questions-list');
      const pagination = document.getElementById('latest-pagination');
      const start = (latestQuestionsPage - 1) * LATEST_QUESTIONS_PAGE_SIZE;
      const rows = latestQuestionsPool.slice(start, start + LATEST_QUESTIONS_PAGE_SIZE);
      const pages = Math.max(1, Math.ceil(latestQuestionsPool.length / LATEST_QUESTIONS_PAGE_SIZE));
      list.innerHTML = '<div class="p-5 text-center text-sm text-slate-500">Cargando fuentes de esta página...</div>';
      try {
        const ids = rows.map(q => q._dbId);
        const sourceById = {};
        if (ids.length) {
          const { data, error } = await sb.from('pregunta_fuentes').select('pregunta_id,fuentes_preguntas(titulo,nombre_archivo)').in('pregunta_id', ids);
          if (error) throw error;
          (data || []).forEach(s => {
            const src = Array.isArray(s.fuentes_preguntas) ? s.fuentes_preguntas[0] : s.fuentes_preguntas;
            if (src) sourceById[s.pregunta_id] = src.titulo || src.nombre_archivo || 'Documento de apuntes';
          });
        }
        list.innerHTML = '';
        rows.forEach((q, i) => {
          const card = document.createElement('article');
          card.className = 'rounded-xl border border-slate-200 p-4 sm:p-5 space-y-2';
          const meta = document.createElement('div'); meta.className = 'flex flex-wrap items-center justify-between gap-2 text-xs';
          const topic = document.createElement('span'); topic.className = 'font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-1 rounded-md'; topic.textContent = q.themeLabel + ' · ' + q.subtopicName;
          const date = document.createElement('span'); date.className = 'text-slate-500'; date.textContent = q.createdAt ? new Date(q.createdAt).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : 'Fecha no disponible';
          meta.append(topic, date);
          const title = document.createElement('p'); title.className = 'text-sm font-semibold text-slate-900 leading-relaxed'; title.textContent = (start + i + 1) + '. ' + q.question;
          card.append(meta, title);
          if (sourceById[q._dbId]) { const source = document.createElement('p'); source.className = 'text-xs text-slate-500'; source.textContent = 'Fuente: ' + sourceById[q._dbId]; card.appendChild(source); }
          list.appendChild(card);
        });
        pagination.classList.toggle('hidden', latestQuestionsPool.length <= LATEST_QUESTIONS_PAGE_SIZE);
        document.getElementById('latest-page-summary').textContent = 'Página ' + latestQuestionsPage + ' de ' + pages + ' · Mostrando ' + (start + 1) + '–' + (start + rows.length) + ' de ' + latestQuestionsPool.length;
        document.getElementById('latest-page-prev').disabled = latestQuestionsPage <= 1;
        document.getElementById('latest-page-next').disabled = latestQuestionsPage >= pages;
      } catch (e) {
        console.error(e);
        list.innerHTML = '<div class="p-5 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">No se pudieron cargar las fuentes de esta página: ' + escapeHTML(e.message || e) + '</div>';
      }
    }

    async function loadLatestQuestionsView() {
      const list = document.getElementById('latest-questions-list');
      const summary = document.getElementById('latest-summary');
      const practiceBtn = document.getElementById('latest-practice-btn');
      const loadToken = ++latestQuestionsLoadToken;
      latestQuestionsPage = 1; latestQuestionsPool = [];
      practiceBtn.disabled = true;
      document.getElementById('latest-pagination').classList.add('hidden');
      list.innerHTML = '<div class="p-6 text-center text-sm text-slate-500">Consultando todas las preguntas incorporadas...</div>';
      try {
        const { data: apRows, error: apError } = await sb.from('apartados').select('id,codigo,nombre,tema_id');
        if (apError) throw apError;
        const apById = Object.fromEntries((apRows || []).map(a => [a.id, a]));
        const themeById = Object.fromEntries(THEMES.map(t => [t.id, t]));
        const blockById = Object.fromEntries(BLOCKS.map(b => [b.id, b]));
        const allRows = [];
        for (let from = 0; ; from += 1000) {
          const { data, error } = await sb.from('preguntas').select('id,apartado_id,enunciado,explicacion,creada_en,categoria_test,anulada')
            .eq('activa', true).order('creada_en', { ascending: false }).order('id', { ascending: false }).range(from, from + 999);
          if (error) throw error;
          allRows.push(...(data || []));
          if (!data || data.length < 1000) break;
        }
        if (loadToken !== latestQuestionsLoadToken) return;
        const blockFilter = document.getElementById('latest-block').value;
        const themeFilter = document.getElementById('latest-theme').value;
        let filtered = allRows.filter(q => {
          if (['especial_protocolos','especial_relational_definitions'].includes(q.categoria_test)) return false;
          const ap = apById[q.apartado_id], theme = ap ? themeById[ap.tema_id] : null;
          return !!theme && (themeFilter === 'all' || String(theme.id) === themeFilter) && (blockFilter === 'all' || String(theme.bloque_id) === blockFilter);
        });
        const available = filtered.length;
        const requested = document.getElementById('latest-count').value;
        if (requested !== 'all') filtered = filtered.slice(0, Number(requested));
        latestQuestionsPool = filtered.map(q => {
          const ap = apById[q.apartado_id], theme = themeById[ap.tema_id], block = blockById[theme.bloque_id];
          return { id:'q-'+q.id, _dbId:q.id, apartadoDbId:q.apartado_id, subtopic:ap.nombre, subtopicName:ap.nombre,
            themeId:theme.id, blockId:block.id, question:q.enunciado, options:[], optionIds:[], correctIndex:-1, anulada:!!q.anulada,
            explanation:q.explicacion, createdAt:q.creada_en,
            themeLabel:'Bloque '+block.orden+' · Tema '+theme.numero+' · '+theme.nombre };
        });
        if (!latestQuestionsPool.length) {
          summary.textContent = 'No hay preguntas disponibles con estos filtros.';
          list.innerHTML = '<div class="p-8 text-center text-sm text-slate-500">Todavía no hay preguntas para mostrar con esta selección.</div>';
          return;
        }
        summary.textContent = 'Hay ' + available + ' preguntas disponibles con estos filtros. ' +
          (requested === 'all' ? 'Mostrando todas.' : 'Se muestran las ' + latestQuestionsPool.length + ' más recientes.');
        practiceBtn.disabled = false;
        await renderLatestQuestionsPage();
      } catch (e) {
        if (loadToken !== latestQuestionsLoadToken) return;
        console.error(e); summary.textContent = 'No se pudieron cargar las novedades.';
        list.innerHTML = '<div class="p-6 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">Error al consultar las últimas preguntas: ' + escapeHTML(e.message || e) + '</div>';
      }
    }

    async function startLatestQuestionsQuiz() {
      if (!latestQuestionsPool.length) return;
      const button = document.getElementById('latest-practice-btn');
      button.disabled = true;
      const label = button.textContent;
      button.textContent = 'Preparando preguntas y respuestas...';
      try {
        state.shuffleOptions = document.getElementById('opt-shuffle-opt').checked;
        state.shuffleQuestions = true;
        state.useTimer = document.getElementById('opt-timer').checked;
        const optionRows = [], ids = latestQuestionsPool.map(q => q._dbId);
        for (let i = 0; i < ids.length; i += 400) {
          const batch = ids.slice(i, i + 400);
          for (let from = 0; ; from += 1000) {
            const { data, error } = await sb.from('opciones').select('id,pregunta_id,texto,es_correcta,orden')
              .in('pregunta_id', batch).order('id').range(from, from + 999);
            if (error) throw error;
            optionRows.push(...(data || []));
            if (!data || data.length < 1000) break;
          }
        }
        const byQuestion = {};
        optionRows.forEach(o => (byQuestion[o.pregunta_id] ||= []).push(o));
        const pool = latestQuestionsPool.map(q => {
          const opts = (byQuestion[q._dbId] || []).slice().sort((a,b) => a.orden-b.orden);
          if (opts.length !== 4 || (!q.anulada && opts.filter(o => o.es_correcta).length !== 1) || (q.anulada && opts.some(o => o.es_correcta)))
            throw new Error('La pregunta ' + q._dbId + ' no tiene una estructura válida de opciones. No se ha iniciado el test.');
          return { ...q, options:opts.map(o=>o.texto), optionIds:opts.map(o=>o.id), correctIndex:opts.findIndex(o=>o.es_correcta) };
        });
        ACTIVE_THEME_IDS = [...new Set(pool.map(q => q.themeId))];
        TEMA_ID = ACTIVE_THEME_IDS.length === 1 ? ACTIVE_THEME_IDS[0] : null;
        const themes = THEMES.filter(t => ACTIVE_THEME_IDS.includes(t.id));
        const blockIds = [...new Set(themes.map(t => t.bloque_id))];
        document.getElementById('header-block-name').textContent = blockIds.length === 1 ? (BLOCKS.find(b => b.id === blockIds[0]) || {}).nombre || 'TAI' : 'Varios bloques';
        document.getElementById('header-theme-name').textContent = themes.length === 1 ? 'Tema ' + themes[0].numero : themes.length + ' temas';
        document.getElementById('results-theme-name').textContent = themes.length === 1 ? 'Tema ' + themes[0].numero : themes.length + ' temas';
        launchQuizSession(shuffleArray(pool), document.getElementById('latest-mode').value);
      } catch (e) {
        console.error(e);
        document.getElementById('latest-summary').textContent = 'No se pudo preparar el test: ' + (e.message || e);
        button.disabled = false;
      } finally {
        button.textContent = label;
        if (!document.getElementById('view-quiz').classList.contains('hidden')) button.disabled = true;
      }
    }

    async function loadSyllabusFromSupabase() {
      const [blockResult, themeResult] = await Promise.all([
        sb.from('bloques').select('id,nombre,orden').order('orden'),
        sb.from('temas').select('id,bloque_id,numero,nombre,orden').order('orden')
      ]);
      if (blockResult.error) throw new Error('Error cargando bloques: ' + blockResult.error.message);
      if (themeResult.error) throw new Error('Error cargando temas: ' + themeResult.error.message);
      BLOCKS = blockResult.data || []; THEMES = themeResult.data || [];
      const blockSelect = document.getElementById('block-selector');
      blockSelect.innerHTML = BLOCKS.map(b => '<option value="' + b.id + '">' + b.nombre + '</option>').join('');
      const initialTheme = THEMES.find(t => t.numero === 7 && BLOCKS.find(b => b.id === t.bloque_id && b.orden === 4)) || THEMES[0];
      if (!initialTheme) throw new Error('No hay temas cargados en Supabase.');
      blockSelect.value = String(initialTheme.bloque_id);
      renderThemeOptions(initialTheme.id);
      blockSelect.addEventListener('change', () => {
        const firstTheme = THEMES.find(t => String(t.bloque_id) === blockSelect.value);
        renderThemeOptions(firstTheme ? firstTheme.id : null);
        if (firstTheme) selectTheme(firstTheme.id);
      });
      document.getElementById('theme-selector').addEventListener('change', e => selectTheme(Number(e.target.value)));
      await loadQuestionBankFromSupabase(initialTheme.id);
    }

    function createCompactThemeOption(value, fullLabel) {
      const option = document.createElement('option');
      option.value = String(value);
      option.textContent = fullLabel.length > 58 ? fullLabel.slice(0, 55) + '…' : fullLabel;
      option.title = fullLabel;
      return option;
    }

    function renderThemeOptions(selectedId) {
      const blockId = Number(document.getElementById('block-selector').value);
      const options = THEMES.filter(t => t.bloque_id === blockId);
      const select = document.getElementById('theme-selector');
      select.replaceChildren(...options.map(t =>
        createCompactThemeOption(t.id, 'Tema ' + t.numero + ' · ' + t.nombre)
      ));
      if (selectedId) select.value = String(selectedId);
    }

    async function selectTheme(themeId) {
      state.testScope = 'single';
      state.selectedThemeIds = new Set([themeId]);
      state.multiSelectionDirty = false;
      ACTIVE_THEME_IDS = [themeId];
      document.getElementById('scope-single').className = 'px-3 py-2 rounded-lg text-xs font-bold bg-indigo-600 text-white';
      document.getElementById('scope-multi').className = 'px-3 py-2 rounded-lg text-xs font-bold bg-slate-100 text-slate-700';
      document.getElementById('multi-theme-panel').classList.add('hidden');
      const loadToken = ++THEME_LOAD_TOKEN;
      QUESTION_BANK = []; SUBTOPICS = []; state.selectedTopics.clear();
      const alertBox = document.getElementById('setup-alert');
      alertBox.textContent = 'Cargando preguntas del tema seleccionado...';
      alertBox.className = 'p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-medium';
      alertBox.classList.remove('hidden');
      try {
        await loadQuestionBankFromSupabase(themeId);
        if (loadToken !== THEME_LOAD_TOKEN) return;
        state.selectedTopics = new Set(SUBTOPICS.map(s => s.id));
        renderSubtopicCheckboxes(); setSelectionMode('full');
        document.getElementById('include-official-questions').checked = false;
        updateAvailableCount();
        await refreshErrorsBadge().catch(e => console.warn('No se pudo actualizar el contador de errores', e));
        document.getElementById('total-bank-count').textContent = QUESTION_BANK.filter(q => !q.isOfficial).length;
        document.getElementById('total-subtopics-count').textContent = SUBTOPICS.length;
        updateSpecialLinuxPanel();
        alertBox.classList.add('hidden');
      } catch (e) {
        if (loadToken !== THEME_LOAD_TOKEN) return;
        console.error(e); alertBox.textContent = 'No se pudieron cargar las preguntas de este tema: ' + e.message;
        alertBox.className = 'p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium';
      }
    }

    function setSpecialTrainingMode(mode) {
      if (!['study','exam'].includes(mode)) return;
      state.mode = mode;
      const study = document.getElementById('special-mode-study');
      const exam = document.getElementById('special-mode-exam');
      if (study) study.className = mode === 'study' ? 'px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white' : 'px-4 py-2 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700';
      if (exam) exam.className = mode === 'exam' ? 'px-4 py-2 rounded-lg text-xs font-bold bg-indigo-700 text-white' : 'px-4 py-2 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700';
      document.querySelectorAll('input[name="testMode"]').forEach(radio => { radio.checked = radio.value === mode; });
      if (typeof updateModeCards === 'function') updateModeCards();
    }

    function updateSpecialLinuxPanel() {
      const panel = document.getElementById('special-linux-panel');
      const relationalPanel = document.getElementById('special-relational-panel');
      const protocolsPanel = document.getElementById('special-protocols-panel');
      const isLinuxTopic = Number(TEMA_ID) === 14;
      const isRelationalTopic = Number(TEMA_ID) === 16;
      const isProtocolsTopic = Number(TEMA_ID) === 1;
      if (panel) panel.classList.toggle('hidden', !isLinuxTopic);
      if (relationalPanel) relationalPanel.classList.toggle('hidden', !isRelationalTopic);
      if (protocolsPanel) protocolsPanel.classList.toggle('hidden', !isProtocolsTopic);
      setSpecialTrainingMode(state.mode || 'exam');
      if (!isLinuxTopic || !panel) return;
      const keyCount = QUESTION_BANK.filter(q => q.category === 'clave').length;
      const hardCount = QUESTION_BANK.filter(q => q.category === 'chunga').length;
      document.getElementById('special-key-count').textContent = keyCount + ' preguntas';
      document.getElementById('special-hard-count').textContent = hardCount + ' preguntas';
      document.getElementById('special-key-btn').disabled = keyCount === 0;
      document.getElementById('special-hard-btn').disabled = hardCount === 0;
      updateLinuxFamilyCounts();
    }

    function startCategorizedQuiz(category) {
      if (Number(TEMA_ID) !== 14) return;
      let pool = QUESTION_BANK.filter(q => q.category === category);
      if (!pool.length) {
        const alertBox = document.getElementById('setup-alert');
        alertBox.textContent = 'Todavía no hay preguntas de esta categoría para el tema seleccionado.';
        alertBox.className = 'p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium';
        alertBox.classList.remove('hidden');
        return;
      }
      state.shuffleQuestions = document.getElementById('opt-shuffle-q').checked;
      state.shuffleOptions = document.getElementById('opt-shuffle-opt').checked;
      state.useTimer = document.getElementById('opt-timer').checked;
      if (state.shuffleQuestions) pool = shuffleArray(pool);
      if (state.questionCount !== 'all') pool = pool.slice(0, parseInt(state.questionCount, 10));
      launchQuizSession(pool, state.mode);
    }


    function classifyLinuxFamily(q) {
      // Clasificar solo por el enunciado y la explicación: las opciones distractoras
      // no deben cambiar la familia a la que pertenece una pregunta.
      const text = [q.question || '', q.explanation || ''].join(' ').toLowerCase();

      if (/\b(cups|ipp|lpadmin|lpstat|lpq|lprm|lpr|lp|cancel)\b|impresor|impresión|spool|cola de impresión|puerto (tcp )?631/.test(text)) return 'printing';
      if (/x11|x-windows|x\.org|wayland|\bgtk\b|\bqt\b|gnome|kde|mutter|kwin|xfce|cinnamon|muffin|xfwm|openbox|toolkit|gestor(es)? de ventanas|entorno(s)? de escritorio|servidor gráfico|\bdisplay\b/.test(text)) return 'graphics';
      if (/iproute2|net-tools|\bifconfig\b|\bnetstat\b|\bss\b|\bip addr\b|\bip link\b|\bip route\b|\bip neigh\b|\bping\b|\btraceroute\b|\bnslookup\b|\bdig\b|\bhost\b|\bdns\b|\/etc\/services|puerto|interfaz de red|tabla de rutas|vecinos|socket|\bicmp\b|\btcp\b|\budp\b|\barp\b/.test(text)) return 'network';
      if (/\b(ls|cd|pwd|mkdir|rmdir|touch|cp|mv|rm|chmod|chown|chgrp|grep|find|locate|which|whereis|cat|less|more|head|tail|sort|uniq|cut|awk|sed|tar|gzip|gunzip|zip|unzip|ps|top|htop|kill|killall|jobs|fg|bg|nohup|nice|renice|df|du|mount|umount|ln|stat|file|lsof|mkfifo|mknod|type|apt|dpkg|rpm|dnf|yum|zypper|yast|pacman|emerge|flatpak|snap|export|alias|history|echo|env|printenv|umask|tee)\b|shell|bash|dash|zsh|ksh|variables? de entorno|\bpath\b|redirecci[oó]n|tuber[ií]a|\bstdin\b|\bstdout\b|\bstderr\b|señal|proceso|\bpid\b|\bppid\b|\buid\b|\beuid\b|primer plano|segundo plano|prioridad|fork\(/.test(text)) return 'commands';
      return 'concepts';
    }

    function updateLinuxFamilyCounts() {
      const counts = {commands:0, network:0, graphics:0, printing:0, concepts:0};
      QUESTION_BANK.forEach(q => { counts[classifyLinuxFamily(q)]++; });
      Object.entries(counts).forEach(([family,count]) => {
        const el = document.getElementById('linux-family-count-' + family);
        if (el) el.textContent = count + ' preg.';
      });
    }

    function startLinuxFamilyQuiz(family) {
      if (Number(TEMA_ID) !== 14) return;
      let pool = QUESTION_BANK.filter(q => classifyLinuxFamily(q) === family);
      if (!pool.length) {
        const alertBox = document.getElementById('setup-alert');
        alertBox.textContent = 'Todavía no hay preguntas disponibles en esta familia.';
        alertBox.className = 'p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium';
        alertBox.classList.remove('hidden');
        return;
      }
      state.shuffleQuestions = document.getElementById('opt-shuffle-q').checked;
      state.shuffleOptions = document.getElementById('opt-shuffle-opt').checked;
      state.useTimer = document.getElementById('opt-timer').checked;
      if (state.shuffleQuestions) pool = shuffleArray(pool);
      if (state.questionCount !== 'all') pool = pool.slice(0, parseInt(state.questionCount, 10));
      launchQuizSession(pool, state.mode);
    }

    async function loadQuestionBankFromSupabase(themeId) {
      const { data: temaRow, error: temaErr } = await sb
        .from('temas').select('id,bloque_id,numero,nombre').eq('id', themeId).single();
      if (temaErr || !temaRow) throw new Error('No se encontró el tema seleccionado: ' + (temaErr ? temaErr.message : ''));
      TEMA_ID = temaRow.id; CURRENT_THEME = temaRow;
      const block = BLOCKS.find(b => b.id === temaRow.bloque_id);
      document.getElementById('selected-theme-title').textContent = '¡Bienvenida a tu espacio de estudio!';
      document.getElementById('header-block-name').textContent = block ? block.nombre : 'TAI';
      document.getElementById('header-theme-name').textContent = 'Tema ' + temaRow.numero;
      document.getElementById('errors-theme-name').textContent = 'Tema ' + temaRow.numero;
      document.getElementById('results-theme-name').textContent = 'Tema ' + temaRow.numero;

      const { data: apRows, error: apErr } = await sb
        .from('apartados').select('id,codigo,nombre,descripcion')
        .eq('tema_id', TEMA_ID).order('orden');
      if (apErr) throw new Error('Error cargando apartados: ' + apErr.message);

      SUBTOPICS = apRows.filter(a => !String(a.codigo || '').startsWith('EX')).map(a => ({ id: a.codigo, code: a.nombre, title: a.nombre, desc: a.descripcion || '', _dbId: a.id }));
      const apById = {};
      apRows.forEach(a => { apById[a.id] = a; });

      const apIds = apRows.map(a => a.id);
      let qRows = [];
      if (apIds.length) {
        const { data, error: qErr } = await sb.from('preguntas').select('id,apartado_id,enunciado,explicacion,categoria_test,anulada,codigo_examen')
          .in('apartado_id', apIds).eq('activa', true);
        if (qErr) throw new Error('Error cargando preguntas: ' + qErr.message);
        qRows = (data || []).filter(q => q.categoria_test !== 'especial_protocolos');
      }

      const qIds = qRows.map(q => q.id);
      let optRows = [];
      if (qIds.length > 0) {
        for (let i = 0; i < qIds.length; i += 400) {
          const batchIds = qIds.slice(i, i + 400);
          for (let from = 0; ; from += 1000) {
            const { data, error: optErr } = await sb
              .from('opciones').select('id,pregunta_id,texto,es_correcta,orden')
              .in('pregunta_id', batchIds).order('id').range(from, from + 999);
            if (optErr) throw new Error('Error cargando opciones: ' + optErr.message);
            optRows.push(...(data || []));
            if (!data || data.length < 1000) break;
          }
        }
      }
      const optsByPregunta = {};
      optRows.forEach(o => {
        (optsByPregunta[o.pregunta_id] = optsByPregunta[o.pregunta_id] || []).push(o);
      });

      QUESTION_BANK = qRows.map(q => {
        const opts = (optsByPregunta[q.id] || []).slice().sort((a, b) => a.orden - b.orden);
        return {
          id: 'q-' + q.id,
          _dbId: q.id,
          subtopic: q.codigo_examen ? '__official__' : apById[q.apartado_id].codigo,
          apartadoDbId: q.apartado_id,
          isOfficial: !!q.codigo_examen,
          question: q.enunciado,
          options: opts.map(o => o.texto),
          optionIds: opts.map(o => o.id),
          correctIndex: opts.findIndex(o => o.es_correcta),
          explanation: q.explicacion,
          category: q.categoria_test || null,
          anulada: !!q.anulada
        };
      });
    }

    /**
     * TESTS DE VARIOS TEMAS Y BLOQUES
     */
    function setTestScope(scope) {
      if (scope === 'single') {
        const themeId = Number(document.getElementById('theme-selector').value);
        selectTheme(themeId);
        return;
      }
      state.testScope = 'multi';
      document.getElementById('scope-single').className = 'px-3 py-2 rounded-lg text-xs font-bold bg-slate-100 text-slate-700';
      document.getElementById('scope-multi').className = 'px-3 py-2 rounded-lg text-xs font-bold bg-indigo-600 text-white';
      document.getElementById('multi-theme-panel').classList.remove('hidden');
      if (state.selectedThemeIds.size === 0) {
        const currentId = Number(document.getElementById('theme-selector').value);
        if (currentId) state.selectedThemeIds.add(currentId);
      }
      renderMultiThemeOptions();
      updateMultiThemeCount();
    }

    function renderMultiThemeOptions() {
      const container = document.getElementById('multi-theme-options');
      container.innerHTML = '';
      BLOCKS.forEach(block => {
        const themes = THEMES.filter(theme => theme.bloque_id === block.id).sort((a,b) => a.numero-b.numero);
        if (!themes.length) return;
        const group = document.createElement('div');
        group.className = 'rounded-xl border border-slate-200 p-3 space-y-2';
        const header = document.createElement('div');
        header.className = 'flex items-center justify-between gap-2';
        const title = document.createElement('span');
        title.className = 'text-xs font-bold text-slate-700';
        title.textContent = block.nombre;
        const all = document.createElement('button');
        all.type = 'button';
        all.className = 'text-[11px] font-semibold text-indigo-700 hover:text-indigo-900';
        all.textContent = 'Seleccionar bloque';
        all.onclick = () => {
          const allSelected = themes.every(t => state.selectedThemeIds.has(t.id));
          themes.forEach(t => allSelected ? state.selectedThemeIds.delete(t.id) : state.selectedThemeIds.add(t.id));
          state.multiSelectionDirty = true;
          renderMultiThemeOptions();
          updateMultiThemeCount();
        };
        header.append(title, all);
        group.appendChild(header);
        themes.forEach(theme => {
          const label = document.createElement('label');
          label.className = 'flex items-start gap-2 text-xs text-slate-700 cursor-pointer';
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.checked = state.selectedThemeIds.has(theme.id);
          checkbox.className = 'mt-0.5 rounded border-slate-300 text-indigo-600';
          checkbox.onchange = () => {
            if (checkbox.checked) state.selectedThemeIds.add(theme.id);
            else state.selectedThemeIds.delete(theme.id);
            state.multiSelectionDirty = true;
            updateMultiThemeCount();
          };
          const text = document.createElement('span');
          text.className = 'min-w-0 break-words';
          text.textContent = 'Tema ' + theme.numero + ' · ' + theme.nombre;
          label.append(checkbox, text);
          group.appendChild(label);
        });
        container.appendChild(group);
      });
    }

    function updateMultiThemeCount() {
      const count = state.selectedThemeIds.size;
      document.getElementById('multi-theme-count').textContent = count + ' tema' + (count === 1 ? '' : 's') + ' seleccionado' + (count === 1 ? '' : 's');
    }

    async function applyMultiThemeSelection() {
      const ids = [...state.selectedThemeIds];
      const alertBox = document.getElementById('setup-alert');
      if (!ids.length) {
        alertBox.textContent = 'Selecciona al menos un tema para preparar el test.';
        alertBox.className = 'p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium';
        alertBox.classList.remove('hidden');
        return;
      }
      const loadToken = ++THEME_LOAD_TOKEN;
      alertBox.textContent = 'Cargando preguntas de ' + ids.length + ' temas...';
      alertBox.className = 'p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-medium';
      alertBox.classList.remove('hidden');
      const combinedSections = [];
      const combinedQuestions = [];
      try {
        for (const id of ids) {
          await loadQuestionBankFromSupabase(id);
          const theme = THEMES.find(t => t.id === id);
          const prefix = 't' + id + ':';
          SUBTOPICS.forEach(section => combinedSections.push({
            ...section,
            id: prefix + section.id,
            title: 'T' + theme.numero + ' · ' + section.title
          }));
          QUESTION_BANK.forEach(question => combinedQuestions.push({
            ...question,
            subtopic: prefix + question.subtopic,
            temaId: id
          }));
        }
        if (loadToken !== THEME_LOAD_TOKEN) return;
        SUBTOPICS = combinedSections;
        QUESTION_BANK = combinedQuestions;
        document.getElementById('include-official-questions').checked = false;
        ACTIVE_THEME_IDS = ids;
        state.multiSelectionDirty = false;
        TEMA_ID = ids.length === 1 ? ids[0] : null;
        CURRENT_THEME = ids.length === 1 ? THEMES.find(t => t.id === ids[0]) : null;
        if (ids.length !== 1) {
          document.getElementById('special-linux-panel').classList.add('hidden');
          document.getElementById('special-relational-panel').classList.add('hidden');
          document.getElementById('special-protocols-panel').classList.add('hidden');
        } else {
          updateSpecialLinuxPanel();
        }
        const selectedThemes = THEMES.filter(t => ids.includes(t.id));
        const blockIds = [...new Set(selectedThemes.map(t => t.bloque_id))];
        const blockNames = blockIds.map(id => BLOCKS.find(b => b.id === id)?.nombre || '').filter(Boolean);
        document.getElementById('selected-theme-title').textContent = '¡Bienvenida a tu espacio de estudio!';
        document.getElementById('header-block-name').textContent = blockNames.length === 1 ? blockNames[0] : 'Varios bloques';
        document.getElementById('header-theme-name').textContent = ids.length === 1 ? 'Tema ' + selectedThemes[0].numero : ids.length + ' temas seleccionados';
        document.getElementById('errors-theme-name').textContent = ids.length === 1 ? 'Tema ' + selectedThemes[0].numero : ids.length + ' temas';
        document.getElementById('results-theme-name').textContent = ids.length === 1 ? 'Tema ' + selectedThemes[0].numero : ids.length + ' temas';
        state.selectedTopics = new Set(SUBTOPICS.map(s => s.id));
        renderSubtopicCheckboxes();
        setSelectionMode('full');
        document.getElementById('total-bank-count').textContent = QUESTION_BANK.filter(q => !q.isOfficial).length;
        document.getElementById('total-subtopics-count').textContent = SUBTOPICS.length;
        updateAvailableCount();
        await refreshErrorsBadge();
        alertBox.classList.add('hidden');
      } catch (error) {
        if (loadToken !== THEME_LOAD_TOKEN) return;
        console.error(error);
        alertBox.textContent = 'No se pudieron cargar los temas seleccionados: ' + error.message;
        alertBox.className = 'p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium';
      }
    }

    /**
     * BIBLIOTECA DOCUMENTAL: la clave de administración vive solo en memoria.
     */
    function openDocumentsView() {
      document.getElementById('view-exams').classList.add('hidden');
      if (!document.getElementById('view-quiz').classList.contains('hidden')) return;
      document.getElementById('view-setup').classList.add('hidden');
      document.getElementById('view-results').classList.add('hidden');
      document.getElementById('view-errors').classList.add('hidden');
      document.getElementById('view-latest').classList.add('hidden');
      document.getElementById('view-agenda').classList.add('hidden');
      document.getElementById('view-documents').classList.remove('hidden');
      document.getElementById('view-commands').classList.add('hidden');
      document.getElementById('view-relational-study').classList.add('hidden');
      document.getElementById('btn-home-nav').classList.remove('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (DOCUMENT_ADMIN_TOKEN) {
        document.getElementById('docs-admin-locked').classList.add('hidden');
        document.getElementById('docs-admin-panel').classList.remove('hidden');
        loadDocumentsList();
      }
    }

    async function callDocumentService(payload) {
      const response = await fetch(SUPABASE_URL + '/functions/v1/tai-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_KEY,
          'Authorization': 'Bearer ' + SUPABASE_KEY,
          'x-tai-admin-token': DOCUMENT_ADMIN_TOKEN
        },
        body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401) forgetAdminAccess();
        throw new Error(result.error || 'Error del servicio documental (' + response.status + ').');
      }
      return result;
    }

    async function requestDocumentAdminSession(password) {
      const response = await fetch(SUPABASE_URL + '/functions/v1/tai-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_KEY,
          'Authorization': 'Bearer ' + SUPABASE_KEY
        },
        body: JSON.stringify({ action: 'login', password })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.sessionToken || !result.expiresAt) {
        throw new Error(result.error || 'No se pudo iniciar la sesión administrativa.');
      }
      return result;
    }

    async function connectDocumentsAdmin() {
      const input = document.getElementById('docs-admin-token');
      const message = document.getElementById('docs-admin-message');
      const password = input.value.trim();
      if (!password) {
        message.textContent = 'Introduce la clave de administración.';
        return;
      }
      message.textContent = 'Comprobando acceso...';
      try {
        const session = await requestDocumentAdminSession(password);
        DOCUMENT_ADMIN_TOKEN = session.sessionToken;
        await callDocumentService({ action: 'list' });
        rememberAdminAccess(session.sessionToken, Date.parse(session.expiresAt));
        document.getElementById('docs-admin-locked').classList.add('hidden');
        document.getElementById('docs-admin-panel').classList.remove('hidden');
        input.value = '';
        populateDocumentThemes();
        await loadDocumentSections();
        await loadDocumentsList();
      } catch (error) {
        DOCUMENT_ADMIN_TOKEN = '';
        forgetAdminAccess();
        message.textContent = error.message;
        input.value = '';
      }
    }

    function populateDocumentThemes() {
      const select = document.getElementById('docs-theme-select');
      const orderedThemes = [...THEMES].sort((a, b) => {
        const blockA = BLOCKS.find(x => x.id === a.bloque_id);
        const blockB = BLOCKS.find(x => x.id === b.bloque_id);
        return (blockA?.orden || 0) - (blockB?.orden || 0) || a.numero - b.numero;
      });
      select.replaceChildren(...orderedThemes.map(theme => {
        const block = BLOCKS.find(x => x.id === theme.bloque_id);
        const label = 'Bloque ' + (block?.orden || '') + ' · Tema ' + theme.numero + ' · ' + theme.nombre;
        return createCompactThemeOption(theme.id, label);
      }));
    }

    async function loadDocumentSections() {
      const themeId = Number(document.getElementById('docs-theme-select').value);
      const select = document.getElementById('docs-section-select');
      select.innerHTML = '<option value="">Documento de todo el tema</option>';
      if (!themeId) return;
      const { data, error } = await sb.from('apartados').select('id,codigo,nombre').eq('tema_id', themeId).order('orden');
      if (error) throw error;
      (data || []).forEach(section => {
        const option = document.createElement('option');
        option.value = section.id;
        option.textContent = section.codigo + ' · ' + section.nombre;
        select.appendChild(option);
      });
    }

    function showDocumentUploadStatus(message, isError = false) {
      const box = document.getElementById('docs-upload-status');
      box.textContent = message;
      box.className = 'rounded-lg border p-3 text-xs ' + (isError
        ? 'border-rose-200 bg-rose-50 text-rose-800'
        : 'border-indigo-200 bg-indigo-50 text-indigo-800');
      box.classList.remove('hidden');
    }

    async function uploadStudyPdf() {
      const fileInput = document.getElementById('docs-file-input');
      const file = fileInput.files && fileInput.files[0];
      const themeId = Number(document.getElementById('docs-theme-select').value);
      const sectionValue = document.getElementById('docs-section-select').value;
      const subtopicId = sectionValue ? Number(sectionValue) : null;
      const titleInput = document.getElementById('docs-title-input');
      const title = titleInput.value.trim() || (file ? file.name.replace(/\.pdf$/i, '') : 'Apuntes');
      const button = document.getElementById('docs-upload-button');

      if (!DOCUMENT_ADMIN_TOKEN) return showDocumentUploadStatus('Conecta primero la administración documental.', true);
      if (!file) return showDocumentUploadStatus('Selecciona un archivo PDF.', true);
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return showDocumentUploadStatus('El archivo seleccionado no parece ser un PDF.', true);
      if (file.size > 100 * 1024 * 1024) return showDocumentUploadStatus('El PDF supera el límite de 100 MB.', true);
      if (!themeId) return showDocumentUploadStatus('Selecciona un tema.', true);

      button.disabled = true;
      button.textContent = 'Preparando subida...';
      try {
        const upload = await callDocumentService({
          action: 'create-upload',
          themeId,
          subtopicId,
          fileName: file.name
        });
        showDocumentUploadStatus('Subiendo el PDF original a la biblioteca privada...');
        const { error: uploadError } = await sb.storage.from('temario-pdfs')
          .uploadToSignedUrl(upload.path, upload.token, file, { contentType: 'application/pdf', upsert: false });
        if (uploadError) throw uploadError;

        button.textContent = 'Extrayendo texto...';
        showDocumentUploadStatus('PDF guardado. Extrayendo primero el texto que ya contiene el documento...');
        const processed = await callDocumentService({
          action: 'process',
          path: upload.path,
          themeId,
          subtopicId,
          title,
          fileName: file.name
        });
        let finalResult = processed;
        let ocrNote = '';
        const missingPages = processed.pagesWithoutText || [];
        if (missingPages.length) {
          try {
            button.textContent = 'Aplicando OCR...';
            showDocumentUploadStatus('Hay ' + missingPages.length + ' páginas sin texto útil. Ahora intentaremos leerlas con OCR en este dispositivo. El PDF no se envía a un servicio externo de OCR.');
            finalResult = await performLocalOcr(new Uint8Array(await file.arrayBuffer()), missingPages, processed.documentId);
            ocrNote = ' OCR aplicado a ' + finalResult.savedPages + ' páginas.';
          } catch (ocrError) {
            console.error('OCR local no completado', ocrError);
            ocrNote = ' No se pudo completar el OCR automáticamente: ' + (ocrError.message || 'error desconocido') + '. Puedes volver a intentarlo desde la biblioteca.';
          }
        }
        const remaining = finalResult.pagesWithoutText || [];
        const statusText = finalResult.status === 'extraido'
          ? 'Documento guardado: texto útil detectado en todas las páginas.' + ocrNote
          : 'Documento guardado. Texto útil en ' + (finalResult.pagesWithText || processed.pagesWithText) + ' de ' + (finalResult.totalPages || processed.totalPages) + ' páginas.' + ocrNote + (remaining.length ? ' Siguen pendientes las páginas: ' + remaining.join(', ') + '.' : '');
        showDocumentUploadStatus(statusText);
        fileInput.value = '';
        titleInput.value = '';
        await loadDocumentsList();
      } catch (error) {
        console.error('Error al subir el PDF', error);
        showDocumentUploadStatus(error.message || 'No se pudo procesar el PDF.', true);
      } finally {
        button.disabled = false;
        button.textContent = 'Subir y procesar PDF';
      }
    }

    async function loadLocalOcrLibraries() {
      if (!window.__taiPdfJsPromise) {
        window.__taiPdfJsPromise = import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs').then(lib => {
          lib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs';
          return lib;
        });
      }
      if (!window.__taiTesseractPromise) {
        window.__taiTesseractPromise = import('https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/+esm');
      }
      const [pdfjs, tesseract] = await Promise.all([window.__taiPdfJsPromise, window.__taiTesseractPromise]);
      return { pdfjs, tesseract };
    }

    async function performLocalOcr(pdfBytes, pageNumbers, documentId) {
      const { pdfjs, tesseract } = await loadLocalOcrLibraries();
      const pdf = await pdfjs.getDocument({ data: pdfBytes, useSystemFonts: true, isEvalSupported: false }).promise;
      let worker;
      const results = [];
      const failures = [];
      try {
        worker = await tesseract.createWorker('spa', 1, {
          workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js',
          corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',
          langPath: 'https://tessdata.projectnaptha.com/4.0.0',
          logger: message => {
            if (message.status === 'recognizing text') {
              showDocumentUploadStatus('OCR en curso: página ' + (message.page || '') + '... ' + Math.round((message.progress || 0) * 100) + '%');
            }
          }
        });
        await worker.setParameters({ tessedit_pageseg_mode: '6' });
        for (let index = 0; index < pageNumbers.length; index++) {
          const pageNumber = Number(pageNumbers[index]);
          try {
            showDocumentUploadStatus('OCR local: leyendo página ' + pageNumber + ' (' + (index + 1) + ' de ' + pageNumbers.length + ').');
            const page = await pdf.getPage(pageNumber);
            const baseViewport = page.getViewport({ scale: 1 });
            const scale = Math.min(1.8, 2200 / Math.max(baseViewport.width, baseViewport.height));
            const viewport = page.getViewport({ scale: Math.max(1.25, scale) });
            const canvas = document.createElement('canvas');
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            const context = canvas.getContext('2d', { alpha: false });
            if (!context) throw new Error('El navegador no ha podido preparar la página para OCR.');
            await page.render({ canvasContext: context, viewport }).promise;
            const recognized = await worker.recognize(canvas);
            results.push({
              pageNumber,
              text: (recognized.data.text || '').trim(),
              confidence: Number(recognized.data.confidence || 0)
            });
            canvas.width = 1;
            canvas.height = 1;
            page.cleanup();
          } catch (pageError) {
            console.warn('No se pudo aplicar OCR a la página ' + pageNumber, pageError);
            failures.push(pageNumber);
          }
        }
      } finally {
        if (worker) await worker.terminate();
        await pdf.destroy();
      }
      if (results.length) {
        showDocumentUploadStatus('Guardando el texto reconocido por OCR en la biblioteca...');
        const saved = await callDocumentService({ action: 'save-ocr', documentId, pages: results });
        return { ...saved, failedPages: failures };
      }
      if (failures.length) throw new Error('No se pudo reconocer ninguna página. Revisa la conexión e inténtalo de nuevo.');
      return { savedPages: 0, pagesWithoutText: pageNumbers, failedPages: failures, status: 'requiere_revision' };
    }

    async function runOcrForSavedDocument(doc, button) {
      const pageRows = doc.documentos_paginas || [];
      const missingPages = pageRows.filter(page => (page.texto || '').replace(/\s/g, '').length < 40).map(page => page.numero_pagina);
      if (!missingPages.length) return showDocumentUploadStatus('Este documento ya tiene texto útil en todas sus páginas.');
      if (button) { button.disabled = true; button.textContent = 'Aplicando OCR...'; }
      try {
        showDocumentUploadStatus('Preparando OCR local para las páginas ' + missingPages.join(', ') + '...');
        const signed = await callDocumentService({ action: 'download-url', path: doc.storage_path });
        const response = await fetch(signed.url);
        if (!response.ok) throw new Error('No se pudo descargar temporalmente el PDF original.');
        const bytes = new Uint8Array(await response.arrayBuffer());
        const result = await performLocalOcr(bytes, missingPages, doc.id);
        const remaining = result.pagesWithoutText || [];
        showDocumentUploadStatus('OCR terminado. Texto útil en ' + result.pagesWithText + ' de ' + result.totalPages + ' páginas.' + (remaining.length ? ' Siguen pendientes: ' + remaining.join(', ') + '.' : ' Todas las páginas tienen texto útil.'));
        await loadDocumentsList();
      } catch (error) {
        console.error('Error al aplicar OCR al documento', error);
        showDocumentUploadStatus(error.message || 'No se pudo aplicar OCR.', true);
      } finally {
        if (button) { button.disabled = false; button.textContent = 'Completar con OCR'; }
      }
    }

    function toggleMobileMenu() {
      const nav = document.getElementById('header-status');
      const toggle = document.getElementById('mobile-menu-toggle');
      const isOpen = nav.classList.toggle('mobile-nav-open');
      toggle.setAttribute('aria-expanded', String(isOpen));
      toggle.setAttribute('aria-label', isOpen ? 'Cerrar menú' : 'Abrir menú');
      document.getElementById('mobile-menu-icon').innerHTML = isOpen
        ? '<path d="M6 6l12 12M18 6L6 18"/>'
        : '<path d="M4 6h16M4 12h16M4 18h16"/>';
    }

    function closeMobileMenu() {
      const nav = document.getElementById('header-status');
      const toggle = document.getElementById('mobile-menu-toggle');
      if (!nav || !toggle) return;
      nav.classList.remove('mobile-nav-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Abrir menú');
      const icon = document.getElementById('mobile-menu-icon');
      if (icon) icon.innerHTML = '<path d="M4 6h16M4 12h16M4 18h16"/>';
    }

    async function loadDocumentsList() {
      const container = document.getElementById('docs-list');
      if (!DOCUMENT_ADMIN_TOKEN) return;
      container.innerHTML = '<div class="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Consultando documentos...</div>';
      try {
        const result = await callDocumentService({ action: 'list' });
        const docs = result.documents || [];
        container.innerHTML = '';
        if (!docs.length) {
          container.innerHTML = '<div class="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">Todavía no hay PDF cargados. Cuando incorporemos los apuntes aparecerán aquí.</div>';
          return;
        }
        docs.forEach(doc => {
          const block = doc.temas?.bloques?.orden || '';
          const theme = doc.temas ? 'Bloque ' + block + ' · Tema ' + doc.temas.numero + ' · ' + doc.temas.nombre : 'Tema';
          const card = document.createElement('div');
          card.className = 'flex min-w-0 flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 sm:p-4';
          const info = document.createElement('div');
          info.className = 'min-w-0';
          const title = document.createElement('div');
          title.className = 'font-bold text-sm text-slate-900 break-words';
          title.textContent = doc.titulo || doc.nombre_archivo;
          const detail = document.createElement('div');
          detail.className = 'text-xs text-slate-500 mt-1 leading-relaxed break-words';
          const pageRows = doc.documentos_paginas || [];
          const pagesWithText = pageRows.filter(page => (page.texto || '').replace(/\s/g, '').length >= 40).length;
          const missingPages = pageRows.filter(page => (page.texto || '').replace(/\s/g, '').length < 40).map(page => page.numero_pagina);
          const statusLabels = { extraido: 'Extracción completa', parcial: 'Extracción parcial', requiere_revision: 'Requiere revisión / OCR', pendiente: 'Pendiente', error: 'Error' };
          detail.textContent = theme + ' · ' + (doc.total_paginas || '—') + ' páginas · ' + (statusLabels[doc.estado_extraccion] || doc.estado_extraccion) + (pageRows.length ? ' · texto en ' + pagesWithText + '/' + pageRows.length : '');
          const ocrPages = pageRows.filter(page => page.metodo_extraccion === 'ocr').map(page => page.numero_pagina);
          const review = document.createElement('div');
          review.className = 'text-xs mt-1 leading-relaxed break-words ' + (missingPages.length ? 'text-amber-700' : 'text-emerald-700');
          review.textContent = missingPages.length ? 'Páginas sin texto útil: ' + missingPages.join(', ') + '. Necesitan revisión u OCR.' : 'Todas las páginas tienen texto útil.';
          if (ocrPages.length) review.textContent += ' OCR aplicado en páginas: ' + ocrPages.join(', ') + '.';
          const filename = document.createElement('div');
          filename.className = 'text-xs text-slate-400 mt-1 truncate';
          filename.textContent = doc.nombre_archivo;
          info.append(title, detail, review, filename);
          const download = document.createElement('button');
          download.type = 'button';
          download.className = 'w-full sm:w-auto shrink-0 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold';
          download.textContent = 'Descargar original';
          download.onclick = () => downloadStudyPdf(doc.storage_path);
          const actions = document.createElement('div');
          actions.className = 'w-full sm:w-auto shrink-0 flex flex-col gap-2';
          if (missingPages.length) {
            const ocrButton = document.createElement('button');
            ocrButton.type = 'button';
            ocrButton.className = 'w-full px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold';
            ocrButton.textContent = 'Completar con OCR';
            ocrButton.onclick = () => runOcrForSavedDocument(doc, ocrButton);
            actions.appendChild(ocrButton);
          }
          actions.appendChild(download);
          card.append(info, actions);
          container.appendChild(card);
        });
      } catch (error) {
        container.innerHTML = '';
        const msg = document.createElement('div');
        msg.className = 'rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700';
        msg.textContent = error.message || 'No se pudo cargar la biblioteca documental.';
        container.appendChild(msg);
      }
    }

    async function downloadStudyPdf(path) {
      try {
        const result = await callDocumentService({ action: 'download-url', path });
        window.open(result.url, '_blank', 'noopener');
      } catch (error) {
        showDocumentUploadStatus(error.message || 'No se pudo generar el enlace de descarga.', true);
      }
    }

    /**
     * REGISTRO DE ERRORES EN SUPABASE (compartido entre dispositivos)
     */
    async function saveAttemptToSupabase(activeQuestions, modo, notaSobre10, tiempoSeg, errorReviewMode = null) {
      const themeIds = ACTIVE_THEME_IDS.length ? ACTIVE_THEME_IDS : (TEMA_ID ? [TEMA_ID] : []);
      const selectedThemes = THEMES.filter(t => themeIds.includes(t.id));
      const blockIds = [...new Set(selectedThemes.map(t => t.bloque_id))];
      const { data: intento, error: intentoErr } = await sb
        .from('intentos')
        .insert({
          modo: errorReviewMode ? (errorReviewMode === 'study' ? 'errores_estudio' : 'errores_examen') : modo,
          tema_id: themeIds.length === 1 ? themeIds[0] : null,
          bloque_id: blockIds.length === 1 ? blockIds[0] : null,
          nota_sobre_10: notaSobre10,
          tiempo_seg: tiempoSeg
        })
        .select('id').single();
      if (intentoErr) throw intentoErr;

      if (themeIds.length) {
        const { error: themesError } = await sb.from('intento_temas')
          .insert(themeIds.map(tema_id => ({ intento_id: intento.id, tema_id })));
        if (themesError) {
          await sb.from('intentos').delete().eq('id', intento.id);
          throw themesError;
        }
      }
      const sectionIds = [...new Set(activeQuestions.map(q => q.apartadoDbId).filter(Boolean))];
      if (sectionIds.length) {
        const { error: sectionsError } = await sb.from('intento_apartados')
          .insert(sectionIds.map(apartado_id => ({ intento_id: intento.id, apartado_id })));
        if (sectionsError) {
          await sb.from('intentos').delete().eq('id', intento.id);
          throw sectionsError;
        }
      }

      const respuestasRows = activeQuestions.map(q => {
        const answered = q.userAnswer !== null && !q.anulada;
        return {
          intento_id: intento.id,
          pregunta_id: q._dbId,
          opcion_id: answered ? q.preparedOptions[q.userAnswer].dbId : null,
          es_correcta: answered ? q.preparedOptions[q.userAnswer].isCorrect : null
        };
      });
      const { error: respErr } = await sb.from('respuestas').insert(respuestasRows);
      if (respErr) {
        await sb.from('intentos').delete().eq('id', intento.id);
        throw respErr;
      }
    }

    let ALL_QUESTIONS_FOR_ERRORS = null;
    let ERROR_SUBTOPICS = [];
    async function loadAllQuestionsForErrors(force = false) {
      if (ALL_QUESTIONS_FOR_ERRORS && !force) return ALL_QUESTIONS_FOR_ERRORS;
      const questions = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from('preguntas')
          .select('id,apartado_id,enunciado,explicacion').order('id').range(from, from + 999);
        if (error) throw error;
        questions.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      if (!questions.length) { ALL_QUESTIONS_FOR_ERRORS = []; ERROR_SUBTOPICS = []; return []; }
      const { data: apRows, error: apError } = await sb.from('apartados')
        .select('id,codigo,nombre,tema_id');
      if (apError) throw apError;
      const apById = Object.fromEntries((apRows || []).map(a => [a.id, a]));
      const optionRows = [];
      for (let i = 0; i < questions.length; i += 400) {
        const ids = questions.slice(i, i + 400).map(q => q.id);
        for (let from = 0; ; from += 1000) {
          const { data, error } = await sb.from('opciones')
            .select('id,pregunta_id,texto,es_correcta,orden').in('pregunta_id', ids)
            .order('id').range(from, from + 999);
          if (error) throw error;
          optionRows.push(...(data || []));
          if (!data || data.length < 1000) break;
        }
      }
      const optsByQuestion = {};
      optionRows.forEach(o => (optsByQuestion[o.pregunta_id] ||= []).push(o));
      const subtopicById = new Map();
      ALL_QUESTIONS_FOR_ERRORS = questions.map(q => {
        const ap = apById[q.apartado_id];
        const theme = THEMES.find(t => t.id === ap?.tema_id);
        const block = BLOCKS.find(b => b.id === theme?.bloque_id);
        const subtopic = 't' + (theme?.id || 0) + ':' + (ap?.codigo || ap?.id || 'sin-apartado');
        if (!subtopicById.has(subtopic)) subtopicById.set(subtopic, {
          id: subtopic, title: 'Tema ' + (theme?.numero || '?') + ' · ' + (ap?.nombre || 'Apartado sin nombre')
        });
        const opts = (optsByQuestion[q.id] || []).slice().sort((a,b) => a.orden-b.orden);
        return {
          id:'q-'+q.id, _dbId:q.id, apartadoDbId:q.apartado_id, subtopic,
          subtopicName:ap?.nombre || 'Apartado sin nombre',
          themeId:theme?.id || null, blockId:theme?.bloque_id || null,
          question:q.enunciado, options:opts.map(o=>o.texto),
          optionIds:opts.map(o=>o.id), correctIndex:opts.findIndex(o=>o.es_correcta),
          explanation:q.explicacion, themeLabel:(block ? block.nombre+' · ' : '')+'Tema '+(theme?.numero || '?')
        };
      }).filter(q => q.options.length === 4 && q.correctIndex >= 0);
      ERROR_SUBTOPICS = [...subtopicById.values()];
      return ALL_QUESTIONS_FOR_ERRORS;
    }

    let sharedHistoryChannel = null;
    let sharedHistoryRefreshTimer = null;
    function scheduleSharedHistoryRefresh() {
      if (sharedHistoryRefreshTimer) clearTimeout(sharedHistoryRefreshTimer);
      sharedHistoryRefreshTimer = setTimeout(async () => {
        sharedHistoryRefreshTimer = null;
        // Si el usuario no está viendo Errores, dejamos el historial para cuando entre.
        // Así una notificación en tiempo real no fuerza una descarga completa en segundo plano.
        if (document.getElementById('view-errors').classList.contains('hidden')) return;
        try {
          await openErrorsView();
        } catch (e) { console.warn('No se pudo actualizar el historial compartido', e); }
      }, 450);
    }
    function startSharedHistorySync() {
      if (sharedHistoryChannel) return;
      sharedHistoryChannel = sb.channel('shared-study-history')
        .on('postgres_changes', {event:'*',schema:'public',table:'respuestas'}, scheduleSharedHistoryRefresh)
        .subscribe();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') scheduleSharedHistoryRefresh();
      });
      window.addEventListener('focus', scheduleSharedHistoryRefresh);
    }

    async function fetchErrorStats() {
      const allQuestions = await loadAllQuestionsForErrors();
      const allIds = allQuestions.map(q => q._dbId);
      const stats = { attempts: 0, byQuestion: {} };
      if (!allIds.length) return stats;
      const attemptIds = new Set();
      const responseRowsAll = [];
      for (let i = 0; i < allIds.length; i += 400) {
        const ids = allIds.slice(i, i + 400);
        let from = 0;
        while (true) {
          const { data: respRows, error } = await sb.from('respuestas')
            .select('intento_id,pregunta_id,es_correcta,creada_en').in('pregunta_id', ids)
            .order('id').range(from, from + 999);
          if (error) throw error;
          (respRows || []).forEach(r => { attemptIds.add(r.intento_id); responseRowsAll.push(r); });
          if (!respRows || respRows.length < 1000) break;
          from += 1000;
        }
      }
      stats.attempts = attemptIds.size;
      const attemptMeta = {};
      const idsArray = [...attemptIds];
      for (let i = 0; i < idsArray.length; i += 400) {
        const { data, error } = await sb.from('intentos').select('id,modo,fecha').in('id', idsArray.slice(i, i + 400));
        if (error) throw error;
        (data || []).forEach(a => { attemptMeta[a.id] = a; });
      }
      responseRowsAll.forEach(r => {
        if (r.es_correcta === null) return;
        if (!stats.byQuestion[r.pregunta_id]) stats.byQuestion[r.pregunta_id] = {seen:0,wrong:0,archived:false,lastErrorReviewAt:null};
        const entry = stats.byQuestion[r.pregunta_id];
        entry.seen++;
        if (r.es_correcta === false) entry.wrong++;
        const attempt = attemptMeta[r.intento_id];
        if (attempt && String(attempt.modo || '').startsWith('errores_')) {
          const stamp = r.creada_en || attempt.fecha || '';
          if (!entry.lastErrorReviewAt || stamp >= entry.lastErrorReviewAt) {
            entry.lastErrorReviewAt = stamp;
            entry.archived = r.es_correcta === true;
          }
        }
      });
      return stats;
    }

    function buildFrequentErrorsRows(stats) {
      const rows = (ALL_QUESTIONS_FOR_ERRORS || QUESTION_BANK)
        .map(q => {
          const entry = stats.byQuestion[q._dbId];
          if (!entry || entry.wrong === 0 || entry.archived) return null;
          return {
            question: q,
            seen: entry.seen,
            wrong: entry.wrong,
            failRate: entry.seen > 0 ? entry.wrong / entry.seen : 0
          };
        })
        .filter(Boolean)
        .sort((a, b) => {
          const blockA = BLOCKS.findIndex(x => x.id === a.question.blockId);
          const blockB = BLOCKS.findIndex(x => x.id === b.question.blockId);
          if (blockA !== blockB) return blockA - blockB;
          const themeA = THEMES.find(x => x.id === a.question.themeId);
          const themeB = THEMES.find(x => x.id === b.question.themeId);
          if ((themeA?.numero || 0) !== (themeB?.numero || 0)) return (themeA?.numero || 0) - (themeB?.numero || 0);
          return b.wrong - a.wrong || b.failRate - a.failRate;
        });
      return rows;
    }

    function buildArchivedErrorsRows(stats) {
      return (ALL_QUESTIONS_FOR_ERRORS || QUESTION_BANK).map(q => {
        const entry = stats.byQuestion[q._dbId];
        if (!entry || entry.wrong === 0 || !entry.archived) return null;
        return {question:q,seen:entry.seen,wrong:entry.wrong,failRate:entry.seen ? entry.wrong/entry.seen : 0};
      }).filter(Boolean).sort((a,b) => {
        const blockA = BLOCKS.findIndex(x => x.id === a.question.blockId);
        const blockB = BLOCKS.findIndex(x => x.id === b.question.blockId);
        if (blockA !== blockB) return blockA-blockB;
        const themeA = THEMES.find(x => x.id === a.question.themeId);
        const themeB = THEMES.find(x => x.id === b.question.themeId);
        return (themeA?.numero || 0)-(themeB?.numero || 0) || a.question.question.localeCompare(b.question.question);
      });
    }

    async function refreshErrorsBadge(stats = CURRENT_ERROR_STATS) {
      // No cargar todo el historial solo para pintar el contador de inicio.
      // El contador se actualiza con estadísticas ya cargadas al abrir Errores.
      if (!stats) return;
      const badge = document.getElementById('errors-nav-badge');
      if (!badge) return;
      const rows = buildFrequentErrorsRows(stats);
      if (rows.length > 0) {
        badge.textContent = rows.length;
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }


    let ERROR_QUESTIONS_PAGE = 1;
    function changeErrorsQuestionsPage(delta) {
      ERROR_QUESTIONS_PAGE = Math.max(1, ERROR_QUESTIONS_PAGE + delta);
      if (CURRENT_ERROR_STATS) renderErrorsView(CURRENT_ERROR_STATS, CURRENT_ERROR_ROWS);
      const target = document.getElementById('errors-questions-container');
      if (target) window.scrollTo({top:target.getBoundingClientRect().top + window.scrollY - 100,behavior:'smooth'});
    }

    let CURRENT_ERROR_STATS = null;
    let CURRENT_ERROR_ROWS = [];
    let CURRENT_ARCHIVED_ERROR_ROWS = [];
    let CURRENT_ERROR_REVIEW_MODE = null;
    let ERROR_BLOCK_FILTER = 'all';
    let ERROR_THEME_FILTER = 'all';

    function populateErrorsFilters() {
      const blockSelect = document.getElementById('errors-block-filter');
      const themeSelect = document.getElementById('errors-theme-filter');
      if (!blockSelect || !themeSelect) return;
      const previousBlock = ERROR_BLOCK_FILTER;
      blockSelect.innerHTML = '<option value="all">Todos los bloques</option>';
      BLOCKS.forEach(block => {
        const option = document.createElement('option');
        option.value = String(block.id);
        option.textContent = block.nombre;
        blockSelect.appendChild(option);
      });
      blockSelect.value = previousBlock;
      updateErrorsThemeOptions();
    }

    function updateErrorsThemeOptions() {
      const themeSelect = document.getElementById('errors-theme-filter');
      if (!themeSelect) return;
      const previousTheme = ERROR_THEME_FILTER;
      themeSelect.innerHTML = '<option value="all">Todos los temas</option>';
      THEMES.filter(theme => ERROR_BLOCK_FILTER === 'all' || String(theme.bloque_id) === ERROR_BLOCK_FILTER)
        .forEach(theme => {
          const option = document.createElement('option');
          option.value = String(theme.id);
          const block = BLOCKS.find(b => b.id === theme.bloque_id);
          option.textContent = (block ? block.nombre + ' · ' : '') + 'Tema ' + theme.numero;
          themeSelect.appendChild(option);
        });
      themeSelect.value = [...themeSelect.options].some(o => o.value === previousTheme) ? previousTheme : 'all';
      ERROR_THEME_FILTER = themeSelect.value;
    }

    function applyErrorsFilters(changed = 'theme') {
      const blockSelect = document.getElementById('errors-block-filter');
      const themeSelect = document.getElementById('errors-theme-filter');
      if (changed === 'block') {
        ERROR_BLOCK_FILTER = blockSelect ? blockSelect.value : 'all';
        ERROR_THEME_FILTER = 'all';
        updateErrorsThemeOptions();
      } else {
        ERROR_THEME_FILTER = themeSelect ? themeSelect.value : 'all';
      }
      ERROR_QUESTIONS_PAGE = 1;
      if (CURRENT_ERROR_STATS) renderErrorsView(CURRENT_ERROR_STATS, CURRENT_ERROR_ROWS);
    }

    function getFilteredErrorRows(rows) {
      return rows.filter(({question:q}) =>
        (ERROR_BLOCK_FILTER === 'all' || String(q.blockId) === ERROR_BLOCK_FILTER) &&
        (ERROR_THEME_FILTER === 'all' || String(q.themeId) === ERROR_THEME_FILTER)
      );
    }

    async function openErrorsView() {
      document.getElementById('view-exams').classList.add('hidden');
      document.getElementById('view-setup').classList.add('hidden');
      document.getElementById('view-quiz').classList.add('hidden');
      document.getElementById('view-results').classList.add('hidden');
      document.getElementById('view-documents').classList.add('hidden');
      document.getElementById('view-latest').classList.add('hidden');
      document.getElementById('view-agenda').classList.add('hidden');
      document.getElementById('view-errors').classList.remove('hidden');
      document.getElementById('view-commands').classList.add('hidden');
      document.getElementById('view-relational-study').classList.add('hidden');
      document.getElementById('errors-theme-name').textContent = 'Todos los temas';
      ERROR_BLOCK_FILTER = 'all';
      ERROR_THEME_FILTER = 'all';
      ERROR_QUESTIONS_PAGE = 1;
      populateErrorsFilters();
      document.getElementById('btn-home-nav').classList.remove('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });

      const container = document.getElementById('errors-questions-container');
      container.innerHTML = '<div class="p-8 text-center rounded-xl border border-dashed border-slate-300 text-slate-500 text-sm">Cargando historial desde la base de datos...</div>';

      try {
        const stats = await fetchErrorStats();
        const rows = buildFrequentErrorsRows(stats);
        CURRENT_ERROR_STATS = stats;
        CURRENT_ERROR_ROWS = rows;
        CURRENT_ARCHIVED_ERROR_ROWS = buildArchivedErrorsRows(stats);
        await refreshErrorsBadge(stats);
        renderErrorsView(stats, rows);
      } catch (e) {
        console.error(e);
        container.innerHTML = '<div class="p-8 text-center rounded-xl border border-dashed border-rose-300 text-rose-600 text-sm">No se pudo cargar el historial de errores. Revisa la conexión con Supabase.</div>';
      }
    }

    async function repeatFrequentErrors(targetMode) {
      const stats = await fetchErrorStats();
      const rows = getFilteredErrorRows(buildFrequentErrorsRows(stats));
      if (rows.length === 0) return;
      let pool = rows.map(r => r.question);
      ACTIVE_THEME_IDS = [...new Set(pool.map(q => q.themeId).filter(Boolean))];
      TEMA_ID = ACTIVE_THEME_IDS.length === 1 ? ACTIVE_THEME_IDS[0] : null;
      SUBTOPICS = ERROR_SUBTOPICS;
      const selectedThemes = THEMES.filter(t => ACTIVE_THEME_IDS.includes(t.id));
      document.getElementById('header-theme-name').textContent = selectedThemes.length === 1 ? 'Tema ' + selectedThemes[0].numero : selectedThemes.length + ' temas';
      document.getElementById('results-theme-name').textContent = selectedThemes.length === 1 ? 'Tema ' + selectedThemes[0].numero : selectedThemes.length + ' temas';
      const shuffleToggle = document.getElementById('opt-shuffle-q');
      if (!shuffleToggle || shuffleToggle.checked) {
        pool = shuffleArray(pool);
      }
      launchQuizSession(pool, targetMode, targetMode);
    }

    async function repeatArchivedErrors(targetMode) {
      const stats = await fetchErrorStats();
      const rows = getFilteredErrorRows(buildArchivedErrorsRows(stats));
      if (!rows.length) return;
      let pool = rows.map(r => r.question);
      ACTIVE_THEME_IDS = [...new Set(pool.map(q => q.themeId).filter(Boolean))];
      TEMA_ID = ACTIVE_THEME_IDS.length === 1 ? ACTIVE_THEME_IDS[0] : null;
      SUBTOPICS = ERROR_SUBTOPICS;
      const selectedThemes = THEMES.filter(t => ACTIVE_THEME_IDS.includes(t.id));
      document.getElementById('header-theme-name').textContent = selectedThemes.length === 1 ? 'Tema ' + selectedThemes[0].numero : selectedThemes.length + ' temas';
      document.getElementById('results-theme-name').textContent = selectedThemes.length === 1 ? 'Tema ' + selectedThemes[0].numero : selectedThemes.length + ' temas';
      if (document.getElementById('opt-shuffle-q')?.checked !== false) pool = shuffleArray(pool);
      launchQuizSession(pool, targetMode, targetMode);
    }

    async function confirmClearErrorHistory() {
      document.getElementById('modal-title').textContent = '¿Borrar el historial de errores?';
      document.getElementById('modal-subtitle').textContent = 'Esta acción no se puede deshacer';
      document.getElementById('modal-body').textContent = 'Se eliminarán todos los intentos guardados en la plataforma. Esta acción no se puede deshacer.';

      const confirmBtn = document.getElementById('modal-confirm-btn');
      confirmBtn.textContent = 'Borrar historial';
      confirmBtn.className = 'px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm transition shadow-sm';
      confirmBtn.onclick = async () => {
        try {
          const { data: attempts, error: attemptsError } = await sb.from('intentos').select('id');
          if (attemptsError) throw attemptsError;
          const attemptIds = (attempts || []).map(a => a.id);
          if (attemptIds.length) {
            const { error: deleteError } = await sb.from('intentos').delete().in('id', attemptIds);
            if (deleteError) throw deleteError;
          }
        } catch (e) {
          console.error('No se pudo borrar el historial', e);
        }
        closeModal();
        openErrorsView();
      };

      const overlay = document.getElementById('modal-overlay');
      overlay.classList.remove('hidden');
      overlay.classList.add('flex');
    }

    function renderErrorsView(stats, rows) {
      const totalSeenAll = Object.values(stats.byQuestion).reduce((sum, e) => sum + e.seen, 0);
      const totalWrongAll = Object.values(stats.byQuestion).reduce((sum, e) => sum + e.wrong, 0);

      document.getElementById('err-total-attempts').textContent = stats.attempts || 0;
      document.getElementById('err-total-seen').textContent = totalSeenAll;
      document.getElementById('err-total-wrong-questions').textContent = rows.length;
      document.getElementById('err-total-fails').textContent = totalWrongAll;

      // Subtopic breakdown
      const bySubtopicErr = {};
      ERROR_SUBTOPICS.forEach(s => { bySubtopicErr[s.id] = { info: s, seen: 0, wrong: 0 }; });
      (ALL_QUESTIONS_FOR_ERRORS || QUESTION_BANK).forEach(q => {
        const entry = stats.byQuestion[q._dbId];
        if (!entry) return;
        bySubtopicErr[q.subtopic].seen += entry.seen;
        bySubtopicErr[q.subtopic].wrong += entry.wrong;
      });

      const subContainer = document.getElementById('errors-subtopic-breakdown');
      subContainer.innerHTML = '';
      const hierarchy = new Map();
      (ALL_QUESTIONS_FOR_ERRORS || QUESTION_BANK).forEach(q => {
        const entry = stats.byQuestion[q._dbId];
        if (!entry || !entry.seen) return;
        const block = BLOCKS.find(b => b.id === q.blockId);
        const theme = THEMES.find(t => t.id === q.themeId);
        const blockKey = String(q.blockId || 'unknown');
        const themeKey = String(q.themeId || 'unknown');
        if (!hierarchy.has(blockKey)) hierarchy.set(blockKey, {name:block?.nombre || 'Bloque sin identificar',seen:0,wrong:0,themes:new Map()});
        const b = hierarchy.get(blockKey); b.seen += entry.seen; b.wrong += entry.wrong;
        if (!b.themes.has(themeKey)) b.themes.set(themeKey,{name:'Tema '+(theme?.numero || '?')+' · '+(theme?.nombre || 'Sin nombre'),seen:0,wrong:0,sections:new Map()});
        const t = b.themes.get(themeKey); t.seen += entry.seen; t.wrong += entry.wrong;
        const sectionKey = q.subtopic || 'sin-apartado';
        if (!t.sections.has(sectionKey)) t.sections.set(sectionKey,{name:q.subtopicName || 'Apartado sin nombre',seen:0,wrong:0});
        const a = t.sections.get(sectionKey); a.seen += entry.seen; a.wrong += entry.wrong;
      });
      const makeBreakdownRow = (name, data, level) => {
        const pct = Math.round(data.wrong / data.seen * 100);
        const row = document.createElement('div');
        row.className = 'flex flex-wrap items-center justify-between gap-2 py-2 '+(level==='section'?'pl-4':'');
        const label = document.createElement('span'); label.className = level==='block'?'font-extrabold text-sm text-slate-900':level==='theme'?'font-bold text-sm text-slate-800':'text-xs text-slate-600'; label.textContent=name;
        const value = document.createElement('span'); value.className='text-xs font-bold text-slate-700'; value.textContent=data.wrong+' fallos / '+data.seen+' respuestas ('+pct+'%)';
        row.append(label,value);
        const bar=document.createElement('div');bar.className='w-full h-2 rounded-full bg-slate-100 overflow-hidden';
        const fill=document.createElement('div');fill.className='h-full '+(pct>=40?'bg-rose-500':pct>=20?'bg-amber-500':'bg-emerald-500');fill.style.width=pct+'%';bar.appendChild(fill);
        const wrap=document.createElement('div');wrap.className='space-y-1';wrap.append(row,bar);return wrap;
      };
      hierarchy.forEach(block => {
        const blockDetails=document.createElement('details');blockDetails.className='rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3';
        const blockSummary=document.createElement('summary');blockSummary.className='cursor-pointer list-none';blockSummary.appendChild(makeBreakdownRow(block.name,block,'block'));blockDetails.appendChild(blockSummary);
        block.themes.forEach(theme => {
          const themeDetails=document.createElement('details');themeDetails.className='ml-2 sm:ml-4 border-l-2 border-indigo-100 pl-3 py-2 space-y-2';
          const themeSummary=document.createElement('summary');themeSummary.className='cursor-pointer list-none';themeSummary.appendChild(makeBreakdownRow(theme.name,theme,'theme'));themeDetails.appendChild(themeSummary);
          theme.sections.forEach(section=>themeDetails.appendChild(makeBreakdownRow(section.name,section,'section')));
          blockDetails.appendChild(themeDetails);
        });
        subContainer.appendChild(blockDetails);
      });
      if (subContainer.innerHTML === '') {
        subContainer.innerHTML = '<div class="p-6 text-center rounded-xl border border-dashed border-slate-300 text-slate-500 text-sm md:col-span-2">Todavía no hay intentos registrados.</div>';
      }

      // Detailed list of most-failed questions
      const container = document.getElementById('errors-questions-container');
      container.innerHTML = '';

      const filteredRows = getFilteredErrorRows(rows).sort((a,b) => b.wrong-a.wrong || b.failRate-a.failRate || a.question.question.localeCompare(b.question.question));
      const pageSize = 10;
      const pageCount = Math.max(1, Math.ceil(filteredRows.length / pageSize));
      ERROR_QUESTIONS_PAGE = Math.min(Math.max(1, ERROR_QUESTIONS_PAGE), pageCount);
      const pageStart = (ERROR_QUESTIONS_PAGE - 1) * pageSize;
      const pageRows = filteredRows.slice(pageStart, pageStart + pageSize);
      const pagination = document.getElementById('errors-questions-pagination');
      if (pagination) {
        pagination.classList.toggle('hidden', filteredRows.length <= pageSize);
        document.getElementById('errors-page-summary').textContent = 'Mostrando '+(pageStart+1)+'–'+Math.min(pageStart+pageSize,filteredRows.length)+' de '+filteredRows.length+' preguntas';
        document.getElementById('errors-page-prev').disabled = ERROR_QUESTIONS_PAGE <= 1;
        document.getElementById('errors-page-next').disabled = ERROR_QUESTIONS_PAGE >= pageCount;
      }
      if (filteredRows.length === 0) {
        container.innerHTML = `<div class="p-8 text-center rounded-xl border border-dashed border-slate-300 text-slate-500 text-sm">No hay preguntas pendientes para este filtro. Las que aciertes en un repaso aparecerán en Errores archivados.</div>`;
        document.getElementById('errors-action-controls').classList.add('hidden');
      } else {
        document.getElementById('errors-action-controls').classList.remove('hidden');
      }

      let previousGroup = '';
      pageRows.forEach(({ question: q, seen, wrong, failRate }) => {
        const block = BLOCKS.find(b => b.id === q.blockId);
        const theme = THEMES.find(t => t.id === q.themeId);
        const groupTitle = (block ? block.nombre : 'Bloque') + ' · Tema ' + (theme ? theme.numero : '?');
        if (groupTitle !== previousGroup) {
          const heading = document.createElement('h2');
          heading.className = 'text-base font-extrabold text-slate-800 pt-3 pb-1 border-b border-slate-200';
          heading.textContent = groupTitle;
          container.appendChild(heading);
          previousGroup = groupTitle;
        }
        const subObj = ERROR_SUBTOPICS.find(s => s.id === q.subtopic);
        const pct = Math.round(failRate * 100);
        const card = document.createElement('div');
        card.className = 'rounded-2xl border border-rose-200 bg-rose-50/20 p-5 space-y-4';
        card.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-md border border-indigo-100">
              ${subObj ? subObj.title : q.subtopic}
            </span>
            <span class="px-2.5 py-0.5 rounded-md text-xs font-bold bg-rose-100 text-rose-800">
              Fallada ${wrong} de ${seen} veces (${pct}%)
            </span>
          </div>
          <h3 class="font-bold text-slate-900 text-sm sm:text-base leading-snug">${q.question}</h3>
          <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-950 leading-relaxed">
            <strong>Respuesta correcta:</strong> ${q.options[q.correctIndex]}
          </div>
          <div class="p-3.5 rounded-xl bg-slate-100/80 border border-slate-200 text-xs sm:text-sm text-slate-700 leading-relaxed">
            <strong class="text-slate-900">Explicación:</strong> ${escapeHTML(q.explanation)}
          </div>
        `;
        container.appendChild(card);
      });

      const archivedContainer = document.getElementById('errors-archived-container');
      const archivedRows = getFilteredErrorRows(buildArchivedErrorsRows(stats));
      if (archivedContainer) {
        archivedContainer.innerHTML = '';
        const archivedButtons = document.querySelectorAll('#view-errors button[onclick^="repeatArchivedErrors"]');
        archivedButtons.forEach(b => { b.disabled = archivedRows.length === 0; b.classList.toggle('opacity-40', archivedRows.length === 0); });
        if (!archivedRows.length) {
          archivedContainer.innerHTML = '<p class="text-sm text-slate-500">No hay preguntas archivadas para este filtro. Cuando aciertes preguntas en un repaso de errores, aparecerán aquí.</p>';
        } else {
          const summary = document.createElement('p'); summary.className='text-xs font-semibold text-emerald-700'; summary.textContent=archivedRows.length+' preguntas archivadas'; archivedContainer.appendChild(summary);
          archivedRows.forEach(({question:q,seen,wrong}) => {
            const card=document.createElement('div'); card.className='rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2';
            const title=document.createElement('h3'); title.className='text-sm font-bold text-slate-900'; title.textContent=q.question;
            const answer=document.createElement('p'); answer.className='text-xs text-emerald-900'; answer.textContent='Respuesta correcta: '+q.options[q.correctIndex];
            const meta=document.createElement('p'); meta.className='text-[11px] text-slate-500'; meta.textContent='Acertada en repaso · '+wrong+' fallos históricos';
            card.append(title,answer,meta); archivedContainer.appendChild(card);
          });
        }
      }
    }

    /**
     * APPLICATION STATE
     */
    let state = {
      selectedTopics: new Set(),
      selectedThemeIds: new Set(),
      testScope: 'single',
      multiSelectionDirty: false,
      selectionMode: 'full',
      questionCount: 'all',
      mode: 'exam', // 'exam' | 'study'
      shuffleQuestions: true,
      shuffleOptions: true,
      useTimer: true,

      // Active Quiz State
      activeQuestions: [], // Array of { ...questionObj, shuffledOptions: [...], userAnswer: null | idx, flagged: false }
      currentIndex: 0,
      timerInterval: null,
      secondsElapsed: 0,
      secondsRemaining: 0,
      isFinished: false,

      // Results Review State
      reviewFilter: 'all',
      lastResults: null
    };

    /**
     * INITIALIZATION
     */
    document.addEventListener('DOMContentLoaded', async () => {
      const startBtn = document.querySelector('[onclick="startQuizFromSetup()"]');
      const loadingBox = document.getElementById('setup-alert');
      try {
        if (startBtn) { startBtn.disabled = true; startBtn.classList.add('opacity-50'); }
        loadingBox.textContent = 'Cargando banco de preguntas desde Supabase...';
        loadingBox.className = 'p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-medium';
        loadingBox.classList.remove('hidden');

        await loadSyllabusFromSupabase();
        startSharedHistorySync();

        loadingBox.classList.add('hidden');
        loadingBox.className = 'hidden p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium';
      } catch (e) {
        console.error(e);
        loadingBox.textContent = 'No se pudo cargar el banco de preguntas desde Supabase. Revisa la URL/clave y la conexión, y recarga la página.';
        loadingBox.className = 'p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium';
        loadingBox.classList.remove('hidden');
        return;
      } finally {
        if (startBtn) { startBtn.disabled = false; startBtn.classList.remove('opacity-50'); }
      }

      document.getElementById('total-bank-count').textContent = QUESTION_BANK.length;
      state.selectedTopics = new Set(SUBTOPICS.map(s => s.id));
      renderSubtopicCheckboxes();
      setSelectionMode('full');
      updateAvailableCount();
      updateModeCards();
      setQuestionCount('all');
      refreshErrorsBadge();

      // Keyboard navigation during quiz
      document.addEventListener('keydown', (e) => {
        if (document.getElementById('view-quiz').classList.contains('hidden')) return;
        if (document.getElementById('modal-overlay').classList.contains('flex')) return;

        if (e.key === 'ArrowRight') {
          nextQuestion();
        } else if (e.key === 'ArrowLeft') {
          prevQuestion();
        } else if (['1', '2', '3', '4'].includes(e.key)) {
          selectOption(parseInt(e.key, 10) - 1);
        } else if (['a', 'b', 'c', 'd', 'A', 'B', 'C', 'D'].includes(e.key)) {
          const map = { a: 0, b: 1, c: 2, d: 3 };
          selectOption(map[e.key.toLowerCase()]);
        }
      });
    });

    /**
     * SETUP VIEW FUNCTIONS
     */
    function getTheme16SubtopicGroups() {
      if (Number(TEMA_ID) !== 16) return null;
      const definitions = [
        { key: 'er', title: 'Modelo conceptual', subtitle: '01. Modelo E/R · 02. Modelo E/R Extendido · 03. Técnica DFD', codes: ['01','02','03','04','05','06','07','08','09','10','11','12'] },
        { key: 'relacional', title: 'Modelo relacional – Normalización', subtitle: '01. Modelo relacional · 02. Transformación ER a Relacional · 03. Base matemática · 04. Normalización', codes: ['13','14','15','16','17','18','19','20','21','22','23','24','25','26','27','28','29','30','31','32','33','34','35'] }
      ];
      return definitions.map(group => ({
        ...group,
        topics: SUBTOPICS.filter(topic => group.codes.includes(String(topic.id).padStart(2, '0')) || group.codes.includes(String(topic.id)))
      })).filter(group => group.topics.length);
    }

    function getTheme16SubsectionTitle(topic) {
      const code = String(topic.id).padStart(2, '0');
      if (['01','02','03','04','05'].includes(code)) return '01. Modelo E/R';
      if (['06','07','08','09','10'].includes(code)) return '02. Modelo E/R Extendido';
      if (['11','12'].includes(code)) return '03. Técnica DFD';
      if (['21','22','23'].includes(code)) return '01. Modelo relacional';
      if (['13','14','15','16','17','18','19','20'].includes(code)) return '02. Transformación ER a Relacional';
      if (['24','25'].includes(code)) return '03. Base matemática';
      return '04. Normalización';
    }

    function updateSelectAllTopicsControl() {
      const selector = document.getElementById('select-all-topics');
      const count = document.getElementById('selected-topics-count');
      if (!selector) return;
      const total = SUBTOPICS.length;
      const selected = SUBTOPICS.filter(topic => state.selectedTopics.has(topic.id)).length;
      selector.checked = total > 0 && selected === total;
      selector.indeterminate = selected > 0 && selected < total;
      selector.disabled = total === 0;
      if (count) count.textContent = total ? `(${selected}/${total})` : '';
    }

    function renderSubtopicCheckboxes() {
      const container = document.getElementById('subtopics-container');
      container.innerHTML = '';
      if (SUBTOPICS.length === 0) {
        container.innerHTML = '<div class="p-5 text-center rounded-xl border border-dashed border-slate-300 text-slate-500 text-sm">Todavía no hemos incorporado los apartados de este tema. Los añadiremos cuando revisemos el PDF original.</div>';
        updateSelectAllTopicsControl();
        return;
      }

      const renderTopic = topic => {
        const count = QUESTION_BANK.filter(q => q.subtopic === topic.id).length;
        const isChecked = state.selectedTopics.has(topic.id);
        const label = document.createElement('label');
        label.className = `flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition select-none ${
          isChecked
            ? 'border-indigo-300 bg-indigo-50/50 hover:bg-indigo-50'
            : 'border-slate-200 bg-white hover:bg-slate-50'
        }`;
        label.innerHTML = `
          <input type="checkbox" value="${topic.id}" ${isChecked ? 'checked' : ''}
            onchange="toggleSubtopic('${topic.id}')"
            class="mt-1 w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 shrink-0">
          <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between gap-2">
              <span class="font-bold text-sm text-slate-900">${topic.title}</span>
              <span class="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200 shrink-0">${count} preg.</span>
            </div>
            <p class="text-xs text-slate-500 mt-0.5 line-clamp-1">${topic.desc}</p>
          </div>`;
        return label;
      };

      const groups = getTheme16SubtopicGroups();
      if (!groups) {
        SUBTOPICS.forEach(topic => container.appendChild(renderTopic(topic)));
        updateSelectAllTopicsControl();
        return;
      }

      groups.forEach(group => {
        const groupBox = document.createElement('section');
        groupBox.className = 'rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4 space-y-3';
        const groupHeader = document.createElement('div');
        groupHeader.className = 'pb-2 border-b border-slate-200';
        groupHeader.innerHTML = `
          <h3 class="font-extrabold text-sm sm:text-base text-slate-900">${group.title}</h3>
          <p class="text-xs text-slate-500 mt-1">${group.subtitle}</p>`;
        groupBox.appendChild(groupHeader);

        if (group.key === 'er') {
          const subgroupOrder = ['01. Modelo E/R','02. Modelo E/R Extendido','03. Técnica DFD'];
          subgroupOrder.forEach(subtitle => {
            const topics = group.topics.filter(topic => getTheme16SubsectionTitle(topic) === subtitle);
            if (!topics.length) return;
            const sub = document.createElement('div');
            sub.className = 'space-y-2';
            const heading = document.createElement('h4');
            heading.className = 'text-xs font-bold uppercase tracking-wide text-indigo-700 pt-1';
            heading.textContent = subtitle;
            sub.appendChild(heading);
            topics.forEach(topic => sub.appendChild(renderTopic(topic)));
            groupBox.appendChild(sub);
          });
        } else {
          const subgroupOrder = ['01. Modelo relacional','02. Transformación ER a Relacional','03. Base matemática','04. Normalización'];
          subgroupOrder.forEach(subtitle => {
            const topics = group.topics.filter(topic => getTheme16SubsectionTitle(topic) === subtitle);
            if (!topics.length) return;
            const sub = document.createElement('div');
            sub.className = 'space-y-2';
            const heading = document.createElement('h4');
            heading.className = 'text-xs font-bold uppercase tracking-wide text-indigo-700 pt-1';
            heading.textContent = subtitle;
            sub.appendChild(heading);
            topics.forEach(topic => sub.appendChild(renderTopic(topic)));
            groupBox.appendChild(sub);
          });
        }
        container.appendChild(groupBox);
      });
      updateSelectAllTopicsControl();
    }

    function setSelectionMode(mode) {
      state.selectionMode = mode;
      const full = document.getElementById('selection-full');
      const sections = document.getElementById('selection-sections');
      const list = document.getElementById('subtopics-container');
      full.className = mode === 'full' ? 'px-3 py-2 rounded-lg text-xs font-bold bg-indigo-600 text-white' : 'px-3 py-2 rounded-lg text-xs font-bold bg-slate-100 text-slate-700';
      sections.className = mode === 'sections' ? 'px-3 py-2 rounded-lg text-xs font-bold bg-indigo-600 text-white' : 'px-3 py-2 rounded-lg text-xs font-bold bg-slate-100 text-slate-700';
      list.classList.toggle('hidden', mode === 'full');
      updateAvailableCount();
    }

    function toggleSubtopic(topicId) {
      if (state.selectedTopics.has(topicId)) {
        state.selectedTopics.delete(topicId);
      } else {
        state.selectedTopics.add(topicId);
      }
      renderSubtopicCheckboxes();
      updateAvailableCount();
      document.getElementById('setup-alert').classList.add('hidden');
    }

    function selectAllTopics(selectAll) {
      if (selectAll) {
        SUBTOPICS.forEach(t => state.selectedTopics.add(t.id));
      } else {
        state.selectedTopics.clear();
      }
      renderSubtopicCheckboxes();
      updateAvailableCount();
      document.getElementById('setup-alert').classList.add('hidden');
    }

    function getSetupQuestionPool() {
      const includeOfficial = !!document.getElementById('include-official-questions')?.checked;
      const regular = QUESTION_BANK.filter(q => !q.isOfficial);
      const selectedRegular = state.selectionMode === 'full' ? regular : regular.filter(q => state.selectedTopics.has(q.subtopic));
      const official = includeOfficial ? QUESTION_BANK.filter(q => q.isOfficial) : [];
      return selectedRegular.concat(official);
    }

    function updateAvailableCount() {
      const available = getSetupQuestionPool().length;
      const badge = document.getElementById('available-questions-badge');
      badge.textContent = `${available} pregunta${available === 1 ? '' : 's'}`;
      badge.className = available > 0
        ? 'px-3 py-1 rounded-full bg-indigo-600 text-white font-bold text-xs'
        : 'px-3 py-1 rounded-full bg-rose-600 text-white font-bold text-xs';
    }

    function updateModeCards() {
      const selectedMode = document.querySelector('input[name="testMode"]:checked').value;
      state.mode = selectedMode;

      const cardExam = document.getElementById('card-mode-exam');
      const cardStudy = document.getElementById('card-mode-study');
      const dotExam = document.getElementById('radio-dot-exam');
      const dotStudy = document.getElementById('radio-dot-study');

      if (selectedMode === 'exam') {
        cardExam.className = 'block cursor-pointer rounded-xl border-2 border-indigo-600 bg-indigo-50/40 p-4 transition relative';
        dotExam.className = 'w-2.5 h-2.5 rounded-full bg-indigo-600';
        dotExam.parentElement.className = 'mt-0.5 w-5 h-5 rounded-full border-2 border-indigo-600 flex items-center justify-center shrink-0 bg-white';

        cardStudy.className = 'block cursor-pointer rounded-xl border-2 border-slate-200 hover:border-slate-300 bg-white p-4 transition relative';
        dotStudy.className = 'w-2.5 h-2.5 rounded-full bg-transparent';
        dotStudy.parentElement.className = 'mt-0.5 w-5 h-5 rounded-full border-2 border-slate-300 flex items-center justify-center shrink-0 bg-white';
      } else {
        cardStudy.className = 'block cursor-pointer rounded-xl border-2 border-emerald-600 bg-emerald-50/40 p-4 transition relative';
        dotStudy.className = 'w-2.5 h-2.5 rounded-full bg-emerald-600';
        dotStudy.parentElement.className = 'mt-0.5 w-5 h-5 rounded-full border-2 border-emerald-600 flex items-center justify-center shrink-0 bg-white';

        cardExam.className = 'block cursor-pointer rounded-xl border-2 border-slate-200 hover:border-slate-300 bg-white p-4 transition relative';
        dotExam.className = 'w-2.5 h-2.5 rounded-full bg-transparent';
        dotExam.parentElement.className = 'mt-0.5 w-5 h-5 rounded-full border-2 border-slate-300 flex items-center justify-center shrink-0 bg-white';
      }
    }

    function setQuestionCount(count) {
      state.questionCount = count;
      document.querySelectorAll('.count-btn').forEach(btn => {
        const val = btn.getAttribute('data-count');
        if (String(val) === String(count)) {
          btn.className = 'count-btn py-2 px-3 rounded-xl text-sm font-bold border-2 border-indigo-600 bg-indigo-50 text-indigo-700 transition';
        } else {
          btn.className = 'count-btn py-2 px-3 rounded-xl text-sm font-bold border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 transition';
        }
      });
    }

    /**
     * UTILITY: FISHER-YATES SHUFFLE
     */
    function shuffleArray(array) {
      const arr = [...array];
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }

    /**
     * START QUIZ ENGINE
     */
    function startQuizFromSetup() {
      if (state.testScope === 'multi' && state.multiSelectionDirty) {
        const alertBox = document.getElementById('setup-alert');
        alertBox.textContent = 'Has cambiado los temas seleccionados. Pulsa «Cargar selección» antes de comenzar el test.';
        alertBox.className = 'p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium';
        alertBox.classList.remove('hidden');
        return;
      }
      if (state.selectionMode === 'sections' && state.selectedTopics.size === 0 && !document.getElementById('include-official-questions')?.checked) {
        const alertBox = document.getElementById('setup-alert');
        alertBox.textContent = 'Selecciona al menos un apartado para comenzar.';
        alertBox.className = 'p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium';
        alertBox.classList.remove('hidden');
        return;
      }
      const availablePool = getSetupQuestionPool();
      if (availablePool.length === 0) {
        const alertBox = document.getElementById('setup-alert');
        alertBox.textContent = 'Este tema todavía no tiene preguntas cargadas. Podrás empezar cuando incorporemos sus apuntes y preguntas.';
        alertBox.className = 'p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium';
        alertBox.classList.remove('hidden');
        return;
      }

      state.shuffleQuestions = document.getElementById('opt-shuffle-q').checked;
      state.shuffleOptions = document.getElementById('opt-shuffle-opt').checked;
      state.useTimer = document.getElementById('opt-timer').checked;

      let pool = availablePool;
      if (state.shuffleQuestions) {
        pool = shuffleArray(pool);
      }
      if (state.questionCount !== 'all') {
        pool = pool.slice(0, parseInt(state.questionCount, 10));
      }

      launchQuizSession(pool, state.mode);
    }

    function launchQuizSession(rawQuestions, mode, errorReviewMode = null) {
      CURRENT_ERROR_REVIEW_MODE = errorReviewMode;
      stopTimer();
      state.mode = mode;
      state.isFinished = false;
      state.currentIndex = 0;

      // Build active question objects with optional option shuffling
      state.activeQuestions = rawQuestions.map(q => {
        const indexedOptions = q.options.map((text, idx) => ({
          text,
          isCorrect: idx === q.correctIndex,
          dbId: q.optionIds ? q.optionIds[idx] : null
        }));
        const finalOptions = state.shuffleOptions ? shuffleArray(indexedOptions) : indexedOptions;
        return {
          ...q,
          preparedOptions: finalOptions,
          userAnswer: null,
          flagged: false
        };
      });

      // Switch views
      document.getElementById('view-setup').classList.add('hidden');
      document.getElementById('view-results').classList.add('hidden');
      document.getElementById('view-errors').classList.add('hidden');
      document.getElementById('view-documents').classList.add('hidden');
      document.getElementById('view-latest').classList.add('hidden');
      document.getElementById('view-commands').classList.add('hidden');
      document.getElementById('view-relational-study').classList.add('hidden');
      document.getElementById('view-protocols').classList.add('hidden');
      document.getElementById('view-exams').classList.add('hidden');
      document.getElementById('view-quiz').classList.remove('hidden');
      document.getElementById('btn-home-nav').classList.remove('hidden');
      document.getElementById('btn-documents-nav').classList.add('hidden');
      document.getElementById('btn-commands-nav').classList.add('hidden');

      // Mode pill
      const modePill = document.getElementById('quiz-mode-pill');
      if (state.mode === 'exam') {
        modePill.textContent = 'Modo Examen Oficial (Penalización -1/3)';
        modePill.className = 'px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200';
      } else {
        modePill.textContent = 'Modo Estudio (Corrección Inmediata)';
        modePill.className = 'px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200';
      }

      // Setup Timer
      startTimer();

      // Render UI
      renderNavLegend();
      renderQuestionGrid();
      renderCurrentQuestion();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    /**
     * TIMER MANAGEMENT
     */
    async function launchSpecialQuestionSet(category, family, count, mode) {
      if (!TEMA_ID) throw new Error('Primero selecciona el tema correspondiente.');
      const apartadoIds = SUBTOPICS.map(s => s._dbId).filter(Boolean);
      const { data: qRows, error: qErr } = await sb.from('preguntas')
        .select('id,apartado_id,enunciado,explicacion,categoria_test,familia_especial')
        .in('apartado_id', apartadoIds).eq('activa', true).eq('categoria_test', category);
      if (qErr) throw qErr;
      let selected = qRows || [];
      if (family && family !== 'Todas') selected = selected.filter(q => q.familia_especial === family);
      if (!selected.length) throw new Error('No hay preguntas disponibles para esta selección.');
      const optionRows = [];
      const ids = selected.map(q => q.id);
      for (let i = 0; i < ids.length; i += 400) {
        const batch = ids.slice(i, i + 400);
        for (let from = 0; ; from += 1000) {
          const { data, error } = await sb.from('opciones')
            .select('id,pregunta_id,texto,es_correcta,orden').in('pregunta_id', batch)
            .order('orden').range(from, from + 999);
          if (error) throw error;
          optionRows.push(...(data || []));
          if (!data || data.length < 1000) break;
        }
      }
      const byQuestion = {};
      optionRows.forEach(o => (byQuestion[o.pregunta_id] ||= []).push(o));
      const raw = selected.map(q => {
        const opts = (byQuestion[q.id] || []).slice().sort((a,b) => a.orden - b.orden);
        const section = SUBTOPICS.find(s => s._dbId === q.apartado_id);
        if (opts.length !== 4 || opts.filter(o => o.es_correcta).length !== 1 || !section) return null;
        return {
          id: 'special-' + q.id, _dbId: q.id, subtopic: section.id, apartadoDbId: q.apartado_id,
          question: q.enunciado, options: opts.map(o => o.texto), optionIds: opts.map(o => o.id),
          correctIndex: opts.findIndex(o => o.es_correcta), explanation: q.explicacion, category: q.categoria_test
        };
      }).filter(Boolean);
      if (raw.length !== selected.length) throw new Error('Hay preguntas especiales con opciones incompletas o sin una única respuesta correcta. No se ha iniciado el test.');
      const limit = count === 'all' ? raw.length : Math.max(1, Number(count) || raw.length);
      const pool = shuffleArray(raw).slice(0, limit);
      ACTIVE_THEME_IDS = [Number(TEMA_ID)];
      state.shuffleQuestions = true; state.shuffleOptions = true; state.useTimer = false;
      launchQuizSession(pool, mode === 'study' ? 'study' : 'exam');
    }
    window.launchSpecialQuestionSet = launchSpecialQuestionSet;

    function startTimer() {
      const badge = document.getElementById('timer-badge');
      const textEl = document.getElementById('timer-text');
      state.secondsElapsed = 0;

      if (!state.useTimer) {
        badge.classList.add('hidden');
        badge.classList.remove('flex');
        return;
      }

      badge.classList.remove('hidden');
      badge.classList.add('flex');

      if (state.mode === 'exam') {
        // Countdown: 60 seconds per question
        state.secondsRemaining = state.activeQuestions.length * 60;
        textEl.textContent = formatTime(state.secondsRemaining);
        badge.className = 'flex items-center gap-2 bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-xl text-sm font-mono font-semibold text-amber-300';

        state.timerInterval = setInterval(() => {
          state.secondsElapsed++;
          state.secondsRemaining--;
          if (state.secondsRemaining <= 0) {
            state.secondsRemaining = 0;
            textEl.textContent = '00:00';
            stopTimer();
            finishQuiz();
            return;
          }
          if (state.secondsRemaining <= 60) {
            badge.className = 'flex items-center gap-2 bg-rose-950 border border-rose-700 px-3 py-1.5 rounded-xl text-sm font-mono font-bold text-rose-300 animate-pulse';
          }
          textEl.textContent = formatTime(state.secondsRemaining);
        }, 1000);
      } else {
        // Stopwatch in study mode
        textEl.textContent = '00:00';
        badge.className = 'flex items-center gap-2 bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-xl text-sm font-mono font-semibold text-emerald-300';
        state.timerInterval = setInterval(() => {
          state.secondsElapsed++;
          textEl.textContent = formatTime(state.secondsElapsed);
        }, 1000);
      }
    }

    function stopTimer() {
      if (state.timerInterval) {
        clearInterval(state.timerInterval);
        state.timerInterval = null;
      }
    }

    function formatTime(totalSeconds) {
      const mins = Math.floor(totalSeconds / 60);
      const secs = totalSeconds % 60;
      return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }

    /**
     * RENDER CURRENT QUESTION & OPTIONS
     */
    function renderCurrentQuestion() {
      const total = state.activeQuestions.length;
      const idx = state.currentIndex;
      const q = state.activeQuestions[idx];
      const subtopicObj = SUBTOPICS.find(s => s.id === q.subtopic);

      // Header counters & progress
      document.getElementById('quiz-counter-text').textContent = `Pregunta ${idx + 1} de ${total}`;
      const answeredCount = state.activeQuestions.filter(item => item.userAnswer !== null).length;
      document.getElementById('quiz-answered-summary').textContent = `${answeredCount}/${total} resp.`;
      document.getElementById('nav-stats-mini').textContent = `${answeredCount} / ${total}`;
      document.getElementById('quiz-progress-bar').style.width = `${Math.round(((idx + 1) / total) * 100)}%`;

      // Subtopic badge
      document.getElementById('q-subtopic-badge').textContent = subtopicObj ? subtopicObj.title : `Apartado ${q.subtopic}`;

      // Flag button state
      const flagBtn = document.getElementById('btn-flag-question');
      const flagText = document.getElementById('flag-btn-text');
      if (q.flagged) {
        flagBtn.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-amber-300 bg-amber-100 text-amber-800 transition';
        flagText.textContent = 'Marcada dudosa';
      } else {
        flagBtn.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200 transition';
        flagText.textContent = 'Marcar dudosa';
      }

      // Clear answer button (allowed in exam mode when answered, or study mode before answering)
      const clearBtn = document.getElementById('btn-clear-answer');
      if (q.userAnswer !== null && state.mode === 'exam') {
        clearBtn.classList.remove('hidden');
      } else {
        clearBtn.classList.add('hidden');
      }

      // Question text
      document.getElementById('q-text').textContent = `${idx + 1}. ${q.anulada ? '[ANULADA · NO PUNTÚA] ' : ''}${q.question}`;

      // Render Options (A, B, C, D)
      const letters = ['A', 'B', 'C', 'D'];
      const optionsContainer = document.getElementById('q-options-list');
      optionsContainer.innerHTML = '';

      const isStudyAnswered = state.mode === 'study' && q.userAnswer !== null;

      q.preparedOptions.forEach((opt, optIdx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.disabled = isStudyAnswered || !!q.anulada;
        btn.onclick = () => selectOption(optIdx);

        let cardClass = 'option-card w-full text-left p-4 rounded-xl border-2 flex items-start gap-3.5 transition ';
        let badgeClass = 'w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 mt-0.5 transition ';
        let statusIcon = '';

        if (!isStudyAnswered) {
          // Normal or Exam mode selection state
          if (q.userAnswer === optIdx) {
            cardClass += 'border-indigo-600 bg-indigo-50/70 text-slate-900 shadow-xs';
            badgeClass += 'bg-indigo-600 text-white';
          } else {
            cardClass += 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-slate-50 text-slate-800';
            badgeClass += 'bg-slate-100 text-slate-700';
          }
        } else {
          // Study mode revealed state
          if (opt.isCorrect) {
            cardClass += 'border-emerald-500 bg-emerald-50/80 text-emerald-950';
            badgeClass += 'bg-emerald-600 text-white';
            statusIcon = `<span class="ml-auto text-emerald-600 font-bold text-xs shrink-0 flex items-center gap-1">✓ Correcta</span>`;
          } else if (q.userAnswer === optIdx && !opt.isCorrect) {
            cardClass += 'border-rose-500 bg-rose-50/80 text-rose-950';
            badgeClass += 'bg-rose-600 text-white';
            statusIcon = `<span class="ml-auto text-rose-600 font-bold text-xs shrink-0 flex items-center gap-1">✕ Tu elección</span>`;
          } else {
            cardClass += 'border-slate-200 bg-slate-50/60 text-slate-500 opacity-75';
            badgeClass += 'bg-slate-200 text-slate-500';
          }
        }

        btn.className = cardClass + ' min-w-0 flex-wrap';
        btn.setAttribute('aria-label', 'Respuesta ' + letters[optIdx] + ': ' + String(opt.text ?? ''));
        const letterBadge = document.createElement('span');
        letterBadge.className = badgeClass;
        letterBadge.textContent = letters[optIdx];
        const optionText = document.createElement('span');
        optionText.className = 'text-sm sm:text-[15px] leading-snug flex-1 min-w-0 font-medium whitespace-normal break-words';
        optionText.style.overflowWrap = 'anywhere';
        optionText.textContent = String(opt.text ?? '');
        btn.append(letterBadge, optionText);
        if (isStudyAnswered && opt.isCorrect) {
          const correctTag = document.createElement('span');
          correctTag.className = 'ml-auto text-emerald-600 font-bold text-xs shrink-0';
          correctTag.textContent = '✓ Correcta';
          btn.appendChild(correctTag);
        } else if (isStudyAnswered && q.userAnswer === optIdx) {
          const chosenTag = document.createElement('span');
          chosenTag.className = 'ml-auto text-rose-600 font-bold text-xs shrink-0';
          chosenTag.textContent = '✕ Tu elección';
          btn.appendChild(chosenTag);
        }
        optionsContainer.appendChild(btn);
      });

      // Explanation box in Study Mode
      const expBox = document.getElementById('q-explanation-box');
      const expTitle = document.getElementById('q-explanation-title');
      const expText = document.getElementById('q-explanation-text');

      if (isStudyAnswered) {
        const chosenCorrect = q.preparedOptions[q.userAnswer].isCorrect;
        expBox.classList.remove('hidden');
        if (chosenCorrect) {
          expBox.className = 'rounded-xl p-4 sm:p-5 border border-emerald-200 bg-emerald-50/70 text-sm leading-relaxed';
          expTitle.className = 'flex items-center gap-2 font-bold mb-1.5 text-emerald-800';
          expTitle.innerHTML = `<span>✅ ¡Respuesta correcta! (+1 punto)</span>`;
        } else {
          expBox.className = 'rounded-xl p-4 sm:p-5 border border-rose-200 bg-rose-50/70 text-sm leading-relaxed';
          expTitle.className = 'flex items-center gap-2 font-bold mb-1.5 text-rose-800';
          expTitle.innerHTML = `<span>❌ Respuesta incorrecta (en examen restaría -1/3 punto)</span>`;
        }
        expText.textContent = q.explanation;
      } else {
        expBox.classList.add('hidden');
      }

      // Prev / Next buttons
      document.getElementById('btn-prev-q').disabled = idx === 0;
      const nextText = document.getElementById('btn-next-text');
      if (idx === total - 1) {
        nextText.textContent = 'Finalizar test';
      } else {
        nextText.textContent = 'Siguiente';
      }

      renderQuestionGrid();
    }

    function selectOption(optIdx) {
      const q = state.activeQuestions[state.currentIndex];
      if (state.mode === 'study' && q.userAnswer !== null) return; // Locked once answered in study mode

      // In exam mode, clicking the already selected option unselects it (leaves blank)
      if (state.mode === 'exam' && q.userAnswer === optIdx) {
        q.userAnswer = null;
      } else {
        q.userAnswer = optIdx;
      }
      renderCurrentQuestion();
    }

    function clearCurrentAnswer() {
      const q = state.activeQuestions[state.currentIndex];
      if (state.mode === 'exam') {
        q.userAnswer = null;
        renderCurrentQuestion();
      }
    }

    function toggleFlagCurrent() {
      const q = state.activeQuestions[state.currentIndex];
      q.flagged = !q.flagged;
      renderCurrentQuestion();
    }

    function prevQuestion() {
      if (state.currentIndex > 0) {
        state.currentIndex--;
        renderCurrentQuestion();
      }
    }

    function nextQuestion() {
      if (state.currentIndex < state.activeQuestions.length - 1) {
        state.currentIndex++;
        renderCurrentQuestion();
      } else {
        openFinishModal();
      }
    }

    function jumpToQuestion(idx) {
      state.currentIndex = idx;
      renderCurrentQuestion();
    }

    /**
     * QUESTION NAVIGATOR GRID
     */
    function renderNavLegend() {
      const legend = document.getElementById('nav-legend');
      if (state.mode === 'exam') {
        legend.innerHTML = `
          <span class="flex items-center gap-1"><i class="w-2.5 h-2.5 rounded-xs bg-indigo-600 inline-block"></i> Respondida</span>
          <span class="flex items-center gap-1"><i class="w-2.5 h-2.5 rounded-xs bg-slate-100 border border-slate-300 inline-block"></i> En blanco</span>
          <span class="flex items-center gap-1"><i class="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block"></i> Dudosa</span>
        `;
      } else {
        legend.innerHTML = `
          <span class="flex items-center gap-1"><i class="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block"></i> Acierto</span>
          <span class="flex items-center gap-1"><i class="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block"></i> Fallo</span>
          <span class="flex items-center gap-1"><i class="w-2.5 h-2.5 rounded-xs bg-slate-100 border border-slate-300 inline-block"></i> Pendiente</span>
        `;
      }
    }

    function renderQuestionGrid() {
      const grid = document.getElementById('question-grid');
      grid.innerHTML = '';

      state.activeQuestions.forEach((q, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.onclick = () => jumpToQuestion(idx);
        btn.textContent = idx + 1;

        let classes = 'h-9 rounded-lg text-xs font-bold flex items-center justify-center relative transition ';
        const isCurrent = idx === state.currentIndex;

        if (state.mode === 'exam') {
          if (q.userAnswer !== null) {
            classes += 'bg-indigo-600 text-white hover:bg-indigo-700 ';
          } else {
            classes += 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 ';
          }
        } else {
          if (q.userAnswer === null) {
            classes += 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 ';
          } else if (q.preparedOptions[q.userAnswer].isCorrect) {
            classes += 'bg-emerald-500 text-white hover:bg-emerald-600 ';
          } else {
            classes += 'bg-rose-500 text-white hover:bg-rose-600 ';
          }
        }

        if (isCurrent) {
          classes += 'ring-2 ring-offset-2 ring-slate-900 ';
        }

        btn.className = classes;

        if (q.flagged) {
          const dot = document.createElement('span');
          dot.className = 'absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 border border-white';
          btn.appendChild(dot);
        }

        grid.appendChild(btn);
      });
    }

    /**
     * MODAL HANDLERS (No alert/confirm)
     */
    function openFinishModal() {
      const total = state.activeQuestions.length;
      const answered = state.activeQuestions.filter(q => q.userAnswer !== null).length;
      const blank = total - answered;

      document.getElementById('modal-title').textContent = '¿Finalizar y corregir el test?';
      document.getElementById('modal-subtitle').textContent = state.mode === 'exam'
        ? 'Se aplicará la penalización oficial: 3 fallos restan 1 punto (-1/3 por fallo)'
        : 'Revisión global y estadísticas por subtema';

      document.getElementById('modal-body').innerHTML = `
        Has respondido <strong>${answered}</strong> de <strong>${total}</strong> preguntas
        (${blank} en blanco). ${state.mode === 'exam' ? 'Recuerda que las preguntas en blanco no penalizan (0 puntos) y cada fallo resta 1/3 de punto.' : ''}
      `;

      const confirmBtn = document.getElementById('modal-confirm-btn');
      confirmBtn.textContent = 'Corregir ahora';
      confirmBtn.className = 'px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm transition shadow-sm';
      confirmBtn.onclick = () => {
        closeModal();
        finishQuiz();
      };

      const overlay = document.getElementById('modal-overlay');
      overlay.classList.remove('hidden');
      overlay.classList.add('flex');
    }

    function goHomeConfirm() {
      if (document.getElementById('view-quiz').classList.contains('hidden')) {
        resetToSetup();
        return;
      }

      document.getElementById('modal-title').textContent = '¿Volver a la pantalla de inicio?';
      document.getElementById('modal-subtitle').textContent = 'Se perderá el progreso del intento actual';
      document.getElementById('modal-body').textContent = 'Si sales ahora sin corregir, las respuestas seleccionadas en este simulacro no se guardarán.';

      const confirmBtn = document.getElementById('modal-confirm-btn');
      confirmBtn.textContent = 'Salir al inicio';
      confirmBtn.className = 'px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm transition shadow-sm';
      confirmBtn.onclick = () => {
        closeModal();
        resetToSetup();
      };

      const overlay = document.getElementById('modal-overlay');
      overlay.classList.remove('hidden');
      overlay.classList.add('flex');
    }

    function closeModal() {
      const overlay = document.getElementById('modal-overlay');
      overlay.classList.add('hidden');
      overlay.classList.remove('flex');
    }

    function resetToSetup() {
      stopTimer();
      document.getElementById('timer-badge').classList.add('hidden');
      document.getElementById('timer-badge').classList.remove('flex');
      document.getElementById('btn-home-nav').classList.add('hidden');
      document.getElementById('view-quiz').classList.add('hidden');
      document.getElementById('view-results').classList.add('hidden');
      document.getElementById('view-errors').classList.add('hidden');
      document.getElementById('view-documents').classList.add('hidden');
      document.getElementById('view-latest').classList.add('hidden');
      document.getElementById('view-commands').classList.add('hidden');
      document.getElementById('view-relational-study').classList.add('hidden');
      document.getElementById('view-protocols').classList.add('hidden');
      document.getElementById('view-agenda').classList.add('hidden');
      document.getElementById('view-setup').classList.remove('hidden');
      document.getElementById('selected-theme-title').textContent = '¡Bienvenida a tu espacio de estudio!';
      if (CURRENT_THEME) {
        const currentBlock = BLOCKS.find(b => b.id === CURRENT_THEME.bloque_id);
        document.getElementById('header-block-name').textContent = currentBlock ? currentBlock.nombre : 'TAI';
        document.getElementById('header-theme-name').textContent = 'Tema ' + CURRENT_THEME.numero;
        document.getElementById('results-theme-name').textContent = 'Tema ' + CURRENT_THEME.numero;
      }
      document.getElementById('btn-documents-nav').classList.remove('hidden');
      document.getElementById('btn-commands-nav').classList.remove('hidden');
      refreshErrorsBadge();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    /**
     * FINISH QUIZ & CALCULATE OFFICIAL SCORE (PENALTY 1/3)
     */
    async function finishQuiz() {
      stopTimer();
      if (state.isFinished) return;
      state.isFinished = true;

      let correct = 0;
      let wrong = 0;
      let blank = 0;

      const failedQuestions = [];
      const blankQuestions = [];

      // Subtopic breakdown map
      const bySubtopic = {};
      SUBTOPICS.forEach(s => {
        bySubtopic[s.id] = { info: s, total: 0, correct: 0, wrong: 0, blank: 0 };
      });

      state.activeQuestions.forEach(q => {
        if (q.anulada) return;
        bySubtopic[q.subtopic].total++;
        if (q.userAnswer === null) {
          blank++;
          bySubtopic[q.subtopic].blank++;
          blankQuestions.push(q);
        } else if (q.preparedOptions[q.userAnswer].isCorrect) {
          correct++;
          bySubtopic[q.subtopic].correct++;
        } else {
          wrong++;
          bySubtopic[q.subtopic].wrong++;
          failedQuestions.push(q);
        }
      });

      const anuladas = state.activeQuestions.filter(q => q.anulada).length;
      const total = state.activeQuestions.filter(q => !q.anulada).length;
      // Official Formula: +1 per correct, -1/3 per wrong, 0 per blank. Officially annulled items do not count.
      const penaltyPoints = wrong / 3;
      const rawNetScore = correct - penaltyPoints;
      const netScoreClamped = Math.max(0, rawNetScore);
      const gradeOver10 = total > 0 ? Math.max(0, (rawNetScore / total) * 10) : 0;
      const answered = correct + wrong;
      const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;

      state.lastResults = {
        correct,
        wrong,
        blank,
        total,
        penaltyPoints,
        rawNetScore,
        netScoreClamped,
        gradeOver10,
        accuracy,
        failedQuestions,
        blankQuestions,
        anuladas,
        bySubtopic
      };

      try {
        await saveAttemptToSupabase(state.activeQuestions, state.mode, gradeOver10, state.secondsElapsed, CURRENT_ERROR_REVIEW_MODE);
        CURRENT_ERROR_REVIEW_MODE = null;
        await refreshErrorsBadge();
      } catch (e) {
        CURRENT_ERROR_REVIEW_MODE = null;
        console.error('No se pudo guardar el intento en Supabase', e);
        const alertBox = document.getElementById('setup-alert');
        if (alertBox) {
          alertBox.textContent = 'El test se ha corregido, pero no se ha podido guardar el historial. Comprueba la conexión antes de continuar.';
          alertBox.className = 'p-3 mb-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium';
          alertBox.classList.remove('hidden');
        }
      }
      renderResultsView();
    }

    function renderResultsView() {
      const r = state.lastResults;

      document.getElementById('view-quiz').classList.add('hidden');
      document.getElementById('view-setup').classList.add('hidden');
      document.getElementById('view-results').classList.remove('hidden');
      document.getElementById('timer-badge').classList.add('hidden');
      document.getElementById('timer-badge').classList.remove('flex');

      // Mode badge & time
      document.getElementById('res-mode-badge').textContent = state.mode === 'exam'
        ? 'Resultados · Modo Simulacro Oficial (Penalización -1/3)'
        : 'Resultados · Modo Estudio (Corrección Inmediata)';

      document.getElementById('res-time-taken').textContent =
        `Tiempo empleado: ${formatTime(state.secondsElapsed)} · Fórmula aplicada: Acierto (+1) | Fallo (-1/3) | Blanco (0)`;

      // Net Score & Grade over 10
      document.getElementById('res-net-score').textContent = r.rawNetScore.toFixed(2).replace('.', ',');
      document.getElementById('res-max-score').textContent = `de ${r.total} pts`;

      const gradeEl = document.getElementById('res-grade-10');
      const statusEl = document.getElementById('res-status-label');
      gradeEl.textContent = r.gradeOver10.toFixed(2).replace('.', ',');

      if (r.gradeOver10 >= 5) {
        gradeEl.className = 'text-3xl sm:text-4xl font-extrabold text-emerald-400';
        statusEl.textContent = r.gradeOver10 >= 7.5 ? '¡Excelente nivel!' : 'Aprobado (≥ 5,00)';
        statusEl.className = 'text-xs font-semibold mt-0.5 text-emerald-300';
      } else {
        gradeEl.className = 'text-3xl sm:text-4xl font-extrabold text-rose-400';
        statusEl.textContent = 'Por debajo de 5,00';
        statusEl.className = 'text-xs font-semibold mt-0.5 text-rose-300';
      }

      // KPIs
      document.getElementById('res-correct-count').textContent = r.correct;
      document.getElementById('res-correct-pts').textContent = `+${r.correct.toFixed(2).replace('.', ',')} puntos`;

      document.getElementById('res-wrong-count').textContent = r.wrong;
      document.getElementById('res-wrong-pts').textContent = `-${r.penaltyPoints.toFixed(2).replace('.', ',')} pts (${r.wrong}/3)`;

      document.getElementById('res-blank-count').textContent = r.blank;
      document.getElementById('res-accuracy').textContent = `${r.accuracy}%`;

      // Repeat Failed Buttons visibility
      const repeatControls = document.getElementById('repeat-failed-controls');
      const btnStudy = document.getElementById('btn-repeat-failed-study');
      const btnExam = document.getElementById('btn-repeat-failed-exam');
      const btnBlank = document.getElementById('btn-repeat-failed-blank');

      if (r.failedQuestions.length === 0 && r.blankQuestions.length === 0) {
        repeatControls.classList.add('hidden');
      } else {
        repeatControls.classList.remove('hidden');
        if (r.failedQuestions.length > 0) {
          btnStudy.classList.remove('hidden');
          btnExam.classList.remove('hidden');
          document.getElementById('btn-repeat-failed-label').textContent =
            `Repetir solo las ${r.failedQuestions.length} fallada${r.failedQuestions.length === 1 ? '' : 's'} (Estudio)`;
        } else {
          btnStudy.classList.add('hidden');
          btnExam.classList.add('hidden');
        }

        const totalToReview = r.failedQuestions.length + r.blankQuestions.length;
        if (r.blankQuestions.length > 0) {
          btnBlank.classList.remove('hidden');
          btnBlank.textContent = `Repetir falladas + en blanco (${totalToReview})`;
        } else {
          btnBlank.classList.add('hidden');
        }
      }

      // Render Subtopic Breakdown
      const subList = document.getElementById('subtopic-breakdown-list');
      subList.innerHTML = '';

      Object.values(r.bySubtopic).forEach(item => {
        if (item.total === 0) return;
        const pct = Math.round((item.correct / item.total) * 100);
        const barColor = pct >= 75 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500';

        const card = document.createElement('div');
        card.className = 'p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2';
        card.innerHTML = `
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-sm text-slate-900">${item.info.title}</span>
            <span class="text-xs font-extrabold text-slate-700">${item.correct}/${item.total} (${pct}%)</span>
          </div>
          <div class="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
            <div class="${barColor} h-2 rounded-full" style="width: ${pct}%"></div>
          </div>
          <div class="flex items-center gap-3 text-[11px] font-medium text-slate-500">
            <span class="text-emerald-700">✓ ${item.correct} aciertos</span>
            <span class="text-rose-700">✕ ${item.wrong} fallos</span>
            <span>○ ${item.blank} blanco</span>
          </div>
        `;
        subList.appendChild(card);
      });

      // Default review filter: show wrong first if any, else all
      filterReview(r.failedQuestions.length > 0 ? 'wrong' : 'all');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    /**
     * REPEAT FAILED QUESTIONS FEATURE
     */
    function repeatFailed(targetMode) {
      if (!state.lastResults || state.lastResults.failedQuestions.length === 0) return;
      // Extract clean base question objects from QUESTION_BANK matching failed IDs
      const failedIds = new Set(state.lastResults.failedQuestions.map(q => q.id));
      let pool = QUESTION_BANK.filter(q => failedIds.has(q.id));
      if (state.shuffleQuestions) {
        pool = shuffleArray(pool);
      }
      launchQuizSession(pool, targetMode);
    }

    function repeatFailedAndBlank(targetMode) {
      if (!state.lastResults) return;
      const targetIds = new Set([
        ...state.lastResults.failedQuestions.map(q => q.id),
        ...state.lastResults.blankQuestions.map(q => q.id)
      ]);
      if (targetIds.size === 0) return;
      let pool = QUESTION_BANK.filter(q => targetIds.has(q.id));
      if (state.shuffleQuestions) {
        pool = shuffleArray(pool);
      }
      launchQuizSession(pool, targetMode);
    }

    /**
     * REVIEW LIST FILTERING
     */
    function escapeHTML(value) {
      return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      })[char]);
    }

    function filterReview(filterType) {
      state.reviewFilter = filterType;

      document.querySelectorAll('.rev-filter-btn').forEach(btn => {
        const f = btn.getAttribute('data-filter');
        if (f === filterType) {
          btn.className = 'rev-filter-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 text-white transition';
        } else {
          btn.className = 'rev-filter-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition';
        }
      });

      const container = document.getElementById('review-questions-container');
      container.innerHTML = '';

      const filtered = state.activeQuestions.map((q, index) => ({ q, index })).filter(({ q }) => {
        if (filterType === 'all') return true;
        if (filterType === 'blank') return q.userAnswer === null;
        if (filterType === 'correct') return q.userAnswer !== null && q.preparedOptions[q.userAnswer].isCorrect;
        if (filterType === 'wrong') return q.userAnswer !== null && !q.preparedOptions[q.userAnswer].isCorrect;
        return true;
      });

      if (filtered.length === 0) {
        container.innerHTML = `
          <div class="p-8 text-center rounded-xl border border-dashed border-slate-300 text-slate-500 text-sm">
            No hay preguntas en esta categoría de filtro.
          </div>
        `;
        return;
      }

      const letters = ['A', 'B', 'C', 'D'];

      filtered.forEach(({ q, index }) => {
        const subObj = SUBTOPICS.find(s => s.id === q.subtopic);
        const isBlank = q.userAnswer === null;
        const isCorrect = !isBlank && q.preparedOptions[q.userAnswer].isCorrect;

        let borderClass = 'border-slate-200';
        let statusBadge = '<span class="px-2.5 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-700">En blanco (0 pts)</span>';
        if (isCorrect) {
          borderClass = 'border-emerald-200 bg-emerald-50/20';
          statusBadge = '<span class="px-2.5 py-0.5 rounded-md text-xs font-bold bg-emerald-100 text-emerald-800">Acertada (+1 pt)</span>';
        } else if (!isBlank) {
          borderClass = 'border-rose-200 bg-rose-50/20';
          statusBadge = '<span class="px-2.5 py-0.5 rounded-md text-xs font-bold bg-rose-100 text-rose-800">Fallada (-1/3 pt)</span>';
        }

        const optionsHtml = q.preparedOptions.map((opt, optIdx) => {
          let optStyle = 'p-3 rounded-lg border text-xs sm:text-sm flex items-start gap-2.5 ';
          let badgeStyle = 'w-5 h-5 rounded flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5 ';
          let tag = '';

          if (opt.isCorrect) {
            optStyle += 'border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold';
            badgeStyle += 'bg-emerald-600 text-white';
            tag = '<span class="ml-auto text-emerald-700 font-bold text-xs shrink-0">✓ Correcta</span>';
          } else if (q.userAnswer === optIdx && !opt.isCorrect) {
            optStyle += 'border-rose-400 bg-rose-50 text-rose-950 font-semibold';
            badgeStyle += 'bg-rose-600 text-white';
            tag = '<span class="ml-auto text-rose-700 font-bold text-xs shrink-0">✕ Tu respuesta</span>';
          } else {
            optStyle += 'border-slate-200 bg-white text-slate-600';
            badgeStyle += 'bg-slate-100 text-slate-600';
          }

          return `
            <div class="${optStyle}">
              <span class="${badgeStyle}">${letters[optIdx]}</span>
              <span class="flex-1 min-w-0 whitespace-normal break-words" style="overflow-wrap:anywhere">${escapeHTML(opt.text)}</span>
              ${tag}
            </div>
          `;
        }).join('');

        const card = document.createElement('div');
        card.className = `rounded-2xl border ${borderClass} p-5 space-y-4`;
        card.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-md border border-indigo-100">
              ${subObj ? subObj.title : q.subtopic}
            </span>
            ${statusBadge}
          </div>
          <h3 class="font-bold text-slate-900 text-sm sm:text-base leading-snug">
            ${index + 1}. ${escapeHTML(q.question)}
          </h3>
          <div class="space-y-2">
            ${optionsHtml}
          </div>
          <div class="p-3.5 rounded-xl bg-slate-100/80 border border-slate-200 text-xs sm:text-sm text-slate-700 leading-relaxed">
            <strong class="text-slate-900">Explicación:</strong> ${q.explanation}
          </div>
        `;
        container.appendChild(card);
      });
    }
