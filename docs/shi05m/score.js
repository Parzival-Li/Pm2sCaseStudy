'use strict';
const audio = document.querySelector('audio');
const jump = document.querySelector('#jump');
const statusLine = document.querySelector('#status');
const chooser = document.querySelector('#piece');
const pieces = {
  shi05m: {performance:'Shi05M', directory:'./', hasMetrics:false},
  teo06m: {performance:'Teo06M', directory:'teo06m/', hasMetrics:true},
  jia06m: {performance:'JIA06M', directory:'jia06m/', fitRows:true, hasMetrics:true, split:'测试集', m2stName:'M2ST 作者版'},
  albright04: {performance:'Albright04', directory:'albright04/', hasMetrics:true, split:'训练集', m2stName:'M2ST 作者版'}
};
const requested = new URLSearchParams(location.search).get('piece');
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
function paint() {
  for (const lane of lanes) {
    const now = position(lane.points, audio.currentTime, 0);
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
  const names = {gt:'参考谱',m2st:piece.m2stName || 'M2ST',duet:'DuET',new:piece.hasMetrics ? 'GPT 6.3 Astra' : '新模型'};
  for (const [id,title] of Object.entries(names)) {
    const row = document.querySelector('#lane').content.firstElementChild.cloneNode(true);
    row.querySelector('h2').textContent=title;
    if (piece.fitRows) row.querySelector('h2').style.textWrap='balance';
    const view=row.querySelector('.window'), img=view.querySelector('img');
    img.src=directory+id+'.svg'; img.alt=title+'全曲乐谱';
    const lane={id,...timing[id],img,window:view,label:row.querySelector('.bar')};
    lanes.push(lane);
    view.onclick=e=>{
      const x=(e.clientX-view.getBoundingClientRect().left-lane.shift)/lane.pixels;
      audio.currentTime=position(lane.points,x,1).value;
      paint();
    };
    document.querySelector('main').append(row);
  }
  const starts = new Map();
  for (const [t,,bar] of timing.gt.points) if (!starts.has(bar)) starts.set(bar,t);
  jump.replaceChildren(...Array.from(starts.keys(),b=>new Option(String(b),String(b))));
  jump.onchange=()=>{audio.currentTime=starts.get(Number(jump.value));paint();};
  new ResizeObserver(layout).observe(document.querySelector('main'));
  await Promise.all(lanes.map(l=>l.img.decode()));
  layout(); jump.disabled=false;
  if (!audio.error && chooser.value === 'jia06m') {
    statusLine.textContent='点击任一行可跳转。四行跟随同一演奏，各自显示谱面小节号。约 5:52 处，DuET 原谱有连续延音和空小节，光标会快速跨过。';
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
      for (const label of ['误差率（%）','M2ST','DuET','GPT 6.3 Astra']) {
        const cell = document.createElement('th');cell.scope = 'col';cell.textContent=label;header.append(cell);
      }
      const tbody=table.createTBody();
      for (const key of keys) {
        const row=tbody.insertRow();
        const name=document.createElement('th');name.scope='row';name.textContent=key;row.append(name);
        for (const id of ['m2st','duet','astra']) {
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
