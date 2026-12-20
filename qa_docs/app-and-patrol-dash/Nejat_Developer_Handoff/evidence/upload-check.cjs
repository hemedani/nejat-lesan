const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync('Nejat_Freeway_Accident_Demo_V3(1).html', 'utf8');
const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
const script = scripts.find(part => !part[1].includes('json'))[2];
new vm.Script(script);
const storage = new Map(), pickerEvents = {}, pickerAttrs = {};
const queueNode = { dataset: {}, innerHTML: '' };
const dummy = { addEventListener() {}, querySelector: () => null };
const content = {...dummy, querySelectorAll: selector => selector === '[data-attachment-queue]' ? [queueNode] : []};
const picker = { files: [], addEventListener(type, handler) { pickerEvents[type] = handler; }, click() {},
  setAttribute(name, value) { pickerAttrs[name] = value; }, removeAttribute(name) { delete pickerAttrs[name]; } };
const sandbox = { assert, picker, pickerEvents, pickerAttrs, queueNode, console, Blob, File, URL, htmlForTest: html,
  crypto: require('node:crypto').webcrypto, structuredClone, window: dummy,
  localStorage: {getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key)},
  document: {...dummy, getElementById: id => id === 'equipment-catalog' ? {textContent: scripts[0][2]} : id === 'content' ? content : id === 'attachment-input' ? picker : dummy} };
