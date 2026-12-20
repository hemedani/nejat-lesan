const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),a=require('node:assert/strict');
const root=process.argv[2]||path.dirname(__dirname);
const html=fs.readFileSync(path.join(root,'Nejat_Freeway_Accident_Demo_V3(1).html'),'utf8');
const [catalog,script]=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
new vm.Script(script);
const result={}, data=new Map(), listeners={}, stepErrors={innerHTML:''};
let storageFail=false;
const ls=new Proxy({getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(storageFail)throw Error('quota');data.set(k,v)},removeItem:k=>data.delete(k)}, {ownKeys:()=>[...data.keys()],getOwnPropertyDescriptor:()=>({configurable:true,enumerable:true})});
const dummy={addEventListener(){},querySelector:()=>null,querySelectorAll:()=>[]};
const picker={...dummy,files:[],attrs:{},setAttribute(n,v){this.attrs[n]=v},removeAttribute(n){delete this.attrs[n]},click(){this.opened=true},addEventListener(k,f){listeners['picker:'+k]=f}};
const content={...dummy,querySelector:s=>s==='#step-errors'?stepErrors:null,addEventListener(k,f){listeners[k]=f}};
const sandbox={a,result,stepErrors,picker,listeners,Blob,File,atob,Buffer,crypto:require('node:crypto').webcrypto,structuredClone,window:dummy,
 localStorage:ls,sessionStorage:ls,navigator:{onLine:false},setFail:x=>{storageFail=x},
 document:{...dummy,getElementById:id=>id==='equipment-catalog'?{textContent:catalog}:id==='content'?content:id==='attachment-input'?picker:dummy}};
