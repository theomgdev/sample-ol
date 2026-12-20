'use strict';
// Optional ASP.NET endpoint, including the trailing slash.
const baseApiUrl = '';
if (typeof ol==='undefined') {
    $('boot').textContent=t('Map tools failed to load. Reload the page.','Harita araçları yüklenemedi. Sayfayı yenileyin.');
    throw new Error('OpenLayers failed to load');
}
const key = 'ck:sample-ol:lines:v1';
const source = new ol.source.Vector({wrapX:false});
const basemap = new ol.layer.Tile({source:new ol.source.OSM()});
const lineStyle = (color,dashed=false) => [
    new ol.style.Style({stroke:new ol.style.Stroke({color:'#ffffffee',width:7})}),
    new ol.style.Style({stroke:new ol.style.Stroke({color,width:4,lineDash:dashed?[9,5]:undefined})})
];
const styles = {saved:lineStyle('#006d89'),draft:lineStyle('#be5100',true),selected:lineStyle('#8a37ad')};
let pending=null,selected=null;
const lines = new ol.layer.Vector({source,style:f=>f===pending?styles.draft:f===selected?styles.selected:styles.saved});
const view = new ol.View({center:ol.proj.fromLonLat([34.8,39.1]),zoom:6,enableRotation:false});
const map = new ol.Map({
    target:'map',layers:[basemap,lines],view,
    controls:[new ol.control.ScaleLine(),new ol.control.Attribution({collapsible:false})]
});
// DragPan checks focus on pointerdown, before the browser's default mousedown focus.
map.on('pointerdown',({originalEvent})=>{
    if (originalEvent.isPrimary && originalEvent.button===0) {
        map.getTargetElement().focus({preventScroll:true});
    }
});
const draw = new ol.interaction.Draw({
    type:'LineString',wrapX:false,stopClick:true,
    condition:e=>e.originalEvent.button===0 && e.originalEvent.isPrimary!==false &&
        !e.originalEvent.ctrlKey && !e.originalEvent.metaKey && !e.originalEvent.altKey
});
draw.setActive(false);
map.addInteraction(draw);

const records=()=>source.getFeatures().filter(f=>f!==pending);
const geometry=f=>f.getGeometry().getCoordinates();
const meters=f=>ol.sphere.getLength(f.getGeometry());
const number=(n,digits)=>n.toLocaleString(t('en-US','tr-TR'),{minimumFractionDigits:digits,maximumFractionDigits:digits});
const distance=f=>meters(f)>=1000 ? number(meters(f)/1000,2)+' km' : number(meters(f),1)+' m';
const description=f=>distance(f)+' · '+geometry(f).length+t(' points',' nokta');
let noticeTimer;
function notify(message) {
    clearTimeout(noticeTimer);
    $('status').textContent=message;
    noticeTimer=setTimeout(()=>$('status').textContent='',4200);
}
function reveal() {
    lines.setVisible(true);
    $('linesOn').checked=true;
}
function fit(extent) {
    reveal();
    view.fit(extent,{padding:[48,68,54,48],maxZoom:16});
}
function home() {
    view.setCenter(ol.proj.fromLonLat([34.8,39.1]));
    view.setZoom(6);
}
$('zoomIn').onclick=()=>view.setZoom(view.getZoom()+1);
$('zoomOut').onclick=()=>view.setZoom(view.getZoom()-1);
$('extent').onclick=home;
$('fitAll').onclick=()=>source.isEmpty()?home():fit(source.getExtent());
$('layersBtn').onclick=()=>desk.toggle('layers');
$('tilesOn').onchange=e=>basemap.setVisible(e.target.checked);
$('linesOn').onchange=e=>lines.setVisible(e.target.checked);
$('opacity').oninput=e=>{
    basemap.setOpacity(Number(e.target.value)/100);
    $('percent').value=e.target.value+'%';
};
$('helpBtn').onclick=()=>desk.toggle('help');
function readout(coordinate) {
    $('position').textContent=coordinate.map(v=>v.toFixed(1)).join('  /  ')+' m';
    $('zoom').textContent='Z '+view.getZoom().toFixed(1);
}
map.on('pointermove',evt=>readout(evt.coordinate));
view.on('change:resolution',()=>readout(view.getCenter()));
readout(view.getCenter());

