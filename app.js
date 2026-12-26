'use strict';

const el = id => document.getElementById(id);
const language = el('language'), sensor = el('sensor'), live = el('live'), ghost = el('ghost');
const frame = el('frame'), stage = el('stage'), shutter = el('shutter'), album = el('album');
const context = live.getContext('2d', {alpha:false});
const storageKey = 'same-frame.language';
const opacityKey = 'same-frame.opacity';
const modeKey = 'same-frame.saveMode';
const prefsKey = 'same-frame.prefs';
const SCHEMA_VERSION = 1;
const modes = [...el('saveMode').querySelectorAll('input')];

function readStore(key) {
  try {
    return localStorage.getItem(key);
  } catch { return null; }
}
function writeStore(key, value) {
  try {
    if (value === null || value === undefined) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, String(value));
    }
    return true;
  } catch { return false; }
}

// Keep a gentle escape hatch when unexpected errors occur without touching saved photos.
const crashBar = el('crashBar');
function showCrash() {
  if (crashBar) crashBar.hidden = false;
}
window.addEventListener('error', event => {
  if (event?.filename && !event.filename.startsWith(location.origin) && location.protocol !== 'file:') return;
  showCrash();
});
window.addEventListener('unhandledrejection', event => {
  if (event?.reason?.name === 'AbortError') return;
  showCrash();
});
el('fatalReset').onclick = () => {
  for (const key of [prefsKey, storageKey, opacityKey, modeKey]) writeStore(key, null);
  history.go(0);
};
el('fatalReload').onclick = () => history.go(0);
el('fatalClose').onclick = () => { crashBar.hidden = true; };

function loadPrefs() {
  let data = null;
  const raw = readStore(prefsKey);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed;
    } catch { data = null; }
  }
  const lang = matchLanguage(data?.language) || matchLanguage(readStore(storageKey));
  const opValue = Number(data?.opacity ?? readStore(opacityKey));
  const opValid = Number.isFinite(opValue) && opValue >= 5 && opValue <= 90;
  const modeValue = data?.saveMode ?? readStore(modeKey);
  const modeValid = modes.some(input => input.value === modeValue);
  return {
    schemaVersion: SCHEMA_VERSION,
    language: lang || null,
    opacity: opValid ? opValue : 30,
    saveMode: modeValid ? modeValue : 'later'
  };
}
function savePrefs(patch = {}) {
  const next = {
    schemaVersion: SCHEMA_VERSION,
    language: choice || null,
    opacity: Number(el('opacity').value),
    saveMode,
    ...patch
  };
  let ok = writeStore(prefsKey, JSON.stringify(next));
  ok = writeStore(storageKey, next.language) && ok;
  ok = writeStore(opacityKey, next.opacity) && ok;
  ok = writeStore(modeKey, next.saveMode) && ok;
  return ok;
}

const url = new URL(location.href);
const fromDirectory = url.searchParams.get('from') === 'webApps';
if (fromDirectory && url.protocol !== 'file:') {
  url.searchParams.delete('from');
  url.searchParams.delete('__launch');
  history.replaceState(null,'',url);
}
const initialPrefs = loadPrefs();
let saveMode = initialPrefs.saveMode;
let choice = matchLanguage(url.searchParams.get('lang')) || initialPrefs.language;
el('opacity').value = initialPrefs.opacity;
for (const input of modes) input.checked = input.value === saveMode;
el('saveMode').onchange = event => {
  saveMode = event.target.value;
  el('settingWarning').hidden = savePrefs({saveMode});
};
el('version').textContent = RELEASE;
language.add(new Option('', 'auto'));
for (const [code, t] of Object.entries(messages)) language.add(new Option(t.name,code));

let t, status = 'starting', reference = null, busy = false, peek = null, temporary = false;
let hint = '', timer, startTimer, toastTimer, armTimer, viewerArmTimer, animation, generation = 0, stream, ready = false;
const photos = [], selected = new Set();
let exporting = false, armedDelete = false, viewerArmed = false, viewerPhotoId = null;
function hasWork() { return busy || !!reference || !!photos.length || exporting; }

