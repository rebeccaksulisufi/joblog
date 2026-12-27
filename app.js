const $=s=>document.querySelector(s),body=$('tbody'),fields=[...document.querySelectorAll('.fields input')],key='joblog-v1'
let rows=[],stored
try{stored=JSON.parse(localStorage.getItem(key))}catch{}
const names=['Date','Location','Hours worked','Pay','Job notes']
const blank=()=>names.map(()=>'')
const cells=tr=>[...tr.querySelectorAll('input,textarea')]
function add(values=blank()){
 const tr=body.insertRow()
 tr.innerHTML=`<td class="number"></td>
 <td class="date"><label>Date<input type=date></label></td><td class=day></td>
 <td class="location"><label>Location<textarea rows=1 placeholder="Where did you work?"></textarea></label></td>
 <td><label>Hours worked<input inputmode=decimal placeholder="e.g. 7.5"></label></td>
 <td><label>Pay (£)<input inputmode=decimal placeholder="e.g. 150"></label></td>
 <td class="notes"><label>Job notes<textarea rows=1 placeholder="What did you do?"></textarea></label></td>
 <td class="remove"><button title="Remove job"><span>Remove</span><i>×</i></button></td>`
 cells(tr).forEach((c,i)=>{c.value=values[i]||''})
 tr.querySelector('button').onclick=()=>{if(cells(tr).some(c=>c.value)&&!confirm('Remove this job?'))return;tr.remove();if(!body.rows.length)add();update()}
 return tr
}
function update(){
 rows=[];let time=0,cash=0,all=[]
 $('#error').textContent=''
 ;[...body.rows].forEach((tr,i)=>{
  let cs=cells(tr),v=cs.map(c=>c.value.trim()),r=compute(v)
  all.push(cs.map(c=>c.value))
  tr.cells[0].textContent=i+1;tr.cells[2].textContent=dayOf(r.date)
  tr.querySelector('button').ariaLabel='Remove row '+(i+1)
  cs.forEach((c,j)=>{c.ariaLabel=names[j]+' '+(i+1);if(c.tagName==='TEXTAREA'){c.style.height='auto';c.style.height=c.scrollHeight+'px'}})
  cs[2].classList.toggle('bad',Number.isNaN(r.work))
  cs[3].classList.toggle('bad',Number.isNaN(r.pennies))
  time+=r.work||0
  cash+=r.pennies||0
  if(v.some(Boolean))rows.push(r)
 })
 $('#hours').textContent=duration(time);$('#pay').textContent=gbp(cash)
 fields[2].placeholder=period(rows)||'From job dates'
 try{localStorage.setItem(key,JSON.stringify({version:2,orientation:$('#orientation').value,info:fields.map(c=>c.value),all}));$('#state').textContent='✓ Saved on this device'}catch{$('#state').textContent='Unable to save on device'}
}
function migrate(v){
 if(v.length!==7)return v
 const [date,place,start,end,,pay,notes]=v
 const mins=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5))
 const m=start&&end?(mins(end)-mins(start)+1440)%1440:NaN
 if(m>=0)return [date,place,m%15===0?String(m/60):Math.floor(m/60)+':'+String(m%60).padStart(2,'0'),pay,notes]
 const saved=[start&&'Start '+start,end&&'Finish '+end].filter(Boolean).join(', ')
 return [date,place,'',pay,[notes,saved].filter(Boolean).join(' · ')]
}
function setup(s){
 $('#orientation').value=s?.orientation||'landscape'
 fields.forEach((c,i)=>c.value=s?.info[i]||'')
 body.replaceChildren()
 const jobs=(s?.all||[]).map(migrate)
 if(s?.version!==2)while(jobs.length&&!jobs.at(-1).some(Boolean))jobs.pop()
 while(jobs.length<(matchMedia('(max-width: 960px)').matches?1:6))jobs.push(blank())
 for(const job of jobs)add(job)
 update()
}
setup(stored)
document.addEventListener('input',update)
$('#add').onclick=()=>{let tr=add();update();tr.scrollIntoView({block:'center'});cells(tr)[0].focus({preventScroll:true})}
window.addEventListener('resize',()=>{for(const c of body.querySelectorAll('textarea')){c.style.height='auto';c.style.height=c.scrollHeight+'px'}})
$('#clear').onclick=()=>{if(confirm('Clear the entire timesheet, including the saved draft?'))setup()}
body.onkeydown=e=>{
 const c=e.target,tr=c.closest('tr'),col=cells(tr).indexOf(c)
 if(col<0||e.shiftKey)return
 if(e.key==='Enter'||(e.key==='Tab'&&col===4)){
  e.preventDefault()
  if(e.key==='Enter'&&col<4)cells(tr)[col+1].focus()
  else{let next=tr.nextElementSibling||add();update();cells(next)[0].focus()}
 }
}
body.addEventListener('paste',e=>{
 const raw=e.clipboardData.getData('text/plain').replace(/\r/g,'').replace(/\n$/,'')
 if(!raw.includes('\t'))return
 e.preventDefault()
 const tr=e.target.closest('tr'),start=cells(tr).indexOf(e.target),jobs=raw.split('\n'),changes=[]
 if(start<0)return
 for(let [i,l] of jobs.entries()){
  let parts=l.split('\t')
  if(start===0&&parts.length===6)parts.splice(1,1)
  if(parts.length+start>5)return alert('Paste Date, Location, Hours, Pay and Notes. The day is calculated automatically.')
  for(let [j,v] of parts.entries()){
   let k=start+j;v=v.trim()
   if(k===0&&v)v=v.replace(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/,(_,d,m,y)=>y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'))
   if(k===0&&v){let check=document.createElement('input');check.type='date';check.value=v;if(!check.value)return alert('Use DD/MM/YYYY for dates.')}
   changes.push([tr.sectionRowIndex+i,k,v])
  }
 }
 if(changes.some(([i,k])=>body.rows[i]&&cells(body.rows[i])[k].value)&&!confirm('Replace existing cells with pasted data?'))return
 changes.forEach(([i,k,v])=>{while(body.rows.length<=i)add();cells(body.rows[i])[k].value=v})
 update()
})
const panel=$('#exportPanel'),getFile=$('#getFile'),viewFile=$('#viewFile'),shareFile=$('#shareFile'),notice=$('#notice')
let file,url
function release(){
 if(url)URL.revokeObjectURL(url)
 url=file=null
 getFile.removeAttribute('href');viewFile.removeAttribute('href')
}
panel.addEventListener('close',release)
shareFile.onclick=async()=>{
 try{await navigator.share({files:[file]})}
 catch(e){if(e.name!=='AbortError')notice.textContent='Sharing is unavailable here. Try Open PDF or Print instead.'}
}
$('#print').onclick=()=>window.print()
function printable(info,jobs,orientation){
 const section=$('#printSheet')
 section.replaceChildren()
 $('#paper').textContent='@page {size:A4 '+orientation+';margin:12mm}'
 const heading=document.createElement('h1');heading.textContent='Timesheet'
 const by=document.createElement('p');by.textContent=[info[0],info[1],info[2]||period(jobs)].filter(Boolean).join(' · ')
 const table=document.createElement('table')
 table.createTHead().insertRow().innerHTML='<th>Date</th><th>Day</th><th>Location</th><th>Hours</th><th>Pay</th><th>Job / notes</th>'
 const content=table.createTBody()
 for(const j of jobs){
  const tr=content.insertRow()
  for(const v of [uk(j.date),dayOf(j.date),j.place,j.work===null?'':duration(j.work),j.pay?gbp(j.pennies):'',j.notes])tr.insertCell().textContent=v
 }
 const total=document.createElement('h3')
 total.textContent='Total hours: '+$('#hours').textContent+'     ·     Total pay: '+$('#pay').textContent
 section.append(heading,by,table,total)
}
$('#download').onclick=async()=>{
 update()
 const button=$('#download'),error=$('#error')
 for(let [i,tr] of [...body.rows].entries()){
  let cs=cells(tr),bad=tr.querySelector('.bad,:invalid')
  if(bad){bad.focus();error.textContent='Job '+(i+1)+': '+(bad===cs[2]?'Enter hours like 7.5 for 7 hours 30 minutes.':bad===cs[3]?'Enter pay like 85.50.':'Check the job date.');error.scrollIntoView({block:'center'});return}
 }
 const info=fields.map(c=>c.value.trim()),orientation=$('#orientation').value
 const jobs=rows.length?rows:Array.from(body.rows,()=>compute(blank()))
 const filename='Timesheet-'+orientation+'-'+(jobs[0].date||new Date().toISOString().slice(0,10))+'.pdf'
 release();button.disabled=true
 $('#fileTitle').textContent='Preparing PDF…'
 $('#fileName').textContent=filename
 notice.textContent=''
 shareFile.hidden=getFile.hidden=viewFile.hidden=true
 printable(info,jobs,orientation)
 panel.showModal()
 try{
  if(!window.PDFLib&&document.readyState!=='complete')await new Promise(resolve=>{window.addEventListener('load',resolve,{once:true});setTimeout(resolve,5000)})
  const bytes=await report(info,jobs,orientation)
  if(!panel.open)return
  const blob=new Blob([bytes],{type:'application/pdf'})
  url=URL.createObjectURL(blob)
  getFile.href=viewFile.href=url;getFile.download=filename
  getFile.hidden=viewFile.hidden=false
  $('#fileTitle').textContent='Your PDF is ready'
  if(typeof File==='function'&&navigator.share&&navigator.canShare){
   try{file=new File([blob],filename,{type:blob.type});shareFile.hidden=!navigator.canShare({files:[file]})}catch{}
  }
  notice.textContent=shareFile.hidden?'If the download doesn’t start, open the PDF or use Print to save a copy.':'On iPhone, tap Share PDF and choose Save to Files.'
 }catch(e){
  $('#fileTitle').textContent='Save using Print'
  notice.textContent='This browser couldn’t create a download. Choose Print, then save the print preview as a PDF.'
 }finally{button.disabled=false}
}
