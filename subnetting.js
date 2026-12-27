/* Entrenamiento especial de subnetting IPv4 · reutiliza el motor común de tests y su historial. */
(function(){
'use strict';
const GROUPS=['Bits y prefijos','Máscaras y CIDR','Hosts y rangos','Casos prácticos','Pesos binarios'];
const COUNTS={'Bits y prefijos':9,'Máscaras y CIDR':4,'Hosts y rangos':7,'Casos prácticos':5,'Pesos binarios':15};
let activeFamily='Todas',mode='study',questionCount='all';
const $=id=>document.getElementById(id);
function setSubnettingMode(next){
 if(!['study','exam'].includes(next))return;
 mode=next;
 const st=$('subnetting-mode-study'),ex=$('subnetting-mode-exam');
 if(st)st.className=mode==='study'?'px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white':'px-4 py-2 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700';
 if(ex)ex.className=mode==='exam'?'px-4 py-2 rounded-lg text-xs font-bold bg-indigo-700 text-white':'px-4 py-2 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700';
}
function totalSelected(){return activeFamily==='Todas'?40:COUNTS[activeFamily]||0}
function updateCount(){
 const total=totalSelected(),selected=questionCount==='all'?total:Math.min(total,Number(questionCount)||total);
 const el=$('subnetting-count');
 if(el)el.textContent=selected+' de '+total+' preguntas disponibles';
}
function renderCategories(){
 const root=$('subnetting-category-list');if(!root)return;
 root.innerHTML='';
 ['Todas',...GROUPS].forEach(f=>{
  const b=document.createElement('button');b.type='button';b.textContent=f;
  b.className='px-3 py-2 rounded-xl border text-xs font-semibold '+(activeFamily===f?'bg-violet-700 text-white border-violet-700':'bg-white text-slate-700 border-slate-200 hover:bg-slate-50');
  b.onclick=()=>{activeFamily=f;renderCategories();updateCount()};
  root.appendChild(b);
 });
 updateCount();
}
function renderQuestionCounts(){
 const root=$('subnetting-count-options');if(!root)return;
 root.innerHTML='';
 [['10','10'],['15','15'],['20','20'],['all','Todas']].forEach(([value,label])=>{
  const b=document.createElement('button');b.type='button';b.textContent=label;
  b.className='py-2 px-3 rounded-xl text-sm font-bold border '+(questionCount===value?'border-2 border-violet-600 bg-violet-50 text-violet-700':'border-slate-200 bg-white text-slate-700 hover:bg-slate-100');
  b.onclick=()=>{questionCount=value;renderQuestionCounts();updateCount()};
  root.appendChild(b);
 });
}
async function startSubnettingQuiz(){
 const button=$('subnetting-start-button'),status=$('subnetting-start-status');
 if(button){button.disabled=true;button.textContent='Preparando test…';}
 if(status){status.classList.add('hidden');status.textContent='';}
 try{
  if(typeof window.launchSpecialQuestionSet!=='function')throw new Error('No se ha podido cargar el motor común de tests. Actualiza la página e inténtalo de nuevo.');
  await window.launchSpecialQuestionSet('especial_subnetting',activeFamily,questionCount,mode);
 }catch(error){
  if(status){status.textContent=error.message||'No se ha podido iniciar el test.';status.classList.remove('hidden');}
 }finally{if(button){button.disabled=false;button.textContent='Comenzar entrenamiento';}}
}
function openSubnettingView(){
 if(Number(window.TEMA_ID)!==1 && Number(document.querySelector('#theme-selector')?.value)!==1){
  const alert=document.getElementById('setup-alert');
  if(alert){alert.textContent='Selecciona primero el Bloque IV · Tema 7 para abrir esta sección.';alert.className='p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium';alert.classList.remove('hidden')}
  return;
 }
 ['view-setup','view-quiz','view-results','view-errors','view-latest','view-agenda','view-commands','view-relational-study','view-protocols','view-exams','view-supuestos'].forEach(id=>{const n=$(id);if(n)n.classList.add('hidden')});
 $('view-subnetting').classList.remove('hidden');
 $('btn-home-nav')?.classList.remove('hidden');
 renderCategories();renderQuestionCounts();setSubnettingMode(mode);
 window.scrollTo({top:0,behavior:'smooth'});
}
document.addEventListener('DOMContentLoaded',()=>{renderCategories();renderQuestionCounts();setSubnettingMode(mode)});
window.openSubnettingView=openSubnettingView;
window.startSubnettingQuiz=startSubnettingQuiz;
window.setSubnettingMode=setSubnettingMode;
})();