function clearToast() {
  clearTimeout(toastTimer);
  const statusEl = el('shareAppStatus');
  statusEl.classList.remove('visible','error');
  statusEl.textContent = '';
}
function showToast(text, isError = false) {
  clearTimeout(toastTimer);
  const statusEl = el('shareAppStatus');
  statusEl.textContent = text;
  statusEl.classList.toggle('error', isError);
  statusEl.classList.add('visible');
  toastTimer = setTimeout(() => {
    statusEl.classList.remove('visible');
    toastTimer = setTimeout(() => {
      if (!statusEl.classList.contains('visible')) {
        statusEl.textContent = '';
        statusEl.classList.remove('error');
      }
    }, 220);
  }, 1800);
}

function translate() {
  const code = choice || detectLanguage(navigator.languages,navigator.language);
  t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.title;
  const canonical = document.querySelector('link[rel=canonical]');
  if (canonical) canonical.setAttribute('href','https://peterkuo.github.io/same-frame/'+(matchLanguage(new URL(location.href).searchParams.get('lang')) ? '?lang='+code : ''));
  document.querySelector('meta[name="apple-mobile-web-app-title"]').content = t.title;
  const manifest = document.querySelector('link[rel=manifest]');
  if (manifest) {
    const path = new URL(manifest.href);
    path.pathname = path.pathname.replace(/manifest[^/]*$/,code==='en'?'manifest.webmanifest':'manifest-'+code+'.webmanifest');
    manifest.setAttribute('href',path.toString());
  }
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';
  for (const [id,key] of Object.entries({language:'language',help:'help',close:'close',back:'close',exit:'close',
    fatalClose:'close',reset:'reset',shutter:'shoot',roll:'album',remove:'remove',viewer:'album',
    prevPhoto:'prevPhoto',nextPhoto:'nextPhoto',viewerRemove:'remove'})) {
    el(id).setAttribute('aria-label',t[key]);
    el(id).title = t[key];
  }
  for (const node of document.querySelectorAll('[data-text]')) node.textContent = t[node.dataset.text];
  el('moreApps').setAttribute('href','https://peterkuo.github.io/webApps/?lang='+code);
  clearToast();
  render();
}
language.onchange = () => {
  choice = matchLanguage(language.value);
  el('settingWarning').hidden = savePrefs({language:choice || null});
  if (location.protocol !== 'file:') {
    const current = new URL(location.href);
    current.searchParams.delete('lang');
    history.replaceState(null,'',current);
  }
  translate();
};
window.addEventListener('languagechange',()=>{ if (!choice) translate(); });
el('help').onclick = () => { clearToast(); el('info').showModal(); };
el('info').addEventListener('close', clearToast);
el('shareApp').onclick = async () => {
  clearToast();
  const shareUrl = 'https://peterkuo.github.io/same-frame/?lang=' + document.documentElement.lang;
  if (navigator.share) {
    try {
      await navigator.share({ title: t.title, url: shareUrl });
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      showToast(t.shareCopied);
      return;
    }
  } catch {}
  try {
    const box = document.createElement('textarea');
    box.value = shareUrl;
    box.setAttribute('readonly', '');
    box.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    el('info').append(box);
    box.select();
    const ok = document.execCommand('copy');
    box.remove();
    showToast(ok ? t.shareCopied : t.shareAppFailed, !ok);
  } catch { showToast(t.shareAppFailed, true); }
};
function opacity() {
  ghost.style.opacity = Number(el('opacity').value)/100;
  el('percent').textContent = el('opacity').value+'%';
}
el('opacity').oninput = opacity;
el('opacity').onchange = () => {
  const ok = savePrefs({opacity:Number(el('opacity').value)});
  el('settingWarning').hidden = ok;
  if (!ok) notify('failed');
};
opacity();

