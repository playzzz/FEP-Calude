const $=s=>document.querySelector(s);
let ses=JSON.parse(localStorage.getItem('ses')||'null'), busy=false;
const device=localStorage.device||(localStorage.device=crypto.randomUUID());
const idb=new Promise((res,rej)=>{const r=indexedDB.open('fep',1);r.onupgradeneeded=()=>r.result.createObjectStore('q',{keyPath:'clientId'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
const tx=async(fn,mode='readonly')=>{const d=await idb;return new Promise((res,rej)=>{const t=d.transaction('q',mode),r=fn(t.objectStore('q'));t.oncomplete=()=>res(r.result);t.onerror=()=>rej(t.error);});};
async function api(action,body={}){
  const r=await fetch(CONFIG_URL,{method:'POST',body:JSON.stringify({action,token:ses&&ses.token,...body})});
  const j=await r.json(); if(!j.ok){const e=new Error(j.error);e.server=true;throw e;} return j.data;
}
const CONFIG_URL='https://script.google.com/macros/s/AKfycbzZaNucoiT_R9KwAI4YKau-0XkCUybux0pT5Hnlu_1DtcEAAdtRd1-UdJ1DhfPdv0jPtA/exec';
let reports=JSON.parse(localStorage.getItem('rep')||'[]'), editing=null, draftId=null;
const F=$('#rep'), E=(n)=>F.elements[n];
function el(tag,text,cls,fn){const x=document.createElement(tag);x.textContent=text;if(cls)x.className=cls;if(fn)x.onclick=fn;return x;}
function go(v){document.querySelectorAll('[data-v]').forEach(s=>s.hidden=s.dataset.v!==v);document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.go===v));}
function clear(){editing=draftId=null;F.reset();E('type').disabled=false;E('type').onchange();$('#why').hidden=$('#void').hidden=true;}
function fill(v){clear();for(const [k,x] of Object.entries(v))if(E(k)&&k!=='type')E(k).value=x;E('type').value=v.type;E('type').onchange();go('input');}
function open_(r){
  if(r.Record_Status==='VOID')return;
  fill({type:r.type,date:r.Work_Date,sku:r.SKU,part:r.Part,process:r.Process,num:r.Num_Process,qty:r.Part_Qty,start:r.Start,finish:r.Finish,result:r.Result,loss:r.Loss_Min,problem:r.Problem,remarks:r.Remarks});
  editing=r;E('type').disabled=true;$('#why').hidden=false;$('#void').hidden=ses.user.role!=='Foreman';
}
async function render(){
  $('#login').hidden=!!ses; $('#app').hidden=!ses; $('#st').textContent=navigator.onLine?'Online':'Offline';
  $('#hi').textContent=ses?'Hi, '+ses.user.name:'FEP Monitoring';
  if(!ses) return;
  $('#user').hidden=ses.user.role!=='Foreman';
  renderBoard();
  const q=(await tx(s=>s.getAll())).filter(x=>x.userId===ses.user.id);
  $('#queue').replaceChildren(el('div',q.length+' report belum terkirim'),...q.map(x=>{const d=el('div',`${x.date} ${x.sku}: ${x.error||'Pending'}`,'row');
    if(x.error)d.onclick=()=>{fill(x);draftId=x.clientId;};return d;}));
  const month=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Jakarta'}).slice(0,7);
  const mine=reports.filter(r=>r.User_ID===ses.user.id&&r.Record_Status!=='VOID'&&r.Work_Date.startsWith(month));
  const card=(t,v)=>{const c=el('div',t,'card');c.append(el('b',v));return c;};
  $('#kpi').replaceChildren(card('Total jobs',mine.reduce((n,r)=>n+(r.type==='MS'?+r.Num_Process:1),0)),
    card('Actual (jam)',(mine.reduce((n,r)=>n+ +r.Actual_Min,0)/60).toFixed(1)),card('Hari kerja',new Set(mine.map(r=>r.Work_Date)).size));
  $('#list').replaceChildren(...(reports.length?reports.map(r=>{const d=el('div','','row',()=>open_(r)),s=r.Record_Status==='VOID'?'VOID':r.Result;
    d.append(el('span',`${r.Process} | ${r.SKU} | ${r.Work_Date} | ${r.Actual_Min} mnt`),el('span',s,'tag '+s));return d;}):[el('p','Belum ada report')]));
}
let board=JSON.parse(localStorage.getItem('board')||'{"schedule":[],"urgency":[],"team":[]}');
const FIELDS={Schedule:['Product','EP_Status','BOM_Status','Part_Number','Project_Type','PIC','Deadline','Deco_Finish','Deco_Status','Remarks','Remarks_2','Status','Closed'],
  Urgency_Config:['Product','Project_Type','PIC','Priority','Deadline','Reason','Archived']};
const OPT={Status:['Not Started','On Process','Finish','Delay'],Priority:['Critical','High','Normal'],Closed:['TIDAK','YA'],Archived:['TIDAK','YA']};
function edit(table,row={}){
  const f=$('#bf');f.hidden=false;
  f.replaceChildren(el('b',table==='Schedule'?'Schedule':'Product urgency'),...FIELDS[table].map(k=>{
    const l=el('label',k.replace(/_/g,' ')),i=document.createElement(OPT[k]?'select':'input');i.name=k;
    if(OPT[k])OPT[k].forEach(o=>i.add(new Option(o)));else if(k==='Deadline'||k==='Deco_Finish')i.type='date';
    if(row[k])i.value=row[k];i.required=k==='Product';l.append(i);return l;}),el('button','Simpan'));
  f.onsubmit=async e=>{e.preventDefault();try{await api('save',{table,id:row.ID,version:row.Version,item:Object.fromEntries(new FormData(f))});f.hidden=true;load();}catch(x){alert(x.message);}};
  go('sch');f.scrollIntoView();
}
function renderBoard(){
  const boss=ses.user.role==='Foreman',pick=(t,r)=>boss?()=>edit(t,r):null;
  const line=(a,tag,cls,fn)=>{const d=el('div','','row',fn);d.append(el('span',a),el('span',tag,'tag '+cls));return d;};
  const none=(x,t)=>x.length?x:[el('p',t)];
  $('#urg').replaceChildren(...none(board.urgency.map(r=>{const c=el('div','','card');c.append(line([r.Product,r.Deadline,r.PIC&&'PIC '+r.PIC,r.Reason].filter(Boolean).join(' | '),r.Priority,r.Priority==='Critical'?'NG':'',pick('Urgency_Config',r)));return c;}),'Tidak ada produk urgent'));
  $('#sch').replaceChildren(...none(board.schedule.map(r=>line([r.Product,r.Part_Number,r.PIC&&'PIC '+r.PIC,r.Deadline].filter(Boolean).join(' | '),r.Closed==='YA'?'Closed':r.Status,r.Status==='Delay'?'NG':'',pick('Schedule',r))),'Belum ada schedule'));
  $('#team').replaceChildren(...none(board.team.map(t=>el('div',`${t.name} (${t.dept}): ${t.jobs} job, ${t.parts} part, ${t.days} hari`,'row')),'Belum ada teknisi'));
  $('#add').replaceChildren(...(boss?[el('button','Tambah schedule','',()=>edit('Schedule')),el('button','Tambah urgency','alt',()=>edit('Urgency_Config'))]:[]));
}
function logout(){$('#rpt').replaceChildren();$('#users').replaceChildren();board={schedule:[],urgency:[],team:[]};localStorage.removeItem('board');$('#bf').hidden=true;ses=null;reports=[];localStorage.removeItem('ses');localStorage.removeItem('rep');clear();render();}
async function load(){
  if(!ses||!navigator.onLine)return;
  try{reports=await api('list');localStorage.setItem('rep',JSON.stringify(reports));
    board=await api('board');
    $('#who').hidden=ses.user.role!=='Foreman';if(ses.user.role==='Foreman')renderUsers(await api('users'));localStorage.setItem('board',JSON.stringify(board));render();}
  catch(e){if(e.message==='AUTH')logout();else if(e.server)alert(e.message);}
}
async function sync(){
  if(busy||!ses||!navigator.onLine) return; busy=true;
  try{
    for(const x of (await tx(s=>s.getAll())).filter(x=>x.userId===ses.user.id)){
      try{await api('submit',{report:x});await tx(s=>s.delete(x.clientId),'readwrite');}
      catch(e){if(e.message==='AUTH'){logout();break;}await tx(s=>s.put({...x,error:e.message}),'readwrite');if(!e.server)break;}
    }
  }finally{busy=false;}
  await render();await load();
}
$('#login').onsubmit=async e=>{e.preventDefault();try{ses=await api('login',Object.fromEntries(new FormData(e.target)));localStorage.setItem('ses',JSON.stringify(ses));e.target.reset();const act=async(action,body)=>{try{await api(action,body);await load();return true;}catch(x){alert(x.message);}};
function renderUsers(list){
  const sel=$('#rf').elements.user,cur=sel.value;sel.replaceChildren(new Option('Semua',''),...list.map(u=>new Option(u.name,u.id)));sel.value=cur;
  $('#users').replaceChildren(...list.map(u=>{const c=el('div',`${u.name} (${u.username}) ${u.status}`,'card'),on=u.status==='ACTIVE';
    c.append(el('button','Reset password','alt',async()=>{const p=prompt('Password baru (min. 8 karakter)');if(p&&await act('setUser',{id:u.id,password:p}))alert('Password direset');}),
      el('button',on?'Nonaktifkan':'Aktifkan','alt',()=>act('setUser',{id:u.id,status:on?'INACTIVE':'ACTIVE'})));return c;}));
}
const RF=$('#rf').elements;
RF.mode.onchange=()=>{RF.period.type=RF.mode.value;RF.period.value='';};
function table(rows){const t=document.createElement('table');rows.forEach((r,i)=>{const tr=t.insertRow();r.forEach(v=>tr.append(el(i?'td':'th',v)));});const d=document.createElement('div');d.append(t);return d;}
$('#rf').onsubmit=async e=>{e.preventDefault();try{
  const q=Object.fromEntries(new FormData(e.target)),data=await api('report',q);
  $('#rpt').replaceChildren(...data.flatMap(d=>{const s=d.summary,ms=d.type==='MS';
    return [el('h3',`Laporan ${ms?'Mask Spray':'Tampo'} ${q.period}`),
      el('p',`Jobs ${s.jobs} | Report ${s.report} | OK ${s.ok} / NG ${s.ng} | Total ${s.total} mnt | Loss ${s.loss} mnt | Actual ${s.actual} mnt`+(ms?` | Part ${s.part} (OK ${s.partOk}) | Part/proses ${s.avgPart} | Part OK/jam ${s.partPerHour}`:` | Pad ${s.process}`)),
      table([['Tanggal','Teknisi','SKU','Part','Proses','Jml','Total part','Total mnt','Loss','Actual','Result'],...d.rows])];}));
}catch(x){alert(x.message);}};
$('#print').onclick=()=>print();
$('#pw').onsubmit=async e=>{e.preventDefault();try{await api('password',Object.fromEntries(new FormData(e.target)));e.target.reset();alert('Password diganti. Silakan login lagi.');logout();}catch(x){alert(x.message);}};
go('home');render();sync();}catch(x){alert(x.message);}};
E('type').onchange=()=>{const m=E('type').value==='MS';$('#qty').hidden=!m;E('qty').required=m;E('num').max=m?100:4;};
F.onsubmit=async e=>{e.preventDefault();const r=Object.fromEntries(new FormData(F));r.type=E('type').value;
  if(r.finish<=r.start) return alert('Finish harus setelah Start');
  if(r.result==='NG'&&!r.problem.trim()) return alert('Problem wajib diisi untuk NG');
  try{
    if(editing){await api('edit',{id:editing.Record_ID,type:r.type,version:editing.Version,reason:r.reason,report:r});}
    else await tx(s=>s.put({...r,clientId:draftId||crypto.randomUUID(),deviceId:device,userId:ses.user.id}),'readwrite');
  }catch(x){return alert(x.message);}
  clear();go('home');render();sync();};
$('#void').onclick=async()=>{try{await api('void',{id:editing.Record_ID,type:editing.type,version:editing.Version,reason:E('reason').value});clear();go('list');load();}catch(x){alert(x.message);}};
$('#cancel').onclick=()=>{clear();go('home');};
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{clear();go(b.dataset.go);});
$('#user').onsubmit=async e=>{e.preventDefault();try{await api('addUser',{user:Object.fromEntries(new FormData(e.target))});e.target.reset();alert('Akun dibuat');}catch(x){alert(x.message);}};
$('#load').onclick=load; $('#sync').onclick=sync; $('#out').onclick=logout;
addEventListener('online',()=>{render();sync();});addEventListener('offline',render);
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
go('home');render();sync();
