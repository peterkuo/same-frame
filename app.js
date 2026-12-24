'use strict';

const el = id => document.getElementById(id);
const language = el('language'), sensor = el('sensor'), live = el('live'), ghost = el('ghost');
const frame = el('frame'), stage = el('stage'), shutter = el('shutter'), album = el('album');
const context = live.getContext('2d', {alpha:false});
const storageKey = 'same-frame.language';
const modeKey = 'same-frame.saveMode';
const modes = [...el('saveMode').querySelectorAll('input')];
let saveMode = 'later';
const url = new URL(location.href);
const fromDirectory = url.searchParams.get('from') === 'webApps';
if (fromDirectory && url.protocol !== 'file:') {
  url.searchParams.delete('from');
  url.searchParams.delete('__launch');
  history.replaceState(null,'',url);
}
let choice = matchLanguage(url.searchParams.get('lang'));
try {
  choice ||= matchLanguage(localStorage.getItem(storageKey));
  const value = Number(localStorage.getItem('same-frame.opacity'));
  if (value >= 5 && value <= 90) el('opacity').value = value;
  const savedMode = localStorage.getItem(modeKey);
  if (modes.some(input=>input.value === savedMode)) saveMode = savedMode;
} catch {}
for (const input of modes) input.checked = input.value === saveMode;
el('saveMode').onchange = event=>{
  saveMode = event.target.value;
  try {
    localStorage.setItem(modeKey,saveMode);
    el('settingWarning').hidden = true;
  } catch { el('settingWarning').hidden = false; }
};
el('version').textContent = RELEASE;
language.add(new Option('', 'auto'));
for (const [code, t] of Object.entries(messages)) language.add(new Option(t.name,code));

let t, status = 'starting', reference = null, busy = false, peek = null, temporary = false;
let hint = '', timer, startTimer, animation, generation = 0, stream, ready = false;
const photos = [], selected = new Set();
let exporting = false;
function hasWork() { return busy || !!reference || !!photos.length || exporting; }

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
    reset:'reset',shutter:'shoot',roll:'album',remove:'remove',viewer:'album'})) {
    el(id).setAttribute('aria-label',t[key]);
    el(id).title = t[key];
  }
  for (const node of document.querySelectorAll('[data-text]')) node.textContent = t[node.dataset.text];
  el('moreApps').setAttribute('href','https://peterkuo.github.io/webApps/?lang='+code);
  el('shareAppStatus').textContent = '';
  render();
}
language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(storageKey,choice);
    else localStorage.removeItem(storageKey);
  } catch {}
  if (location.protocol !== 'file:') {
    const current = new URL(location.href);
    current.searchParams.delete('lang');
    history.replaceState(null,'',current);
  }
  translate();
};
window.addEventListener('languagechange',()=>{ if (!choice) translate(); });
el('help').onclick = () => { el('shareAppStatus').textContent = ''; el('info').showModal(); };
el('shareApp').onclick = async () => {
  const statusEl = el('shareAppStatus');
  statusEl.textContent = '';
  const shareUrl = 'https://peterkuo.github.io/same-frame/?lang=' + document.documentElement.lang;
  if (navigator.share) {
    try {
      await navigator.share({ title: t.title, url: shareUrl });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(shareUrl);
      statusEl.textContent = t.shareCopied;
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
    statusEl.textContent = ok ? t.shareCopied : t.shareAppFailed;
  } catch { statusEl.textContent = t.shareAppFailed; }
};
function opacity() {
  ghost.style.opacity = Number(el('opacity').value)/100;
  el('percent').textContent = el('opacity').value+'%';
}
el('opacity').oninput = opacity;
el('opacity').onchange = () => {
  try { localStorage.setItem('same-frame.opacity',el('opacity').value); } catch { notify('failed'); }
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
  el('hint').textContent = mismatch ? t.rotate : hint ? t[hint] : temporary ? t.volatile : ready && reference ? t.align : '';
}
function fit() {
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
    status = error.name === 'NotAllowedError' ? 'denied' : 'unavailable';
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
    // Start the write, but don't wait for IndexedDB before using the shutter gesture.
    const writing = persist(photo);
    if (saveMode === 'each' && epoch === generation && !document.hidden) {
      await Promise.all([writing,promptSave([photo],writing)]);
    } else await writing;
  } catch { notify('failed'); }
  finally { busy = false; render(); }
};