function notify(key) {
  clearTimeout(timer);
  hint = key;
  render();
  timer = setTimeout(()=>{ hint = ''; render(); },2300);
}
function compatible() {
  return !reference || reference.width * live.height === reference.height * live.width;
}
function render() {
  const mismatch = ready && !compatible();
  el('standby').hidden = ready;
  frame.hidden = !ready;
  ghost.hidden = !reference || mismatch;
  el('reason').textContent = t[status] || '';
  el('advice').textContent = status === 'starting' ? t.allow : status === 'insecure' ? 'HTTPS' : t.check;
  el('retry').hidden = status === 'starting' || status === 'insecure';
  shutter.disabled = busy || !ready || mismatch;
  el('help').disabled = busy;
  shutter.classList.toggle('busy',busy);
  el('reset').disabled = !reference || busy;
  el('roll').disabled = !photos.length || busy;
  el('total').hidden = !photos.length;
  el('total').textContent = photos.length;
  el('last').hidden = !photos.length;
  el('hint').textContent = mismatch ? t.rotate : hint ? t[hint] : temporary ? t.volatile : ready ? (reference ? t.align : t.firstShot) : '';
}
function fit() {
  if (!live.width || !live.height) return;
  const scale = Math.min(stage.clientWidth/live.width,stage.clientHeight/live.height);
  frame.style.width = live.width*scale+'px';
  frame.style.height = live.height*scale+'px';
}
new ResizeObserver(fit).observe(stage);

// The same backing pixels supply the live view, the guide and the exported JPEG.
// Never redraw a separate video frame on shutter release or mix the overlay into it.
function paint(epoch) {
  if (epoch !== generation) return;
  const w = sensor.videoWidth, h = sensor.videoHeight;
  const track = stream?.getVideoTracks()[0];
  if (w && h && sensor.readyState >= 2 && !sensor.paused && track && !track.muted) {
    const changed = !ready || live.width !== w || live.height !== h;
    if (changed) {
      live.width = w;
      live.height = h;
      fit();
    }
    context.drawImage(sensor,0,0,w,h);
    if (changed) { ready = true; render(); }
  } else if (ready) {
    ready = false; status = 'unavailable'; render();
  }
  animation = sensor.requestVideoFrameCallback ?
    sensor.requestVideoFrameCallback(()=>paint(epoch)) : requestAnimationFrame(()=>paint(epoch));
}
function stop() {
  generation++;
  ready = false;
  clearTimeout(startTimer);
  startTimer = undefined;
  if (animation !== undefined) {
    if (sensor.cancelVideoFrameCallback) sensor.cancelVideoFrameCallback(animation);
    else cancelAnimationFrame(animation);
    animation = undefined;
  }
  if (stream) stream.getTracks().forEach(track=>track.stop());
  sensor.srcObject = stream = null;
  unpeek();
  render();
}
async function start() {
  status = 'starting';
  stop();
  if (document.hidden) return;
  const epoch = generation;
  if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    status = isSecureContext ? 'unavailable' : 'insecure'; render(); return;
  }
  try {
    const video = {facingMode:{ideal:'environment'}, width:{ideal:4096},height:{ideal:3072},
      resizeMode:{ideal:'none'},frameRate:{ideal:30}};
    const result = await navigator.mediaDevices.getUserMedia({video,audio:false});
    if (epoch !== generation) { result.getTracks().forEach(track=>track.stop()); return; }
    stream = result;
    const [track] = stream.getVideoTracks();
    if (!track) { status='unavailable'; stop(); return; }
    track.onended = () => { if (epoch === generation) { status='unavailable'; stop(); } };
    track.onmute = () => { if (epoch === generation) { ready=false; status='unavailable'; render(); } };
    sensor.srcObject = stream;
    const playing = sensor.play();
    startTimer = setTimeout(()=>{
      if (epoch === generation && !ready) { status='unavailable'; render(); }
    },4500);
    await playing;
    if (epoch !== generation) return;
    paint(epoch);
  } catch (error) {
    if (epoch !== generation) return;
    status = error?.name === 'NotAllowedError' ? 'denied' : 'unavailable';
    stop();
  }
}
el('retry').onclick = start;
window.addEventListener('pagehide',stop);
window.addEventListener('pageshow',e=>{ if(e.persisted && !stream) start(); });
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) stop();
  else if (!stream && status !== 'denied') start();
});
frame.onpointerdown = e => {
  if (e.button || !reference || peek !== null) return;
  peek = e.pointerId;
  frame.setPointerCapture(peek);
  frame.classList.add('peek');
};
function unpeek(e) {
  if (e?.pointerId != null && e.pointerId !== peek) return;
  peek = null;
  frame.classList.remove('peek');
}
frame.onlostpointercapture = frame.onpointercancel = frame.onpointerup = unpeek;
frame.oncontextmenu = e=>e.preventDefault();
window.addEventListener('blur',unpeek);
function clearGuide() {
  reference = null;
  ghost.removeAttribute('src');
  unpeek();
}
el('reset').onclick = async () => {
  if (!reference || busy) return;
  const group = saveMode === 'group' ? photos.filter(p=>reference.shots.has(p.id)) : [];
  clearGuide();
  notify('keep');
  if (!group.length) return;
  busy = true;
  render();
  try { await promptSave(group); }
  finally { busy = false; render(); }
};
document.addEventListener('keydown',e=>{
  const targetTag = e.target?.tagName;
  if (targetTag === 'INPUT' || targetTag === 'SELECT' || targetTag === 'TEXTAREA') return;
  if (el('viewer').open) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); stepViewer(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); stepViewer(1); }
    return;
  }
  if (e.key === '?' && !e.altKey && !e.ctrlKey && !e.metaKey && !document.querySelector('dialog[open]') && !busy) {
    e.preventDefault(); el('help').click();
    return;
  }
  if (e.code==='Space' && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey &&
      e.target === document.body && !document.querySelector('dialog[open]')) {
    e.preventDefault(); shutter.click();
  }
});

