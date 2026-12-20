/* Entrenamiento de memoria · reutiliza el motor común de tests. */
(function(){
'use strict';
const GROUPS=['Todas','Álgebra relacional','Cálculo relacional','Normalización','Correspondencias','Notaciones'];
let selectedGroup='Todas',selectedMode='study';
const $=id=>document.getElementById(id);
function renderGroups(){
 const root=$('rel-def-category-list');if(!root)return;
 root.innerHTML='';
 GROUPS.forEach(g=>{
  const b=document.createElement('button');b.type='button';b.textContent=g;
  b.className='px-3 py-2 rounded-xl border text-xs font-semibold '+(selectedGroup===g?'bg-violet-700 text-white border-violet-700':'bg-white text-slate-600 border-slate-200 hover:bg-slate-50');
  b.onclick=()=>{selectedGroup=g;renderGroups()};
  root.appendChild(b);
 });
 const counts={'Todas':66,'Álgebra relacional':10,'Cálculo relacional':10,'Normalización':24,'Correspondencias':11,'Notaciones':11};
 const count=$('rel-def-count');if(count)count.textContent=counts[selectedGroup]+' preguntas disponibles · '+(selectedGroup==='Todas'?'todas las categorías':selectedGroup);
}
function openRelationalDefinitionsTest(){
 const ids=['relational-study-list','relational-study-search','relational-study-categories','relational-study-count','relational-study-clear','relational-definitions-entry'];
 ids.forEach(id=>{const n=$(id);if(n)n.classList.add('hidden')});
 $('relational-definitions-panel')?.classList.remove('hidden');
 $('rel-def-quiz')?.classList.add('hidden');
 $('rel-def-start')?.classList.remove('hidden');
 renderGroups();setRelationalDefinitionsMode(selectedMode);
 window.scrollTo({top:0,behavior:'smooth'});
}
function closeRelationalDefinitionsTest(){
 $('relational-definitions-panel')?.classList.add('hidden');
 ['relational-study-list','relational-study-search','relational-study-categories','relational-study-count','relational-study-clear','relational-definitions-entry'].forEach(id=>{const n=$(id);if(n)n.classList.remove('hidden')});
}
function setRelationalDefinitionsMode(mode){
 if(!['study','exam'].includes(mode))return;selectedMode=mode;
 const study=$('rel-def-mode-study'),exam=$('rel-def-mode-exam');
 if(study)study.className=mode==='study'?'px-3 py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white':'px-3 py-2 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700';
 if(exam)exam.className=mode==='exam'?'px-3 py-2 rounded-lg text-xs font-bold bg-indigo-700 text-white':'px-3 py-2 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700';
}
async function startRelationalDefinitionsQuiz(){
 const button=$('rel-def-start'),count=$('rel-def-count');
 if(button){button.disabled=true;button.textContent='Preparando test…'}
 try{
  if(typeof window.launchSpecialQuestionSet!=='function')throw new Error('No se ha podido cargar el motor común de tests. Actualiza la página e inténtalo de nuevo.');
  await window.launchSpecialQuestionSet('especial_relational_definitions',selectedGroup,'all',selectedMode);
 }catch(error){if(count)count.textContent=error.message||'No se ha podido iniciar el test.'}
 finally{if(button){button.disabled=false;button.textContent='Comenzar test'}}
}
document.addEventListener('DOMContentLoaded',()=>{renderGroups();setRelationalDefinitionsMode(selectedMode)});
window.openRelationalDefinitionsTest=openRelationalDefinitionsTest;
window.closeRelationalDefinitionsTest=closeRelationalDefinitionsTest;
window.startRelationalDefinitionsQuiz=startRelationalDefinitionsQuiz;
window.setRelationalDefinitionsMode=setRelationalDefinitionsMode;
})();