let sketch=null;
function measure() {
    const points=sketch ? geometry(sketch).slice(0,-1) : [];
    const n=points.length;
    $('measure').textContent=n+' '+t(n===1?'point':'points','nokta')+' · '+(n>1?distance(new ol.Feature(new ol.geom.LineString(points))):'0 m');
    $('finish').disabled=n<2;
    $('undo').disabled=!n;
    $('guide').textContent=n<2?t('Place at least two points.','En az iki nokta yerleştir.'):
        t('Double-click or right-click to finish.','Çift tıkla veya sağ tıkla bitir.');
}
function mode(on) {
    notify('');
    draw.setActive(on);
    $('map').classList.toggle('drawing',on);
    $('drawBar').hidden=!on;
    $('draw').disabled=on;
    $('example').disabled=on;
    $('startHere').classList.remove('open');
    if (on) {
        if (compact.matches) desk.hideAll();
        reveal();
        $('map').focus({preventScroll:true});
    }
    sketch=null;
    measure();
}
function begin(at) {
    if (pending) {
        desk.open('editor');
        notify(t('Save or discard your current line first.','Önce mevcut çizgiyi kaydet veya çizimden vazgeç.'));
        return;
    }
    if (draw.getActive()) return;
    mode(true);
    if (at) draw.appendCoordinates([at]);
}
$('draw').onclick=()=>begin();
$('undo').onclick=()=>{draw.removeLastPoint();measure();};
$('cancel').onclick=()=>mode(false);
$('finish').onclick=()=>draw.finishDrawing();
draw.on('drawstart',e=>{
    sketch=e.feature;
    sketch.getGeometry().on('change',measure);
    measure();
});
draw.on('drawabort',()=>{sketch=null;measure();});
draw.on('drawend',e=>edit(e.feature));

// Right-click never adds an unrequested trailing vertex.
$('map').addEventListener('contextmenu',e=>{
    if (e.target.closest('.ol-control')) return;
    e.preventDefault();
    if (draw.getActive()) {
        if (!$('finish').disabled) draw.finishDrawing();
        else notify(t('Place two points first.','Önce iki nokta yerleştir.'));
        return;
    }
    const menu=$('startHere');
    const at=map.getEventCoordinate(e);
    const [x,y]=map.getEventPixel(e);
    menu.classList.add('open');
    menu.style.left=Math.max(0,Math.min(x,map.getSize()[0]-menu.offsetWidth))+'px';
    menu.style.top=Math.max(0,Math.min(y,map.getSize()[1]-menu.offsetHeight))+'px';
    menu.onclick=()=>{menu.classList.remove('open');begin(at);};
});
document.addEventListener('pointerdown',e=>{
    if (!e.target.closest('#startHere')) $('startHere').classList.remove('open');
});
map.on('singleclick',e=>{
    if (draw.getActive()) return;
    const f=map.forEachFeatureAtPixel(e.pixel,feature=>feature,{hitTolerance:6});
    if (f && f===pending) desk.open('editor');
    else if (f) inspect(f);
});
function edit(f,title='') {
    mode(false);
    if (!meters(f)) return notify(t('Use two different points.','İki farklı nokta seç.'));
    reveal();
    pending=f;
    source.addFeature(f);
    $('name').value=title;
    const used=new Set(records().map(r=>Number(r.get('number'))));
    let next=1;
    while (used.has(next)) next++;
    $('number').value=next;
    $('length').textContent=description(f);
    desk.open('editor');
    if (!compact.matches) $('name').focus({preventScroll:true});
}
$('example').onclick=()=>{
    if (pending) return desk.open('editor');
    const points=[[32.86,39.93],[33.54,39.84],[34.72,39.82],[35.49,38.73],[34.71,38.62]];
    const feature=new ol.Feature(new ol.geom.LineString(points.map(p=>ol.proj.fromLonLat(p))));
    fit(feature.getGeometry().getExtent());
    edit(feature,t('Ankara to Cappadocia','Ankara – Kapadokya'));
};
$('discard').onclick=()=>{
    if (pending) source.removeFeature(pending);
    pending=null;
    desk.minimize($('editor'),true);
};