// Only keep small thumbnails in the DOM. IDB stores the untouched image blobs.
function openRoll() {
  return new Promise((resolve,reject)=>{
    const req = indexedDB.open('same-frame.photos',1);
    req.onupgradeneeded = ()=>req.result.createObjectStore('shots',{keyPath:'id'});
    req.onsuccess = ()=>resolve(req.result);
    req.onerror = req.onblocked = ()=>reject(Error('Storage unavailable'));
  });
}
const database = openRoll().catch(()=>null);
async function transaction(mode,action) {
  const db = await database;
  if (!db) throw Error('Storage unavailable');
  return new Promise((resolve,reject)=>{
    const tx = db.transaction('shots',mode);
    tx.oncomplete = resolve;
    tx.onerror = tx.onabort = ()=>reject(tx.error);
    try { action(tx.objectStore('shots')); } catch (error) { tx.abort(); reject(error); }
  });
}
function showLast() {
  const last = photos.at(-1);
  if (last) el('last').setAttribute('src',last.thumb);
  else el('last').removeAttribute('src');
  temporary = photos.some(p=>p.memory);
  render();
}
async function restore() {
  const previous = [];
  try {
    await transaction('readonly',store=>{
      store.openCursor().onsuccess = e=>{
        const cursor = e.target.result;
        if (cursor) { previous.push(cursor.value); cursor.continue(); }
      };
    });
    for (const photo of previous) if (!photos.some(p=>p.id===photo.id)) photos.push(photo);
    photos.sort((a,b)=>a.id.localeCompare(b.id));
    showLast();
  } catch { temporary = true; render(); }
}
function jpeg(canvas) {
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob ? resolve(blob) : reject(Error('Encoding failed')),'image/jpeg',.98));
}
async function persist(photo) {
  try { await transaction('readwrite',store=>store.add(photo)); }
  catch { photo.memory = true; }
  showLast();
  notify(temporary ? 'volatile' : reference?.shots.size === 1 ? 'align' : 'saved');
}
shutter.onclick = async () => {
  const track = stream?.getVideoTracks()[0];
  if (busy || !ready || !compatible() || live.width !== sensor.videoWidth ||
      live.height !== sensor.videoHeight || sensor.paused || !track || track.muted) return;
  busy = true;
  render();
  try {
    const epoch = generation;
    const {width,height} = live;
    const id = Date.now()+'-'+Math.random().toString(36).slice(2,8);
    const thumb = document.createElement('canvas');
    const scale = Math.min(1,320/Math.max(width,height));
    thumb.width = Math.round(width*scale);
    thumb.height = Math.round(height*scale);
    thumb.getContext('2d').drawImage(live,0,0,thumb.width,thumb.height);
    const image = jpeg(live);
    frame.classList.add('flash');
    setTimeout(()=>frame.classList.remove('flash'),250);
    const photo = {id,width,height,blob:await image,thumb:thumb.toDataURL('image/jpeg',.83)};
    photos.push(photo);
    if (!reference) {
      reference = {id,width,height,shots:new Set()};
      const path = URL.createObjectURL(photo.blob);
      ghost.onload = ghost.onerror = ()=>URL.revokeObjectURL(path);
      ghost.setAttribute('src',path);
    }
    reference.shots.add(id);
    // Start the write, but don't wait for the local database before using the shutter gesture.
    const writing = persist(photo);
    if (saveMode === 'each' && epoch === generation && !document.hidden) {
      await Promise.all([writing,promptSave([photo],writing)]);
    } else await writing;
  } catch { notify('failed'); }
  finally { busy = false; render(); }
};