function fileOf(photo) {
  return new File([photo.blob],'same-frame-'+photo.id+'.jpg',{type:'image/jpeg'});
}
function supportsFiles(files) {
  try { return !!navigator.share && !!navigator.canShare?.({files}); }
  catch { return false; }
}
async function promptSave(shots,writing) {
  try {
    const files = shots.map(fileOf);
    if (supportsFiles(files)) {
      await navigator.share({files});
      return; // The OS does not report whether the user saved a copy.
    }
  } catch (error) {
    if (error.name === 'AbortError') return;
  }
  // Permission expired or this browser cannot share these files. Keep the selection.
  await writing;
  openAlbum(shots,t.shareFallback);
}
const chosen = ()=>photos.filter(p=>selected.has(p.id));
function controls() {
  el('all').textContent = selected.size === photos.length ? t.none : t.all;
  el('selected').textContent = selected.size+' / '+photos.length;
  for (const key of ['save','remove','share']) el(key).disabled = !selected.size || exporting;
  el('all').disabled = exporting;
  el('save').textContent = t.save+(selected.size > 1 ? ' · ZIP' : '');
  el('share').hidden = selected.size ? !supportsFiles(chosen().map(fileOf)) : !navigator.share || !navigator.canShare;
}
function tiles() {
  el('photos').replaceChildren();
  for (const [i,photo] of photos.entries()) {
    const item = document.createElement('div');
    item.className = 'tile';
    const button = document.createElement('button');
    const image = new Image();
    image.setAttribute('src',photo.thumb);
    image.alt = t.album+' '+(i+1);
    button.append(image);
    button.onclick = ()=>{
      el('size').textContent = photo.width+' × '+photo.height;
      el('full').setAttribute('src',URL.createObjectURL(photo.blob));
      el('viewer').showModal();
    };
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = selected.has(photo.id);
    box.setAttribute('aria-label',image.alt);
    box.onchange = ()=>{
      if (box.checked) selected.add(photo.id); else selected.delete(photo.id);
      controls();
    };
    label.append(box);
    item.append(button,label);
    el('photos').prepend(item);
  }
  controls();
}
el('viewer').onclose = ()=>{
  if (el('full').src?.startsWith('blob:')) URL.revokeObjectURL(el('full').src);
  el('full').removeAttribute('src');
};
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
  if (selected.size === photos.length) selected.clear();
  else for (const p of photos) selected.add(p.id);
  tiles();
};
el('remove').onclick = async ()=>{
  if (!selected.size || !confirm(t.confirm+' ('+selected.size+')')) return;
  const deleting = chosen();
  exporting = true; controls();
  try {
    if (deleting.some(p=>!p.memory)) await transaction('readwrite',store=>{
      for (const p of deleting) if (!p.memory) store.delete(p.id);
    });
    for (const photo of deleting) {
      photos.splice(photos.indexOf(photo),1);
      if (photo.id === reference?.id) clearGuide();
    }
    selected.clear();
    showLast();
    if (!photos.length) album.close();
    else tiles();
  } catch { el('notice').textContent = t.failed; }
  finally { exporting=false; controls(); }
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
function exportShots(share) {
  return async ()=>{
    if (exporting || !selected.size) return;
    exporting=true; controls();
    el('notice').textContent = '';
    try {
      const files = chosen().map(fileOf);
      if (share) await navigator.share({files});
      else {
        const blob = files.length === 1 ? files[0] : await pack(files);
        const path = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href',path);
        link.download = blob.name || 'same-frame-'+Date.now()+'.zip';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(()=>URL.revokeObjectURL(path),60000);
      }
    } catch(error) { if (error.name !== 'AbortError') el('notice').textContent = t.failed; }
    finally { exporting=false; controls(); }
  };
}
el('save').onclick = exportShots(false);
el('share').onclick = exportShots(true);
translate();
restore();
start();