const test = String.raw`
(async () => {
  const media = new Map(), attempts = new Map(), progress = [];
  render = () => {}; notify = () => {};
  mediaRequest = async (_mode, operation) => operation(media);
  const persist = addMedia;
  addMedia = async (file, id, type) => {
    attempts.set(file.name, (attempts.get(file.name) || 0) + 1);
    progress.push(queueNode.innerHTML);
    if (file.name === 'retry.png' && attempts.get(file.name) === 1) throw Error('temporary storage error');
    media.set = Map.prototype.set;
    return persist(file, id, type);
  };
  media.put = (blob, key) => media.set(key, blob);
  const file = (name, type = 'image/png') => new File(['payload'], name, {type});
  const begin = type => { draft = newReport(type, {}); view = 'wizard'; assert.ok(saveReport(draft)); };
  begin('accident');
  draft.vehicles.push(newVehicle(draft.report_id));
  const vehicle = draft.vehicles[0], driver = vehicle.driver;
  driver.has_documents = 'yes';
  const passenger = newPerson('passenger', draft.report_id, vehicle.vehicle_id);
  const pedestrian = newPerson('pedestrian', draft.report_id);
  const damage = newDamage(draft);
  vehicle.passengers.push(passenger); draft.pedestrians.push(pedestrian); draft.damages.push(damage);
  const accident = draft.report_id;
  const attach = async (ownerId, source, files, mode = 'all', replaceId) => {
    queueNode.dataset.attachmentQueue = ownerId;
    pickFile([ownerId, mode, source, replaceId || ''].join('|'));
    assert.equal(picker.multiple, !replaceId && !source.startsWith('camera-'));
    if (source.startsWith('camera-')) assert.equal(pickerAttrs.capture, 'environment');
    else assert.equal(pickerAttrs.capture, undefined);
    picker.files = files;
    await pickerEvents.change();
  };
  const attached = id => findOwner(draft, id).attachments;
  await attach(vehicle.vehicle_id, 'gallery', Array.from({length: 10}, (_, i) => file('gallery-'+i+'.png')));
  assert.equal(attached(vehicle.vehicle_id).length, 10);
  assert.ok(progress.some(markup => markup.includes('در صف') && markup.includes('در حال ذخیره فایل') && markup.includes('<progress')));
  await attach(vehicle.vehicle_id, 'file', [file('new.pdf','application/pdf'), file('bad.exe','application/octet-stream'), file('retry.png'), file('new.txt','text/plain')]);
  assert.equal(attached(vehicle.vehicle_id).length, 12);
  const queue = attachmentQueues.get(vehicle.vehicle_id);
  assert.equal(queue.items.filter(item => item.state === 'failed').length, 2);
  assert.match(queueMarkup(vehicle.vehicle_id), /bad\.exe/);
  assert.match(queueMarkup(vehicle.vehicle_id), /تلاش مجدد/);
  const retry = queue.items.find(item => item.name === 'retry.png');
  await attachmentQueueAction(vehicle.vehicle_id+'|'+retry.id, true);
  assert.equal(attempts.get('retry.png'), 2);
  assert.equal(attempts.get('new.pdf'), 1);
  assert.equal(attached(vehicle.vehicle_id).length, 13);
  assert.equal(retry.phase, 3);
  const old = attached(vehicle.vehicle_id)[0], untouched = attached(vehicle.vehicle_id)[1];
  await attach(vehicle.vehicle_id, 'file', [file('invalid.exe','application/octet-stream')], 'all', old.attachment_id);
  assert.equal(attached(vehicle.vehicle_id)[0].attachment_id, old.attachment_id);
  await attach(vehicle.vehicle_id, 'file', [file('replacement.png')], 'all', old.attachment_id);
  assert.equal(attached(vehicle.vehicle_id)[0].name, 'replacement.png');
  assert.equal(attached(vehicle.vehicle_id)[1].attachment_id, untouched.attachment_id);
  assert.equal(media.has(old.local_reference), false);
  let preview;
  openSheet = state => { preview = state; }; sheet.open = false;
  await viewFile(vehicle.vehicle_id+'|'+untouched.attachment_id);
  assert.equal(preview.file.name, untouched.name);
  assert.match(mediaSheet.call(null).replaceAll('undefined',''), /attachment-preview/);
  URL.revokeObjectURL(preview.url);
  confirmAction = async () => true;
  await removeFile(vehicle.vehicle_id+'|'+untouched.attachment_id);
  assert.equal(attached(vehicle.vehicle_id).length, 12);
  assert.equal(media.has(untouched.local_reference), false);
  for (const ownerId of [driver.person_id, passenger.person_id, pedestrian.person_id, damage.damage_id, accident]) {
    await attach(ownerId, 'gallery', [file('one.png'),file('two.png')], ownerId === damage.damage_id ? 'media' : 'all');
    assert.equal(attached(ownerId).length, 2);
    assert.ok(attached(ownerId).every(attachment => attachment.owner_id === ownerId));
  }
  await attach(damage.damage_id, 'file', [file('rejected.pdf','application/pdf'), file('allowed.png')], 'media');
  assert.equal(attached(damage.damage_id).length, 3);
  const normalSave = saveReport;
  let refuseSave = true;
  saveReport = record => {
    if (refuseSave) { refuseSave = false; return false; }
    return normalSave(record);
  };
  const mediaCount = media.size;
  await attach(damage.damage_id, 'gallery', [file('unlinked.png'),file('still-saved.png')], 'media');
  saveReport = normalSave;
  assert.equal(attached(damage.damage_id).length, 4);
  assert.equal(media.size, mediaCount + 1);
  assert.ok(attachmentQueues.get(damage.damage_id).items.some(item => item.name === 'unlinked.png' && item.retryable));
  for (const name of ['camera-1.png','camera-2.png']) await attach(pedestrian.person_id, 'camera-image', [file(name)]);
  assert.equal(attached(pedestrian.person_id).length, 4);
  draft = hydrateDraft(getReport(accident));
  assert.equal(attached(vehicle.vehicle_id).length, 12);
  assert.equal(attached(pedestrian.person_id).length, 4);
  assert.equal(await (await getMedia(attached(passenger.person_id)[0])).text(), 'payload');
  assert.match(renderPerson(findOwner(draft, passenger.person_id), 'vehicles.0.passengers.0', 'سرنشین', 'remove-person'), /data-card/);
  assert.match(personAttachmentReview(draft.pedestrians,'عابر پیاده'), /data-thumb/);
  const afterRestore = allAttachments(draft);
  assert.ok(afterRestore.some(entry => entry.owner_id === passenger.person_id));
  assert.ok(afterRestore.some(entry => entry.owner_id === pedestrian.person_id));
  begin('damage');
  const standalone = draft.report_id;
  await attach(standalone, 'file', [file('minutes.pdf','application/pdf'),file('support.png')]);
  assert.equal(attached(standalone).length, 2);
  assert.ok(attached(standalone).every(entry => entry.owner_id === standalone));
  assert.equal(validateReport(draft).some(issue => issue.key === 'final.attachments'), false);
  assert.match(htmlForTest, /attachment-actions\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(htmlForTest, /attachment-tools\s*\{[^}]*flex-wrap:\s*wrap/);
  console.log('PASS: 10 gallery files, mixed documents, append, missing/invalid and retry, ownership in both forms, replacement, preview, deletion, two camera submissions, persisted metadata and file bytes, final attachment rule.');
})()
`;
const previewTest = test.replace('preview = state;', 'preview = state; dialog = state;');
Promise.resolve(vm.runInNewContext(script.slice(0, script.indexOf('  const prior = resumeId();')) + previewTest + '\n})();', sandbox))
  .catch(error => { console.error(error); process.exitCode = 1; });