function formatStamp(ms) {
  const d = new Date(Number.isFinite(ms) ? ms : Date.now());
  const p = n => String(n).padStart(2,'0');
  return d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes())+p(d.getSeconds());
}
function fileOf(photo, suffix = '') {
  const ts = Number(String(photo.id).split('-')[0]);
  return new File([photo.blob],'same-frame-'+formatStamp(ts)+suffix+'.jpg',{type:'image/jpeg'});
}
function filesOf(list) {
  const seen = new Map();
  return list.map(photo => {
    const base = formatStamp(Number(String(photo.id).split('-')[0]));
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    return fileOf(photo, count > 1 ? '-'+String(count).padStart(2,'0') : '');
  });
}
function supportsFiles(files) {
  try { return !!navigator.share && !!navigator.canShare?.({files}); }
  catch { return false; }
}
async function promptSave(shots,writing) {
  try {
    const files = filesOf(shots);
    if (supportsFiles(files)) {
      await navigator.share({files});
      return; // The OS does not report whether the user saved a copy.
    }
  } catch (error) {
    if (error?.name === 'AbortError') return;
  }
  // Permission expired or this browser cannot share these files. Keep the selection.
  await writing;
  openAlbum(shots,t.shareFallback);
}
const chosen = ()=>photos.filter(p=>selected.has(p.id));
const orderedPhotos = ()=>[...photos].reverse();

