(async()=>{
'use strict';
const $=id=>document.getElementById(id);
const json=async id=>{const r=await fetch(`data/${id}.json`,{cache:"no-cache"});if(!r.ok)throw Error(id+": "+r.status);return r.json()};
const icon=k=>'<svg aria-hidden="true" class="ico"><use href="#i-'+k+'"></use></svg>';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const bytes=async path=>{const r=await fetch(path,{cache:"no-cache"});if(!r.ok)throw Error(path+': '+r.status);return new Uint8Array(await r.arrayBuffer())};
const plain=s=>String(s).toLowerCase().replace(/ł/g,'l').replace(/ґ/g,'г').replace(/[’ʼ‘`']/g,'').normalize('NFD').replace(/[\u0300-\u0304\u0306-\u030c]/g,'').replace(/[^а-яіїєa-z0-9]+/gu,' ').trim();
const date=s=>s?s.split('-').reverse().join('.'):'';
const count=(n,a='запис',b='записи',c='записів')=>n+' '+(n%100>=11&&n%100<=14?c:n%10===1?a:n%10>=2&&n%10<=4?b:c);
const url=(link,label)=>'<a class="action" href="'+esc(link)+'" target="_blank" rel="noopener noreferrer">'+label+icon('arrow-up-right')+'</a>';

const [{units,sql,dbName},tiles,clips,fallback,cad]=await Promise.all(['meta','tiles','clips','snapshot','houses'].map(json));
fallback.cad=cad;
// Frontend page links from houses.json, independent of SQLite.
const pageByParcel = new Map(
 cad.filter(h => h.page_url).map(h => [Number(h.p), h.page_url])
);
const archiveHint='<p class="dim">Якщо скани Szukaj w Archiwach не завантажуються, спробуйте VPN</p>';
const localPic=key=>clips[key]||'';
let db=null,dbState='Ініціалізація SQLite',visible=true,active=null,show=[],timer=0,view='houses',chosen=[],indexOffset=0,listOffset=0;
const say=s=>{$('bubble').textContent=s;$('bubble').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('bubble').hidden=true,3100)};
const unique=a=>[...new Set(a)];
const uk=(a,b)=>a.localeCompare(b,'uk');
const byId=(rows,id)=>new Map(rows.map(x=>[x[id],x]));
const ordered=a=>[...a].sort((a,b)=>(a.no||999)-(b.no||999)||a.p-b.p);
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const villageName='Бонарівка';
const yr=e=>e.event_date.slice(0,4);
// IDs 100000 + n distinguish the 1899–1944 death register from birth scans.
const deathBook=e=>e.scan>=100000&&e.scan<200000;
const scanLabel=e=>deathBook(e)?'Смерті 1899–1944 · скан №'+(e.scan-100000):'Скан '+e.scan;
const sourceLabel=(e,label)=>deathBook(e)?scanLabel(e)+' · фрагмент':e.original_url.includes('/jednostka/')?'Архівна книга · скан №'+e.scan:label;
const stripKey=e=>'m'+e.scan+'-'+e.row_on_scan;
const stamp=e=>e.event_date.length===7?'Жовтень 1824':date(e.event_date)+(e.check_date?' ?':'');
const site=h=>h.no?'№'+h.no:h.p===76?'Дзв.':h.p===77?'Церква':'—';
const owner=h=>h.role==='спадкоємці'?'Спадкоємці · '+h.owner:h.role==='вдова'?'Вдова · '+h.owner:h.owner;
const siteTitle=h=>h.no?'Хата №'+h.no:h.p===76?'Дзвіниця':h.p===77?'Церква':'Пропуск №17';
const label=h=>h.status==='tentative'?'Місце приблизне':h.status==='unplaced'?'Без точки на мапі':h.status==='skipped'?'Пропуск номера':'Позначено на мапі';
const numLabel=a=>(a.locality===villageName?'':a.locality+' · ')+'№'+a.no+(a.number_check?' †':'');
const eventLabel=e=>e.address.map(numLabel).join(' / ');
let data,plots,houses,people,events,byPlot,byHouse,byEvent,byMention,byKey,lex,known,shownH=[],shownM=[],shownE=[];
const fieldNames=['search','second','year','kind','roles','house','parcel','place'];
const keyOf=m=>m.id;
function init(data0){
 data=data0;
 plots=data.cad;events=data.events;
 byPlot=byId(plots,'p');byEvent=byId(events,'event_id');byMention=byId(data.mentions,'mention_id');
 for(let e of events){e.ms=[];e.address=[];e.hm=[]}
 for(let a of data.addresses)byEvent.get(a.event_id).address.push(a);
 lex=new Map();known=new Map();
 for(const {surname_key:k,variant:v} of data.variants){
  if(!lex.has(k))lex.set(k,new Set());
  lex.get(k).add(plain(v));
  if(!known.has(plain(v)))known.set(plain(v),new Set());
  known.get(plain(v)).add(k)
 }
 byHouse=new Map();
 for(const h of plots){
  h.pos=h.x!=null?ll(h.x,h.y):null;
  h.entries=events.filter(e=>e.address.some(a=>a.locality===villageName&&+a.no===h.no));
  if(h.no!=null){
   if(!byHouse.has(h.no))byHouse.set(h.no,[]);
   byHouse.get(h.no).push(h);
  }
 }
 houses=[...byHouse].sort((a,b)=>a[0]-b[0]).map(([no,objects])=>({no,objects,entries:objects[0].entries}));
 people=[];
 for(const h of plots.filter(h=>h.surname_key)){
  const m={id:'p'+h.p,h,role:h.role,display_uk:owner(h),given_uk:h.given_uk,given_latin_normalized:h.reading.split(' ')[1]||'',surname_key:h.surname_key,year:'1851',kind:'кадастр',address:[{no:h.no,locality:villageName}],hm:[h],links:[],matches:[]};
  h.m=m;people.push(m);
 }
 for(const m of data.mentions){
  const e=byEvent.get(m.event_id);
  m.id='m'+m.mention_id;m.e=e;m.year=yr(e);m.kind=e.event_type;
  m.address=e.address.filter(a=>a.relation==='номер у записі'||m.role_code.startsWith('t')||a.relation===(m.role_code.startsWith('g')?'хата нареченого':'хата нареченої'));
  m.hm=m.address.filter(a=>a.locality===villageName).flatMap(a=>byHouse.get(+a.no)||[]);
  m.links=[];m.matches=[];e.ms.push(m);people.push(m);
 }
 for(const f of data.edges){
  const a=byMention.get(f.of_mention),b=byMention.get(f.relative_mention);
  a.links.push({type:f.relation,m:b,forward:true});
  b.links.push({type:({'батько':'дитина','мати':'дитина','чоловік':'дружина','покійний чоловік':'дружина','наречений':'наречена'})[f.relation]||'запис',m:a,forward:false});
 }
 for(const m of data.mentions){
  for(const f of m.links.filter(f=>f.type==='дитина')){
   for(const alt of f.m.links.filter(t=>t.forward&&t.m!==m&&['батько','мати'].includes(t.type))){
    m.links.push({type:alt.type==='батько'?'батько цієї дитини':'мати цієї дитини',m:alt.m,other:true});
   }
  }
 }
 // Keep the source mentions distinct while showing the author's identifications.
 const identities=Array.isArray(data.identities)?data.identities:[];
 const groups=new Map();
 for(const row of identities){
  if(!groups.has(row.person_id))groups.set(row.person_id,new Set());
  const members=groups.get(row.person_id);
  members.add(byMention.get(row.mention_id));
  if(row.parcel!=null)members.add(byPlot.get(row.parcel).m);
 }
 for(const o of data.pairs){
  const a=byMention.get(o.mention_a),b=byMention.get(o.mention_b);
  a.matches.push({other:b,confidence:o.confidence,basis:o.basis});b.matches.push({other:a,confidence:o.confidence,basis:o.basis});
 }
 for(const [personId,members] of groups){
  const row=identities.find(r=>r.person_id===personId);
  for(const m of members)for(const other of members){
   if(other===m)continue;
   const existing=m.matches.find(x=>x.other===other);
   const match={other,confidence:row.attribution,basis:row.basis+(existing?' '+existing.basis:'')};
   if(existing)Object.assign(existing,match);
   else m.matches.push(match);
  }
 }
 const offices=byId(data.offices||[],'mention_id');
 for(const m of people){
  m.office=offices.get(m.mention_id);
  m.keys=unique([m.surname_key,m.maiden_key].filter(Boolean));
  m.tokens=unique([m.given_uk,m.given_latin_normalized,({Теодосія:"Теодозія",Теодозія:"Теодосія",Пелагія:"Пелагея",Миколай:"Микола",Юрій:"Георгій",Йосиф:"Йосип"})[m.given_uk],...m.keys.flatMap(k=>[...lex.get(k)||[]])].filter(Boolean).map(plain));
  if(m.office)m.tokens.push(...plain(m.office.office_uk+' '+m.office.office_latin).split(' '));
  m.title=m.h?m.h.reading:m.e.title_uk;
 }
 byKey=byId(people,'id');
 people.sort((a,b)=>uk(a.surname_key||a.maiden_key||'Яяя',b.surname_key||b.maiden_key||'Яяя')||uk(a.given_uk,b.given_uk)||a.year-b.year||uk(a.id,b.id));
 $('surnames').innerHTML=[...lex.keys()].sort(uk).map(s=>'<option value="'+esc(s)+'"></option>').join('');
 $('year').insertAdjacentHTML('beforeend',unique(['1851',...events.map(yr)]).sort().map(n=>'<option>'+n+'</option>').join(''));
 
 $('count').textContent=houses.length+' номерів · '+count(events.length,'подія','події','подій');
 update(false);mini();
}
const W=9216,H=8704,FULL=5;
const map=L.map('map',{crs:L.CRS.Simple,zoomControl:false,attributionControl:false,minZoom:-2,maxZoom:7.75,zoomSnap:.25,zoomDelta:.75,wheelPxPerZoomLevel:100,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false,inertia:true,maxBoundsViscosity:.9});
const ll=(x,y)=>map.unproject([x,y],FULL), extent=L.latLngBounds(ll(0,0),ll(W,H));
map.setMaxBounds(extent.pad(.04));
const Paper=L.GridLayer.extend({createTile(c){
 const im=document.createElement('img'); im.alt='';im.draggable=false;im.decoding='async';
 const key=c.z+'/'+c.x+'/'+c.y;
 if(tiles[key])im.src=tiles[key];
 else im.src='data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
 return im;
}});
new Paper({tileSize:512,minZoom:-2,maxZoom:8,minNativeZoom:1,maxNativeZoom:FULL,noWrap:true,bounds:extent,keepBuffer:1,updateWhenIdle:false}).addTo(map);
const fitZ=()=>Math.max(-2,Math.floor(4*(FULL+Math.log2(Math.min(map.getSize().x/W,map.getSize().y/H))))/4);

function village(){map.setView(ll(W/2,H/2),fitZ(),{animate:false})}
function start(){
 const size=map.getSize(),room=Math.max(.45,Math.min(2.55,(size.x-94)/317,(size.y-120)/68));
 const z=Math.max(4.25,FULL+Math.floor(4*Math.log2(room))/4);
 const church=cad.find(h=>h.p===77);
 map.setView(ll(church.x,church.y),z-map.options.zoomDelta,{animate:false})
}
start();map.setMinZoom(fitZ());

const group=L.layerGroup().addTo(map);
// Кадастр 1851, ділянка 2057. Контур зчитано з тайлів 5/7/9 і 5/7/10.
const cemetery=L.polygon([[3918,5109],[3976,5055],[4026,5104],[4012,5120],[3973,5154]]
 .map(([x,y])=>ll(x,y)),{
 color:'#12382f',weight:2.5,fillColor:'#ffb43f',fillOpacity:.14,
 className:'cemetery',bubblingMouseEvents:false
}).bindTooltip('Цвинтар · 2057',{sticky:true});
function openCemetery(){
 openDialog('Цвинтар','<p>На кадастровій мапі 1851 року цвинтар позначено хрестами на ділянці №2057, ліворуч від напису «St. Maria».</p><p class="dim">Межі приблизно відтворено за історичною мапою.</p>');
}
cemetery.on('click',openCemetery)
 .on('mouseover',()=>cemetery.setStyle({fillOpacity:.32}))
 .on('mouseout',()=>cemetery.setStyle({fillOpacity:.14}))
 .on('add',()=>{
  const path=cemetery.getElement();
  path.setAttribute('role','button');
  path.setAttribute('aria-label','Цвинтар · Ділянка 2057');
  path.setAttribute('tabindex','0');
  path.onkeydown=e=>{
   if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();openCemetery()}
  };
 });
function corners(h){
 const t=h.ang*Math.PI/180,c=Math.cos(t),s=Math.sin(t);
 return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([dx,dy])=>ll(h.x+(c*h.w*dx-s*h.h*dy)/2,h.y+(s*h.w*dx+c*h.h*dy)/2));
}
function redraw(){
 if(!visible||!plots)return;
 group.clearLayers();
 cemetery.addTo(group);
 const z=map.getZoom(),zoomed=z>=4.5,scale=2**(z-FULL),box=map.getBounds().pad(.14);
 const used=[],items=unique([active,...show].filter(h=>h&&h.pos&&box.contains(h.pos)));
 let low=0;
 for(const h of items){
  const sel=active===h,uncertain=h.status==='tentative',color=sel?'#b13412':uncertain?'#94501d':'#12382f',name=siteTitle(h)+' · '+owner(h)+' · Ділянка '+h.p+' · '+label(h);
  const tooltip=h.no?'<strong>'+esc(siteTitle(h))+' · 1851</strong><br>'+esc(owner(h)):'';
  const point=map.latLngToContainerPoint(h.pos);
  if(zoomed){
   const c=corners(h);
   L.polygon(c,{color:'#fffceb',weight:5.1,fill:false,opacity:.95,interactive:false}).addTo(group);
   const rect=L.polygon(c,{weight:sel?3.6:2.35,color,dashArray:uncertain?'5 4':null,fillColor:'#ffb43f',fillOpacity:sel?.24:.07,className:'parcel parcel-'+h.p,bubblingMouseEvents:false}).addTo(group);
   if(tooltip)rect.bindTooltip(tooltip,{sticky:true});
   rect.on('click',()=>pick(h.p)).on('mouseover',()=>rect.setStyle({fillOpacity:.39})).on('mouseout',()=>rect.setStyle({fillOpacity:sel?.24:.07}));
   const el=rect.getElement();el.setAttribute('aria-label',name);el.setAttribute('role','button');el.dataset.parcel=h.p;
  }
  if(h.p===77){
   const icon=L.icon({className:'church-marker num-77',iconUrl:'assets/map/church_pin_small.webp',
    // iconSize:[76,76],iconAnchor:[38,76]});
    iconSize:[100,100],iconAnchor:[50,100]});
   L.marker(h.pos,{icon,title:'Церква · Ділянка 77',zIndexOffset:5000,bubblingMouseEvents:false})
    .on('click',()=>pick(h.p)).addTo(group).getElement().setAttribute('aria-label','Відкрити сторінку церкви · Ділянка 77');
   continue;
  }
  const offset=Math.min(119,Math.round((Math.abs(h.w*Math.sin(h.ang*Math.PI/180))+Math.abs(h.h*Math.cos(h.ang*Math.PI/180)))*scale*.5)+35);
  const y=point.y-offset,x=point.x;
  const full=(zoomed||items.length<10||sel)&&!used.some(([a,b])=>Math.abs(x-a)<67&&Math.abs(y-b)<34);
  if(!full&&zoomed)continue;
  if(full)used.push([x,y]);
  const text=h.no?'№'+h.no:h.p===76?'Дзв.':'Церква';
  const html=full?'<span class="flag">'+text+(uncertain?' ?':'')+'</span>':'<span class="pin"></span>';
  const ic=L.divIcon({className:'number num-'+h.p+(sel?' marked':'')+(uncertain?' uncertain':''),iconSize:full?[50,27]:[16,16],iconAnchor:full?[25,offset]:[8,8],html});
  let marker=L.marker(h.pos,{icon:ic,keyboard:true,title:tooltip?'':name,alt:name,zIndexOffset:sel?10000:full?2000:0,bubblingMouseEvents:false,autoPanOnFocus:false}).on('click',()=>pick(h.p)).addTo(group);
  if(tooltip)marker.bindTooltip(tooltip,{sticky:true});
  const el=marker.getElement();el.setAttribute('aria-label',name);el.addEventListener('keydown',ev=>{if(ev.key===' '){ev.preventDefault();pick(h.p)}});
 }
}
function mini(){
 const b=map.getBounds(),a=map.project(b.getNorthWest(),FULL),c=map.project(b.getSouthEast(),FULL);
 const elm=$('mini'),pic=elm.querySelector('img'),box=elm.querySelector('span');
 elm.hidden=map.getZoom()<=map.getMinZoom()+.35; const x=pic.clientWidth/W,y=pic.clientHeight/H;
 const cw=Math.max(9,Math.min(W,c.x-a.x)*x),ch=Math.max(9,Math.min(H,c.y-a.y)*y);
 const lim=(r,max)=>Math.max(0,Math.min(r,max));
 Object.assign(box.style,{left:pic.offsetLeft+lim((a.x+c.x)*x/2-cw/2,pic.clientWidth-cw)+'px',top:pic.offsetTop+lim((a.y+c.y)*y/2-ch/2,pic.clientHeight-ch)+'px',width:cw+'px',height:ch+'px'});
 $('minus').disabled=map.getZoom()<=map.getMinZoom();$('plus').disabled=map.getZoom()>=map.getMaxZoom();
}
map.on('moveend',redraw).on('move zoomend',mini);
$('mini').querySelector('img').onload=mini;
$('mini').onclick=e=>{
 const r=$('mini').querySelector('img').getBoundingClientRect();
 if(!e.detail)return village();
 map.setView(ll(W*(e.clientX-r.left)/r.width,H*(e.clientY-r.top)/r.height),Math.max(3.25,map.getZoom()),{animate:false});
};
let resizeTimer;
new ResizeObserver(()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{
 const wide=map.getZoom()<=map.getMinZoom()+.01;map.invalidateSize({pan:true,animate:false});map.setMinZoom(fitZ());if(wide)village();mini();
},75)}).observe($('stage'));
function toggle(val){visible=val;if(val){group.addTo(map);redraw()}else group.removeFrom(map);
 const b=$('spots');b.setAttribute('aria-pressed',val);b.title=val?'Сховати позначки':'Показати позначки';b.setAttribute('aria-label',b.title);
 b.innerHTML=val?icon('map-pin'):icon('map-pin-off')}
$('spots').onclick=()=>{toggle(!visible);say(visible?'Позначки ввімкнено':'Позначки приховано')};
$('allMap').onclick=village;
$('plus').onclick=()=>map.zoomIn(.75);$('minus').onclick=()=>map.zoomOut(.75);
function locate(h){
 const size=map.getSize();
 const z=Math.min(size.y<250?6:size.y<320?6.25:7.25,Math.max(6.25,map.getZoom()));
 const gap=size.y<290?29:size.y<385?15:0;
 map.setView(ll(h.x,h.y-gap/2**(z-FULL)),z,{animate:false})
}

function fitResults(){
 if(!show.length){say('Для цих записів немає точки на мапі');return}
 if(show.length===1){locate(show[0]);return}
 const size=map.getSize(),small=size.y<375;
 map.fitBounds(L.latLngBounds(show.map(h=>h.pos)),{paddingTopLeft:[46,small?79:101],paddingBottomRight:[small?50:78,small?34:66],maxZoom:6.25,animate:false});
}
$('go').onclick=()=>{toggle(true);if(active?.pos)locate(active);else fitResults()};
function numberTokens(v){return plain(v).split(' ').filter(n=>/^[0-9]+$/.test(n))}
function nameTokens(v){return plain(v).split(' ').filter(n=>n&&!/^[0-9]+$/.test(n))}
function matchName(m,tokens,maidenOnly=false){
 const ks=maidenOnly?[m.maiden_key].filter(Boolean):m.keys;
 return tokens.every(q=>known.has(q)?ks.some(k=>known.get(q).has(k)):m.tokens.some(part=>part.startsWith(q)&&(!maidenOnly||part===plain(m.given_uk)||part===plain(m.given_latin_normalized)||lex.get(m.maiden_key)?.has(part))));
}
function roleMatch(m,r){
 if(!r)return true;
 const c=m.role_code;
 if(r==='maiden')return !!m.maiden_key;
 if(r==='direct')return m.h?m.h.role==='власник у протоколі'&&!m.h.owner.includes('?'):m.surname_basis==='Прочитано в записі'&&!m.surname_uncertain;
 return ({main:['d','b','g','x','x2'],parent:['f','m','bf','bm','gf','gm'],grand:['ff','fm','mf','mm','gmf','gmm','bmf','bmm'],witness:['w','z','t1','t2']})[r]?.includes(c)
}
function chosenAddr(m,q){
 const hh=q.nos.length?m.hm.filter(h=>q.nos.every(n=>h.no===n)):m.hm;
 if(q.nos.length&&!m.address.some(a=>q.nos.every(n=>n===+a.no)))return null;
 if(q.place==='outside')return m.address.some(a=>a.locality!==villageName)&&!q.parcel?[]:null;
 if(!q.parcel&&!q.place)return hh;
 if(!hh.length&&q.place==='unplaced'&&!q.parcel)return [];
 const x=hh.filter(h=>(!q.parcel||h.p===+q.parcel)&&(!q.place||h.status===q.place));
 return x.length?x:null;
}
function collect(){
 const f=Object.fromEntries(fieldNames.map(k=>[k,$(k).value.trim()]));
 let q={...f,names:nameTokens(f.search),relative:nameTokens(f.second),nos:[...numberTokens(f.search),...numberTokens(f.house)].map(Number)};
 q.any=fieldNames.some(k=>q[k]);q.extra=['second','roles','house','parcel','place'].filter(k=>q[k]).length;
 const matched=new Set(),evs=new Set();
 shownM=[];
 for(const m of people){
  if(q.year&&q.year!==m.year||q.kind&&(q.kind==='метрики'?m.h:q.kind!==m.kind))continue;
  if(!roleMatch(m,q.roles)||!matchName(m,q.names,q.roles==='maiden'))continue;
  if(q.relative.length){
   if(!m.e)continue;
   const kin=$('kin').value;
   const rel=kin==='any'?m.e.ms.filter(t=>t!==m):m.links.filter(t=>kin==='related'||(kin==='parents'&&['батько','мати'].includes(t.type))||(kin==='child'&&t.type==='дитина')||(kin==='partner'&&(t.other||['наречений','наречена','чоловік','дружина','покійний чоловік'].includes(t.type)))).map(t=>t.m);
   if(!rel.some(r=>matchName(r,q.relative)))continue;
  }
  const hs=chosenAddr(m,q);if(!hs)continue;
  for(const h of hs)matched.add(h);
  if(m.e)evs.add(m.e);
  shownM.push(m)
 }
 if(!q.names.length&&!q.relative.length&&!q.roles&&(!q.year||q.year==='1851')&&(!q.kind||q.kind==='кадастр')){
  for(const h of plots.filter(h=>!h.m)){
   if((!q.nos.length||q.nos.every(n=>h.no===n))&&(!q.place||h.status===q.place)&&(!q.parcel||h.p===+q.parcel))matched.add(h);
  }
 }
 shownE=events.filter(e=>evs.has(e));
 shownH=houses.filter(x=>x.objects.some(h=>matched.has(h)));
 q.additional=[...matched].filter(h=>h.no==null&&h.p!==77);
 show=ordered([...matched].filter(h=>h.pos));
 q.keys=new Set(shownM.map(keyOf));q.matched=matched;
 return q;
}
let last={};
function update(frame=true,auto=false){
 last=collect();const q=last;
 if(auto)view=q.names.length||q.relative.length||q.roles||q.place==='outside'?'people':(q.kind&&q.kind!=='кадастр'||q.year&&q.year!=='1851')?'events':'houses';
 if(!shownH.length&&!q.additional.length&&shownM.length&&view==='houses')view='people';
 $('clear').hidden=!q.any;
 $('toggleFilters').classList.toggle('hasFilter',!!q.extra);
 $('toggleFilters').querySelector('span').textContent=q.extra?String(q.extra):$('advanced').hidden?'＋':'−';
 for(const [id,n] of [['houses',shownH.length],['people',shownM.length],['events',shownE.length]]){
  $(id).setAttribute('aria-pressed',id===view);$(id).querySelector('b').textContent=n;
 }
 renderList();redraw();
 if(frame){toggle(true);if(q.any&&show.length)fitResults();else if(!q.any)start()}
}
function applyFilters(){
 if(!$('person').hidden)back();
 update(true,true)
}
function clearSearch(){
 for(let k of fieldNames)$(k).value='';$('kin').value='related';
 $('advanced').hidden=true;$('toggleFilters').setAttribute('aria-expanded','false');
 view='houses'
}
function example(s){
 if(modal.open)modal.close();back();clearSearch();$('search').value=s;applyFilters();
}
$('clear').onclick=()=>{clearSearch();applyFilters();$('search').focus()};
$('toggleFilters').onclick=()=>{let a=$('advanced');a.hidden=!a.hidden;$('toggleFilters').setAttribute('aria-expanded',!a.hidden);$('toggleFilters').querySelector('span').textContent=last.extra|| (a.hidden?'＋':'−')};
for(const id of ['houses','people','events'])$(id).onclick=()=>{view=id;renderList()};
$('kin').onchange=applyFilters;
for(const id of fieldNames)$(id).addEventListener($(id).tagName==='SELECT'?'change':'input',applyFilters);

const option=(id,title,cls='rowbtn',ico='')=>'<button class="'+cls+'" '+id+'>'+(ico?icon(ico):'')+title+'</button>';
const houseJump=h=>option('data-plot="'+h.p+'"',esc(site(h)),'inlinehouse');
const tag=m=>'<button class="tagger" data-pin="'+m.id+'" aria-label="Порівняти · '+esc(m.display_uk)+'" aria-pressed="'+chosen.includes(m.id)+'">'+icon('columns-2')+'<span>'+(chosen.includes(m.id)?'Обрано':'Зіставити')+'</span></button>';
const proofLink=m=>option('data-proof="'+(m.h?m.id:stripKey(m.e))+'"','Рукопис','rowbtn','scan-line');
const eventLink=e=>option('data-event="'+e.event_id+'"','Весь запис','rowbtn','book-open');
const jumpAddr=a=>{
 const hs=a.locality===villageName&&byHouse.get(+a.no);
 if(!hs)return esc(numLabel(a));
 const h=hs.find(h=>h.status==='located')||hs.find(h=>h.pos)||hs[0];
 return houseJump(h)+(a.number_check?' †':'')
};
const detailLine=m=>m.h?'Ділянка '+m.h.p+' · '+esc(label(m.h)):esc(m.e.title_uk);
function contacts(m){
 const shown=m.links.filter(x=>x.forward||x.type==='дитина'||x.other||x.type==='наречена'||x.type==='дружина');
 if(!shown.length)return '';
 return shown.map(k=>cap(k.type)+' — '+esc(k.m.display_uk)).join(' · ')
}
function officeNote(m){
 const o=m.office;
 return o?'<div class="context"><b>'+esc(o.office_uk)+'</b> · <i>'+esc(o.office_latin)+'</i><br>'+esc(o.note_uk)+'</div>':'';
}
function who(m){
 return '<article class="entry" data-hit="'+m.id+'"><div class="pathline"><span class="microlabel">'+esc(m.h?'Кадастр':m.role)+'</span> · <time>'+(m.h?'1851':stamp(m.e))+'</time> · '+m.address.map(jumpAddr).join(' / ')+'</div>'+
 '<h3>'+esc(m.display_uk)+'</h3>'+officeNote(m)+'<div class="dim">'+(m.h?detailLine(m)+'<br>'+esc(m.h.reading):cap(m.kind)+' · '+detailLine(m))+'</div>'+
 (contacts(m)?'<div class="context">'+contacts(m)+'</div>':'')+
 (m.matches.length?'<div class="clue">'+option('data-related="'+m.id+'"','Зіставлення · '+m.matches.length,'rowbtn','columns-2')+'</div>':'')+
 '<div class="bottom">'+(m.h?option('data-plot="'+m.h.p+'"','До хати','rowbtn','map-pin'):option('data-detail="'+m.id+'"','Весь запис','rowbtn','book-open'))+proofLink(m)+tag(m)+'</div></article>';
}
function eventRow(e,inside=false){
 const hits=e.ms.filter(m=>last.keys.has(m.id)),filtered=last.names.length||last.relative.length||last.roles;
 const opts=e.ms.filter(m=>m.matches.length);
 const focus=filtered&&hits.length?hits.map(m=>cap(m.role)+' — '+esc(m.display_uk)).join('<br>'):esc(e.details_uk);
 return '<article class="entry"><div class="pathline"><span class="microlabel">'+esc(e.event_type)+'</span> · <time>'+stamp(e)+'</time> · '+e.address.map(jumpAddr).join(' / ')+'</div><h3>'+esc(e.title_uk)+'</h3>'+
 (e.age_text?'<div class="dim">Вік · '+esc(e.age_text)+'</div>':'')+
 (focus?'<div class="context">'+focus+'</div>':'')+
 (e.review_note&&inside?'<div class="notice">'+esc(e.review_note)+'</div>':'')+
 '<div class="bottom">'+eventLink(e)+proofLink(e.ms[0])+
 (opts.length?option('data-related="'+opts[0].id+'"','Збіги','rowbtn','columns-2'):'')+'</div></article>';
}
function houseRow(o){
 const h=o.objects.find(v=>v.status==='located'&&last.matched.has(v))||o.objects.find(v=>v.pos&&last.matched.has(v))||o.objects.find(v=>last.matched.has(v))||o.objects[0];
 let extra='';
 const hits=shownM.filter(m=>m.e&&m.hm.some(x=>x.no===o.no));
 if((last.names.length||last.relative.length||last.roles)&&hits.length)extra='<small class="match">'+esc(unique(hits.map(m=>m.display_uk)).slice(0,2).join(' · '))+'</small>';
 const n=last.any?o.entries.filter(e=>shownE.includes(e)).length:o.entries.length;
 const places=o.objects.map(x=>x.p).join(', ');
 const hint=h.status==='located'?'':' · '+label(h);
 return '<button data-plot="'+h.p+'"><span class="num '+(h.status==='tentative'?'warn':!h.pos?'noMap':'')+'">'+(h.no||'—')+'</span><span class="owner">'+esc(unique(o.objects.map(owner)).join(' · '))+'<small>'+(o.objects.length>1?'Ділянки ':'Ділянка ')+places+esc(hint)+'</small>'+extra+'</span><span class="nEvents" title="Подій у вибірці">'+(n||'–')+icon('chevron-right')+'</span></button>'
}
function renderList(){
 const n=unique(show.filter(h=>h.no).map(h=>h.no)).length;
 const near=unique(show.filter(h=>h.no&&h.status==='tentative').map(h=>h.no)).filter(no=>!show.some(h=>h.no===no&&h.status==='located')).length;
 let summary=view==='houses'?'На мапі '+n+' з '+shownH.length+' номерів'+(near?' · '+near+' приблизно':''):view==='people'?'Згадки ≠ люди · * за родичем':'Дати подій · † перевірити номер';
 if(!shownH.length&&!shownM.length&&last.additional.length)summary='Кадастровий протокол · 1851';
 $('total').innerHTML='<span>'+summary+'</span>'+option('data-help="1"',view==='houses'?'Легенда':'Позначення');
 let html=view==='people'?shownM.map(who).join(''):view==='events'?shownE.map(e=>eventRow(e)).join(''):shownH.map(houseRow).join('')+last.additional.map(h=>houseRow({objects:[h],entries:[],no:null})).join('');
 if(!html){
  const msg=view==='events'&&shownH.length?'Для цих номерів у вибірці немає метричних подій. Перегляньте записи кадастру.':view==='houses'&&shownM.length?'У цих згадок інша місцевість або номер поза кадастровим переліком.':'Спробуйте частину прізвища або приберіть один із фільтрів. У книгах ще є неопрацьовані сторінки.';
  html='<div class="empty"><strong>Збігів у цьому розділі немає</strong>'+msg+'<div class="bottom">'+(shownH.length?option('data-view="houses"','Хати','pill'):'')+(shownM.length?option('data-view="people"','Згадки','pill'):'')+option('data-reset="1"','Очистити пошук','pill')+'</div></div>';
 }
 $('list').innerHTML=html+'<div class="marknotes">Кількість подій у вибірці — '+events.length+'. Відсутність події в атласі ще не означає, що її немає в книзі. '+option('data-help="1"','Джерела й охоплення','inlinehouse')+'</div>';
 $('list').scrollTop=0;
}
function rowPic(key,text){
 return '<button class="rowproof" data-proof="'+key+'"><img loading="lazy" alt="Фрагмент рукопису" src="'+localPic(key)+'"><span class="line"><span>'+esc(text)+'</span>'+icon('expand')+'</span></button>'
}
function housePart(h,main){
 const source='Протокол 1851 · скан '+h.ps+' · ділянка '+h.p;
 const risk=h.status==='tentative'?'Пунктир позначає ймовірне місце. Прив’язку до будівлі ще слід перевірити.':h.status==='unplaced'?'Для цієї ділянки ще немає надійної прив’язки до мапи.':'';
 const relation=h.role==='спадкоємці'?'У протоколі стоїть Erben. Названо особу, чиїм спадкоємцям належала нерухомість.':h.role==='вдова'?'Witwe означає «вдова». У рядку наведено ім’я чоловіка.':'';
 return '<div class="home"><div class="eyebrow">1851 · Ділянка №'+h.p+'</div>'+(main?'<h1>'+siteTitle(h)+'</h1>':'<h2>Інша споруда з №'+h.no+'</h2>')+
 '<div class="ownerline"><span>Запис у графі власника</span><b>'+esc(owner(h))+'</b></div><div class="source">'+esc(h.reading)+'</div>'+
 (relation?'<p class="dim">'+relation+'</p>':'')+(h.note?'<p class="dim">'+esc(h.note)+'</p>':'')+
 (risk?'<div class="notice">'+icon('triangle-alert')+risk+'</div>':'')+rowPic('p'+h.p,source)+
 '<div class="bottom">'+(h.pos?option('data-plot="'+h.p+'"','На мапі','rowbtn','map-pin'):'')+
 (h.map_url?url(h.map_url,'Аркуш мапи'):'')+url(h.protocol_url,'Протокол')+'</div>'+
 archiveHint+(h.m?'<div class="bottom">'+option('data-example="'+esc(h.surname_key)+'"','Усі згадки · '+esc(h.surname_key),'pill')+tag(h.m)+'</div>':'')+'</div>';
}
function pick(p){
 const h=byPlot.get(+p);if(!h)return;
 const page=pageByParcel.get(+p);
 if(page){window.location.assign(page);return;}
 if(modal.open)modal.close();
 if(!active){indexOffset=$('directory').scrollTop;listOffset=$('list').scrollTop}
 active=h;$('directory').hidden=true;$('person').hidden=false;
 const other=(byHouse.get(h.no)||[]).filter(a=>a!==h);
 const body=housePart(h,true)+other.map(a=>housePart(a,false)).join('');
 let info='';
 if(h.no){
  const matches=h.entries.filter(e=>shownE.includes(e));
  const orderedEvents=unique([...matches,...h.entries]);
  info='<div class="events"><h2>Події за номером · '+h.entries.length+'</h2><p class="dim">Показано всі опрацьовані події в Бонарівці з №'+h.no+'. '+(last.any&&matches.length?'Спочатку збіги з пошуком. ':'')+'Номер стосується події. Він не встановлює місця проживання кожного згаданого родича.</p>'+
   (h.entries.length?orderedEvents.map(e=>eventRow(e,true)).join(''):'<div class="marknotes">У переглянутих записах подій з цим номером поки не знайдено.</div>')+'</div>';
 }
 $('story').innerHTML=body+info+'<div class="marknotes">* Прізвище відновлено за родинним зв’язком. Знак питання вказує на непевне прочитання. † Номер має примітку.<br>Збіг номера у різні роки варто звірити за іменами та іншими джерелами.</div>';
 $('story').scrollTop=0;toggle(true);if(h.pos)locate(h);else say('Цей рядок поки без точки на мапі');
 $('prev').disabled=$('next').disabled=scope().length<2;redraw();
}
function scope(){return shownH.map(o=>o.objects.find(h=>last.matched.has(h)&&h.status==='located')||o.objects.find(h=>last.matched.has(h)))}
function step(dir){const a=scope(),i=a.findIndex(h=>h.no===active?.no);if(a.length)pick(a[(i+dir+a.length)%a.length].p)}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
function back(){
 if(!active)return;
 active=null;$('person').hidden=true;$('directory').hidden=false;$('story').innerHTML='';
 $('directory').scrollTop=indexOffset;$('list').scrollTop=listOffset;redraw()
}
$('back').onclick=back;
document.addEventListener('keydown',e=>{if(!modal.open&&e.key==='Escape'&&!['INPUT','SELECT'].includes(e.target.tagName))back()});
const modal=$('modal');
function openDialog(title,html,record=false){
 modal.classList.toggle('record',record);$('modtitle').textContent=title;$('inner').innerHTML=html;
 modal.showModal();$('inner').scrollTop=0;
}
$('close').onclick=()=>modal.close();
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}});
function proofPic(title,caption,key,links,note){
 openDialog(title,'<p>'+caption+'</p><div class="recordTools"><div><button id="less" aria-label="Зменшити рядок">'+icon('minus')+'</button><button id="more" aria-label="Збільшити рядок">'+icon('plus')+'</button><button id="fit" aria-label="Умістити рядок">'+icon('scan')+'</button></div><div>'+links+'</div></div>'+
 '<div class="strip" tabindex="0"><img alt="'+esc(title)+'" src="'+localPic(key)+'"></div><p class="dim">'+note+'</p>'+archiveHint,true);
 const box=modal.querySelector('.strip'),pic=box.firstElementChild;
 let ratio=1;
 function adjust(to){
  const center=(box.scrollLeft+box.clientWidth/2)/Math.max(box.scrollWidth,1);
  ratio=Math.max(1,Math.min(to,6));pic.style.width=(ratio*100)+'%';
  box.scrollLeft=center*box.scrollWidth-box.clientWidth/2;
  $('less').disabled=ratio<=1;$('more').disabled=ratio>=6
 }
 $('less').onclick=()=>adjust(ratio/1.5);$('more').onclick=()=>adjust(ratio*1.5);$('fit').onclick=()=>adjust(1);
 if(box.clientWidth<650){
  const hint=document.createElement('p');hint.className='dim swipe';hint.textContent='Гортайте зображення вбік або натисніть кнопку з чотирма кутиками, щоб побачити весь рядок.';box.after(hint);
  adjust(Math.min(3,950/box.clientWidth));box.scrollLeft=0
 }else adjust(1)
}



const actionName=(k,s)=>option(k,esc(s),'pill');
const clearDialog=()=>{if(modal.open)modal.close()};
let returnTo=null;
function source(key){
 const wasOpen=modal.open;
 if(!wasOpen)returnTo=null;
 if(key.startsWith('p')){
  const h=byPlot.get(+key.slice(1));
  proofPic('Протокол · 1851','<b>Ділянка №'+h.p+' · '+siteTitle(h)+'</b> &nbsp; '+esc(owner(h)),key,url(h.protocol_url,'Скан '+h.ps)+(h.map_url?url(h.map_url,'Мапа'):''),
  esc(h.reading)+' · '+label(h)+'. '+esc(h.note||'')+' Номер ділянки записано ліворуч, номер хати — в окремій графі праворуч.');
 }else{
  const e=events.find(o=>stripKey(o)===key);
  if(!e)return;
  proofPic(cap(e.event_type)+' · '+stamp(e),'<b>'+esc(e.title_uk)+'</b> &nbsp; '+esc(eventLabel(e))+' · рядок '+e.row_on_scan,key,url(e.original_url,sourceLabel(e,'Скан '+e.scan)),
  esc(e.excerpt_latin)+(e.review_note?'<br><br>'+esc(e.review_note):''));
 }
 if(wasOpen&&returnTo){
  const from=returnTo;
  $('inner').insertAdjacentHTML('afterbegin','<button id="returnTo" class="goback">← Назад до перегляду</button>');
  $('returnTo').onclick=from;
 }
}
function pairBtn(m,n){return option('data-pair="'+m.id+','+n.id+'"','Зіставити','tagger','columns-2')}
function relatedHTML(m){
 if(!m.matches.length)return '';
 return '<div class="helpbox"><div class="sectionlabel">Зіставлення · '+esc(m.display_uk)+'</div>'+m.matches.map(({other:o,confidence:c,basis:b})=>'<div class="meet"><div class="comparebar"><strong>'+(o.h?'1851 · '+siteTitle(o.h):stamp(o.e))+' · '+esc(o.role)+'</strong>'+pairBtn(m,o)+'</div><div class="dim">'+cap(c)+' · '+esc(b)+'</div></div>').join('')+'</div>';
}
function matchDialog(id){
 const m=byKey.get(id);
 returnTo=()=>matchDialog(id);openDialog('Зв’язки між записами',relatedHTML(m)+'<p class="dim">Кожну згадку збережено окремо. Кнопка «Зіставити» відкриває обидва записи.</p>')
}
function eventDetail(e,id=''){
 if(!e)return;
 returnTo=()=>eventDetail(e,id);
 const indexes=e.ms.filter(m=>m.id===id||(!id&&last.any&&last.keys.has(m.id)));
 const all=unique([...indexes,...e.ms]);
 const x=all.map(m=>'<div class="pairrow '+(indexes.includes(m)?'named':'')+'"><div><div class="dim">'+esc(cap(m.role))+'</div><b>'+esc(m.display_uk)+'</b>'+officeNote(m)+
 (m.surname_basis!=='Прочитано в записі'?'<div class="dim">'+esc(m.surname_basis)+'</div>':'')+
 (m.maiden_key?'<div class="dim">Дівоче · '+esc(m.maiden_basis)+'</div>':'')+
 (m.keys.length?'<div class="micro">'+m.keys.map(k=>option('data-example="'+esc(k)+'"',esc(k),'inlinehouse')).join(' ')+'</div>':'')+
 '</div>'+tag(m)+'</div>').join('');
 let lines=e.address.map(a=>cap(a.relation)+' '+jumpAddr(a)+(a.number_check?' · '+esc(a.number_check):'')).join('<br>');
 const same=false?'<div class="micro">'+option('data-demo="names"','Порівняти дві згадки дідів','pill','columns-2')+'</div>':'';
 const details=[e.secondary_date?cap(e.secondary_type)+' · '+date(e.secondary_date):'',e.age_text?'Вік · '+esc(e.age_text):''].filter(Boolean).join(' · ');
 openDialog(cap(e.event_type)+' · '+stamp(e),'<h3>'+esc(e.title_uk)+'</h3><p class="details">'+lines+'</p><div class="dim">'+details+'</div>'+
 (e.review_note?'<div class="linknote">'+esc(e.review_note)+'</div>':'')+same+
 rowPic(stripKey(e),scanLabel(e)+' · рядок '+e.row_on_scan)+
 '<div class="proofnote">'+esc(e.excerpt_latin)+'</div>'+url(e.original_url,sourceLabel(e,'Оригінал зі сховища'))+
 '<div class="microlabel">Люди в записі · '+e.ms.length+'</div><div class="details">'+x+'</div><p class="clue">* Прізвище встановлене за родинним зв’язком. Знак питання означає невпевнене прочитання.</p>'+
 e.ms.map(relatedHTML).join('')+'<div class="micro">'+(chosen.length===2?option('data-compare="1"','Порівняти вибране','pill','columns-2'):'')+'</div>');
}
function pin(id){
 const now=chosen.indexOf(id);
 if(now===-1){
  if(chosen.length>=2){if(modal.open){compare(chosen)}else say('Вибрано дві згадки. Зніміть одну з позначок.');return}
  chosen.push(id)
 }else chosen.splice(now,1);
 updateTray();
 if(chosen.length===2&&now===-1)compare([...chosen])
}
function updateTray(){
 $('tray').hidden=!chosen.length;
 $('selected').textContent=chosen.length===1?'1 з 2 · '+byKey.get(chosen[0]).display_uk:'Вибрано дві згадки';
 $('compare').disabled=chosen.length!==2;
 for(const b of document.querySelectorAll('button[data-pin]')){
  let on=chosen.includes(b.dataset.pin);b.setAttribute('aria-pressed',on);b.querySelector('span').textContent=on?'Обрано':'Зіставити'
 }
}
function compareCard(m,num){
 const e=m.e,h=m.h,key=h?m.id:stripKey(e);
 const properties=h?['Графа власника · '+esc(h.reading),'Будівельна ділянка №'+h.p,esc(label(h)),esc(h.note||'')].filter(Boolean):
 m.links.map(f=>'<b>'+esc(cap(f.type))+'</b> · '+esc(f.m.display_uk));
 if(e?.age_text)properties.push('Вік у записі · '+esc(e.age_text));
 if(e&&e.event_type==='шлюб'&&['g','b'].includes(m.role_code))properties.push(esc(e.details_uk.split(' · ').find(line=>line.toLowerCase().startsWith(m.role))||''));
 return '<div class="comparecard"><div class="microlabel">'+(h?'1851':stamp(e))+' · '+esc(m.role)+'</div><h3>'+esc(m.display_uk)+'</h3>'+officeNote(m)+'<div class="details">'+
 (h?'Кадастр':cap(e.event_type)+' · '+esc(e.title_uk))+'<br>'+ (h?'Номер у протоколі':'Номер у метриці')+' · '+m.address.map(jumpAddr).join(' / ')+'</div>'+
 '<div class="helpbox">'+(properties.length?properties.join('<br>'):'У цьому рядку родичів особи не встановлено.')+'</div>'+
 (m.maiden_key?'<div class="dim">Дівоче прізвище · '+esc(m.maiden_basis)+'</div>':'')+
 (e?'<div class="dim">'+esc(m.surname_basis)+'</div>':'')+
 rowPic(key,h?'Протокол · скан '+h.ps+' / '+h.p:scanLabel(e)+' · рядок '+e.row_on_scan)+
 '<div class="bottom">'+(h?houseJump(h):eventLink(e))+url(h?h.protocol_url:e.original_url,h?'Оригінал':sourceLabel(e,'Оригінал'))+'</div>'+
 (e?.review_note?'<div class="clue">'+esc(e.review_note)+'</div>':'')+'</div>'
}
function compare(ids){
 if(ids.length!==2)return;
 const ms=ids.map(id=>byKey.get(id));if(ms.some(m=>!m))return;
 returnTo=()=>compare(ids);
 const [a,b]=ms,match=a.matches.find(m=>m.other===b);
 let note=match?esc(match.confidence+' · '+match.basis):'Спершу звірте роль, подружжя та батьків. Однакові імена й номер хати самі по собі не доводять, що йдеться про одну людину.';
 const study=data.research.find(x=>[a.mention_id,b.mention_id].includes(x.left_mention)&&[a.mention_id,b.mention_id].includes(x.right_mention));
 if(study)note=esc(study.hypothesis+' '+study.next_source);
 if(a.e&&a.e===b.e)note='Дві різні ролі в одному записі. Звірте, через кого кожна людина пов’язана з подією.';
 openDialog('Зіставлення згадок','<div class="grid2">'+ms.map(compareCard).join('')+'</div><div class="linknote">'+note+'</div>'+
 '<div class="comparebar"><span class="dim">Зберігаємо обидві згадки окремо.</span>'+
 (chosen.length?option('data-clear-pins="1"','Скасувати вибір','pill'):'')+'</div>',true);
}





$('compare').onclick=()=>compare([...chosen]);
$('clearPins').onclick=()=>{chosen=[];updateTray()};
function info(){
 returnTo=info;
 const tally=data.coverage.map(d=>{
  const note=localPic('m'+d.scan+'-note');
  const count=d.counted_rows?' · '+d.indexed_rows+' з '+d.counted_rows:'';
  return '<div class="pairrow">'+url(d.original_url,sourceLabel(d,'Скан '+d.scan))+
   '<span>'+esc(d.record_type)+count+(note?'<br>'+url(note,'Переглянути фрагмент'):'')+'</span></div>';
 }).join('');
 openDialog('Як читати атлас','<div class="microlabel">Бонарівка · Bonarówka</div>'+
 '<p>Введіть одне прізвище або повне ім’я. Пошук упізнає, наприклад, Лиско, Lisko та Łysko. Дівочі прізвища теж індексовані. Пошук враховує деякі варіанти імен, наприклад Теодосія й Теодозія. У меню «Ще» можна додати ім’я або прізвище родича. Виберіть «Пара», щоб знайти подружжя або спільних батьків дитини. Для пошуку свідка чи будь-кого поруч виберіть «У тому ж записі».</p>'+
 '<div class="microlabel">Мапа та протокол · 1851</div>'+
 '<p>Зелена рамка позначає зіставлене місце, коричневий пунктир із «?» — припущення, червона рамка — відкриту картку. Контури приблизні. За малого масштабу видно точки. Наблизьте мапу, щоб прочитати номери, або натисніть на значок позначки, щоб їх сховати.</p>'+
 '<p>У протоколі 148 пронумерованих рядків. Серед них є пропуск №17, дзвіниця й церква. У 145 рядках зазначено 138 різних номерів хат. Номер будівельної ділянки й номер хати читаємо в різних графах.</p>'+
 '<p>У мозаїці нанесено 136 точок, зокрема 49 приблизних. Дев’ять номерів хат поки без точки. Повтор номера може означати іншу споруду при тому самому господарстві. Власник за кадастром міг не жити в хаті. Пізніші виправлення мапи й зміни нумерації потребують окремої звірки.</p>'+
 '<div class="footlinks">'+url(units.map,'Кадастрова мапа')+url(units.proto,'Протокол')+'</div>'+
 '<div class="microlabel">Метричні книги · вибірка</div>'+
 '<p>Індексовано ' + events.length + ' подій і ' + data.mentions.length + ' персональних згадок. У метричній книзі з Ряшева для кожного запису зазначено номер скану та рядка. Фільтр року враховує дату народження, а не хрещення. Вибіркові рядки за давніші роки прочитано частково, імена окремих хрещених та інших родичів ще потребують перевірки. У кадастрі ще 144 згадки імен, зокрема про спадкоємців і вдів. Кількість згадок не визначає кількості людей. Відкрита картка хати показує всі опрацьовані події за її номером.</p>'+
 '<p>* Прізвище встановлено за родинним зв’язком, зокрема за іменем батька після <i>filia</i>. Знак питання вказує на сумнівне прочитання. † До місця або номера є примітка. Події з припискою Budy збережено окремо. Хрещені батьки та свідки теж доступні через пошук. Усі прочитання попередні.</p>'+
 '<details><summary>Індексовані рядки на кожному скані</summary>'+tally+'</details>'+
 '<div class="footlinks">'+url(units.metr,'Метрична книга')+'</div>'+
 '<p class="dim">Джерела зображень — Archiwum Państwowe w Przemyślu та Archiwum Państwowe w Rzeszowie, Szukaj w Archiwach. Для переходу до повного скану потрібен інтернет. Фрагменти збережені в окремих файлах. Мапа використовує Leaflet, база працює через sql.js.</p>');
}
$('info').onclick=info;
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const d=b.dataset;
 if(d.example)example(d.example);
 else if(d.plot)pick(+d.plot);
 else if(d.detail)eventDetail(byKey.get(d.detail).e,d.detail);
 else if(d.event)eventDetail(byEvent.get(+d.event));
 else if(d.view){view=d.view;renderList()}
 else if(d.proof)source(d.proof);
 else if(d.pin)pin(d.pin);
 else if(d.related)matchDialog(d.related);
 else if(d.pair)compare(d.pair.split(','));
 else if(d.compare)compare([...chosen]);
 else if(d.clearPins){clearDialog();chosen=[];updateTray()}
 else if(d.reset){back();clearSearch();applyFilters();$('directory').scrollTop=0}
 else if(d.help)info();
});
async function boot(){
 let content=fallback;
 try{
  const SQL=await initSqlJs({wasmBinary:await bytes('vendor/sql-wasm.wasm')});
  db=new SQL.Database(await bytes('data/Bonarivka_Atlas.sqlite'));db.run('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
  const read=Object.fromEntries(Object.entries(sql).map(([key,query])=>{
   let r=db.exec(query)[0];if(!r)return [key,[]];return [key,r.values.map(v=>Object.fromEntries(r.columns.map((n,i)=>[n,v[i]])))];
  }));
  // A legacy snapshot can lack identities even when SQLite has them.
  if(Array.isArray(fallback.identities)&&!read.identities)throw Error('Застаріла схема запитів');
  if(Object.keys(sql).some(k=>!(k==='identities'&&!Array.isArray(fallback[k]))&&read[k].length!==fallback[k].length))throw Error('Неповна вибірка');
  content=read;dbState='SQLite · лише читання'
 }catch(e){db=null;dbState='Збережена вибірка · SQLite не запустилася в цьому браузері'}
 init(content);document.documentElement.dataset.database=db?'sqlite':'snapshot';
}

await boot();
})().catch(error=>{console.error(error);document.getElementById("count").textContent="Помилка завантаження. Запустіть сайт через HTTP-сервер.";});
