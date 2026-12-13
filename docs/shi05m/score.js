'use strict';
const audio = document.querySelector('audio');
const jump = document.querySelector('#jump');
const statusLine = document.querySelector('#status');
const chooser = document.querySelector('#piece');
const pieces = {
  shi05m: {performance:'Shi05M', directory:'./', hasMetrics:false},
  teo06m: {performance:'Teo06M', directory:'teo06m/', hasMetrics:true},
  lintao04: {performance:'LinTao04', directory:'lintao04/', fitRows:true, hasMetrics:true, split:'测试集', m2stName:'M2ST 作者版'},
  albright04: {performance:'Albright04', directory:'albright04/', hasMetrics:true, split:'训练集', m2stName:'M2ST 作者版'}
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
  location.assign(url);
};
document.querySelector('#results').hidden = !piece.hasMetrics;
document.querySelector('#recording').textContent = [piece.performance, '演奏 MIDI', piece.split].filter(Boolean).join(' · ');
document.querySelector('#metrics-title').textContent = [piece.performance, piece.split, '整曲评测'].filter(Boolean).join(' · ');
document.querySelector('#parser-note').hidden = chooser.value !== 'albright04';
document.querySelector('#metrics-data').href = directory + 'metrics.json';
document.title = chooser.selectedOptions[0].text + ' · 四谱同步对照';
audio.src = directory + 'performance.m4a';
const scores = document.querySelector('#scores');
const zoom = document.querySelector('#zoom');
const header = document.querySelector('header');
function fit() {
  const available = Math.max(320, window.innerHeight - header.offsetHeight - statusLine.offsetHeight - 2);
  scores.style.height = Math.floor(available * Number(zoom.value)) + 'px';
}
zoom.onchange = fit;
window.addEventListener('resize', fit);
const chromeSize = new ResizeObserver(fit);
chromeSize.observe(header);
chromeSize.observe(statusLine);
fit();
const lanes = [];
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
  for (const lane of lanes) {
    const now = position(playingRun(lane), audio.currentTime, 0);
    lane.shift = lane.window.clientWidth * .2 - now.value * lane.pixels;
    lane.img.style.transform = 'translate('+lane.shift+'px,-50%)';
    if (lane.bar !== now.bar) {
      lane.label.textContent = now.bar === 0 ? '弱起' : '第 '+now.bar+' 小节';
      lane.bar = now.bar;
      if (lane.id === 'gt') jump.value = String(now.bar);
    }
  }
}
function layout() {
  const sharedScale = Math.min(...lanes.map(l => l.window.clientHeight/l.height));
  for (const l of lanes) {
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
audio.addEventListener('play', () => {cancelAnimationFrame(frame);tick();});
for (const event of ['seeked','seeking','timeupdate','pause','ended']) audio.addEventListener(event,paint);
document.querySelector('#speed').onchange = e => {audio.playbackRate=Number(e.target.value);};
audio.addEventListener('error', () => {statusLine.textContent='演奏音轨载入失败，请刷新重试。';});
async function load() {
  const response = await fetch(directory + 'timing.json');
  if (!response.ok) throw Error('timing');
  const timing = await response.json();
  const names = {gt:'参考谱',new:piece.hasMetrics ? 'GPT 6.3 Astra' : '新模型',duet:'DuET',m2st:piece.m2stName || 'M2ST'};
  for (const [id,title] of Object.entries(names)) {
    const row = document.querySelector('#lane').content.firstElementChild.cloneNode(true);
    row.querySelector('h2').textContent=title;
    if (piece.fitRows) row.querySelector('h2').style.textWrap='balance';
    const view=row.querySelector('.window'), img=view.querySelector('img');
    img.src=directory+id+'.svg'; img.alt=title+'全曲乐谱';
    const lane={id,...timing[id],img,window:view,label:row.querySelector('.bar')};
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
  if (piece.fitRows) {
    scores.style.gridTemplateRows = lanes.map(l => 'minmax(0,' + (l.height / 1000) + 'fr)').join(' ');
  }
  const starts = new Map();
  for (const [t,,bar] of timing.gt.points) if (!starts.has(bar)) starts.set(bar,t);
  jump.replaceChildren(...Array.from(starts.keys(),b=>new Option(String(b),String(b))));
  jump.onchange=()=>{audio.currentTime=starts.get(Number(jump.value));paint();};
  new ResizeObserver(layout).observe(document.querySelector('main'));
  await Promise.all(lanes.map(l=>l.img.decode()));
  layout(); jump.disabled=false;
  if (!audio.error && chooser.value === 'lintao04') {
    statusLine.textContent='首音在 0:06。点击任一行可跳转。DuET 把部分后续音写在较早的小节，播放到 5:49、7:58 和 8:16 附近时，该行会回跳。';
  } else if (!audio.error) statusLine.textContent='金线跟随同一段演奏。点击任一行可跳转。音符之间的位置按时间插值，尾音停在最后一次击键。';
}
load().catch(()=>{statusLine.textContent='谱面或对齐数据载入失败，请刷新重试。';});

const resultsButton = document.querySelector('#results');
resultsButton.onclick = async () => {
  const body = document.querySelector('#tables');
  document.querySelector('#metrics').showModal();
  if (body.querySelector('table')) return;
  body.textContent = '正在载入…';
  try {
    const response = await fetch(directory + 'metrics.json');
    if (!response.ok) throw Error('metrics');
    const {systems} = await response.json();
    const groups = [
      ['MUSTER', 'muster', ['PitchER','MissRate','ExtraRate','OnsetER','OffsetER','MeanER']],
      ['ScoreSimilarity', 'score_similarity', ['NoteDeletion','NoteInsertion','NoteDuration','NoteSpelling','StaffAssignment','StemDirection','Beams','Clef','KeySignature','TimeSignature','Voice','Tie']]
    ];
    body.replaceChildren();
    for (const [title, family, keys] of groups) {
      const table = document.createElement('table');
      table.createCaption().textContent = title;
      const header = table.createTHead().insertRow();
      for (const label of ['误差率（%）','GPT 6.3 Astra','DuET','M2ST']) {
        const cell = document.createElement('th');cell.scope = 'col';cell.textContent=label;header.append(cell);
      }
      const tbody=table.createTBody();
      for (const key of keys) {
        const row=tbody.insertRow();
        const name=document.createElement('th');name.scope='row';name.textContent=key;row.append(name);
        for (const id of ['astra','duet','m2st']) {
          const value=systems[id][family][key];
          row.insertCell().textContent=value==null ? '—' : (value*(family==='muster'?1:100)).toFixed(2);
        }
      }
      body.append(table);
    }
  } catch {
    body.textContent='评测数据载入失败。请使用下方的完整数据链接。';
  }
};
