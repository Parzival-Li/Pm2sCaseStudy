'use strict';
const audio = document.querySelector('audio');
const jump = document.querySelector('#jump');
const statusLine = document.querySelector('#status');
const chooser = document.querySelector('#piece');
const pieces = {
  shilyaev03: {performance:'Shilyaev03', directory:'shilyaev03/', hasMetrics:true, split:'Test set · Batch predictions', astraBatch:true},
  shi05m: {performance:'Shi05M', directory:'./', hasMetrics:true, split:'Test set'},
  teo06m: {performance:'Teo06M', directory:'teo06m/', hasMetrics:true, split:'Test set'},
  lintao04: {performance:'LinTao04', directory:'lintao04/', fitRows:true, hasMetrics:true, split:'Test set', m2stName:'M2ST (original)'},
  albright04: {performance:'Albright04', directory:'albright04/', hasMetrics:true, split:'Training set', m2stName:'M2ST (original)'}
};
const pageURL = new URL(location.href);
if (pageURL.searchParams.get('piece') === 'jia06m') {
  pageURL.searchParams.set('piece', 'lintao04');
  history.replaceState(null, '', pageURL);
}
const requested = pageURL.searchParams.get('piece');
chooser.value = Object.hasOwn(pieces, requested) ? requested : 'shi05m';
const piece = pieces[chooser.value];
const directory = piece.directory;
chooser.onchange = () => {
  const url = new URL(location.href);
  url.searchParams.set('piece', chooser.value);
  if (pieces[chooser.value].astraBatch && url.searchParams.has('models')) {
    const subset = url.searchParams.get('models').split(',').filter(v => ['t13','t13engraving','astra','astrav2','none'].includes(v));
    if (subset.length) url.searchParams.set('models',subset.join(','));
    else url.searchParams.delete('models');
  }
  url.searchParams.delete('example');
  location.assign(url);
};
const resultsButton = document.querySelector('#results');
const models = document.querySelector('#models');
const checks = Array.from(models.querySelectorAll('input'));
const variants = ['t13','t13engraving'];
const experiment = document.querySelector('#ablation-dialog');
const opener = document.querySelector('#ablation-open');
opener.disabled = true;
opener.onclick = () => experiment.showModal();
const requestedModels = pageURL.searchParams.get('models')?.split(',');
if (piece.astraBatch) {
  const options = ['t13','t13engraving','astra','astrav2'];
  document.querySelector('#batch-note').hidden = false;
  const valid = requestedModels?.some(id => options.includes(id) || id === 'none');
  for (const box of checks) {
    const available=options.includes(box.value);
    box.parentElement.hidden = !available;
    box.defaultChecked = available;
    box.checked = available && (!valid || requestedModels.includes(box.value));
  }
  const mix=experiment.querySelector('[data-pick="t13,t13engraving,astra,duet"]');
  mix.dataset.pick=options.join(',');
  mix.textContent='Include both Astra scores';
  experiment.querySelector('[data-pick="newlight,t13,t13engraving"]').hidden=true;
} else if (requestedModels && (requestedModels.includes('none') || checks.some(c=>requestedModels.includes(c.value)))) {
  for (const input of checks) input.checked = requestedModels.includes(input.value);
}
function selectedModels() {
  return checks.filter(input => input.checked && !input.parentElement.hidden).map(input => input.value);
}
document.querySelector('#recording').textContent = [piece.performance, 'Performance MIDI', piece.split].filter(Boolean).join(' · ');
document.querySelector('#metrics-title').textContent = [piece.performance, piece.split, 'Full-piece metrics'].filter(Boolean).join(' · ');
document.querySelector('#parser-note').hidden = chooser.value !== 'albright04';
document.querySelector('#metrics-data').href = directory + 'metrics.json?v=14';
document.title = chooser.selectedOptions[0].text + ' · Astra Prediction Cases';
audio.src = directory + 'performance.m4a';
const scores = document.querySelector('#scores');
const zoom = document.querySelector('#zoom');
const header = document.querySelector('header');
function fit() {
  const available = Math.max(320, (1 + selectedModels().length) * 140, window.innerHeight - header.offsetHeight - statusLine.offsetHeight - 2);
  scores.style.height = Math.floor(available * Number(zoom.value)) + 'px';
}
zoom.onchange = fit;
window.addEventListener('resize', fit);
const chromeSize = new ResizeObserver(fit);
chromeSize.observe(header);
chromeSize.observe(statusLine);
fit();
const lanes = [];
let visibleLanes = [];
let ready = false;
function filterScores() {
  const selected = selectedModels();
  resultsButton.hidden = !lanes.length || !piece.hasMetrics || !selected.length;
  document.querySelector('#duet-note').hidden = !selected.includes('duet');
  document.querySelector('#version-note').hidden = chooser.value !== 'teo06m' || !selected.includes('astra');
  for (const lane of lanes) {
    lane.row.hidden = lane.id !== 'gt' && !selected.includes(lane.id === 'new' ? 'astra' : lane.id);
  }
  visibleLanes = lanes.filter(l => !l.row.hidden);
  // Each full score can be several megabytes. Fetch hidden alternatives on demand.
  for (const lane of visibleLanes) {
    if (!lane.img.hasAttribute('src')) lane.img.src = directory + lane.id + '.svg' + (lane.id === 't13engraving' ? '?v=14' : '');
  }
  scores.style.gridTemplateRows = visibleLanes.map(l =>
    'minmax(0,' + (piece.fitRows ? l.height / 1000 : 1) + 'fr)').join(' ');
  if (ready && !audio.error) {
    const missingStart = visibleLanes.filter(l => l.id !== 'gt' && l.points[0][0] > .64);
    const note = chooser.value === 'lintao04' ? 'The first note sounds at 0:06. ' :
      chooser.value === 'shi05m' && missingStart.length
        ? missingStart.map(l => l.row.querySelector('h2').textContent).join(', ') + (missingStart.length === 1 ? ' starts' : ' start') + ' after the first keystroke at 0.50 s. ' : '';
    const detail = piece.astraBatch
      ? 'The reference repeats bars 49–56. Each prediction keeps its own bar numbers.'
      : piece.fitRows && selected.includes('duet')
      ? 'DuET places some later notes in earlier bars, so its score jumps back near 5:49, 7:58 and 8:16.'
      : 'The score scrolls between notes and stops at the last keystroke.';
    statusLine.textContent = note + 'Click any score to jump to that point. ' + detail;
  }
  fit();
  layout();
}
models.onchange = () => {
  const url = new URL(location.href);
  const selected = selectedModels();
  url.searchParams.delete('example');
  url.searchParams.delete('view');
  if (checks.every(input => input.checked === input.defaultChecked)) url.searchParams.delete('models');
  else url.searchParams.set('models', selected.join(',') || 'none');
  history.replaceState(null, '', url);
  filterScores();
};
for (const opt of experiment.querySelectorAll('[data-pick]')) {
  opt.onclick = () => {
    const selection = opt.dataset.pick.split(',');
    for (const box of checks) box.checked = opt.dataset.pick === 'default'
      ? box.defaultChecked : selection.includes(box.value);
    experiment.close();
    models.onchange();
  };
}
let frame = 0;
function lowerBound(points, value, column) {
  let left = 0, right = points.length;
  while (left < right) {
    const mid = (left + right) >>> 1;
    if (points[mid][column] < value) left = mid + 1;
    else right = mid;
  }
  return left;
}
function position(points, value, column) {
  const next = lowerBound(points, value, column);
  const b = points[Math.min(next, points.length - 1)];
  const a = points[Math.max(0, next - 1)];
  const f = a === b ? 0 : (value - a[column]) / (b[column] - a[column]);
  return {value:a[1-column] + f * (b[1-column]-a[1-column]), bar:f >= 1 ? b[2] : a[2]};
}
// In the readable DuET score, separate passages can share a range of bars.
// Interpolate only within the current passage, never across a jump.
function playingRun(lane) {
  for (let i = lane.runs.length - 1; i > 0; i--) {
    if (lane.runs[i][0][0] <= audio.currentTime) return lane.runs[i];
  }
  return lane.runs[0];
}
function seekTime(lane,x) {
  const active = playingRun(lane);
  const distance = r => Math.max(0, r[0][1]-x, x-r[r.length-1][1]);
  let best = active;
  for (const r of lane.runs) {
    if (distance(r) < distance(best)) best = r;
  }
  return position(best,x,1).value;
}
function paint() {
  for (const lane of visibleLanes) {
    const now = position(playingRun(lane), audio.currentTime, 0);
    lane.shift = lane.window.clientWidth * .2 - now.value * lane.pixels;
    lane.img.style.transform = 'translate('+lane.shift+'px,-50%)';
    if (lane.bar !== now.bar) {
      lane.label.textContent = now.bar === 0 ? 'Pickup' : 'Bar '+now.bar;
      lane.bar = now.bar;
      if (lane.id === 'gt') jump.value = String(now.bar);
    }
  }
}
function layout() {
  if (!visibleLanes.length) return;
  const sharedScale = Math.min(...visibleLanes.map(l => l.window.clientHeight/l.height));
  for (const l of visibleLanes) {
    // The Chopin reference has unusually wide vertical gaps between staves.
    const scale = piece.fitRows ? l.window.clientHeight/l.height : sharedScale;
    l.pixels = l.width * scale;
    l.img.style.width = l.pixels+'px';
    l.img.style.height = (l.height*scale)+'px';
  }
  paint();
}
function tick() {
  paint();
  if (!audio.paused && !audio.ended) frame = requestAnimationFrame(tick);
}
filterScores();
audio.addEventListener('play', () => {cancelAnimationFrame(frame);tick();});
for (const event of ['seeked','seeking','timeupdate','pause','ended']) audio.addEventListener(event,paint);
document.querySelector('#speed').onchange = e => {audio.playbackRate=Number(e.target.value);};
audio.addEventListener('error', () => {statusLine.textContent='Could not load the performance audio. Reload the page to try again.';});
async function load() {
  const response = await fetch(directory + 'timing.json?v=14');
  if (!response.ok) throw Error('timing');
  const timing = await response.json();
  const complete = variants.every(id => timing[id]?.points?.length);
  for (const box of checks) {
    if (variants.includes(box.value)) {
      box.parentElement.hidden = !complete;
      if (!complete) box.checked = false;
    }
  }
  if (!piece.astraBatch && requestedModels && !complete && requestedModels.some(id => variants.includes(id))) {
    checks.find(input => input.value === 'newlight').checked = true;
  }
  document.querySelector('#ab-actions').hidden = !complete;
  document.querySelector('#ab-piece').textContent = complete
    ? piece.performance + ' · ' + piece.split + (piece.split === 'Training set' ? ' · Excluded from the test averages' : '')
    : 'The table summarizes the full test set. Individual engraving scores for ' + piece.performance + ' are unavailable.';
  const examples=document.querySelector('#ab-examples');
  const caseByName=Object.create(null);
  function jumpToExample(ex) {
    audio.pause();
    const move=()=>{audio.currentTime=ex.time;paint();};
    if(audio.readyState>=1) move();
    else audio.addEventListener('loadedmetadata',move,{once:true});
  }
  for(const ex of timing.t13engraving?.examples || []) {
    const id=ex.title.split(' · ').pop().toLowerCase().replaceAll(' ','-');
    caseByName[id]=ex;
    const btn=document.createElement('button');
    btn.type='button';
    const label=document.createElement('b');
    const tenth=Math.round(ex.time*10);
    const stamp=Math.floor(tenth/600)+':'+((tenth%600)/10).toFixed(1).padStart(4,'0');
    label.textContent=ex.title+' · '+stamp+' · '+(ex.ref===0?'Ref. pickup':'Ref. bar '+ex.ref);
    const note=document.createElement('span');
    note.textContent=ex.detail;
    btn.append(label,note);
    btn.onclick=()=>{
      for (const box of checks) box.checked=variants.includes(box.value);
      experiment.close();
      models.onchange();
      const target=new URL(location.href);
      target.searchParams.set('example',id);
      history.replaceState(null,'',target);
      jumpToExample(ex);
    };
    examples.append(btn);
  }
  document.querySelector('#ab-cases').hidden=!examples.childElementCount;
  const notation=document.querySelector('#notation tbody');
  if(complete) {
    getMetrics().then(data=>{
      for(const id of variants){
        const d=data[id].notation;
        const row=notation.insertRow();
        const th=document.createElement('th');
        th.scope='row'; th.textContent=id==='t13'?'T13':'T13 engraving'; row.append(th);
        for(const v of [d.splitbar,d.flags+' / '+d.short,d.clef,d.slur]) row.insertCell().textContent=v;
      }
    }).catch(()=>{notation.insertRow().insertCell().textContent='Could not load this recording.';});
  }
  const names = {gt:'Reference',newlight:'new model light',t13:'T13',t13engraving:'T13 engraving',new:'GPT 6.3 Astra',astrav2:'Astra 6.3 v2',duet:'DuET',m2st:piece.m2stName || 'M2ST'};
  for (const [id,title] of Object.entries(names)) {
    if (!timing[id] || (!complete && variants.includes(id))) continue;
    const row = document.querySelector('#lane').content.firstElementChild.cloneNode(true);
    row.querySelector('h2').textContent=title;
    if ((piece.astraBatch && id === 'new') || id === 'astrav2' || id === 'newlight' || variants.includes(id)) {
      const fileId = id === 'new' ? 'astra' : id;
      const link = document.createElement('a');
      link.className = 'xml-file';
      link.href = directory + fileId + '.musicxml' + (fileId === 't13engraving' ? '?v=14' : '');
      link.download = piece.performance + '-' + (id === 'astrav2' ? 'astra-6.3-v2' : fileId) + '.musicxml';
      link.textContent = 'MusicXML ↓';
      link.setAttribute('aria-label', 'Download ' + title + ' MusicXML for ' + piece.performance);
      row.querySelector('.label').append(link);
    }
    if (piece.fitRows) row.querySelector('h2').style.textWrap='balance';
    const view=row.querySelector('.window'), img=view.querySelector('img');
    img.alt=title+' full score';
    img.onerror=()=>{statusLine.textContent='Could not load the '+title+' score. Reload the page to try again.';};
    const lane={id,row,...timing[id],img,window:view,label:row.querySelector('.bar')};
    let start = 0;
    lane.runs = (lane.runLengths || [lane.points.length]).map(length => {
      const run = lane.points.slice(start, start + length);
      start += length;
      return run;
    });
    lanes.push(lane);
    view.onclick=e=>{
      const x=(e.clientX-view.getBoundingClientRect().left-lane.shift)/lane.pixels;
      audio.currentTime=seekTime(lane,x);
      paint();
    };
    document.querySelector('main').append(row);
  }
  filterScores();
  const starts = new Map();
  for (const [t,,bar] of timing.gt.points) if (!starts.has(bar)) starts.set(bar,t);
  jump.replaceChildren(...Array.from(starts.keys(),b=>new Option(String(b),String(b))));
  jump.onchange=()=>{audio.currentTime=starts.get(Number(jump.value));paint();};
  new ResizeObserver(layout).observe(document.querySelector('main'));
  await Promise.all(visibleLanes.map(l=>l.img.decode()));
  ready = true;
  filterScores();
  jump.disabled = false;
  const example = pageURL.searchParams.get('example');
  if (example==='t13' && timing.t13?.example) jumpToExample(timing.t13.example);
  if (Object.hasOwn(caseByName,example)) jumpToExample(caseByName[example]);
  opener.disabled = false;
  if (['ablations','engraving'].includes(pageURL.searchParams.get('view')) && !experiment.open) experiment.showModal();
}
load().catch(()=>{statusLine.textContent='Could not load the scores or timing data. Reload the page to try again.';});

