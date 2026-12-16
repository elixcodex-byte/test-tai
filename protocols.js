/* Entrenamiento especial de protocolos · reutiliza el motor común de tests y su historial. */
(function(){
'use strict';
const PROTOCOLS=[
{name:'ARP',family:'Descubrimiento y direccionamiento'},
{name:'RARP',family:'Descubrimiento y direccionamiento'},
{name:'DHCP',family:'Descubrimiento y direccionamiento'},
{name:'ICMP',family:'Control y diagnóstico'},
{name:'IGMP',family:'Control y diagnóstico'},
{name:'NTP',family:'Control y diagnóstico'},
{name:'SNMP',family:'Control y diagnóstico'},
{name:'RIP',family:'Encaminamiento'},
{name:'OSPF',family:'Encaminamiento'},
{name:'BGP',family:'Encaminamiento'},
{name:'SSH',family:'Acceso remoto y administración'},
{name:'Telnet',family:'Acceso remoto y administración'},
{name:'RDP',family:'Acceso remoto y administración'},
{name:'LDAP',family:'Acceso remoto y administración'},
{name:'HTTP',family:'Web, transferencia y compartición'},
{name:'FTP',family:'Web, transferencia y compartición'},
{name:'NFS',family:'Web, transferencia y compartición'},
{name:'SMB/CIFS',family:'Web, transferencia y compartición'},
{name:'IPP',family:'Web, transferencia y compartición'},
{name:'SMTP',family:'Correo electrónico'},
{name:'IMAP4',family:'Correo electrónico'},
{name:'POP3',family:'Correo electrónico'},
{name:'SIP',family:'Voz, vídeo y señalización'},
{name:'H.323',family:'Voz, vídeo y señalización'},
{name:'Ethernet',family:'Nivel de enlace / acceso al medio'},
{name:'PPP',family:'Nivel de enlace / acceso al medio'}
];
const FAMILIES=[...new Set(PROTOCOLS.map(p=>p.family))];
let activeFamily='Todas',mode='study',questionCount='all';
const $=id=>document.getElementById(id);
function setProtocolMode(next){
 if(!['study','exam'].includes(next))return;
 mode=next;
 const st=$('protocol-mode-study'),ex=$('protocol-mode-exam');
 if(st)st.className=mode==='study'?'px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white':'px-4 py-2 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700';
 if(ex)ex.className=mode==='exam'?'px-4 py-2 rounded-lg text-xs font-bold bg-indigo-700 text-white':'px-4 py-2 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700';
}
function selectedProtocols(){return activeFamily==='Todas'?PROTOCOLS:PROTOCOLS.filter(p=>p.family===activeFamily)}
function updateCount(){
 const total=selectedProtocols().length*2+(activeFamily==='Todas'?FAMILIES.length:1);
 const selected=questionCount==='all'?total:Math.min(total,Number(questionCount)||total);
 const el=$('protocols-count');
 if(el)el.textContent=selectedProtocols().length+' protocolos/estándares · '+selected+' de '+total+' preguntas';
}
function renderCategories(){
 const root=$('protocols-category-list');if(!root)return;
 root.innerHTML='';
 ['Todas',...FAMILIES].forEach(f=>{
  const b=document.createElement('button');b.type='button';b.textContent=f;
  b.className='px-3 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap '+(activeFamily===f?'bg-cyan-700 text-white border-cyan-700':'bg-white text-slate-700 border-slate-200 hover:bg-slate-50');
  b.onclick=()=>{activeFamily=f;renderCategories();updateCount()};
  root.appendChild(b);
 });
 updateCount();
}
function renderQuestionCounts(){
 const root=$('protocols-count-options');if(!root)return;
 root.innerHTML='';
 [['15','15'],['30','30'],['50','50'],['all','Todas']].forEach(([value,label])=>{
  const b=document.createElement('button');b.type='button';b.textContent=label;
  b.className='py-2 px-3 rounded-xl text-sm font-bold border transition '+(questionCount===value?'border-2 border-indigo-600 bg-indigo-50 text-indigo-700':'border-slate-200 bg-white text-slate-700 hover:bg-slate-100');
  b.onclick=()=>{questionCount=value;renderQuestionCounts();updateCount()};
  root.appendChild(b);
 });
}
async function startProtocolsQuiz(){
 const button=$('protocols-start-button'),status=$('protocols-start-status');
 if(button){button.disabled=true;button.textContent='Preparando test…';}
 if(status){status.classList.add('hidden');status.textContent='';}
 try{
  if(typeof window.launchSpecialQuestionSet!=='function')throw new Error('No se ha podido cargar el motor común de tests. Actualiza la página e inténtalo de nuevo.');
  await window.launchSpecialQuestionSet('especial_protocolos',activeFamily,questionCount,mode);
 }catch(error){
  if(status){status.textContent=error.message||'No se ha podido iniciar el test.';status.classList.remove('hidden');}
 }finally{
  if(button){button.disabled=false;button.textContent='Comenzar entrenamiento';}
 }
}
function openProtocolsView(){
 if(Number(window.TEMA_ID)!==1 && Number(document.querySelector('#theme-selector')?.value)!==1){
  const alert=document.getElementById('setup-alert');
  if(alert){alert.textContent='Selecciona primero el Bloque IV · Tema 7 para abrir esta sección.';alert.className='p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium';alert.classList.remove('hidden')}
  return;
 }
 ['view-setup','view-quiz','view-results','view-errors','view-documents','view-latest','view-agenda','view-commands','view-relational-study','view-exams'].forEach(id=>{const n=$(id);if(n)n.classList.add('hidden')});
 $('view-protocols').classList.remove('hidden');
 $('btn-home-nav')?.classList.remove('hidden');
 renderCategories();renderQuestionCounts();setProtocolMode(mode);
 window.scrollTo({top:0,behavior:'smooth'});
}
document.addEventListener('DOMContentLoaded',()=>{renderCategories();renderQuestionCounts();setProtocolMode(mode)});
window.openProtocolsView=openProtocolsView;
window.startProtocolsQuiz=startProtocolsQuiz;
window.setProtocolMode=setProtocolMode;
})();