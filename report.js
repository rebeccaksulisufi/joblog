const dayOf=d=>d?new Date(d+'T12:00').toLocaleDateString('en-GB',{weekday:'short'}):''
const uk=d=>d.split('-').reverse().join('/')
const gbp=p=>'£'+(p/100).toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2})
const duration=n=>Math.floor(n/60)+'h '+String(n%60).padStart(2,'0')+'m'
function readHours(raw){
 const v=raw.trim().replace(',','.')
 if(!v)return null
 const clock=v.match(/^(\d{1,3}):([0-5]\d)$/)
 if(clock)return Number(clock[1])*60+Number(clock[2])
 if(!/^(?:\d{1,3}(?:\.\d{0,2})?|\.\d{1,2})$/.test(v))return NaN
 return Math.round(Number(v)*60)
}
function compute([date,client,place,hours,pay,notes]){
 const work=readHours(hours)
 const amount=pay.replace(/^£\s*/,'').replace(/,(?=\d{3}(?:,|\.|$))/g,'').replace(',','.')
 const pennies=!pay?0:/^(?:\d{1,8}(?:\.\d{0,2})?|\.\d{1,2})$/.test(amount)?Math.round(Number(amount)*100):NaN
 return {date,client,place,hours,pay,notes,work,pennies}
}
function period(rows){
 const ds=rows.map(r=>r.date).filter(Boolean).sort()
 return ds.length?[...new Set([uk(ds[0]),uk(ds.at(-1))])].join(' – '):''
}
async function report(info,rows,orientation='landscape'){
 const portrait=orientation==='portrait',W=portrait?595:842,H=portrait?842:595,inner=W-64,limit=H-60
 const {PDFDocument,StandardFonts,rgb}=PDFLib
 const doc=await PDFDocument.create(),reg=await doc.embedFont(StandardFonts.Helvetica),bold=await doc.embedFont(StandardFonts.HelveticaBold)
 doc.setTitle('Timesheet'+(info[0]?' – '+info[0]:''))
 const navy=rgb(.09,.16,.27),muted=rgb(.3,.37,.46),blue=rgb(.15,.33,.82),light=rgb(.93,.95,.99),line=rgb(.85,.89,.94)
 let page,y
 const pictures=[]
 function canvasFor(f,z){
  const c=document.createElement('canvas'),ctx=c.getContext('2d')
  ctx.font=(f===bold?'bold ':'')+(z*4)+'px Arial,sans-serif'
  return ctx
 }
 const text=(v,x,top,size=10,font=reg,color=navy)=>{
  try{font.encodeText(String(v));page.drawText(String(v),{x,y:H-top-size,font,size,color})}
  catch{
   const ctx=canvasFor(font,size),c=ctx.canvas,style=ctx.font
   c.width=Math.ceil(ctx.measureText(v).width)+4;c.height=Math.ceil(size*5.6)
   ctx.font=style;ctx.fillStyle='#192942';ctx.fillText(v,0,size*4)
   pictures.push({p:page,src:c.toDataURL(),x,y:H-top-c.height/4,width:c.width/4,height:c.height/4})
  }
 }
 const rect=(x,top,w,h,color)=>page.drawRectangle({x,y:H-top-h,width:w,height:h,color})
 const measure=(s,f,z)=>{try{return f.widthOfTextAtSize(s,z)}catch{return canvasFor(f,z).measureText(s).width/4+1}}
 function wrap(str,w,f=reg,z=10){
  let lines=[]
  for(const p of str.replaceAll('\t','    ').replaceAll('\r','').split('\n')){
   let l=''
   for(const part of p.split(/( +)/)){
    if(measure(l+part,f,z)<=w){l+=part;continue}
    if(l.trim())lines.push(l.trimEnd())
    l=''
    for(const ch of part.trimStart()){
     if(measure(l+ch,f,z)>w){lines.push(l);l=''}
     l+=ch
    }
   }
   lines.push(l)
  }
  return lines
 }
 const widths=portrait?[73,39,127,126,74,92]:[76,40,120,129,70,91,252],xs=widths.map((v,i)=>32+widths.slice(0,i).reduce((a,b)=>a+b,0))
 function newPage(){
  page=doc.addPage([W,H])
  rect(32,27,5,24,blue);text('Timesheet',46,25,22,bold)

  y=68
  let h=0
  ;[info[0]||'—',info[2]||period(rows)||'—'].forEach((v,i)=>{
   let x=32+inner/2*i
   text(['NAME','PERIOD'][i],x,y,8,bold,muted)
   let lines=wrap(v,inner/2-10,bold,11)
   lines.forEach((s,j)=>text(s,x,y+13+13*j,11,bold))
   h=Math.max(h,lines.length)
  })
  y+=28+h*13
  rect(32,y,inner,26,navy)
  ;['Date','Day','Client','Location','Hours','Pay','Job / notes'].slice(0,widths.length).forEach((s,i)=>text(s,xs[i]+5,y+8,9,bold,rgb(1,1,1)))
  y+=26
 }
 newPage()
 rows.forEach((r,k)=>{
  const cols=[uk(r.date),dayOf(r.date),r.client,r.place,r.work===null?'':duration(r.work),r.pay?gbp(r.pennies):'',r.notes].slice(0,widths.length).map((s,i)=>wrap(s,widths[i]-10,reg,9.5))
  const base=Math.max(...cols.map(a=>a.length)),notes=portrait&&r.notes?wrap(r.notes,inner-80,reg,9.5):[]
  let n=base+notes.length,offset=0
  if(y+12+n*13>limit&&n<(portrait?43:27))newPage()
  while(offset<n){
   if(y+25>limit)newPage()
   let take=Math.min(n-offset,Math.floor((limit-y-12)/13)),h=take*13+12
   if(k%2)rect(32,y,inner,h,rgb(.975,.982,.997))
   if(offset)text('Continued',37,y+7,8,reg,muted)
   if(notes.length&&offset+take>base){
    const first=Math.max(offset,base)
    if(first===base)text('Job / notes',37,y+7+13*(first-offset),8,bold,muted)
    for(let j=first;j<offset+take;j++)text(notes[j-base],105,y+6+13*(j-offset),9.5,reg,muted)
   }
   cols.forEach((a,i)=>a.slice(offset,offset+take).forEach((s,j)=>text(s,xs[i]+5,y+6+13*j,9.5)))
   y+=h;rect(32,y-1,inner,.65,line);offset+=take
  }
 })
 if(y+34>H-49)newPage()
 rect(32,y,inner,34,light)
 text('Total',xs[0]+5,y+10,11,bold)
 const totalHours=duration(rows.reduce((sum,row)=>sum+(row.work||0),0))
 const totalPay=gbp(rows.reduce((sum,row)=>sum+row.pennies,0))
 for(const [column,value] of [[4,totalHours],[5,totalPay]]){
  const size=Math.min(11,11*(widths[column]-10)/measure(value,bold,11))
  text(value,xs[column]+5,y+10,size,bold,blue)
 }
 doc.getPages().forEach((p,i)=>{page=p;rect(32,H-38,inner,1,line);text('Page '+(i+1)+' of '+doc.getPageCount(),W-105,H-30,9,reg,muted)})
 for(const {p,src,...position} of pictures)p.drawImage(await doc.embedPng(src),position)
 return doc.save()
}