function disarmRemove() {
  clearTimeout(armTimer);
  armedDelete = false;
  el('remove').classList.remove('armed');
  el('removeText').textContent = '';
}
function disarmViewerRemove() {
  clearTimeout(viewerArmTimer);
  viewerArmed = false;
  el('viewerRemove').classList.remove('armed');
  el('viewerRemoveText').textContent = '';
}
function controls() {
  el('all').textContent = selected.size === photos.length ? t.none : t.all;
  el('selected').textContent = selected.size+' / '+photos.length;
  for (const key of ['save','remove','share']) el(key).disabled = !selected.size || exporting;
  el('all').disabled = exporting;
  el('save').textContent = t.save+(selected.size > 1 ? ' · ZIP' : '');
  el('share').hidden = selected.size ? !supportsFiles(filesOf(chosen())) : !navigator.share || !navigator.canShare;
  if (!selected.size) disarmRemove();
}
function renderViewer(photo) {
  disarmViewerRemove();
  const list = orderedPhotos();
  const idx = list.findIndex(p=>p.id === photo.id);
  if (idx === -1) { el('viewer').close(); return; }
  viewerPhotoId = photo.id;
  if (el('full').src?.startsWith('blob:')) URL.revokeObjectURL(el('full').src);
  el('full').setAttribute('src',URL.createObjectURL(photo.blob));
  el('viewerPos').textContent = (idx+1)+' / '+list.length;
  el('size').textContent = photo.width+' × '+photo.height;
  el('prevPhoto').disabled = idx <= 0 || exporting;
  el('nextPhoto').disabled = idx >= list.length - 1 || exporting;
  el('viewerSave').disabled = exporting;
  el('viewerRemove').disabled = exporting;
  el('viewerShare').hidden = !supportsFiles([fileOf(photo)]);
  el('viewerShare').disabled = exporting;
}
function openViewer(photo) {
  renderViewer(photo);
  if (!el('viewer').open) el('viewer').showModal();
}
function stepViewer(delta) {
  const list = orderedPhotos();
  const idx = list.findIndex(p=>p.id === viewerPhotoId);
  const next = list[idx + delta];
  if (next) renderViewer(next);
}
function tiles() {
  disarmRemove();
  el('photos').replaceChildren();
  for (const [i,photo] of photos.entries()) {
    const item = document.createElement('div');
    item.className = 'tile';
    const button = document.createElement('button');
    button.type = 'button';
    const image = new Image();
    image.setAttribute('src',photo.thumb);
    image.alt = t.album+' '+(i+1);
    button.append(image);
    button.onclick = ()=>openViewer(photo);
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = selected.has(photo.id);
    box.setAttribute('aria-label',image.alt);
    box.onchange = ()=>{
      disarmRemove();
      if (box.checked) selected.add(photo.id); else selected.delete(photo.id);
      controls();
    };
    label.append(box);
    item.append(button,label);
    if (photo.id === reference?.id) {
      const badge = document.createElement('span');
      badge.className = 'ref-badge';
      badge.textContent = t.guideBadge;
      item.append(badge);
    }
    el('photos').prepend(item);
  }
  controls();
}
el('viewer').onclose = ()=>{
  disarmViewerRemove();
  viewerPhotoId = null;
  if (el('full').src?.startsWith('blob:')) URL.revokeObjectURL(el('full').src);
  el('full').removeAttribute('src');
};
album.onclose = disarmRemove;
function openAlbum(shots,notice='') {
  selected.clear();
  for (const photo of shots) selected.add(photo.id);
  el('notice').textContent = notice;
  tiles();
  album.showModal();
  album.scrollTop = 0;
}
el('roll').onclick = ()=>openAlbum(photos.slice(-1));
el('all').onclick = ()=>{
  disarmRemove();
  if (selected.size === photos.length) selected.clear();
  else for (const p of photos) selected.add(p.id);
  tiles();
};
async function deletePhotos(deleting) {
  if (!deleting.length || exporting) return false;
  exporting = true; controls();
  let removedGuide = false;
  try {
    if (deleting.some(p=>!p.memory)) await transaction('readwrite',store=>{
      for (const p of deleting) if (!p.memory) store.delete(p.id);
    });
    for (const photo of deleting) {
      const idx = photos.indexOf(photo);
      if (idx !== -1) photos.splice(idx,1);
      selected.delete(photo.id);
      if (photo.id === reference?.id) { clearGuide(); removedGuide = true; }
    }
    showLast();
    if (removedGuide) el('notice').textContent = t.guideRemoved;
    return true;
  } catch {
    el('notice').textContent = t.failed;
    return false;
  } finally {
    exporting = false;
    controls();
  }
}
el('remove').onclick = async ()=>{
  if (!selected.size || exporting) return;
  if (!armedDelete) {
    armedDelete = true;
    el('remove').classList.add('armed');
    el('removeText').textContent = t.confirmRemove+' ('+selected.size+')';
    clearTimeout(armTimer);
    armTimer = setTimeout(disarmRemove, 3500);
    return;
  }
  disarmRemove();
  const ok = await deletePhotos(chosen());
  if (!ok) return;
  if (!photos.length) album.close();
  else tiles();
};
el('prevPhoto').onclick = ()=>stepViewer(-1);
el('nextPhoto').onclick = ()=>stepViewer(1);
el('viewerSave').onclick = async ()=>{
  const photo = photos.find(p=>p.id === viewerPhotoId);
  if (photo) await runExport([photo], false);
};
el('viewerShare').onclick = async ()=>{
  const photo = photos.find(p=>p.id === viewerPhotoId);
  if (photo) await runExport([photo], true);
};
el('viewerRemove').onclick = async ()=>{
  const list = orderedPhotos();
  const idx = list.findIndex(p=>p.id === viewerPhotoId);
  const photo = list[idx];
  if (!photo || exporting) return;
  if (!viewerArmed) {
    viewerArmed = true;
    el('viewerRemove').classList.add('armed');
    el('viewerRemoveText').textContent = t.confirmRemove;
    clearTimeout(viewerArmTimer);
    viewerArmTimer = setTimeout(disarmViewerRemove, 3500);
    return;
  }
  disarmViewerRemove();
  const nextTarget = list[idx + 1] || list[idx - 1] || null;
  const ok = await deletePhotos([photo]);
  if (!ok) return;
  if (!photos.length) {
    el('viewer').close();
    album.close();
  } else {
    tiles();
    if (nextTarget) renderViewer(nextTarget);
    else el('viewer').close();
  }
};

