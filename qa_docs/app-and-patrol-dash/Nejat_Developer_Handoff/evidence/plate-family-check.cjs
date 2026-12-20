const fs=require('node:fs'),vm=require('node:vm'),a=require('node:assert/strict'),sharp=require('sharp');
const html=fs.readFileSync('Nejat_Freeway_Accident_Demo_V3(1).html','utf8');
const parts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
const script=parts.find(part=>!part[1].includes('json'))[2];
new vm.Script(script);
const events={},store=new Map(),editors=[],dummy={addEventListener(){},querySelector:()=>null};
const content={...dummy,addEventListener(n,f){events[n]=f},querySelectorAll:s=>s==='[data-plate-editor]'?editors:[]};
const test=String.raw`
(async ()=>{
 const samples=[
  ['national','ملی',['01','ب','023','07']],
  ['motorcycle','موتورسیکلت',['012','05678']],
  ['free_zone_permanent','منطقه آزاد دائمی',['89126','33']],
  ['free_zone_temporary','منطقه آزاد موقت',['11112','37','0602']],
  ['temporary_special','گذر موقت / خاص',['01','023','07','96','4']]
 ];
 render=()=>{};draft=newReport('accident',{});draft.step='vehicles';view='wizard';
 draft.vehicles.push(newVehicle(draft.report_id));
 const vehicle=()=>draft.vehicles[0], frames=[];
 const change=(path,value,kind)=>events.change({target:{matches:()=>true,value,dataset:{bind:path,change:kind}}});
 function edit(part,value,kind){
  const target={matches:()=>true,value,maxLength:part.length,selectionStart:0,selectionEnd:0,setSelectionRange(){},
    dataset:{kind,bind:'vehicles.0.plate.'+part.id,plateLength:String(part.length)}};
  events.input({target});return target.value;
 }
 for(const [type,title,examples] of samples){
  await change('vehicles.0.plate_type',type,'plate-type');
  const layout=PLATE_LAYOUTS[type], markup=()=>plateFields(vehicle(),'vehicles.0');
  const count=html=>(html.match(/<(input|select) /g)||[]).length;
  const faults=()=>{const errors=[];validatePlate(vehicle(),'vehicles.0',[],errors);return errors};
  const snapshot=()=>({markup:markup(),values:layout.map(part=>fa(vehicle().plate[part.id]))});
  const group=markup().split('role="group"')[1].split('data-plate-feedback')[0];
  a.equal(count(markup()),layout.length);a.equal(count(group),layout.length);
  a.equal((markup().match(/data-plate-feedback/g)||[]).length,1);
  a.doesNotMatch(markup(),/placeholder="—"|preview/);
  if(type==='free_zone_temporary')a.match(group,/>موقت</);
  if(type==='temporary_special')a.match(group,/>گ</);
  a.equal(faults().length,layout.length);
  const empty=snapshot();
  const feedback={id:'plate-error',textContent:'',hidden:true};
  const controls=layout.map(({id})=>({value:'',attrs:{},dataset:{bind:'vehicles.0.plate.'+id},setAttribute(n,v){this.attrs[n]=v}}));
  let revealed=false;
  const editor={querySelector:()=>feedback,querySelectorAll:()=>controls,hasAttribute:()=>revealed};
  editors.push(editor);
  refreshValidation();a.ok(feedback.hidden);a.ok(controls.every(c=>c.attrs['aria-invalid']==='false'));
  const first=layout[0], value=edit(first,'۰',type==='motorcycle'?'motorcycle-digits':'digits');
  controls[0].value=value;refreshValidation();
  a.equal(value,'۰');a.equal(controls[0].attrs['aria-invalid'],'true');a.equal(feedback.hidden,false);
  revealed=true;refreshValidation();a.ok(controls.every(c=>c.attrs['aria-invalid']==='true'));a.ok(feedback.textContent.includes('بخش‌های'));
  const partial=snapshot();
  for(let i=0;i<layout.length;i++){
    const part=layout[i], sample=examples[i];
    if(part.choices) {await change('vehicles.0.plate.'+part.id,sample);controls[i].value=sample;}
    else controls[i].value=edit(part,i%2?sample:fa(sample),type==='motorcycle'?'motorcycle-digits':'digits');
  }
  refreshValidation();
  a.ok(feedback.hidden);a.ok(controls.every(c=>c.attrs['aria-invalid']==='false'));a.equal(faults().length,0);
  draft=hydrateDraft(getReport(draft.report_id));
  a.equal(JSON.stringify(layout.map(part=>vehicle().plate[part.id])),JSON.stringify(examples));
  const complete=snapshot();
  if(type==='free_zone_permanent')a.match(complete.markup,/>89126</);
  if(type==='temporary_special')a.equal(vehicle().plate.number,'01 گ 023 · 07 · 96/4');
  frames.push({type,title,states:[empty,partial,complete]});
  editors.pop();
 }
 await change('vehicles.0.plate_type','unavailable','plate-type');
 a.equal(plateFields(vehicle(),'vehicles.0'),'');a.equal(OPTIONS.plates.length,6);
 console.log('PASS five types × three states, one external error, invalid outline, fixed items, storage/restore, no number input for unavailable.');
 return frames;
})()
`;
const sandbox={a,events,editors,console,structuredClone,crypto:require('node:crypto').webcrypto,window:dummy,
 localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},
 document:{...dummy,getElementById:id=>id==='equipment-catalog'?{textContent:parts[0][2]}:id==='content'?content:dummy}};
