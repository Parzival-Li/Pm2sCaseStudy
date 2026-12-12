'use strict';
const audio = document.querySelector('audio');
const jump = document.querySelector('#jump');
const statusLine = document.querySelector('#status');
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
  const scale = Math.min(...lanes.map(l => l.window.clientHeight/l.height));
  for (const l of lanes) {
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
  const response = await fetch('timing.json');
  if (!response.ok) throw Error('timing');
  const timing = await response.json();
  const names = {gt:'参考谱',new:'新模型',m2st:'M2ST',duet:'DuET'};
  for (const [id,title] of Object.entries(names)) {
    const row = document.querySelector('#lane').content.firstElementChild.cloneNode(true);
    row.querySelector('h2').textContent=title;
    const view=row.querySelector('.window'), img=view.querySelector('img');
    img.src=id+'.svg'; img.alt=title+'全曲乐谱';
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
  if (!audio.error) statusLine.textContent='金线跟随同一段演奏。点击任一行可跳转。音符之间的位置按时间插值，尾音停在最后一次击键。';
}
load().catch(()=>{statusLine.textContent='谱面或对齐数据载入失败，请刷新重试。';});