let metricSystems, metricRequest;
function getMetrics() {
  if(!metricRequest) metricRequest=fetch(directory+'metrics.json?v=14').then(response=>{
    if(!response.ok) throw Error('metrics');
    return response.json();
  }).then(json=>metricSystems=json.systems).catch(error=>{metricRequest=null;throw error;});
  return metricRequest;
}
resultsButton.onclick = async () => {
  const body = document.querySelector('#tables');
  document.querySelector('#metrics').showModal();
  const selected = selectedModels();
  body.textContent = 'Loading…';
  try {
    await getMetrics();
    const groups = [
      ['MUSTER', 'muster', ['PitchER','MissRate','ExtraRate','OnsetER','OffsetER','MeanER']],
      ['ScoreSimilarity', 'score_similarity', ['NoteDeletion','NoteInsertion','NoteDuration','NoteSpelling','StaffAssignment','StemDirection','Beams','Clef','KeySignature','TimeSignature','Voice','Tie']],
      ['ScoreSimilarity · notation marks', 'score_similarity', ['TrillF1','GraceF1','StaccatoF1']]
    ];
    body.replaceChildren();
    for (const [title, family, keys] of groups) {
      const table = document.createElement('table');
      table.createCaption().textContent = title;
      const header = table.createTHead().insertRow();
      const labels = checks.filter(input => input.checked).map(input => input.parentElement.textContent);
      const isF1 = keys[0].endsWith('F1');
      for (const label of [isF1 ? 'F1 (%) ↑' : 'Error rate (%) ↓', ...labels]) {
        const cell = document.createElement('th');cell.scope = 'col';cell.textContent=label;header.append(cell);
      }
      const tbody=table.createTBody();
      for (const key of keys) {
        const row=tbody.insertRow();
        const name=document.createElement('th');name.scope='row';name.textContent=key;row.append(name);
        for (const id of selected) {
          const data = metricSystems[id][family];
          let value = data[key];
          if (isF1) {
            const mark = key.slice(0,-2);
            const hit = data[mark+'TP'];
            const denom = 2*hit + data[mark+'FP'] + data[mark+'FN'];
            if (Number.isFinite(denom)) value = denom ? 2*hit/denom : null;
          }
          row.insertCell().textContent=value==null ? '—' : (value*(family==='muster'?1:100)).toFixed(2);
        }
      }
      body.append(table);
    }
  } catch {
    body.textContent='Could not load the metrics. Use the link below to open the full results.';
  }
};