function draw(frames){
 const ink='#143036',line='#dce4e5',red='#d88b94',blue='#174983';
 const rect=(x,y,w,h,fill,stroke='none',r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`;
 const text=(x,y,t,size=15,color=ink)=>`<text x="${x}" y="${y}" fill="${color}" font-family="DejaVu Sans" font-size="${size}" text-anchor="middle" dominant-baseline="central">${t}</text>`;
 const field=(x,y,w,v,bad=false)=>rect(x,y,w,44,'#fff',bad?red:line,12)+text(x+w/2,y+22,v);
 const band=(x,y,w,h,kind)=>{
  let s=rect(x,y,w,h,blue,'none',6), c=x+w/2;
  if(kind==='national')return s+text(c,y+h/2-5,'IR',8,'white')+text(c,y+h/2+6,'IRAN',8,'white');
  for(const [i,color] of ['#23944a','#fff','#d52d3e'].entries())s+=rect(c-10,y+6+i*3,20,3,color);
  s+=text(c,y+23,'I.R. IRAN',7,'white');
  if(kind.startsWith('free_zone'))s+=rect(c-5,y+32,5,11,'#fff')+rect(c,y+32,5,11,'#ef3434')+text(c,y+53,'ARVAND',7,'white');
  return s;
 };
 let out=rect(0,0,1420,514,'#f5f8f8');
 ['خالی','در حال ورود','تکمیل‌شده'].forEach((label,i)=>{out+=text(710,78+i*143,label,16);});
 frames.forEach(({type,title,states},i)=>{
  const X=14+i*282,W=264;
  out+=text(X+W/2,36,title,18);
  states.forEach(({values:v},row)=>{
   const y=95+143*row,bad=row===1;
   const h=type==='national'?76:type==='free_zone_permanent'?85:104;
   out+=rect(X,y,W,h,'#fff',line,11);
   if(type==='national'){
    out+=band(X+5,y+5,34,h-10,type);
    ['دو رقم','حرف','سه رقم','ایران'].forEach((label,j)=>{
     out+=text(X+65+j*54,y+15,label,10)+field(X+43+j*54,y+26,49,v[j],bad&&j===0);
    });
   }else if(type==='motorcycle'){
    out+=band(X+5,y+5,40,44,type)+field(X+49,y+5,W-54,v[0],bad)+field(X+5,y+53,W-10,v[1]);
   }else if(type==='temporary_special'){
    out+=band(X+5,y+5,39,92,type)+field(X+48,y+29,39,v[0],bad)+text(X+97,y+51,'گ')+field(X+108,y+29,51,v[1]);
    out+=field(X+163,y+5,96,v[2])+field(X+163,y+53,43,v[3])+text(X+211,y+75,'/')+field(X+216,y+53,43,v[4]);
   }else{
    out+=band(X+5,y+5,44,h-10,type)+field(X+53,y+5,127,v[0],bad)+field(X+184,y+5,75,v[1]);
    out+=rect(X+53,y+53,127,1,line);
    if(type==='free_zone_temporary')out+=text(X+116,y+75,'موقت')+field(X+184,y+53,75,v[2]);
    else {
     const latin=n=>n.replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
     out+=rect(X+184,y+53,75,1,line)+text(X+116,y+69,latin(v[0]))+text(X+221,y+69,latin(v[1]));
    }
   }
   if(bad)out+=text(X+W/2,y+h+12,'شمارهٔ پلاک را کامل کنید.',10,'#994b56');
  });
 });
 return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1420" height="514">${out}</svg>`)).png().toFile('Nejat_Plate_Design_Comparison.png');
}
Promise.resolve(vm.runInNewContext(script.slice(0,script.indexOf('  const prior = resumeId();'))+'return '+test.trim()+'\n})();',sandbox))
 .then(draw).catch(e=>{console.error(e);process.exitCode=1;});
