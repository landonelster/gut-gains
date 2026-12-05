/* Gut & Gains app logic */
{
const {CATS, IC, cat, R, EX, PROG} = window.GG;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const EQ = {stove:'Stovetop',oven:'Oven',airfryer:'Air fryer',blender:'Blender',micro:'Microwave'};
const TIMES = [[10,'10 min'],[20,'20 min'],[30,'30 min'],[45,'45 min+']];
const GUT = [['bloat','Bloating / gas'],['low','I eat little fibre now'],['irreg','Irregular / constipated'],['fine','Gut feels fine']];
const AV = [['meat','Meat'],['fish','Fish & seafood'],['lactose','Lactose'],['gluten','Gluten'],['soy','Soy'],['egg','Eggs'],['nuts','Nuts']];
const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const SLOTS = ['Breakfast','Lunch','Dinner','Snack'];
const SLOTKIND = {Breakfast:'b',Lunch:'m',Dinner:'m',Snack:'s','Protein top-up':'s'};
const pad = n => String(n).padStart(2,'0');
const dk = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const now = () => new Date();
const todayKey = () => dk(now());
const todayIdx = () => (now().getDay()+6)%7;
const weekKey = () => {const d=now();d.setDate(d.getDate()-todayIdx());return dk(d)};
const weekDates = () => {const d=now();d.setDate(d.getDate()-todayIdx());return DAYS.map((_,i)=>{const x=new Date(d);x.setDate(d.getDate()+i);return dk(x)})};

/* ---------------- state ---------------- */
const DEF = {sex:'m',age:24,wt:75,ht:178,act:'1.55',mealsN:'4',eq:['stove','oven','micro','blender','airfryer'],time:30,gut:['low'],av:[],
 have:['Rolled oats','Eggs','Olive oil','Spices','Garlic','Onion','Greek yogurt','Spinach','Banana','Frozen berries','Peanut butter','Soy sauce','Chicken breast','White rice','Protein powder','Black beans (can)','Honey'],
 swaps:{},done:[],day:null,units:'imperial',xp:0,log:{},cooks:0,preps:0,wlog:[],pr:{},prs:0,badges:[],gear:'gym',prog:'fb3',wnext:0,cur:null,boss:{},bestStreak:0,maxPlants:0,perfect:0,
 prep:{on:true,start:0,days:4,slots:['Lunch','Dinner'],v:2,picks:{}},shopMode:'week'};
let S;
try { S = Object.assign({}, DEF, JSON.parse(localStorage.getItem('gg2') || '{}')); } catch (e) { S = Object.assign({}, DEF); }
if (window.claude?.hot?.data && window.claude.hot.data.xp != null) S = Object.assign({}, DEF, window.claude.hot.data);
window.claude?.hot?.snapshot?.(() => S);
const save = () => { try { localStorage.setItem('gg2', JSON.stringify(S)); } catch (e) {} };
if (S.day == null) S.day = todayIdx();
const L = (d = todayKey()) => (S.log[d] = S.log[d] || {eaten:[],ateXp:[],extraP:0,water:0,ferm:0,walk:0,workout:0,q:[]});

/* ---------------- units & targets ---------------- */
const imp = () => S.units === 'imperial';
const LU = () => imp() ? 'lb' : 'kg';
const INC = () => imp() ? 5 : 2.5;
function targets() {
  const w = +S.wt || 75, h = +S.ht || 175, a = +S.age || 25;
  const bmr = 10*w + 6.25*h - 5*a + (S.sex === 'm' ? 5 : -161);
  const kcal = Math.round(bmr * (+S.act) * 1.1 / 10) * 10;
  const p = Math.round(w * 1.8);
  const fibFull = Math.round(kcal / 1000 * 14);
  const fib = S.gut.includes('low') ? Math.min(fibFull, 25) : fibFull;
  return {kcal, p, fib, fibFull};
}

/* ---------------- recipes & plan ---------------- */
const byId = id => R.find(r => r.id === id);
function avoidSet() { const a = new Set(S.av); if (S.gut.includes('bloat')) a.add('fodmap'); return a; }
function eligible() { const a = avoidSet(); return R.filter(r => r.e.every(e => S.eq.includes(e)) && !r.t.some(t => a.has(t)) && r.m <= (S.time >= 45 ? 999 : S.time)); }
const haveRatio = r => r.i.filter(x => S.have.includes(x[0])).length / r.i.length;
const score = r => haveRatio(r)*2 + r.pl.length/6 + r.p/50 + (r.fe ? .3 : 0);
const ranked = (kind, el) => el.filter(r => r.s === kind).sort((a, b) => score(b) - score(a));
const prepOk = r => r.kp >= 2 || r.fz;
function prepPicks() {
  const el = eligible().filter(prepOk), used = new Set(), out = {};
  S.prep.slots.forEach(sl => {
    const kind = SLOTKIND[sl];
    let list = ranked(kind, el);
    if (!list.length && kind === 'b') list = ranked('s', el);
    const saved = (S.prep.picks[sl] || []).filter(id => list.some(r => r.id === id));
    const pick = saved.slice(0, S.prep.v);
    for (const r of list) { if (pick.length >= S.prep.v) break; if (!pick.includes(r.id) && !used.has(r.id)) pick.push(r.id); }
    for (const r of list) { if (pick.length >= S.prep.v) break; if (!pick.includes(r.id)) pick.push(r.id); }
    pick.forEach(id => used.add(id));
    out[sl] = {ids: pick, list};
  });
  return out;
}
function prepInfo(dayIdx) { // offset within prep window or -1
  if (!S.prep.on) return -1;
  const k = (dayIdx - S.prep.start + 7) % 7;
  return k < S.prep.days ? k : -1;
}
let PP = {};
function buildWeek() {
  const el = eligible(), T = targets();
  PP = prepPicks();
  const B = ranked('b', el), M = ranked('m', el), Sn = ranked('s', el);
  const B2 = B.length ? B : Sn, Sn2 = Sn.length ? Sn : B;
  return DAYS.map((d, i) => {
    const slots = [['Breakfast', B2, i], ['Lunch', M, i*2], ['Dinner', M, i*2+1]];
    if (S.mealsN === '4') slots.push(['Snack', Sn2, i]);
    const k = prepInfo(i);
    const meals = slots.map(([lab, list, n]) => {
      const key = d + lab;
      if (k >= 0 && S.prep.slots.includes(lab) && PP[lab] && PP[lab].ids.length) {
        const r = byId(PP[lab].ids[k % PP[lab].ids.length]);
        return {lab, key, r, list, prep: k};
      }
      const r0 = list.length ? list[n % list.length] : null;
      const sw = S.swaps[key];
      return {lab, key, r: (sw && list.find(x => x.id === sw)) || r0, list};
    });
    const p = meals.reduce((s, m) => s + (m.r ? m.r.p : 0), 0);
    if (S.mealsN === '3' && p < T.p - 25 && Sn2.length) {
      const key = d + 'Protein top-up', sw = S.swaps[key];
      meals.push({lab:'Protein top-up', key, r: (sw && Sn2.find(x => x.id === sw)) || Sn2[i % Sn2.length], list: Sn2});
    }
    return meals;
  });
}
const storeOf = (r, k) => k < r.kp ? 'fridge' : r.fz ? 'freezer' : 'fresh';

/* ---------------- quantities ---------------- */
function parseQ(q) {
  const m = String(q).match(/^(\d+\/\d+|\d+(?:\.\d+)?)\s*(.*)$/);
  if (!m) return null;
  const n = m[1].includes('/') ? (+m[1].split('/')[0]) / (+m[1].split('/')[1]) : +m[1];
  return {n, u: m[2]};
}
const fmtN = n => { const r = Math.round(n*100)/100; const f = {0.25:'¼',0.5:'½',0.75:'¾',0.33:'⅓',0.67:'⅔'}; const w = Math.floor(r), d = Math.round((r-w)*100)/100; return f[d] ? (w ? w : '') + f[d] : String(r); };
function scaleQ(q, x) { if (x === 1) return q; const p = parseQ(q); return p ? `${fmtN(p.n*x)} ${p.u}`.trim() : `${q} ×${x}`; }
function aggregate(pairs) { // pairs: [recipe, servings]
  const m = {};
  pairs.forEach(([r, x]) => r.i.forEach(([n, q]) => {
    const e = m[n] = m[n] || {u:{}, o:{}, meals:0};
    e.meals += x;
    const p = parseQ(q);
    if (p) e.u[p.u] = (e.u[p.u] || 0) + p.n*x; else e.o[q] = (e.o[q] || 0) + x;
  }));
  Object.values(m).forEach(e => e.txt = Object.entries(e.u).map(([u, n]) => `${fmtN(n)} ${u}`.trim()).concat(Object.entries(e.o).map(([q, n]) => n > 1 ? `${q} ×${n}` : q)).join(' + '));
  return m;
}

/* ---------------- cooking scenes ---------------- */
const flame = (x, y) => `<g class="a-flick"><path d="M${x} ${y}c-10-14 0-22 0-34c4 10 14 16 8 30c-2 4-6 6-8 4z" fill="#ff8a1f"/><path d="M${x+2} ${y}c-4-8 0-12 1-18c3 6 6 10 3 16z" fill="#ffd34d"/></g>`;
const burners = y => `<rect x="40" y="${y}" width="240" height="16" rx="4" fill="var(--steel)"/>`;
const steam = (x, y) => [0,1,2].map(k => `<path class="a-steam" style="animation-delay:${k*.6}s" d="M${x+k*22} ${y}c-8-10 8-16 0-28" fill="none" stroke="var(--mut)" stroke-width="3" stroke-linecap="round" opacity=".6"/>`).join('');
const veg = (x, y, c, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x-r/3}" cy="${y-r/3}" r="${r/3}" fill="#fff" opacity=".25"/>`;
const SC = {
chop:()=>`<ellipse cx="160" cy="168" rx="130" ry="10" fill="#000" opacity=".12"/><rect x="40" y="120" width="240" height="44" rx="10" fill="var(--wood)"/><rect x="40" y="120" width="240" height="8" rx="4" fill="#e2b27c"/><rect x="70" y="96" width="70" height="30" rx="14" fill="#e8742a"/><rect x="74" y="100" width="60" height="6" rx="3" fill="#f6a35c"/>${[0,1,2].map(k=>`<rect class="a-slide" style="animation-delay:${k*.45}s" x="${150+k*6}" y="110" width="12" height="12" rx="3" fill="#e8742a"/>`).join('')}<g class="a-chop"><rect x="120" y="40" width="110" height="34" rx="4" fill="#dfe6e3" stroke="var(--steel)" stroke-width="2"/><rect x="120" y="68" width="110" height="5" fill="#fff" opacity=".6"/><rect x="228" y="46" width="62" height="18" rx="7" fill="#3a2a1e"/></g>`,
saute:()=>`${burners(170)}${flame(130,172)}${flame(160,172)}${flame(190,172)}<path d="M70 128h180c0 22-20 34-40 34h-100c-20 0-40-12-40-34z" fill="#2b3530"/><ellipse cx="160" cy="128" rx="90" ry="12" fill="#3f4b45"/><rect x="248" y="122" width="62" height="10" rx="5" fill="#2b3530"/><g class="a-jig">${veg(125,122,'#2f9a52',9)}${veg(160,118,'#e8742a',8)}${veg(190,122,'#d8b04a',9)}${veg(145,124,'#c0392b',6)}</g>${steam(130,96)}`,
boil:()=>`${burners(176)}${flame(140,178)}${flame(175,178)}<rect x="90" y="80" width="140" height="92" rx="12" fill="var(--steel)"/><rect x="90" y="80" width="140" height="10" fill="#fff" opacity=".25"/><rect x="76" y="92" width="16" height="10" rx="4" fill="var(--steel)"/><rect x="228" y="92" width="16" height="10" rx="4" fill="var(--steel)"/><rect x="98" y="96" width="124" height="70" rx="8" fill="#5aa6d6" opacity=".9"/>${[0,1,2,3,4].map(k=>`<circle class="a-rise" style="animation-delay:${k*.3}s" cx="${110+k*24}" cy="160" r="${4+k%3}" fill="#fff" opacity=".8"/>`).join('')}${steam(128,70)}`,
bake:()=>`<rect x="70" y="40" width="180" height="140" rx="14" fill="#2b3530"/><rect x="82" y="52" width="156" height="14" rx="5" fill="#3f4b45"/>${[0,1,2].map(k=>`<circle cx="${100+k*20}" cy="59" r="4" fill="var(--amb)"/>`).join('')}<rect x="90" y="76" width="140" height="88" rx="8" fill="#ff9b3d" class="a-glow"/><rect x="90" y="76" width="140" height="88" rx="8" fill="none" stroke="#3f4b45" stroke-width="4"/><rect x="102" y="128" width="116" height="8" rx="3" fill="var(--steel)"/>${veg(130,120,'#f08a8a',9)}${veg(160,120,'#2f9a52',8)}${veg(190,121,'#d8b04a',8)}${[0,1,2].map(k=>`<path class="a-wave" d="M${118+k*40} 110q6-8 0-16t0-16" fill="none" stroke="#ffe0a8" stroke-width="3"/>`).join('')}`,
blend:()=>`<rect x="118" y="146" width="84" height="40" rx="10" fill="#2b3530"/><circle cx="160" cy="166" r="7" fill="var(--amb)"/><path d="M118 46h84l-10 100h-64z" fill="#cfe9df" opacity=".55" stroke="var(--steel)" stroke-width="3"/><rect x="114" y="38" width="92" height="12" rx="5" fill="#2b3530"/><clipPath id="jar"><path d="M121 70h78l-8 74h-62z"/></clipPath><g clip-path="url(#jar)"><rect x="110" y="70" width="100" height="80" fill="#7fbf5a"/><g class="a-spin">${veg(145,105,'#f6d365',8)}${veg(175,118,'#2f9a52',7)}${veg(160,95,'#c0392b',6)}${veg(150,130,'#fff',5)}</g></g>`,
mix:()=>`<ellipse cx="160" cy="176" rx="100" ry="8" fill="#000" opacity=".12"/><path d="M60 110h200c0 40-40 64-100 64s-100-24-100-64z" fill="var(--beet)"/><path d="M60 110h200c0 8-2 14-6 20h-188c-4-6-6-12-6-20z" fill="#fff" opacity=".15"/><ellipse cx="160" cy="110" rx="100" ry="14" fill="#f3e3c8"/>${veg(130,108,'#6b4ca5',6)}${veg(185,110,'#c0392b',5)}${veg(160,106,'#d8b04a',4)}<g class="a-stir"><rect x="152" y="30" width="10" height="90" rx="5" fill="var(--wood)"/><ellipse cx="157" cy="116" rx="12" ry="7" fill="var(--wood)"/></g>`,
airfry:()=>`<rect x="88" y="34" width="144" height="146" rx="34" fill="#2b3530"/><rect x="104" y="48" width="112" height="12" rx="6" fill="#3f4b45"/><circle cx="160" cy="54" r="4" fill="var(--amb)"/><rect x="100" y="104" width="120" height="66" rx="14" fill="#3f4b45"/><rect x="146" y="132" width="28" height="12" rx="5" fill="#556259"/>${[0,1,2,3].map(k=>`<path class="a-wave" d="M${112+k*30} 96q8-10 0-20t0-18" fill="none" stroke="#ff9b3d" stroke-width="3"/>`).join('')}`,
micro:()=>`<rect x="50" y="56" width="220" height="120" rx="12" fill="#2b3530"/><rect x="64" y="70" width="150" height="92" rx="6" fill="#ffd58a" class="a-glow"/><rect x="222" y="74" width="36" height="84" rx="6" fill="#3f4b45"/>${[0,1,2].map(k=>`<rect x="230" y="${84+k*14}" width="20" height="8" rx="3" fill="#556259"/>`).join('')}<ellipse cx="139" cy="150" rx="52" ry="7" fill="#e9eef0"/><g class="a-turn"><rect x="120" y="116" width="38" height="34" rx="6" fill="var(--beet)"/><rect x="156" y="124" width="10" height="16" rx="5" fill="none" stroke="var(--beet)" stroke-width="4"/></g>${steam(124,92)}`,
plate:()=>`<ellipse cx="160" cy="172" rx="120" ry="12" fill="#000" opacity=".12"/><path d="M50 124h220c0 28-50 46-110 46s-110-18-110-46z" fill="#f6f6f2"/><ellipse cx="160" cy="124" rx="110" ry="18" fill="#e6ebe7"/><g class="a-drop">${veg(130,118,'#2f9a52',13)}</g><g class="a-drop" style="animation-delay:.5s">${veg(165,114,'#e8742a',12)}</g><g class="a-drop" style="animation-delay:1s">${veg(196,120,'#c0392b',10)}</g><g class="a-drop" style="animation-delay:1.4s">${veg(148,124,'#d8b04a',8)}</g>`,
rest:()=>`<rect x="104" y="58" width="96" height="116" rx="16" fill="#cfe9df" opacity=".6" stroke="var(--steel)" stroke-width="3"/><rect x="98" y="46" width="108" height="18" rx="6" fill="var(--amb)"/><rect x="110" y="96" width="84" height="72" rx="10" fill="#e9dfc8"/>${[0,1,2,3].map(k=>`<circle class="a-rise" style="animation-delay:${k*.5}s;animation-duration:2.6s" cx="${122+k*18}" cy="160" r="3" fill="#fff"/>`).join('')}<circle cx="248" cy="80" r="34" fill="var(--bg)" stroke="var(--ink)" stroke-width="4"/><g class="a-slow"><rect x="246" y="56" width="4" height="26" rx="2" fill="var(--beet)"/></g><circle cx="248" cy="80" r="4" fill="var(--ink)"/>`,
pack:()=>`<rect x="20" y="172" width="280" height="10" rx="4" fill="var(--wood)"/>${[0,1,2].map(k=>{const x=40+k*84;return `<rect x="${x}" y="122" width="72" height="50" rx="8" fill="#e9f0ec" stroke="var(--steel)" stroke-width="2"/>${veg(x+20,148,'#2f9a52',9)}${veg(x+40,152,'#e8742a',8)}${veg(x+56,146,'#d8b04a',7)}<g class="a-drop" style="animation-delay:${k*.6}s"><rect x="${x-3}" y="112" width="78" height="12" rx="5" fill="var(--leaf)"/></g>`}).join('')}`
};
const scene = a => `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${a} diagram">${(SC[a] || SC.plate)()}</svg>`;
const ALAB = {chop:'Prep & chop',saute:'Pan on the stove',boil:'Pot on the stove',bake:'In the oven',blend:'In the blender',mix:'Mix together',airfry:'In the air fryer',micro:'In the microwave',plate:'Serve',rest:'Let it rest',pack:'Pack it up'};
const keyAnim = r => r.st[r.st.length > 2 ? 1 : 0][0];

/* ---------------- exercise figures ---------------- */
const P0 = {H:[100,38],N:[100,56],P:[100,108],K:[101,144],F:[100,180],E:[100,82],W:[102,106]};
const pz = o => { const p = Object.assign({}, P0, o); p.K2 = o.K2 || [p.K[0]-6,p.K[1]]; p.F2 = o.F2 || [p.F[0]-6,p.F[1]]; p.E2 = o.E2 || [p.E[0]-5,p.E[1]]; p.W2 = o.W2 || [p.W[0]-5,p.W[1]]; return p; };
const POSE = {
squat:[pz({E:[86,72],W:[100,58]}),pz({H:[116,82],N:[106,96],P:[76,140],K:[118,146],F:[100,180],E:[92,108],W:[106,96]})],
hinge:[pz({}),pz({H:[150,94],N:[134,100],P:[86,108],K:[96,144],F:[100,180],E:[134,124],W:[132,148]})],
row:[pz({H:[142,74],N:[128,84],P:[86,112],K:[96,146],F:[100,180],E:[128,110],W:[128,134]}),pz({H:[142,74],N:[128,84],P:[86,112],K:[96,146],F:[100,180],E:[104,98],W:[116,118]})],
press:[pz({E:[84,74],W:[90,54]}),pz({E:[94,30],W:[98,6]})],
bench:[pz({H:[48,116],N:[62,120],P:[112,124],K:[146,112],F:[156,180],E:[64,96],W:[64,72]}),pz({H:[48,116],N:[62,120],P:[112,124],K:[146,112],F:[156,180],E:[82,138],W:[66,110]})],
pushup:[pz({H:[42,110],N:[56,118],P:[114,140],K:[146,158],F:[178,178],E:[56,148],W:[56,178]}),pz({H:[42,150],N:[56,156],P:[114,164],K:[146,170],F:[178,178],E:[82,160],W:[56,178]})],
pullup:[pz({H:[100,46],N:[100,62],P:[100,112],K:[104,146],F:[100,176],E:[98,38],W:[100,14]}),pz({H:[100,20],N:[100,38],P:[100,88],K:[104,122],F:[100,152],E:[78,40],W:[96,14]})],
lunge:[pz({K:[110,144],F:[116,180],K2:[94,144],F2:[86,180]}),pz({H:[100,66],N:[100,84],P:[100,136],K:[132,142],F:[132,180],K2:[90,170],F2:[62,178],E:[100,110],W:[102,134]})],
curl:[pz({E:[100,84],W:[100,110]}),pz({E:[100,84],W:[116,64]})],
tri:[pz({E:[104,24],W:[106,2]}),pz({E:[104,24],W:[86,40]})],
bridge:[pz({H:[30,172],N:[46,170],P:[100,174],K:[134,140],F:[150,178],E:[70,176],W:[90,178]}),pz({H:[30,172],N:[46,168],P:[100,140],K:[136,134],F:[150,178],E:[70,176],W:[90,178]})],
plank:[pz({H:[42,140],N:[56,146],P:[112,156],K:[144,164],F:[176,176],E:[56,176],W:[78,176]}),pz({H:[42,138],N:[56,144],P:[112,151],K:[144,162],F:[176,176],E:[56,176],W:[78,176]})],
raise:[pz({E:[104,82],W:[106,106],E2:[96,82],W2:[94,106]}),pz({E:[126,60],W:[150,58],E2:[74,60],W2:[50,58]})]
};
const lerp = (a, b, t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t];
function figSVG(id, t) {
  const ex = EX[id], [A, B] = POSE[ex.pat] || POSE.squat, p = {};
  Object.keys(A).forEach(k => p[k] = lerp(A[k], B[k], t));
  const ln = (a, b, c) => `<polyline points="${a.join(',')} ${b.join(',')}${c ? ' ' + c.join(',') : ''}" fill="none" stroke="${'currentColor'}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`;
  let back = `<g opacity=".4">${ln(p.P,p.K2,p.F2)}${ln(p.N,p.E2,p.W2)}</g>`;
  let prop = '';
  if (ex.pat === 'bench') prop += `<rect x="36" y="128" width="116" height="9" rx="3" fill="var(--steel)"/><rect x="48" y="137" width="6" height="43" fill="var(--steel)"/><rect x="134" y="137" width="6" height="43" fill="var(--steel)"/>`;
  if (ex.pr === 'pullbar' || ex.pat === 'pullup') prop += `<rect x="50" y="10" width="100" height="7" rx="3" fill="var(--steel)"/>`;
  let hand = '';
  if (ex.pr === 'bar') hand = `<circle cx="${p.W[0]}" cy="${p.W[1]}" r="17" fill="var(--beet)" opacity=".85"/><circle cx="${p.W[0]}" cy="${p.W[1]}" r="5" fill="var(--bg)"/>`;
  if (ex.pr === 'db') hand = `<rect x="${p.W[0]-12}" y="${p.W[1]-5}" width="24" height="10" rx="3" fill="var(--beet)"/><rect x="${p.W[0]-14}" y="${p.W[1]-8}" width="6" height="16" rx="2" fill="var(--beet)"/><rect x="${p.W[0]+8}" y="${p.W[1]-8}" width="6" height="16" rx="2" fill="var(--beet)"/>`;
  return `<line x1="0" y1="182" x2="200" y2="182" stroke="var(--line)" stroke-width="3"/>${prop}${back}${ln(p.N,p.P)}${ln(p.P,p.K,p.F)}${ln(p.N,p.E,p.W)}<circle cx="${p.H[0]}" cy="${p.H[1]}" r="12" fill="currentColor"/>${hand}`;
}
const figStatic = id => `<svg viewBox="0 0 200 200" style="color:var(--ink)" aria-hidden="true">${figSVG(id, 1)}</svg>`;
let figEl = null, figId = null, figRaf = 0;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
function animFig(el, id) {
  figEl = el; figId = id; cancelAnimationFrame(figRaf);
  el.innerHTML = `<svg viewBox="-20 -6 240 196" preserveAspectRatio="xMidYMid meet" style="color:var(--ink)" role="img" aria-label="${esc(EX[id].n)} demo"></svg>`;
  const svg = el.firstChild;
  const tick = ms => {
    if (figEl !== el || figId !== id) return;
    const t = reduce ? 1 : (1 - Math.cos(ms / 1300 * Math.PI)) / 2;
    svg.innerHTML = figSVG(id, t);
    if (!reduce) figRaf = requestAnimationFrame(tick);
  };
  figRaf = requestAnimationFrame(tick);
}
const stopFig = () => { figEl = null; cancelAnimationFrame(figRaf); };

/* ---------------- gamification ---------------- */
const lvOf = xp => Math.floor(Math.sqrt(xp / 50)) + 1;
const xpAt = l => 50 * (l - 1) ** 2;
const TITLES = ['Sprout','Seedling','Sapling','Grinder','Builder','Lifter','Iron Gut','Beast','Titan','Legend'];
const titleOf = l => TITLES[Math.min(l - 1, TITLES.length - 1)];
function toast(html) { const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = html; const box = $('toasts'); while (box.children.length >= 3) box.firstChild.remove(); box.appendChild(t); setTimeout(() => t.remove(), 2500); }
function addXP(n, why) {
  const before = lvOf(S.xp);
  S.xp += n;
  toast(`<b>+${n} XP</b> ${esc(why)}`);
  const after = lvOf(S.xp);
  if (after > before) levelUp(after);
  save(); renderHeader();
}
function levelUp(l) {
  const colors = ['#ffd34d','#ff5c8f','#2f8a5a','#5aa6d6','#ff9b3d'];
  $('lvcard').innerHTML = Array.from({length: 40}, (_, i) => `<i class="conf" style="left:${(i*37)%100}%;background:${colors[i%5]};animation-delay:${(i%10)*.06}s"></i>`).join('') +
    `<p class="slot">Level up</p><div class="big">${l}</div><h2 style="margin:8px 0 4px">${titleOf(l)}</h2><p class="hint">Keep stacking quests, meals and workouts.</p><button class="btn wide" id="lvOk">Let's go</button>`;
  $('lvup').classList.add('on');
}
function computeStreak() {
  const counts = d => (S.log[d] && S.log[d].q.length >= 3);
  let n = 0; const d = now();
  if (!counts(dk(d))) d.setDate(d.getDate() - 1);
  while (counts(dk(d))) { n++; d.setDate(d.getDate() - 1); }
  if (n > S.bestStreak) S.bestStreak = n;
  return n;
}
let WEEK = [];
function todayMeals() { return WEEK[todayIdx()] || []; }
function eatenStats(d = todayKey()) {
  const lg = L(d), ms = todayMeals().filter(m => m.r && lg.eaten.includes(m.key));
  return {n: ms.length, p: ms.reduce((s, m) => s + m.r.p, 0) + lg.extraP, fe: ms.some(m => m.r.fe) || lg.ferm > 0};
}
function quests() {
  const T = targets(), lg = L(), es = eatenStats();
  const nMeals = Math.min(3, todayMeals().filter(m => m.r).length) || 3;
  return [
    {id:'meals', t:`Eat ${nMeals} planned meals`, x:30, v:`${Math.min(es.n, nMeals)}/${nMeals}`, done: es.n >= nMeals},
    {id:'protein', t:`Hit ${T.p} g protein`, x:50, v:`${es.p} g`, done: es.p >= T.p, btn:[['p10','+10 g'],['p25','+25 g']]},
    {id:'ferm', t:'Eat something fermented', x:20, v:'', done: es.fe, btn: es.fe ? [] : [['ferm','Done']]},
    {id:'water', t:'Drink 8 glasses of water', x:20, v:`${lg.water}/8`, done: lg.water >= 8, btn: lg.water >= 8 ? [] : [['water','+1']]},
    {id:'move', t:'Finish a workout or a 20-minute walk', x:40, v:'', done: lg.workout > 0 || lg.walk > 0, btn: (lg.workout || lg.walk) ? [] : [['walk','Walked']]}
  ];
}
function checkQuests() {
  const lg = L(), qs = quests();
  qs.forEach(q => { if (q.done && !lg.q.includes(q.id)) { lg.q.push(q.id); addXP(q.x, 'Quest: ' + q.t); } });
  if (qs.every(q => q.done) && !lg.perfect) { lg.perfect = 1; S.perfect++; addXP(50, 'Perfect day'); }
  computeStreak(); checkBoss(); checkBadges(); save();
}
function bossState() {
  const wd = weekDates(), pg = curProg();
  const wk = S.wlog.filter(w => wd.includes(w.d)).length;
  const need = Object.keys(pg.d).length;
  const pd = wd.filter(d => S.log[d] && S.log[d].q.includes('protein')).length;
  const plants = weekPlants().size;
  return {wk, need, pd, plants, won: wk >= need && pd >= 5 && plants >= 30};
}
function checkBoss() { const b = bossState(), k = weekKey(); if (b.won && !S.boss[k]) { S.boss[k] = 1; addXP(200, 'Weekly boss beaten'); } }
const BADGES = [
 ['cook1','First dish','Cook a recipe in cook mode',()=>S.cooks>=1,'#2f8a5a'],
 ['cook10','Home chef','Cook 10 recipes',()=>S.cooks>=10,'#2f8a5a'],
 ['prep1','Prep pro','Finish a meal-prep session',()=>S.preps>=1,'#c77a00'],
 ['prep5','Batch boss','Finish 5 prep sessions',()=>S.preps>=5,'#c77a00'],
 ['wk1','First rep','Finish a workout',()=>S.wlog.length>=1,'#b3124e'],
 ['wk10','Regular','Finish 10 workouts',()=>S.wlog.length>=10,'#b3124e'],
 ['wk30','Gym rat','Finish 30 workouts',()=>S.wlog.length>=30,'#b3124e'],
 ['pr1','New best','Set a personal record',()=>S.prs>=1,'#5a4ad1'],
 ['pr10','Record breaker','Set 10 personal records',()=>S.prs>=10,'#5a4ad1'],
 ['st3','On a roll','Reach a 3-day streak',()=>S.bestStreak>=3,'#ff7a1a'],
 ['st7','Week warrior','Reach a 7-day streak',()=>S.bestStreak>=7,'#ff7a1a'],
 ['st30','Unstoppable','Reach a 30-day streak',()=>S.bestStreak>=30,'#ff7a1a'],
 ['pl30','30 plants','Plan 30+ plants in a week',()=>S.maxPlants>=30,'#2f8a5a'],
 ['perfect','Perfect day','Complete every daily quest',()=>S.perfect>=1,'#c77a00'],
 ['hydro','Hydrated','Drink 8 glasses on 7 days',()=>Object.values(S.log).filter(l=>l.water>=8).length>=7,'#2f7fbf'],
 ['boss','Boss beaten','Beat a weekly boss',()=>Object.keys(S.boss).length>=1,'#14231b'],
 ['lv5','Level 5','Reach level 5',()=>lvOf(S.xp)>=5,'#5a4ad1'],
 ['lv10','Level 10','Reach level 10',()=>lvOf(S.xp)>=10,'#5a4ad1']
];
function checkBadges() {
  BADGES.forEach(([id, n, , test]) => { if (!S.badges.includes(id) && test()) { S.badges.push(id); setTimeout(() => toast(`Badge unlocked: <b>${esc(n)}</b>`), 400); } });
}
const badgeSVG = (c, letter) => `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M20 40l-6 20 10-5 6 7 4-18zM44 40l6 20-10-5-6 7-4-18z" fill="${c}" opacity=".6"/><circle cx="32" cy="28" r="22" fill="${c}"/><circle cx="32" cy="28" r="16" fill="none" stroke="#fff" stroke-width="2" opacity=".5"/><text x="32" y="35" text-anchor="middle" font-family="Outfit,sans-serif" font-weight="800" font-size="20" fill="#fff">${letter}</text></svg>`;

/* ---------------- workouts ---------------- */
function curProg() { const list = PROG[S.gear] || PROG.gym; return list.find(p => p.id === S.prog) || list[0]; }
function lastSets(id) { for (let i = S.wlog.length - 1; i >= 0; i--) { const s = S.wlog[i].ex[id]; if (s && s.length) return s; } return null; }
function suggest(id, lo, hi) {
  const ex = EX[id], last = lastSets(id);
  if (!last) return {w:'', msg: ex.u === 'kg' ? 'First time: pick a weight you could lift for about 2 more reps.' : ''};
  const topW = Math.max(...last.map(s => +s.w || 0));
  const allTop = last.every(s => +s.r >= hi);
  if (ex.u === 'kg') return allTop ? {w: topW + INC(), msg:`You hit ${hi} reps on every set last time. Add ${INC()} ${LU()}.`} : {w: topW, msg:`Same weight; aim for more reps than last time.`};
  return allTop ? {w:'', msg:`Last time you hit the top of the range. Aim for ${hi + (ex.u === 's' ? 10 : 2)}${ex.u === 's' ? ' seconds' : ' reps'}.`} : {w:'', msg:'Beat last time by 1 rep or a few seconds.'};
}
const e1rm = (w, r) => (+w) * (1 + (+r) / 30);
function startWorkout(day) {
  const pg = curProg(), list = pg.d[day];
  const sets = {};
  list.forEach(([id, n, lo, hi]) => { const sg = suggest(id, lo, hi); sets[id] = Array.from({length: n}, () => ({w: sg.w, r: '', done: 0})); });
  S.cur = {prog: pg.id, day, i: 0, sets, t0: Date.now(), xp: 0, prs: []};
  save(); openWorkout();
}
function openWorkout() { $('wk').classList.add('on'); document.body.style.overflow = 'hidden'; drawWorkout(); }
function closeWorkout() { stopFig(); stopRest(); $('wk').classList.remove('on'); document.body.style.overflow = ''; renderTrain(); }
function curList() { const pg = Object.values(PROG).flat().find(p => p.id === S.cur.prog); return pg.d[S.cur.day]; }
function drawWorkout() {
  const list = curList(), c = S.cur, [id, n, lo, hi] = list[c.i], ex = EX[id], last = lastSets(id), sg = suggest(id, lo, hi);
  $('wTitle').textContent = `${curProgName(c.prog)} · ${c.day}`;
  animFig($('wStage'), id);
  $('wProg').innerHTML = list.map((_, j) => `<i class="${j <= c.i ? 'd' : ''}"></i>`).join('');
  const unit = ex.u === 's' ? 'Seconds' : 'Reps', wt = ex.u === 'kg';
  const rows = c.sets[id].map((s, k) => `<div class="set ${wt ? '' : 'nw'} ${s.done ? 'done' : ''}"><span>${k+1}</span>${wt ? `<input id="w${k}" inputmode="decimal" type="number" step="any" value="${esc(s.w)}" placeholder="${LU()}" aria-label="Set ${k+1} weight">` : ''}<input id="r${k}" inputmode="numeric" type="number" value="${esc(s.r)}" placeholder="${lo}-${hi}" aria-label="Set ${k+1} ${unit.toLowerCase()}"><button class="ck" data-ck="${k}" aria-label="Complete set ${k+1}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 12l5 5 9-10"/></svg></button></div>`).join('');
  $('wMain').innerHTML = `<div class="slot">Exercise ${c.i+1} of ${list.length} · ${esc(ex.m)}</div><h2 style="margin:4px 0">${esc(ex.n)}</h2>
   <div class="tags"><span class="tag p">${n} × ${lo}${hi !== lo ? '–' + hi : ''} ${ex.u === 's' ? 'sec' : 'reps'}</span>${c.prs.includes(id) ? '<span class="tag pr">New PR</span>' : ''}</div>
   <p class="tip">${esc(ex.c)}</p>
   ${last ? `<p class="hint">Last time: ${last.map(s => (wt ? `${s.w} ${LU()} × ` : '') + s.r).join(', ')}</p>` : ''}
   ${sg.msg ? `<p class="hint" style="color:var(--leaf);font-weight:600">${esc(sg.msg)}</p>` : ''}
   <div class="shead ${wt ? '' : 'nw'}"><span>Set</span>${wt ? `<span>${LU()}</span>` : ''}<span>${unit}</span><span>Done</span></div>
   <div class="sets">${rows}</div><button class="btn ghost sm" id="addSet">Add a set</button>`;
  $('wPrev').disabled = c.i === 0;
  $('wNext').textContent = c.i === list.length - 1 ? 'Finish workout' : 'Next exercise';
}
const curProgName = id => Object.values(PROG).flat().find(p => p.id === id)?.n || '';
function readSets() { const c = S.cur, [id] = curList()[c.i]; c.sets[id].forEach((s, k) => { if ($('w' + k)) s.w = $('w' + k).value; if ($('r' + k)) s.r = $('r' + k).value; }); }
function completeSet(k) {
  readSets();
  const c = S.cur, [id, , lo] = curList()[c.i], ex = EX[id], s = c.sets[id][k];
  if (s.done) { s.done = 0; save(); drawWorkout(); return; }
  if (!s.r) s.r = String(lo);
  s.done = 1; c.xp += 5; toast('<b>+5 XP</b> Set done');
  { const b0 = lvOf(S.xp); S.xp += 5; if (lvOf(S.xp) > b0) levelUp(lvOf(S.xp)); }
  if (ex.u === 'kg' && +s.w > 0) {
    const v = e1rm(s.w, s.r);
    if (S.pr[id] && v > S.pr[id] + 0.01) { if (!c.prs.includes(id)) { c.prs.push(id); S.prs++; c.xp += 25; addXP(25, `New PR: ${ex.n}`); } }
    if (!S.pr[id] || v > S.pr[id]) S.pr[id] = v;
  } else if (ex.u !== 'kg') {
    const key = id + ':reps';
    if (S.pr[key] && +s.r > S.pr[key]) { if (!c.prs.includes(id)) { c.prs.push(id); S.prs++; c.xp += 25; addXP(25, `New best: ${ex.n}`); } }
    if (!S.pr[key] || +s.r > S.pr[key]) S.pr[key] = +s.r;
  }
  save(); renderHeader(); drawWorkout(); startRest(ex.u === 'kg' ? 90 : 60);
}
let restT = null, restLeft = 0;
function startRest(sec) { stopRest(); restLeft = sec; $('rest').classList.add('on'); $('restT').textContent = fmtT(restLeft); restT = setInterval(() => { restLeft--; $('restT').textContent = fmtT(Math.max(0, restLeft)); if (restLeft <= 0) stopRest(); }, 1000); }
function stopRest() { clearInterval(restT); restT = null; $('rest').classList.remove('on'); }
function finishWorkout() {
  readSets();
  const c = S.cur, ex = {};
  let vol = 0, sets = 0;
  Object.entries(c.sets).forEach(([id, arr]) => { const d = arr.filter(s => s.done); if (d.length) { ex[id] = d.map(s => ({w: s.w, r: s.r})); sets += d.length; d.forEach(s => vol += (+s.w || 0) * (+s.r || 0)); } });
  if (!sets) { $('sheet').innerHTML = `<h3>No sets logged yet</h3><p class="hint">Tick at least one set before finishing, or close to keep it for later.</p><button class="btn wide" data-close>OK</button>`; $('modal').classList.add('on'); return; }
  const mins = Math.round((Date.now() - c.t0) / 60000);
  S.wlog.push({d: todayKey(), prog: c.prog, day: c.day, ex, vol: Math.round(vol), mins, prs: c.prs.length});
  const days = Object.keys(curProg().d); S.wnext = (days.indexOf(c.day) + 1) % days.length;
  L().workout = 1; S.cur = null;
  stopFig(); stopRest(); $('wk').classList.remove('on'); document.body.style.overflow = '';
  addXP(60, 'Workout complete');
  checkQuests();
  $('sheet').innerHTML = `<h2>Workout done</h2><div class="stats" style="margin:12px 0"><div class="stat"><b>${sets}</b><span>sets</span></div><div class="stat"><b>${Math.round(vol).toLocaleString()}</b><span>${LU()} lifted</span></div><div class="stat"><b>${mins}</b><span>minutes</span></div><div class="stat"><b>${c.prs.length}</b><span>PRs</span></div></div><p class="hint">Eat a protein-rich meal in the next few hours: aim for ${Math.round(targets().p / 4)} g or more.</p><button class="btn wide" data-close>Nice</button>`;
  $('modal').classList.add('on'); renderAll();
}

/* ---------------- renderers ---------------- */
function renderHeader() {
  const l = lvOf(S.xp), a = xpAt(l), b = xpAt(l + 1);
  $('lvNum').textContent = l; $('lvTitle').textContent = titleOf(l);
  $('lvXp').textContent = `${S.xp - a}/${b - a} XP`;
  $('xpBar').style.width = ((S.xp - a) / (b - a) * 100) + '%';
  const st = computeStreak();
  $('streak').innerHTML = `<svg viewBox="0 0 24 24" fill="#ffd34d"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9z"/></svg>${st}`;
  $('streak').setAttribute('aria-label', `${st} day streak`);
}
function weekPlants() { const s = new Set(); WEEK.flat().forEach(m => m.r && m.r.pl.forEach(x => s.add(x))); return s; }
const rTags = r => `<div class="tags"><span class="tag p">${r.p} g protein</span><span class="tag g">${r.fb} g fibre · ${r.pl.length} plants</span>${r.fe ? '<span class="tag fe">live cultures</span>' : ''}<span class="tag">${r.m} min</span></div>`;
function renderPlan() {
  WEEK = buildWeek();
  const T = targets(), ti = todayIdx(), isToday = S.day === ti;
  $('days').innerHTML = DAYS.map((d, i) => `<button data-d="${i}" class="${i === S.day ? 'on' : ''} ${i === ti ? 'today' : ''}" aria-pressed="${i === S.day}">${d}</button>`).join('');
  $('kpis').innerHTML = [[T.kcal.toLocaleString(), 'kcal a day'], [T.p + ' g', 'protein'], [T.fib + ' g', 'fibre' + (T.fib < T.fibFull ? ' (wk 1)' : '')], ['30+', 'plants a week']].map(([b, s]) => `<div class="kpi"><b>${b}</b><span>${s}</span></div>`).join('');
  const day = WEEK[S.day];
  const pPlan = day.reduce((s, m) => s + (m.r ? m.r.p : 0), 0), fb = day.reduce((s, m) => s + (m.r ? m.r.fb : 0), 0), kc = day.reduce((s, m) => s + (m.r ? m.r.k : 0), 0);
  const es = isToday ? eatenStats() : null;
  $('pLab').textContent = isToday ? 'Protein eaten today (light bar: planned)' : 'Protein planned';
  $('pTxt').textContent = isToday ? `${es.p} / ${T.p} g` : `${pPlan} / ${T.p} g`;
  $('pPlan').style.width = Math.min(100, pPlan / T.p * 100) + '%';
  $('pBar').style.width = Math.min(100, (isToday ? es.p : 0) / T.p * 100) + '%';
  $('fTxt').textContent = `${fb} / ${T.fib} g`; $('fBar').style.width = Math.min(100, fb / T.fib * 100) + '%';
  const pl = weekPlants(); if (pl.size > S.maxPlants) S.maxPlants = pl.size;
  $('plTxt').textContent = pl.size;
  $('plants').innerHTML = Array.from({length: 30}, (_, i) => `<i class="${i < pl.size ? 'f' : ''}"></i>`).join('');
  // quests
  if (isToday) {
    const qs = quests();
    $('questCard').innerHTML = `<div class="card hi"><div class="row sb"><h3>Today's quests</h3><span class="slot">${qs.filter(q => q.done).length}/${qs.length} done</span></div>${qs.map(q => `<div class="quest ${q.done ? 'done' : ''}"><div class="qi">${q.done ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 12l5 5 9-10"/></svg>' : ''}</div><div><div class="qt">${esc(q.t)}</div><div class="row" style="gap:6px;margin-top:2px">${q.v ? `<span class="slot">${q.v}</span>` : ''}${(q.btn || []).map(([a, l]) => `<button class="qbtn" data-qa="${a}">${l}</button>`).join('')}</div></div><span class="qx">+${q.x} XP</span></div>`).join('')}</div>`;
  } else $('questCard').innerHTML = '';
  if (!day.some(m => m.r)) { $('meals').innerHTML = `<div class="card empty">No recipes fit your kitchen yet. Add cooking gear or allow more time in the Me tab.</div>`; return; }
  const lg = L();
  $('meals').innerHTML = day.map((m, j) => {
    if (!m.r) return `<div class="card empty">${m.lab}: nothing fits your gear for this slot.</div>`;
    const ate = isToday && lg.eaten.includes(m.key);
    const st = m.prep != null ? storeOf(m.r, m.prep) : null;
    return `<div class="card meal"><div class="thumb">${scene(keyAnim(m.r))}</div><div>
    <div class="slot">${m.lab} · ${m.r.k} kcal</div><h3>${esc(m.r.n)}</h3>${rTags(m.r)}
    ${st ? `<p class="hint" style="margin:2px 0">Prepped, day ${m.prep + 1}: ${st === 'fridge' ? '<span class="fr">from the fridge</span>' : st === 'freezer' ? '<span class="fz">from the freezer, thaw overnight</span>' : '<span class="rl">cook fresh, does not keep this long</span>'}</p>` : ''}
    <div class="acts">${isToday ? `<button class="btn sm ghost ate" data-ate="${m.key}" aria-pressed="${ate}">${ate ? 'Eaten' : 'Ate it'}</button>` : ''}<button class="btn sm" data-cook="${m.r.id}">Cook it</button>${m.prep == null && m.list.length > 1 ? `<button class="btn ghost sm" data-swap="${j}">Swap</button>` : ''}</div></div></div>`;
  }).join('') + (T.p - pPlan > 15 ? `<div class="card"><b>About ${T.p - pPlan} g protein short in this plan.</b> Add a scoop of protein powder (about 25 g), 250 g Greek yogurt (about 25 g) or switch to 4 meals a day.</div>` : '')
  + (kc < T.kcal - 250 ? `<div class="card"><b>About ${T.kcal - kc} kcal under target.</b> Add olive oil, nuts, a banana with peanut butter, the Peanut oat mass shake, or bigger rice and oat portions.</div>` : '')
  + (fb > T.fib + 5 && T.fib < T.fibFull ? `<div class="card"><b>Easing in:</b> this day has ${fb} g fibre and your week-1 target is ${T.fib} g. Use half portions of beans, lentils and oats this week and add about 5 g more each week.</div>` : '');
}
let rf = 'all';
function renderRec() {
  const el = new Set(eligible().map(r => r.id)), q = ($('q').value || '').toLowerCase();
  $('recHint').textContent = `${R.length} recipes. ${el.size} fit your gear, time and gut settings.`;
  const F = [['all','All'],['fit','Fits my kitchen'],['b','Breakfast'],['m','Mains'],['s','Snacks'],['prep','Meal-prep friendly'],['hp','45 g+ protein'],['fe','Fermented'],['veg','Vegetarian']];
  $('recFilt').innerHTML = F.map(([k, l]) => `<button class="chip" aria-pressed="${rf === k}" data-rf="${k}">${l}</button>`).join('');
  const ok = r => rf === 'all' || (rf === 'fit' && el.has(r.id)) || r.s === rf || (rf === 'fe' && r.fe) || (rf === 'prep' && (r.kp >= 3 || r.fz)) || (rf === 'hp' && r.p >= 45) || (rf === 'veg' && !r.t.includes('meat') && !r.t.includes('fish'));
  const list = R.filter(r => ok(r) && (!q || r.n.toLowerCase().includes(q) || r.i.some(x => x[0].toLowerCase().includes(q))));
  $('recList').innerHTML = list.length ? list.map(r => {
    const h = r.i.filter(x => S.have.includes(x[0])).length, miss = r.e.filter(e => !S.eq.includes(e));
    return `<div class="card meal"><div class="thumb">${scene(keyAnim(r))}</div><div><div class="slot">${{b:'Breakfast',m:'Main',s:'Snack'}[r.s]} · ${r.k} kcal · you have ${h}/${r.i.length}</div><h3>${esc(r.n)}</h3>${rTags(r)}
    <p class="hint" style="margin:4px 0">${esc(r.gut)}</p><p class="hint" style="margin:0 0 4px">${r.kp ? `Keeps ${r.kp} day${r.kp > 1 ? 's' : ''} in the fridge` : 'Best eaten fresh'}${r.fz ? ' · freezes well' : ''}</p>${miss.length ? `<p class="hint" style="color:var(--beet);margin:0">Needs: ${miss.map(e => EQ[e]).join(', ')}</p>` : ''}<div class="acts"><button class="btn sm" data-cook="${r.id}">Cook it</button></div></div></div>`;
  }).join('') : `<div class="card empty">No recipes match. Try another search or filter.</div>`;
}
function shopNeeds(mode) {
  const pairs = [];
  if (mode === 'prep') prepPairs().forEach(p => pairs.push(p));
  else WEEK.flat().forEach(m => m.r && pairs.push([m.r, 1]));
  // merge duplicate recipes
  const agg = aggregate(pairs);
  Object.keys(agg).forEach(n => { if (S.have.includes(n)) delete agg[n]; });
  return agg;
}
function renderShop() {
  $('shopMode').innerHTML = [['week','Whole week'],['prep','Prep batch only']].map(([k, l]) => `<button class="chip" data-sm="${k}" aria-pressed="${S.shopMode === k}">${l}</button>`).join('');
  $('shopHint').textContent = S.shopMode === 'prep' ? 'Everything for your prep batch, scaled, minus what you have at home.' : "Everything this week's plan needs, scaled, minus what you have at home.";
  const need = shopNeeds(S.shopMode), keys = Object.keys(need);
  if (!keys.length) { $('groc').innerHTML = '<div class="card empty">You have everything already.</div>'; return; }
  $('groc').innerHTML = Object.keys(CATS).map(c => {
    const it = keys.filter(k => cat(k) === c).sort(); if (!it.length) return '';
    return `<h3>${CATS[c]}</h3>` + it.map(k => { const d = S.done.includes(k); return `<label class="${d ? 'done' : ''}"><input type="checkbox" data-g="${esc(k)}" ${d ? 'checked' : ''}><span>${esc(k)}</span><small>${esc(need[k].txt)}</small></label>`; }).join('');
  }).join('');
}
function prepPairs() { // [recipe, servings]
  const cnt = {};
  S.prep.slots.forEach(sl => { const ids = (PP[sl] || {}).ids || []; for (let k = 0; k < S.prep.days; k++) { const id = ids[k % ids.length]; if (id) cnt[id] = (cnt[id] || 0) + 1; } });
  return Object.entries(cnt).map(([id, n]) => [byId(id), n]);
}
function renderPrep() {
  PP = prepPicks();
  $('pStart').innerHTML = DAYS.map((d, i) => `<button class="chip" data-ps="${i}" aria-pressed="${S.prep.start === i}">${d}</button>`).join('');
  $('pDays').innerHTML = [2,3,4,5,6,7].map(n => `<button class="chip" data-pd="${n}" aria-pressed="${S.prep.days === n}">${n}</button>`).join('');
  $('pSlots').innerHTML = SLOTS.map(s => `<button class="chip" data-psl="${s}" aria-pressed="${S.prep.slots.includes(s)}">${s}</button>`).join('');
  $('pVar').innerHTML = [1,2,3].map(n => `<button class="chip" data-pv="${n}" aria-pressed="${S.prep.v === n}">${n}</button>`).join('');
  if (!S.prep.slots.length) { $('prepOut').innerHTML = '<div class="card empty">Pick at least one meal to prep.</div>'; return; }
  const pairs = prepPairs(), containers = pairs.reduce((s, [, n]) => s + n, 0);
  const picks = S.prep.slots.map(sl => {
    const ids = PP[sl].ids;
    if (!ids.length) return `<div class="card empty">${sl}: no prep-friendly recipes fit your settings.</div>`;
    return `<h3 style="margin:14px 0 8px">${sl}</h3>` + ids.map((id, j) => { const r = byId(id), n = pairs.find(p => p[0].id === id)?.[1] || 0;
      return `<div class="card meal"><div class="thumb">${scene(keyAnim(r))}</div><div><div class="slot">Make ×${n} · keeps ${r.kp} days${r.fz ? ' · freezes' : ''}</div><h3>${esc(r.n)}</h3>${rTags(r)}<div class="acts">${PP[sl].list.length > ids.length ? `<button class="btn ghost sm" data-pswap="${sl}|${j}">Swap</button>` : ''}<button class="btn ghost sm" data-cook="${r.id}">View recipe</button></div></div></div>`; }).join('');
  }).join('');
  const rows = Array.from({length: S.prep.days}, (_, k) => {
    const di = (S.prep.start + k) % 7;
    return `<tr><td>${DAYS[di]}</td>${S.prep.slots.map(sl => { const ids = PP[sl].ids; if (!ids.length) return '<td>–</td>'; const r = byId(ids[k % ids.length]), st = storeOf(r, k); return `<td>${esc(r.n)}<br><span class="${st === 'freezer' ? 'fz' : st === 'fridge' ? 'fr' : 'rl'}">${st === 'freezer' ? 'Freezer' : st === 'fridge' ? 'Fridge' : 'Cook fresh'}</span></td>`; }).join('')}</tr>`;
  }).join('');
  const fresh = []; for (let k = 0; k < S.prep.days; k++) S.prep.slots.forEach(sl => { const ids = PP[sl].ids; if (ids.length) { const r = byId(ids[k % ids.length]); if (storeOf(r, k) === 'fresh' && !fresh.includes(r.n)) fresh.push(r.n); } });
  const mins = pairs.reduce((s, [r]) => s + r.m, 0);
  $('prepOut').innerHTML = `<div class="card hi"><div class="row sb"><div><h3>${containers} containers, ${pairs.length} recipe${pairs.length > 1 ? 's' : ''}</h3><p class="hint" style="margin:2px 0 0">About ${Math.round(mins * 0.8 / 5) * 5}–${mins} minutes of cooking in one session</p></div></div>
   <div class="acts"><button class="btn" id="startPrep">Start prep session</button><button class="btn ghost" data-go="shop" data-sm2="prep">Prep shopping list</button></div>
   <label class="row" style="margin-top:12px;cursor:pointer;min-height:44px"><input type="checkbox" id="prepOn" ${S.prep.on ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--leaf)"> Show these meals in my weekly plan</label></div>
   ${picks}
   <h3 style="margin:18px 0 8px">Container plan</h3>
   <div class="scroll card" style="padding:8px 12px"><table class="ctab"><thead><tr><th>Day</th>${S.prep.slots.map(s => `<th>${s}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
   ${fresh.length ? `<div class="card"><b>Heads up:</b> ${esc(fresh.join(', '))} ${fresh.length > 1 ? 'do' : 'does'} not keep or freeze well this long. Cook ${fresh.length > 1 ? 'them' : 'it'} fresh mid-week, or pick fewer days.</div>` : ''}
   <details class="card guide"><summary><b>Food safety & storage</b></summary><ul>
   <li>Cool food and get it in the fridge within 2 hours of cooking. Spread it out in shallow containers so it cools fast.</li>
   <li>Most cooked meals keep 3 to 4 days in the fridge. Freeze anything for later days and move it to the fridge the night before.</li>
   <li>Reheat until steaming hot all the way through, 74°C / 165°F.</li>
   <li>Pack kimchi, kraut, yogurt, avocado and dressings in separate small pots and add them after reheating. Heat kills the live cultures.</li>
   <li>Rice: chill within an hour of cooking and reheat only once.</li></ul></details>`;
}
function renderTrain() {
  const list = PROG[S.gear] || PROG.gym, pg = curProg(), days = Object.keys(pg.d), next = days[S.wnext % days.length] ? days[S.wnext % days.length] : days[0];
  const b = bossState(), sel = S.wsel && pg.d[S.wsel] ? S.wsel : next;
  const ex = pg.d[sel];
  const hist = S.wlog.slice(-8).reverse();
  $('trainOut').innerHTML = `
   <div class="card boss"><div class="row sb"><h3>Weekly boss</h3><span class="slot" style="color:inherit;opacity:.8">${S.boss[weekKey()] ? 'Beaten this week' : '+200 XP'}</span></div>
    ${[['Workouts', b.wk, b.need], ['Days you hit protein', b.pd, 5], ['Plants planned', b.plants, 30]].map(([l, v, n]) => `<div class="mrow" style="margin-top:8px"><span>${l}</span><b>${Math.min(v, n)}/${n}</b></div><div class="meter"><i style="width:${Math.min(100, v / n * 100)}%"></i></div>`).join('')}</div>
   ${S.cur ? `<div class="card hi"><h3>Workout in progress</h3><p class="hint">${esc(curProgName(S.cur.prog))} · ${esc(S.cur.day)}</p><div class="acts"><button class="btn" id="resumeW">Resume</button><button class="btn ghost" id="discardW">Discard</button></div></div>` : ''}
   <div class="card"><div class="row sb"><div><div class="slot">${sel === next ? 'Up next' : 'Selected'} · ${esc(pg.n)}</div><h2>Day ${esc(sel)}</h2></div><button class="btn beet" data-startw="${esc(sel)}" ${S.cur ? 'disabled' : ''}>Start</button></div>
    <div class="chips" style="margin:8px 0">${days.map(d => `<button class="chip" data-wday="${esc(d)}" aria-pressed="${d === sel}">${esc(d)}</button>`).join('')}</div>
    ${ex.map(([id, n, lo, hi]) => { const e = EX[id], last = lastSets(id); return `<div class="exl"><div class="fg">${figStatic(id)}</div><div><b>${esc(e.n)}</b><small>${n} × ${lo}${hi !== lo ? '–' + hi : ''} ${e.u === 's' ? 'sec' : 'reps'} · ${esc(e.m)}</small>${last ? `<small>Last: ${last.map(s => (e.u === 'kg' ? s.w + '×' : '') + s.r).join(', ')}</small>` : ''}</div><span class="qx">+${n * 5}</span></div>`; }).join('')}
    <p class="hint" style="margin-top:10px">Each set +5 XP · finishing +60 XP · each personal record +25 XP</p></div>
   <div class="card"><div class="q" style="margin-bottom:12px"><span class="ql">Where do you train?</span><div class="chips">${[['gym','Gym'],['db','Dumbbells at home'],['bw','Bodyweight only']].map(([k, l]) => `<button class="chip" data-gear="${k}" aria-pressed="${S.gear === k}">${l}</button>`).join('')}</div></div>
    <span class="ql">Program</span><div class="chips">${list.map(p => `<button class="chip" data-prog="${p.id}" aria-pressed="${pg.id === p.id}">${esc(p.n)}</button>`).join('')}</div>
    <p class="hint" style="margin-top:10px">Weights go up automatically: hit the top of the rep range on every set and the app adds ${INC()} ${LU()} next time.</p></div>
   <div class="card"><h3>Recent workouts</h3>${hist.length ? `<ul class="hist">${hist.map(w => `<li><b>${esc(w.d)}</b> · ${esc(curProgName(w.prog))} ${esc(w.day)}<br><span class="hint">${Object.keys(w.ex).length} exercises · ${w.vol.toLocaleString()} ${LU()} · ${w.mins} min${w.prs ? ` · ${w.prs} PR${w.prs > 1 ? 's' : ''}` : ''}</span></li>`).join('')}</ul>` : '<p class="hint">No workouts yet. Start one above to earn your first badge.</p>'}</div>`;
}
let deferredPrompt = null;
function renderMe() {
  const l = lvOf(S.xp);
  $('meTop').innerHTML = `<div class="card hi"><div class="row"><div class="lvb" style="background:var(--leaf);color:#fff;width:56px;height:56px;font-size:24px">${l}</div><div><h2 style="margin:0">${titleOf(l)}</h2><p class="hint" style="margin:0">${S.xp.toLocaleString()} XP total · ${xpAt(l + 1) - S.xp} XP to level ${l + 1}</p></div></div>
   <div class="stats" style="margin-top:14px">${[[computeStreak(), 'day streak'], [S.bestStreak, 'best streak'], [S.wlog.length, 'workouts'], [S.cooks, 'meals cooked'], [S.preps, 'prep sessions'], [S.prs, 'PRs']].map(([v, s]) => `<div class="stat"><b>${v}</b><span>${s}</span></div>`).join('')}</div></div>
   <h2 style="margin-top:18px">Badges</h2><p class="hint">${S.badges.length} of ${BADGES.length} unlocked</p>
   <div class="badges">${BADGES.map(([id, n, d, , c]) => `<div class="badge ${S.badges.includes(id) ? '' : 'lock'}">${badgeSVG(c, n[0])}<b>${esc(n)}</b><br><span class="hint">${esc(d)}</span></div>`).join('')}</div>`;
  ['sex','age','act','mealsN'].forEach(k => $(k).value = S[k]);
  $('wt').value = imp() ? Math.round(S.wt * 2.20462) : S.wt;
  $('ht').value = imp() ? Math.round(S.ht / 2.54) : S.ht;
  $('wtL').textContent = `Weight (${imp() ? 'lb' : 'kg'})`; $('htL').textContent = `Height (${imp() ? 'inches' : 'cm'})`;
  chipsSet('unitC', [['imperial','lb / inches'],['metric','kg / cm']], 'units', 1);
  chipsSet('eqC', Object.entries(EQ), 'eq'); chipsSet('timeC', TIMES, 'time', 1); chipsSet('gutC', GUT, 'gut'); chipsSet('avC', AV, 'av');
  const all = [...new Set(R.flatMap(r => r.i.map(x => x[0])))];
  $('pantry').innerHTML = Object.keys(CATS).map(c => `<p class="hint" style="font-weight:600;color:var(--ink);margin-top:12px">${CATS[c]}</p><div class="chips">` + all.filter(n => cat(n) === c).sort().map(n => `<button class="chip" data-have="${esc(n)}" aria-pressed="${S.have.includes(n)}">${esc(n)}</button>`).join('') + '</div>').join('');
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const framed = window.self !== window.top;
  $('install').innerHTML = standalone ? `<b>Installed.</b><p class="hint" style="margin:4px 0 0">You're using Gut &amp; Gains as an app. Your data stays on this phone.</p>`
    : `<b>Install on your phone</b>${framed ? `<p class="hint">Open the app from its own web address first, then:</p>` : ''}
      ${deferredPrompt ? `<div class="acts"><button class="btn" id="installBtn">Install app</button></div>` : ''}
      <p class="hint" style="margin:8px 0 2px"><b>iPhone:</b> open in Safari, tap Share, then Add to Home Screen.</p>
      <p class="hint" style="margin:0"><b>Android:</b> open in Chrome, tap the ⋮ menu, then Install app.</p>`;
}
function chipsSet(el, opts, key, single) { $(el).innerHTML = opts.map(([k, l]) => `<button class="chip" data-k="${k}" aria-pressed="${single ? S[key] == k : S[key].includes(k)}">${l}</button>`).join(''); }
function renderAll() { WEEK = buildWeek(); renderHeader(); renderPlan(); renderRec(); renderShop(); renderPrep(); renderTrain(); renderMe(); }

/* ---------------- cook mode (single recipe or prep session) ---------------- */
let CK = null, CI = 0, tmr = null, left = 0;
function openCook(id) {
  const r = byId(id);
  CK = {title: r.n, kind: 'one', r, steps: [{a:'chop', gather:true}].concat(r.st.map(([a, t, m, tip]) => ({a, t, m, tip})))};
  CI = 0; showCook();
}
function openPrepSession() {
  const pairs = prepPairs(); if (!pairs.length) return;
  const order = {oven:0, airfryer:1, stove:2, micro:3, blender:4};
  const rank = r => Math.min(...(r.e.length ? r.e.map(e => order[e]) : [5]));
  const sorted = pairs.slice().sort((a, b) => rank(a[0]) - rank(b[0]) || b[0].m - a[0].m);
  const steps = [{a:'chop', gather:true, prep:true}];
  // all chopping up front
  sorted.forEach(([r, n]) => r.st.forEach(([a, t, m, tip]) => { if (a === 'chop') steps.push({a, t, m, tip, rn: r.n, x: n}); }));
  sorted.forEach(([r, n], j) => {
    r.st.forEach(([a, t, m, tip]) => { if (a !== 'chop' && a !== 'plate') steps.push({a, t, m, tip: tip || (j < sorted.length - 1 && (a === 'bake' || a === 'airfry' || a === 'boil') && m >= 10 ? `While this cooks, start on ${sorted[j + 1][0].n}.` : ''), rn: r.n, x: n}); });
  });
  steps.push({a:'pack', pack:true});
  CK = {title: 'Prep session', kind: 'prep', pairs: sorted, steps}; CI = 0; showCook();
}
function showCook() { $('cTitle').textContent = CK.title; $('cook').classList.add('on'); document.body.style.overflow = 'hidden'; drawStep(); }
function closeCook() { clearInterval(tmr); tmr = null; $('cook').classList.remove('on'); document.body.style.overflow = ''; }
const fmtT = s => `${Math.floor(s / 60)}:${pad(s % 60)}`;
function drawStep() {
  clearInterval(tmr); tmr = null;
  const st = CK.steps[CI], n = CK.steps.length;
  $('cProg').innerHTML = CK.steps.map((_, i) => `<i class="${i <= CI ? 'd' : ''}"></i>`).join('');
  $('stage').innerHTML = scene(st.a);
  $('cStep').textContent = `Step ${CI + 1} of ${n} · ${st.gather ? 'Gather ingredients' : ALAB[st.a]}`;
  if (st.gather && CK.kind === 'one') {
    const r = CK.r;
    $('cMain').innerHTML = `<p class="stext">Get everything out before you start. One serving: ${r.k} kcal, ${r.p} g protein, ${r.fb} g fibre.</p><ul class="ingl">${r.i.map(([a, b]) => `<li class="${S.have.includes(a) ? '' : 'miss'}"><span>${esc(a)}</span><span style="white-space:nowrap;color:var(--mut)">${esc(b)}</span></li>`).join('')}</ul><p class="tip"><b>Gut bonus:</b> ${esc(r.gut)}</p>`;
  } else if (st.gather) {
    const agg = aggregate(CK.pairs);
    $('cMain').innerHTML = `<p class="stext">Clear the counter, get out containers, and gather everything for ${CK.pairs.map(([r, x]) => `${esc(r.n)} (×${x})`).join(', ')}.</p><ul class="ingl">${Object.keys(agg).sort().map(k => `<li class="${S.have.includes(k) ? '' : 'miss'}"><span>${esc(k)}</span><span style="color:var(--mut);text-align:right">${esc(agg[k].txt)}</span></li>`).join('')}</ul><p class="tip">Chopping comes first for every recipe, then the oven and air fryer go on, then the stove.</p>`;
  } else if (st.pack) {
    const rows = Array.from({length: S.prep.days}, (_, k) => `<li><span><b>${DAYS[(S.prep.start + k) % 7]}</b> · ${S.prep.slots.map(sl => { const ids = PP[sl].ids; if (!ids.length) return ''; const r = byId(ids[k % ids.length]); return `${esc(r.n)} <span class="${storeOf(r, k) === 'freezer' ? 'fz' : 'fr'}">${storeOf(r, k) === 'freezer' ? 'freezer' : storeOf(r, k) === 'fridge' ? 'fridge' : 'cook fresh'}</span>`; }).join(', ')}</span></li>`).join('');
    $('cMain').innerHTML = `<p class="stext">Divide each batch evenly into containers and label them with the day. Let them cool, uncovered, for up to an hour, then lid them and refrigerate or freeze.</p><ul class="ingl">${rows}</ul><p class="tip">Keep kimchi, kraut, yogurt and avocado in separate small pots and add them after reheating.</p>`;
  } else {
    $('cMain').innerHTML = `${st.rn ? `<div class="rl">${esc(st.rn)}${st.x > 1 ? ` · making ×${st.x}, multiply amounts` : ''}</div>` : ''}<p class="stext">${esc(st.t)}</p>${st.m ? `<div class="timer" id="tm"><b id="tmv">${fmtT(st.m * 60)}</b><button class="btn ghost" id="tmb" data-min="${st.m}">Start timer</button></div>` : ''}${st.tip ? `<p class="tip">${esc(st.tip)}</p>` : ''}`;
  }
  $('cPrev').disabled = CI === 0;
  $('cNext').textContent = CI === n - 1 ? (CK.kind === 'prep' ? 'Finish prep (+100 XP)' : 'Done (+25 XP)') : 'Next step';
}
function toggleTimer(min) {
  const b = $('tmb');
  if (tmr) { clearInterval(tmr); tmr = null; b.textContent = 'Resume'; return; }
  if (!left || b.textContent === 'Start timer' || b.textContent === 'Restart') left = min * 60;
  b.textContent = 'Pause'; $('tm').classList.remove('ring');
  tmr = setInterval(() => { left--; $('tmv').textContent = fmtT(Math.max(0, left)); if (left <= 0) { clearInterval(tmr); tmr = null; $('tm').classList.add('ring'); $('tmv').textContent = 'Time!'; b.textContent = 'Restart'; } }, 1000);
}
function finishCook() {
  if (CK.kind === 'prep') { S.preps++; addXP(100, 'Meal prep done'); } else { S.cooks++; addXP(25, 'Cooked ' + CK.r.n); }
  closeCook(); checkBadges(); save(); renderMe();
}

/* ---------------- events ---------------- */
function show(v) { document.querySelectorAll('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v)); document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v || (v === 'shop' && b.dataset.v === 'plan'))); window.scrollTo(0, 0); if (v === 'shop') renderShop(); }
$('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(b.dataset.v); });
$('toShop').addEventListener('click', () => { S.shopMode = 'week'; show('shop'); });
document.addEventListener('click', e => {
  const t = e.target.closest('button,input'); if (!t) { if (e.target === $('modal')) $('modal').classList.remove('on'); return; }
  const d = t.dataset;
  if (d.close != null) { $('modal').classList.remove('on'); return; }
  if (t.id === 'lvOk') { $('lvup').classList.remove('on'); return; }
  if (d.go) { if (d.sm2) S.shopMode = d.sm2; show(d.go); return; }
  if (d.cook) { openCook(d.cook); return; }
  if (d.d != null && t.closest('#days')) { S.day = +d.d; save(); renderPlan(); return; }
  if (d.swap != null) { const m = WEEK[S.day][+d.swap], ix = m.list.indexOf(m.r); S.swaps[m.key] = m.list[(ix + 1) % m.list.length].id; save(); renderAll(); return; }
  if (d.ate) { const lg = L(), k = d.ate; if (lg.eaten.includes(k)) lg.eaten = lg.eaten.filter(x => x !== k); else { lg.eaten.push(k); if (!lg.ateXp.includes(k)) { lg.ateXp.push(k); addXP(10, 'Meal logged'); } } checkQuests(); save(); renderPlan(); return; }
  if (d.qa) { const lg = L(); if (d.qa === 'water') lg.water++; if (d.qa === 'walk') lg.walk = 1; if (d.qa === 'ferm') lg.ferm = 1; if (d.qa === 'p10') lg.extraP += 10; if (d.qa === 'p25') lg.extraP += 25; checkQuests(); save(); renderPlan(); renderHeader(); return; }
  if (d.rf) { rf = d.rf; renderRec(); return; }
  if (d.sm) { S.shopMode = d.sm; save(); renderShop(); return; }
  if (d.have) { const n = d.have; S.have = S.have.includes(n) ? S.have.filter(x => x !== n) : S.have.concat(n); t.setAttribute('aria-pressed', S.have.includes(n)); save(); WEEK = buildWeek(); renderPlan(); renderRec(); renderShop(); return; }
  if (d.g) { const k = d.g; S.done = t.checked ? S.done.concat(k) : S.done.filter(x => x !== k); t.closest('label').classList.toggle('done', t.checked); save(); return; }
  if (d.k) {
    const box = t.parentElement.id, k = d.k;
    if (box === 'timeC') S.time = +k;
    else if (box === 'unitC') S.units = k;
    else { const arr = {eqC:'eq', gutC:'gut', avC:'av'}[box]; if (arr === 'gut' && k === 'fine') S.gut = ['fine']; else { S[arr] = S[arr].includes(k) ? S[arr].filter(x => x !== k) : S[arr].concat(k); if (arr === 'gut') S.gut = S.gut.filter(x => x !== 'fine'); } S.swaps = {}; }
    save(); renderAll(); return;
  }
  if (d.ps != null) { S.prep.start = +d.ps; save(); renderAll(); return; }
  if (d.pd) { S.prep.days = +d.pd; save(); renderAll(); return; }
  if (d.pv) { S.prep.v = +d.pv; S.prep.picks = {}; save(); renderAll(); return; }
  if (d.psl) { const s = d.psl; S.prep.slots = S.prep.slots.includes(s) ? S.prep.slots.filter(x => x !== s) : SLOTS.filter(x => x === s || S.prep.slots.includes(x)); save(); renderAll(); return; }
  if (d.pswap) { const [sl, j] = d.pswap.split('|'), P = PP[sl], ids = P.ids.slice(), cands = P.list.filter(r => !ids.includes(r.id)); if (cands.length) { const cur = P.list.findIndex(r => r.id === ids[+j]); const nxt = P.list.slice(cur + 1).concat(P.list.slice(0, cur)).find(r => !ids.includes(r.id)); ids[+j] = nxt.id; S.prep.picks[sl] = ids; save(); renderAll(); } return; }
  if (t.id === 'prepOn') { S.prep.on = t.checked; save(); renderAll(); return; }
  if (t.id === 'startPrep') { openPrepSession(); return; }
  if (d.gear) { S.gear = d.gear; S.prog = PROG[S.gear][0].id; S.wnext = 0; S.wsel = null; save(); renderTrain(); renderMe(); return; }
  if (d.prog) { S.prog = d.prog; S.wnext = 0; S.wsel = null; save(); renderTrain(); return; }
  if (d.wday) { S.wsel = d.wday; save(); renderTrain(); return; }
  if (d.startw) { S.wsel = null; startWorkout(d.startw); return; }
  if (t.id === 'resumeW') { openWorkout(); return; }
  if (t.id === 'discardW') { S.cur = null; save(); renderTrain(); return; }
  if (d.ck != null) { completeSet(+d.ck); return; }
  if (t.id === 'addSet') { readSets(); const [id] = curList()[S.cur.i], arr = S.cur.sets[id], lastS = arr[arr.length - 1]; arr.push({w: lastS ? lastS.w : '', r: '', done: 0}); save(); drawWorkout(); return; }
  if (t.id === 'tmb') { toggleTimer(+d.min); return; }
  if (t.id === 'installBtn' && deferredPrompt) { deferredPrompt.prompt(); deferredPrompt = null; return; }
  if (t.id === 'reset') { $('sheet').innerHTML = `<h3>Reset all app data?</h3><p class="hint">This deletes your XP, badges, workouts, plan and settings on this device. It cannot be undone.</p><div class="acts"><button class="btn beet" id="resetYes">Delete everything</button><button class="btn ghost" data-close>Cancel</button></div>`; $('modal').classList.add('on'); return; }
  if (t.id === 'resetYes') { try { localStorage.removeItem('gg2'); } catch (e) {} S = JSON.parse(JSON.stringify(DEF)); S.day = todayIdx(); $('modal').classList.remove('on'); renderAll(); show('plan'); return; }
});
['sex','age','act','mealsN'].forEach(k => $(k).addEventListener('change', () => { S[k] = $(k).value; if (k === 'mealsN') S.swaps = {}; save(); renderAll(); }));
$('wt').addEventListener('change', () => { const v = +$('wt').value; if (v > 0) { S.wt = imp() ? Math.round(v / 2.20462 * 10) / 10 : v; save(); renderAll(); } });
$('ht').addEventListener('change', () => { const v = +$('ht').value; if (v > 0) { S.ht = imp() ? Math.round(v * 2.54) : v; save(); renderAll(); } });
$('q').addEventListener('input', renderRec);
$('copyList').addEventListener('click', async () => {
  const need = shopNeeds(S.shopMode);
  const txt = Object.keys(CATS).map(c => { const it = Object.keys(need).filter(k => cat(k) === c && !S.done.includes(k)); return it.length ? CATS[c] + '\n' + it.map(k => `- ${k}: ${need[k].txt}`).join('\n') : ''; }).filter(Boolean).join('\n\n');
  try { await navigator.clipboard.writeText(txt); $('copyList').textContent = 'Copied'; } catch (e) { $('copyList').textContent = 'Copy blocked'; }
  setTimeout(() => $('copyList').textContent = 'Copy list', 1600);
});
$('clearChecks').addEventListener('click', () => { S.done = []; save(); renderShop(); });
$('cClose').addEventListener('click', closeCook);
$('cPrev').addEventListener('click', () => { if (CI > 0) { CI--; left = 0; drawStep(); } });
$('cNext').addEventListener('click', () => { if (CI < CK.steps.length - 1) { CI++; left = 0; drawStep(); } else finishCook(); });
$('wClose').addEventListener('click', () => { if (S.cur) readSets(); save(); closeWorkout(); });
$('wPrev').addEventListener('click', () => { readSets(); if (S.cur.i > 0) { S.cur.i--; save(); stopRest(); drawWorkout(); } });
$('wNext').addEventListener('click', () => { readSets(); const n = curList().length; if (S.cur.i < n - 1) { S.cur.i++; save(); stopRest(); drawWorkout(); $('wk').querySelector('.cbody').scrollTop = 0; } else finishWorkout(); });
$('restSkip').addEventListener('click', stopRest);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if ($('cook').classList.contains('on')) closeCook(); else if ($('modal').classList.contains('on')) $('modal').classList.remove('on'); }
  if ($('cook').classList.contains('on') && e.target.tagName !== 'INPUT') { if (e.key === 'ArrowRight') $('cNext').click(); if (e.key === 'ArrowLeft') $('cPrev').click(); }
});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; renderMe(); });
if ('serviceWorker' in navigator && location.protocol === 'https:' && window.self === window.top) { try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {} }
// new day: keep the plan on today
document.addEventListener('visibilitychange', () => { if (!document.hidden) { renderHeader(); renderPlan(); } });

renderAll();
checkBadges(); save();
}