const serialize = f => ({
    name:f.get('name'),number:f.get('number'),
    coordinates:geometry(f).map(([x,y])=>({x,y}))
});
let loaded=false,storageOK=true;
function storageLabel() {
    $('storage').textContent=!storageOK?t('Export unsaved data','Kaydedilmeyen veriyi dışa aktar'):
        baseApiUrl?t('Server storage','Sunucu kaydı'):t('Browser storage','Tarayıcı kaydı');
    $('storageInfo').textContent=baseApiUrl?t('Lines use the configured server.','Çizgiler ayarlanan sunucuya kaydedilir.'):
        t('Lines are saved in this browser. Export GeoJSON to keep a separate copy.','Çizgiler bu tarayıcıya kaydedilir. Yedek için GeoJSON olarak dışa aktar.');
}
$('form').onsubmit=async e=>{
    e.preventDefault();
    if (!pending) return;
    const f=pending;
    f.setProperties({name:$('name').value.trim(),number:Number($('number').value)});
    pending=null;
    lines.changed();
    desk.minimize($('editor'),true);
    list();
    try {
        if (baseApiUrl) {
            const response=await fetch(baseApiUrl+'create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(serialize(f))});
            if (!response.ok) throw Error();
        } else {
            if (!loaded) throw Error();
            localStorage.setItem(key,JSON.stringify(records().map(serialize)));
            storageOK=true;
        }
        notify(t('Saved','Kaydedildi')+' · '+distance(f));
    } catch {
        storageOK=false;
        notify(t('Kept in this tab only. Export GeoJSON before leaving.','Yalnızca bu sekmede tutuluyor. Çıkmadan önce GeoJSON olarak indir.'));
    }
    storageLabel();
};
function download(features,single=false) {
    const format=new ol.format.GeoJSON();
    const opts={featureProjection:view.getProjection()};
    const json=single?format.writeFeature(features[0],opts):format.writeFeatures(features,opts);
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([json],{type:'application/geo+json'}));
    a.download=(single?'route-'+features[0].get('number'):'routes')+'.geojson';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}

