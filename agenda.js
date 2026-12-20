/* Agenda de estudio: planificación diaria sincronizada mediante Supabase. */
(function () {
  'use strict';

  let selectedDate = localDateKey(new Date());
  let agendaRows = [];
  let editingTaskId = null;
  let realtimeChannel = null;

  function localDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  function dateFromKey(value) {
    const parts = value.split('-').map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function setStatus(message, isError) {
    const node = document.getElementById('agenda-status');
    if (!node) return;
    node.textContent = message || '';
    node.className = 'text-xs mt-2 ' + (isError ? 'text-rose-700' : 'text-slate-500');
  }

  function mondayOf(date) {
    const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = (result.getDay() + 6) % 7;
    result.setDate(result.getDate() - day);
    return result;
  }

  function compactThemeName(name, maxLength = 26) {
    const clean = String(name || '').replace(/\\s+/g, ' ').trim();
    if (clean.length <= maxLength) return clean;
    const firstSentence = clean.split(/[.;:]/)[0].trim();
    if (firstSentence.length <= maxLength) return firstSentence;
    return clean.slice(0, maxLength - 1).trimEnd() + '…';
  }

  function fillThemeOptions() {
    const select = document.getElementById('agenda-theme');
    if (!select || !Array.isArray(THEMES)) return;
    const current = select.value;
    select.innerHTML = '<option value="">Sin vincular a un tema</option>';
    (BLOCKS || []).forEach(block => {
      const group = document.createElement('optgroup');
      group.label = 'Bloque ' + block.orden;
      THEMES.filter(theme => theme.bloque_id === block.id)
        .sort((a, b) => a.numero - b.numero)
        .forEach(theme => {
          const option = document.createElement('option');
          option.value = String(theme.id);
          option.textContent = 'T' + theme.numero + ' · ' + compactThemeName(theme.nombre);
          option.title = theme.nombre;
          group.appendChild(option);
        });
      if (group.children.length) select.appendChild(group);
    });
    if ([...select.options].some(option => option.value === current)) select.value = current;
  }

  function getThemeLabel(themeId) {
    if (!themeId) return '';
    const theme = THEMES.find(item => String(item.id) === String(themeId));
    if (!theme) return '';
    const block = BLOCKS.find(item => item.id === theme.bloque_id);
    return (block ? 'Bloque ' + block.orden + ' · ' : '') + 'T' + theme.numero + ' · ' + compactThemeName(theme.nombre);
  }

  function renderWeek() {
    const root = document.getElementById('agenda-week');
    if (!root) return;
    root.innerHTML = '';
    const monday = mondayOf(dateFromKey(selectedDate));
    const days = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    for (let i = 0; i < 7; i++) {
      const date = new Date(monday);
      date.setDate(monday.getDate() + i);
      const key = localDateKey(date);
      const count = agendaRows.filter(row => row.fecha === key).length;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rounded-xl border px-2 py-3 text-center transition ' +
        (key === selectedDate ? 'border-indigo-600 bg-indigo-50 text-indigo-800 ring-1 ring-indigo-200' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50');
      const day = document.createElement('span');
      day.className = 'block text-[11px] font-semibold text-slate-500';
      day.textContent = days[i];
      const number = document.createElement('span');
      number.className = 'block text-lg font-extrabold mt-1';
      number.textContent = date.getDate();
      const badge = document.createElement('span');
      badge.className = 'block text-[10px] mt-1 ' + (count ? 'font-bold text-indigo-600' : 'text-slate-400');
      badge.textContent = count ? count + (count === 1 ? ' tarea' : ' tareas') : '—';
      button.append(day, number, badge);
      button.addEventListener('click', () => changeAgendaDate(key));
      root.appendChild(button);
    }
    const heading = document.getElementById('agenda-selected-label');
    if (heading) heading.textContent = dateFromKey(selectedDate).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }

  function renderTasks() {
    const root = document.getElementById('agenda-task-list');
    const summary = document.getElementById('agenda-day-summary');
    if (!root) return;
    const rows = agendaRows.filter(row => row.fecha === selectedDate)
      .sort((a, b) => String(a.hora_inicio).localeCompare(String(b.hora_inicio)));
    root.innerHTML = '';
    if (summary) {
      const done = rows.filter(row => row.completada).length;
      summary.textContent = rows.length + ' tareas · ' + done + ' completadas';
    }
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center';
      empty.innerHTML = '<div class="text-2xl mb-2">🗓️</div><p class="font-semibold text-slate-700 text-sm">Todavía no tienes tareas para este día.</p><p class="text-xs text-slate-500 mt-1">Añade una tarea con su horario y aparecerá aquí.</p>';
      root.appendChild(empty);
      return;
    }
    rows.forEach(row => {
      const card = document.createElement('article');
      card.className = 'rounded-2xl border p-4 sm:p-5 bg-white flex flex-col sm:flex-row sm:items-start gap-4 ' +
        (row.completada ? 'border-emerald-200 opacity-75' : 'border-slate-200');
      const time = document.createElement('div');
      time.className = 'sm:w-32 shrink-0';
      const timeStrong = document.createElement('div');
      timeStrong.className = 'font-extrabold text-indigo-700 text-sm tabular-nums';
      timeStrong.textContent = String(row.hora_inicio).slice(0,5) + ' – ' + String(row.hora_fin).slice(0,5);
      const duration = document.createElement('div');
      duration.className = 'text-[11px] text-slate-400 mt-1';
      duration.textContent = 'Horario de estudio';
      time.append(timeStrong, duration);

      const body = document.createElement('div');
      body.className = 'min-w-0 flex-1';
      const title = document.createElement('h3');
      title.className = 'font-bold text-sm text-slate-900 ' + (row.completada ? 'line-through text-slate-500' : '');
      title.textContent = row.titulo;
      body.appendChild(title);
      const themeLabel = getThemeLabel(row.tema_id);
      if (themeLabel) {
        const tag = document.createElement('p');
        tag.className = 'text-xs text-indigo-700 mt-1';
        tag.textContent = themeLabel;
        body.appendChild(tag);
      }
      if (row.notas) {
        const note = document.createElement('p');
        note.className = 'text-xs text-slate-500 mt-2 whitespace-pre-wrap';
        note.textContent = row.notas;
        body.appendChild(note);
      }

      const actions = document.createElement('div');
      actions.className = 'flex flex-wrap gap-2 sm:justify-end';
      const done = document.createElement('button');
      done.type = 'button';
      done.className = 'px-3 py-2 rounded-lg text-xs font-semibold ' + (row.completada ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100');
      done.textContent = row.completada ? 'Desmarcar' : '✓ Hecha';
      done.addEventListener('click', () => toggleTaskDone(row.id, !row.completada));
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'px-3 py-2 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100';
      edit.textContent = 'Editar';
      edit.addEventListener('click', () => editTask(row));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'px-3 py-2 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100';
      remove.textContent = 'Eliminar';
      remove.addEventListener('click', () => deleteTask(row.id));
      actions.append(done, edit, remove);
      card.append(time, body, actions);
      root.appendChild(card);
    });
  }

  async function loadAgendaWeek() {
    const monday = mondayOf(dateFromKey(selectedDate));
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    const { data, error } = await sb.from('agenda_tareas')
      .select('id,fecha,hora_inicio,hora_fin,titulo,notas,tema_id,completada')
      .gte('fecha', localDateKey(monday)).lte('fecha', localDateKey(sunday))
      .order('fecha').order('hora_inicio');
    if (error) throw error;
    agendaRows = data || [];
    renderWeek();
    renderTasks();
  }

  async function changeAgendaDate(value) {
    selectedDate = value;
    const input = document.getElementById('agenda-date');
    if (input) input.value = selectedDate;
    setStatus('');
    try {
      await loadAgendaWeek();
    } catch (error) {
      setStatus('No se pudo actualizar la agenda: ' + (error.message || error), true);
    }
  }

  function resetAgendaForm() {
    editingTaskId = null;
    const form = document.getElementById('agenda-form');
    if (form) form.reset();
    document.getElementById('agenda-date').value = selectedDate;
    document.getElementById('agenda-start').value = '17:00';
    document.getElementById('agenda-end').value = '18:00';
    document.getElementById('agenda-theme').value = '';
    document.getElementById('agenda-submit').textContent = 'Añadir tarea';
    document.getElementById('agenda-cancel-edit').classList.add('hidden');
  }

  function editTask(row) {
    editingTaskId = row.id;
    document.getElementById('agenda-date').value = row.fecha;
    document.getElementById('agenda-title').value = row.titulo;
    document.getElementById('agenda-start').value = String(row.hora_inicio).slice(0,5);
    document.getElementById('agenda-end').value = String(row.hora_fin).slice(0,5);
    document.getElementById('agenda-theme').value = row.tema_id ? String(row.tema_id) : '';
    document.getElementById('agenda-notes').value = row.notas || '';
    document.getElementById('agenda-submit').textContent = 'Guardar cambios';
    document.getElementById('agenda-cancel-edit').classList.remove('hidden');
    document.getElementById('agenda-title').focus();
    setStatus('Estás editando una tarea. Guarda los cambios o cancela la edición.');
  }

  async function saveTask(event) {
    event.preventDefault();
    const fecha = document.getElementById('agenda-date').value;
    const hora_inicio = document.getElementById('agenda-start').value;
    const hora_fin = document.getElementById('agenda-end').value;
    const titulo = document.getElementById('agenda-title').value.trim();
    const notas = document.getElementById('agenda-notes').value.trim();
    const themeValue = document.getElementById('agenda-theme').value;
    if (!fecha || !hora_inicio || !hora_fin || !titulo) {
      setStatus('Completa la fecha, el horario y el nombre de la tarea.', true);
      return;
    }
    if (hora_fin <= hora_inicio) {
      setStatus('La hora de fin debe ser posterior a la hora de inicio.', true);
      return;
    }
    const payload = { fecha, hora_inicio, hora_fin, titulo, notas: notas || null, tema_id: themeValue ? Number(themeValue) : null };
    const wasEditing = Boolean(editingTaskId);
    const button = document.getElementById('agenda-submit');
    button.disabled = true;
    button.textContent = 'Guardando…';
    try {
      const result = editingTaskId
        ? await sb.from('agenda_tareas').update(payload).eq('id', editingTaskId)
        : await sb.from('agenda_tareas').insert(payload);
      if (result.error) throw result.error;
      selectedDate = fecha;
      document.getElementById('agenda-date').value = selectedDate;
      resetAgendaForm();
      await loadAgendaWeek();
      setStatus(wasEditing ? 'Tarea actualizada.' : 'Tarea añadida a la agenda.');
    } catch (error) {
      setStatus('No se pudo guardar la tarea: ' + (error.message || error), true);
    } finally {
      button.disabled = false;
      if (!editingTaskId) button.textContent = 'Añadir tarea';
    }
  }

  async function toggleTaskDone(id, completed) {
    const { error } = await sb.from('agenda_tareas').update({ completada: completed }).eq('id', id);
    if (error) { setStatus('No se pudo actualizar la tarea: ' + error.message, true); return; }
    await loadAgendaWeek();
    setStatus(completed ? 'Tarea marcada como completada.' : 'Tarea reabierta.');
  }

  async function deleteTask(id) {
    const { error } = await sb.from('agenda_tareas').delete().eq('id', id);
    if (error) { setStatus('No se pudo eliminar la tarea: ' + error.message, true); return; }
    await loadAgendaWeek();
    setStatus('Tarea eliminada.');
  }

  async function openAgendaView() {
    if (!document.getElementById('view-quiz').classList.contains('hidden')) return;
    if (typeof closeMobileMenu === 'function') closeMobileMenu();
    ['view-setup','view-quiz','view-results','view-errors','view-latest','view-commands','view-exams','view-supuestos'].forEach(id => {
      const node = document.getElementById(id);
      if (node) node.classList.add('hidden');
    });
    document.getElementById('view-agenda').classList.remove('hidden');
    document.getElementById('btn-home-nav').classList.remove('hidden');
    fillThemeOptions();
    document.getElementById('agenda-date').value = selectedDate;
    resetAgendaForm();
    setStatus('Cargando tu planificación…');
    try {
      await loadAgendaWeek();
      setStatus('');
    } catch (error) {
      setStatus('No se pudo cargar la agenda: ' + (error.message || error), true);
    }
    if (!realtimeChannel) {
      realtimeChannel = sb.channel('agenda-tareas-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'agenda_tareas' }, () => {
          if (!document.getElementById('view-agenda').classList.contains('hidden')) {
            loadAgendaWeek().catch(error => setStatus('Error de sincronización: ' + error.message, true));
          }
        }).subscribe();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function moveAgendaDate(days) {
    const date = dateFromKey(selectedDate);
    date.setDate(date.getDate() + days);
    changeAgendaDate(localDateKey(date));
  }

  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('agenda-form');
    if (form) form.addEventListener('submit', saveTask);
    const dateInput = document.getElementById('agenda-date');
    if (dateInput) dateInput.addEventListener('change', () => changeAgendaDate(dateInput.value));
    const cancel = document.getElementById('agenda-cancel-edit');
    if (cancel) cancel.addEventListener('click', () => { resetAgendaForm(); setStatus('Edición cancelada.'); });
    const today = document.getElementById('agenda-today');
    if (today) today.addEventListener('click', () => changeAgendaDate(localDateKey(new Date())));
    const prev = document.getElementById('agenda-prev-day');
    if (prev) prev.addEventListener('click', () => moveAgendaDate(-1));
    const next = document.getElementById('agenda-next-day');
    if (next) next.addEventListener('click', () => moveAgendaDate(1));
  });

  window.openAgendaView = openAgendaView;
})();