// Store JPEGs without recompressing. A single ZIP also avoids multi-download prompts.
async function pack(files) {
  const chunks = [], directory = [];
  let offset = 0, length = 0;
  const crc = new Uint32Array(256);
  for (let i=0;i<256;i++) {
    let c=i;
    for (let j=0;j<8;j++) c = (c>>>1) ^ ((c&1) ? 0xedb88320 : 0);
    crc[i]=c;
  }
  const words = (...values)=>new Uint8Array(values.flatMap(v=>[v&255,(v>>>8)&255]));
  const dword = n=>[n,n>>>16];
  for (const file of files) {
    if (files.length>65535 || offset+file.size+length+256>=2**32) throw Error('ZIP too large');
    const name = new TextEncoder().encode(file.name);
    let checksum = -1;
    for (const byte of new Uint8Array(await file.arrayBuffer())) checksum = (checksum>>>8)^crc[(checksum^byte)&255];
    const fields = [20,0,0,0,33,...dword(~checksum),...dword(file.size),...dword(file.size),name.length,0];
    const local = words(0x4b50,0x0403,...fields);
    const entry = words(0x4b50,0x0201,20,...fields,0,0,0,0,0,...dword(offset));
    chunks.push(local,name,file);
    directory.push(entry,name);
    offset += local.length+name.length+file.size;
    length += entry.length+name.length;
  }
  const end = words(0x4b50,0x0605,0,0,files.length,files.length,...dword(length),...dword(offset),0);
  return new Blob([...chunks,...directory,end],{type:'application/zip'});
}
async function runExport(list, share) {
  if (exporting || !list.length) return;
  exporting = true; controls();
  el('notice').textContent = '';
  try {
    const files = filesOf(list);
    if (share) await navigator.share({files});
    else {
      const blob = files.length === 1 ? files[0] : await pack(files);
      const path = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href',path);
      link.download = blob.name || 'same-frame-'+formatStamp(Date.now())+'.zip';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(path),60000);
    }
  } catch(error) { if (error?.name !== 'AbortError') el('notice').textContent = t.failed; }
  finally { exporting = false; controls(); }
}
function exportShots(share) {
  return ()=>runExport(chosen(), share);
}
el('save').onclick = exportShots(false);
el('share').onclick = exportShots(true);
translate();
restore();
start();