let sort='number',direction=1;
function list() {
    const query=$('search').value.trim().toLocaleLowerCase(language);
    const all=records();
    const found=all.filter(f=>(f.get('number')+' '+f.get('name')).toLocaleLowerCase(language).includes(query));
    const value=f=>sort==='distance'?meters(f):f.get(sort);
    found.sort((a,b)=>direction*(sort==='name'?String(value(a)).localeCompare(String(value(b)),language):value(a)-value(b)));
    for (const el of document.querySelectorAll('[data-sort]')) {
        if (el.dataset.sort===sort) el.parentElement.setAttribute('aria-sort',direction===1?'ascending':'descending');
        else el.parentElement.removeAttribute('aria-sort');
    }
    $('rows').replaceChildren();
    $('count').textContent=all.length;
    $('total').textContent=found.length+' / '+all.length+t(' lines',' çizgi');
    $('empty').hidden=!!found.length;
    $('empty').textContent=query?t('No matching lines.','Eşleşen çizgi yok.'):t('Draw a line or open the sample route.','Bir çizgi çiz veya örnek rotayı aç.');
    $('exportAll').disabled=!found.length;
    $('exportAll').title=t('Export matching lines as GeoJSON','Listelenen çizgileri GeoJSON olarak indir');
    $('exportAll').onclick=()=>download(found);
    for (const f of found) {
        const row=$('rows').insertRow();
        row.classList.toggle('selected',selected===f);
        for (const text of [f.get('number'),f.get('name'),distance(f)]) row.insertCell().textContent=text;
        row.insertCell().append(
            button('fit',t('Show on map','Haritada göster'),()=>{
                selected=f;
                lines.changed();
                fit(f.getGeometry().getExtent());
                list();
                if (compact.matches) desk.hideAll();
            }),
            button('point',t('Inspect coordinates','Koordinatları incele'),()=>inspect(f)),
            button('download',t('Export GeoJSON','GeoJSON indir'),()=>download([f],true))
        );
    }
}
function inspect(f) {
    selected=f;
    lines.changed();
    list();
    renderCoordinates();
    desk.open('inspector');
}
function renderCoordinates() {
    if (!selected) return;
    const geographic=$('crs').value==='EPSG:4326';
    $('x').textContent=geographic?t('Longitude','Boylam'):'X (m)';
    $('y').textContent=geographic?t('Latitude','Enlem'):'Y (m)';
    $('lineName').textContent=selected.get('name')+' · '+distance(selected);
    $('coords').replaceChildren();
    geometry(selected).forEach((xy,i)=>{
        const row=$('coords').insertRow();
        row.insertCell().textContent=i+1;
        for (const v of geographic?ol.proj.toLonLat(xy):xy) row.insertCell().textContent=v.toFixed(geographic?6:2);
    });
}
$('saveGeo').onclick=()=>download([selected],true);
$('crs').onchange=renderCoordinates;
$('search').oninput=list;
$('library').onclick=()=>desk.toggle('archive');
$('lineTable').onclick=()=>desk.open('archive');
for (const col of document.querySelectorAll('[data-sort]')) {
    col.onclick=()=>{
        direction=sort===col.dataset.sort?-direction:1;
        sort=col.dataset.sort;
        list();
    };
}
$('lang').onclick=()=>{
    language=t('tr','en');
    try { localStorage.setItem('ol.language',language); } catch {}
    desk.labels();
    if (pending) $('length').textContent=description(pending);
    notify('');
    list();
    measure();
    renderCoordinates();
    storageLabel();
};
document.addEventListener('keydown',e=>{
    if (e.altKey || e.isComposing || e.repeat) return;
    if (e.key==='Escape') {
        if ($('startHere').classList.contains('open')) $('startHere').classList.remove('open');
        else if (draw.getActive()) mode(false);
        else if (desk.active()) desk.minimize(desk.active());
        return;
    }
    if (e.target.matches('input,select,textarea,[contenteditable]')) return;
    const k=e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
        if (k==='z' && draw.getActive()) { e.preventDefault(); $('undo').click(); }
        return;
    }
    if (k==='d') begin();
    if (k==='l') $('layersBtn').click();
    if (k==='r') $('library').click();
    if (k==='enter' && draw.getActive() && !e.target.closest('button,a')) $('finish').click();
});
async function load() {
    try {
        const data=baseApiUrl ? await (await fetch(baseApiUrl+'getall')).json() : JSON.parse(localStorage.getItem(key)||'[]');
        const features=data.map(r=>{
            if (!Array.isArray(r.coordinates) || r.coordinates.length<2 || !r.coordinates.every(c=>Number.isFinite(c.x)&&Number.isFinite(c.y))) throw Error();
            return new ol.Feature({name:r.name,number:r.number,geometry:new ol.geom.LineString(r.coordinates.map(c=>[c.x,c.y]))});
        });
        source.addFeatures(features);
        loaded=true;
    } catch {
        storageOK=false;
        notify(t('Saved lines unavailable. You can still draw and export.','Kayıtlara erişilemedi. Çizim yapabilir ve dışa aktarabilirsin.'));
    }
    storageLabel();
    list();
}
load();
for (const area of document.querySelectorAll('body > [inert]')) area.inert=false;
$('boot').remove();
if (!compact.matches && innerHeight>=480) desk.open('layers');