const checks=String.raw`
return (async()=>{
  const check=async(id,fn)=>{try {const evidence=await fn(); result[id]={result:'pass',evidence};}
    catch(e){result[id]={result:'fail',evidence:e.message};}};
  let toasts=[],deleted=[];
  notify=message=>toasts.push(message);render=()=>{};
  eraseMedia=async files=>{deleted.push(...files);return []};
  const location={latitude:31.2,longitude:48.6,confirmed_at:'2026-12-07T06:00:00Z',route_name:'نمونه',chainage_m:49017,
    road_distance_m:0,gps_accuracy_m:null,map_x:0,map_y:0};
  const newDraft=(type='accident')=>{draft=newReport(type,location);view='wizard';a.ok(saveReport(draft));return draft;};
  const count=(text,needle)=>text.split(needle).length-1;
  await check('007.01',()=>{newDraft();draft.location.direction='outbound';draft.location.lane='lane_1';a.ok(saveReport(draft));openMap('wizard');confirmMap();
    a.equal(draft.location.lane,'lane_1');openMap('wizard');mapState.x+=1;confirmMap();a.equal(draft.location.lane,'');a.equal(draft.location.direction,'');
    return 'حرکت صفر حفظ شد. حرکت یک واحد direction و lane را خالی کرد.';});
  await check('010.01',()=>{const r=newDraft();for(const [i,[id]] of OPTIONS.collisions.entries()){r.crash.collision=id;
    a.equal(stepsOf(r).includes('people'),[10,15,16,17].includes(i));}return 'جدول ۲۰ گزینه، چهار شاخه عابر.';});
  await check('010.02',async()=>{newDraft();draft.step='people';draft.crash.collision='vehicle_pedestrian';const p=newPerson('pedestrian',draft.report_id);p.attachments=[{name:'proof.jpg'}];draft.pedestrians.push(p);
    confirmAction=async()=>false;await changeCollision('rollover');a.equal(draft.pedestrians.length,1);a.equal(draft.crash.collision,'vehicle_pedestrian');
    confirmAction=async()=>true;await changeCollision('rollover');a.equal(draft.pedestrians.length,0);a.equal(draft.step,'damage');a.equal(deleted.at(-1).name,'proof.jpg');
    return 'لغو حفظ کرد. تأیید عابر و فایل را حذف و گام را تغییر داد.';});
  await check('012.01',()=>{const r=newDraft();for(const [i,[id]] of OPTIONS.collisions.entries()){r.crash.collision=id;
    a.equal(validateStep(r,'vehicles').some(e=>e.key==='vehicles'),![15,17].includes(i));}return 'تست فهرست خالی برای هر ۲۰ گزینه.';});
  await check('023.02',async()=>{newDraft();const vehicle=newVehicle(draft.report_id);vehicle.driver.has_documents='yes';vehicle.driver.attachments=[{name:'driver.pdf'}];draft.vehicles.push(vehicle);
    confirmAction=async()=>false;await changeDriverDocuments('vehicles.0.driver.has_documents','no');a.equal(draft.vehicles[0].driver.attachments.length,1);
    confirmAction=async()=>true;await changeDriverDocuments('vehicles.0.driver.has_documents','no');a.equal(draft.vehicles[0].driver.attachments.length,0);a.equal(deleted.at(-1).name,'driver.pdf');return 'حفظ در لغو و پاک‌سازی در تأیید با حذف بایت شبیه‌سازی‌شده.';});
  await check('025.02',async()=>{newDraft();draft.equipment_damaged='yes';const card=newDamage(draft);card.attachments=[{name:'damage.jpg'}];draft.damages.push(card);
    confirmAction=async()=>false;await changeDamageAnswer('no');a.equal(draft.damages.length,1);
    confirmAction=async()=>true;await changeDamageAnswer('no');a.equal(draft.damages.length,0);a.equal(deleted.at(-1).name,'damage.jpg');return 'لغو و حذف آبشاری تأیید شد؛ بایت mock.';});
  await check('027.01',()=>{newDraft('damage');showStep('damage');a.equal(draft.damages.length,1);a.ok(openedCards.has(draft.damages[0].damage_id));
    changeDraft(r=>r.damages=[]);showStep('location');showStep('damage');a.equal(draft.damages.length,0);return 'کارت اولیه باز است و پس از حذف دوباره ساخته نشد.';});
  await check('029.02',()=>{for(const n of ['0','0.00','-1','1,000','1.',''])a.equal(canonicalQuantity(n),null);
    for(const [x,y] of [['.۵','0.5'],['۰۰۱٫۵۰','1.50'],['۲','2'],['2.00','2.00']])a.equal(canonicalQuantity(x),y);
    return '۱۰ مرز عددی؛ صفر انتهایی اعشار حفظ شد.';});
  await check('034.01',()=>{newDraft('damage');a.ok(validateReport(draft).some(e=>e.key==='final.attachments'));
    draft.final.attachments.push({mime_type:'image/png',name:'ordinary.png',attachment_id:'ordinary'});a.ok(!validateReport(draft).some(e=>e.key==='final.attachments'));
    a.ok(!validateReport(newReport('accident',location)).some(e=>e.key==='final.attachments'));return 'فایل PNG عادی مانع را برمی‌دارد. نوع مدرک کنترل نمی‌شود.';});
  await check('034.02',()=>{newDraft('damage');draft.step='review';refreshValidation();
    a.equal(count(review(draft,true),POLICE_MINUTES_WARNING),1);a.equal(count(stepErrors.innerHTML,POLICE_MINUTES_WARNING),1);
    draft.final.attachments.push({mime_type:'image/png',name:'ordinary.png',attachment_id:'x'});refreshValidation();
    a.equal(count(review(draft,true)+stepErrors.innerHTML,POLICE_MINUTES_WARNING),0);return 'بدون فایل ۱ متن در review و ۱ متن در step-errors. با فایل ۰ متن.';});
  await check('039.01',()=>{newDraft();const stale=structuredClone(draft);a.ok(saveReport(draft));a.equal(saveReport(stale),false);a.match(toasts.at(-1),/پنجره دیگری/);return 'revision کهنه رد شد.';});
  await check('039.03',()=>{const r=newReport('damage',location);r.final.attachments=[{attachment_id:'a'}];r.final.police_minutes_attachments=[{attachment_id:'a'},{attachment_id:'b'}];
    unifyFinalAttachments(r);a.equal(r.final.attachments.length,2);a.equal(r.final.attachments[1].document_role,'police_minutes');a.ok(!('police_minutes_attachments' in r.final));return 'یکی هم‌نام حذف و نقش قدیمی روی فایل منتقل‌شده درج شد.';});
  await check('040.02',()=>{newDraft();const id=draft.report_id;
    pickFile(id+'|all|gallery');a.equal(picker.multiple,true);pickFile(id+'|all|file');a.equal(picker.multiple,true);
    pickFile(id+'|all|file|old');a.equal(picker.multiple,false);pickFile(id+'|all|camera-image');a.equal(picker.multiple,false);
    return 'دو افزودن چندتایی و دو مسیر تک‌فایلی از وضعیت input mock.';});
  await check('040.03',()=>{newDraft();const id=draft.report_id;
    pickFile(id+'|all|file');a.match(picker.accept,/\.pdf/);pickFile(id+'|media|file');a.equal(picker.accept,'image/*,video/*');
    pickFile(id+'|all|camera-image');a.equal(picker.attrs.capture,'environment');a.equal(picker.accept,'image/*');
    pickFile(id+'|all|gallery');a.ok(!('capture' in picker.attrs));return 'ویژگی accept/capture در mock کنترل شد.';});
  await check('041.01',async()=>{newDraft();const q={ownerId:draft.report_id,reportId:draft.report_id};
    for(const file of [new File(['a'],'file.exe',{type:'application/octet-stream'}),new File([],'empty.png',{type:'image/png'})]){
      const item={file,mode:'all'};await saveQueuedAttachment(q,item);a.equal(item.state,'failed');a.equal(item.retryable,false);a.equal(item.file,null);}
    return 'نوع نامجاز و فایل صفر بایت مستقل رد شدند.';});
  await check('043.01',async()=>{newDraft();mediaRequest=async()=>{throw Error('no idb')};toDataUrl=async()=> 'data:image/png;base64,eA==';
    const meta=await addMedia(new File(['x'],'x.png'),draft.report_id,'image/png');a.equal(meta.storage,'localStorage');a.equal(await (await getMedia(meta)).text(),'x');
    setFail(true);try {await a.rejects(addMedia(new File(['x'],'x.png'),draft.report_id,'image/png'));}finally{setFail(false);}
    return 'Fallback با حافظه شبیه‌سازی‌شده و شکست هر دو مسیر. FileReader و IndexedDB بومی اجرا نشد.';});
  await check('039.05',()=>{newDraft();draft.step='review';const id=draft.report_id;setFail(true);
    try {applyTextInput({dataset:{bind:'final.description'},value:'داده جدید'});}finally{setFail(false);}
    a.equal(draft.final.description,'داده جدید');a.equal(getReport(id).final.description,'');return 'نویسه در حافظه فرم باقی ماند ولی رکورد پایدار تغییر نکرد.';});
  await check('007.03',()=>{const r=newDraft(); r.location.direction='invalid';
    a.ok(validateStep(r,'location').some(e=>e.key==='location.direction'));
    for(const [id] of OPTIONS.directions){r.location.direction=id;a.ok(!validateStep(r,'location').some(e=>e.key==='location.direction'));}
    return 'شناسه نامجاز رد و تمام شناسه‌های جهت پذیرفته شدند.';});
  await check('008.02',()=>{a.equal(validDate('1403/12/30'),true);a.equal(validDate('1404/12/30'),false);
    for(const value of ['1404/13/01','1404/07/31','1404/01/00',''])a.equal(validDate(value),false);
    return 'پایان اسفند سال کبیسه و غیرکبیسه، ماه و روز نامعتبر.';});
  await check('008.03',()=>{for(const value of ['00:00','23:59'])a.equal(validTime(value),true);
    for(const value of ['24:00','21:60','1:00',''])a.equal(validTime(value),false);return 'کف و سقف ساعت و زمان نامعتبر.';});
  const setChoice=(bind,change,value)=>listeners.change({target:{matches:()=>true,dataset:{bind,change},value}});
  await check('013.01',async()=>{newDraft();const vehicle=newVehicle(draft.report_id);vehicle.type='pickup';vehicle.cargo='loaded';
    draft.vehicles.push(vehicle);openedCards.add(vehicle.vehicle_id);a.ok(saveReport(draft));a.match(renderVehicle(vehicle,0),/vehicles\.0\.cargo/);
    const regular=OPTIONS.vehicles.find(([key])=>!CARGO_VEHICLES.has(key))[0];
    await setChoice('vehicles.0.type','vehicle-type',regular);
    a.equal(draft.vehicles[0].cargo,'');a.doesNotMatch(renderVehicle(draft.vehicles[0],0),/vehicles\.0\.cargo/);
    return 'کنترل بار برای وانت، و پاک‌سازی داده بعد از تغییر به نوع غیرمجاز.';});
  await check('015.01',async()=>{newDraft();const first=newVehicle(draft.report_id),second=newVehicle(draft.report_id);
    first.plate_type=second.plate_type='national';first.plate={prefix:'01'};second.plate={prefix:'02'};
    draft.vehicles.push(first,second);a.ok(saveReport(draft));
    await setChoice('vehicles.0.plate_type','plate-type','motorcycle');a.deepEqual(Object.keys(draft.vehicles[0].plate),['top','bottom']);
    await setChoice('vehicles.0.plate_type','plate-type','national');a.equal(draft.vehicles[0].plate.prefix,'');
    a.equal(draft.vehicles[1].plate.prefix,'02');return 'ملی ← موتورسیکلت ← ملی با حفظ داده وسیله دوم.';});
  await check('015.02',()=>{const v=newVehicle('report');v.plate_type='unavailable';const errors=[];
    validatePlate(v,'vehicles.0',[],errors);a.equal(errors.length,0);a.equal(plateFields(v,'vehicles.0'),'');
    return 'برای فاقد پلاک، ورودی یا خطای شماره وجود ندارد.';});
  const plateErrors=(vehicle)=>{const errors=[];validatePlate(vehicle,'vehicles.0',[],errors);return errors;};
  await check('016.01',()=>{const v=newVehicle('report');v.plate_type='national';v.plate={prefix:'01',letter:'ب',serial:'030',iran:'04'};
    a.equal(plateErrors(v).length,0);a.match(plateFields(v,'vehicles.0'),/plate-national/);
    v.plate.serial='03';v.plate.letter='X';a.equal(plateErrors(v).length,2);return 'قالب و مرز طول و اعتبار حرف.';});
  await check('017.01',()=>{const v=newVehicle('report');v.plate_type='motorcycle';v.plate={top:'\u200f۰١2',bottom:'۰٢3۴۵'};
    a.equal(plateErrors(v).length,0);a.match(plateFields(v,'vehicles.0'),/plate-motorcycle/);
    v.plate.top='۰۱۲3';a.equal(plateErrors(v).length,1);a.equal(motorcycleDigits('۰١2'),'012');
    return 'اعداد هر سه خط، صفر آغازین، حذف علامت جهت و رد طول اضافه.';});
  await check('018.01',()=>{newDraft();draft.step='vehicles';const v=newVehicle(draft.report_id);
    v.plate_type='free_zone_permanent';v.plate={main:'00123',code:'04'};draft.vehicles.push(v);a.ok(saveReport(draft));
    const markup=plateFields(v,'vehicles.0');a.match(markup,/۰۰۱۲۳/);a.match(markup,/>00123</);a.match(markup,/>04</);
    loadDraft(getReport(draft.report_id));a.equal(draft.vehicles[0].plate.main,'00123');a.equal(draft.vehicles[0].plate.code,'04');
    a.equal(plateErrors(draft.vehicles[0]).length,0);
    return 'خروجی فارسی و لاتین با صفر ابتدا و بازیابی دو مقدار از پیش‌نویس؛ به‌روزرسانی مستقیم DOM هنوز اجرا نشده است.';});
  await check('019.01',()=>{const v=newVehicle('report');v.plate_type='free_zone_temporary';v.plate={top:'00123',part1:'04',bottom:'0602'};
    a.equal(plateErrors(v).length,0);a.match(plateFields(v,'vehicles.0'),/>موقت</);
    v.plate.bottom='02';a.equal(plateErrors(v).length,1);return 'تأیید کد چهار رقمی، رد دو رقم، متن ثابت در قالب.';});
  await check('020.01',()=>{const v=newVehicle('report');v.plate_type='temporary_special';v.plate={prefix:'۰١',serial:'۰۲۳',top_code:'٠٤',lower_first:'۰۵',lower_second:'۶',letter:'ب'};
    completeTemporaryPlate(v.plate);a.equal(v.plate.letter,'گ');a.match(v.plate.number,/^01 گ 023.*04.*05\/6$/);
    v.plate.lower_second='06';completeTemporaryPlate(v.plate);a.equal(plateErrors(v).length,0);
    v.plate.lower_second='006';completeTemporaryPlate(v.plate);a.equal(v.plate.number,'');a.equal(plateErrors(v).length,1);
    return 'حرف ثابت، اسلش، صفر آغازین و پذیرش کد پایین ۱ یا ۲ رقم.';});
  await check('026.01',()=>{const r=newDraft('damage');const hasOriginError=x=>validateStep(x,'damage').some(e=>e.key==='damage_origin');
    a.ok(hasOriginError(r));for(const origin of ['hit_and_run','theft_vandalism']){r.damage_origin=origin;a.ok(!hasOriginError(r));}
    r.damage_origin='recorded_accident';a.ok(hasOriginError(r));a.ok(!hasOriginError(newDraft()));
    return 'منشأ خالی و گزینه حذف‌شده در خرابی مردود؛ هر دو مقدار مصوب پذیرفته؛ تصادف مستثنا.';});
  await check('027.02',()=>{const r=newDraft('damage');delete r.damage_stage_initialized;r.step='damage';
    a.equal(hydrateDraft(r).damages.length,1);a.equal(hydrateDraft(r).damages.length,1);
    const s=newDraft('damage');delete s.damage_stage_initialized;s.step='location';s.damages.push(newDamage(s));
    a.equal(hydrateDraft(s).damage_stage_initialized,true);a.equal(s.damages.length,1);
    return 'پیش‌نویس قدیمی بدون کارت و دارای کارت؛ جلوگیری از کارت اضافه.';});
  await check('041.02',async()=>{newDraft();
    addMedia=async(file,ownerId,mime)=>{if(file.name==='bad.png')throw Error('injected');
      return {attachment_id:file.name,owner_id:ownerId,mime_type:mime,name:file.name,storage:'indexeddb',local_reference:file.name};};
    const item=name=>({file:new File(['x'],name,{type:'image/png'}),mode:'all',state:'pending',phase:0});
    const q={ownerId:draft.report_id,reportId:draft.report_id,items:['a.png','bad.png','b.png'].map(item)};
    await runAttachmentQueue(q,q.items);a.equal(q.items[1].state,'failed');a.equal(q.items[1].retryable,true);
    a.equal(q.items[2].state,'saved');a.equal(draft.final.attachments.map(x=>x.name).join(','),'a.png,b.png');a.equal(mediaBusy,false);
    return 'شکست ذخیره آیتم دوم، ذخیره آیتم‌های اول و سوم و رفع قفل صف با بایت شبیه‌سازی‌شده.';});
  await check('042.01',async()=>{newDraft();
    const q={ownerId:draft.report_id,reportId:draft.report_id};
    const build=(name,replaceId)=>({file:new File(['x'],name,{type:'image/png'}),mode:'all',replaceId,state:'pending'});
    await saveQueuedAttachment(q,build('old.png'));await saveQueuedAttachment(q,build('other.png'));
    const start=deleted.length;await saveQueuedAttachment(q,build('bad.png','old.png'));
    a.equal(draft.final.attachments.map(x=>x.name).join(','),'old.png,other.png');a.equal(deleted.length,start);
    await saveQueuedAttachment(q,build('new.png','old.png'));
    a.equal(draft.final.attachments.map(x=>x.name).join(','),'new.png,other.png');a.equal(deleted.at(-1).name,'old.png');
    return 'شکست جایگزینی فایل قبلی را حفظ کرد؛ موفقیت فقط همان پیوست را تعویض و فایل قبلی را پاک کرد.';});
})()
`;
Promise.resolve(vm.runInNewContext(script.slice(0,script.indexOf('  const prior = resumeId();'))+checks+'\n})();',sandbox))
  .then(()=>{console.log(JSON.stringify(result,null,2));if(Object.values(result).some(r=>r.result==='fail'))process.exitCode=1;})
  .catch(e=>{console.error(e);process.exitCode=1});
