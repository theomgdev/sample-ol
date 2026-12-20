'use strict';
// Set this to your own ASP.NET drawings endpoint (including the trailing slash) for server storage.
const baseApiUrl = '';
const key = 'ck:sample-ol:lines:v1';
const $ = id => document.getElementById(id);
const statusText = text => { $('status').textContent = text; };
const source = new ol.source.Vector({wrapX:false});
const ink = new ol.style.Style({stroke:new ol.style.Stroke({color:'#191916',width:7})});
const line = new ol.style.Style({stroke:new ol.style.Stroke({color:'#ff4a12',width:4})});
const map = new ol.Map({
    target:'map',
    layers:[new ol.layer.Tile({source:new ol.source.OSM()}), new ol.layer.Vector({source,style:[ink,line]})],
    view:new ol.View({center:ol.proj.fromLonLat([34.8,39.1]),zoom:6})
});
const draw = new ol.interaction.Draw({type:'LineString',wrapX:false});
map.addInteraction(draw);
const distance = f => (ol.sphere.getLength(f.getGeometry())/1000).toFixed(2)+' km';
let pending;
const fit = f => map.getView().fit(f.getGeometry(),{padding:[45,45,45,45],maxZoom:15});
function mode(drawing) {
    draw.setActive(drawing);
    $('map').classList.toggle('drawing',drawing);
    for (const id of ['draw','example']) $(id).hidden = drawing;
    for (const id of ['finish','cancel','undo']) $(id).hidden = !drawing;
    $('guide').textContent = drawing ? 'Tap at least two points. Choose Finish or double-click the last point.' :
        'Choose Draw, then tap points on the map. Finish the line to measure it.';
    statusText('');
}
mode(false);
$('draw').onclick = () => mode(true);
$('undo').onclick = () => draw.removeLastPoint();
$('cancel').onclick = () => mode(false);
$('finish').onclick = () => {
    if (!draw.finishDrawing()) statusText('Place two points on the map first.');
};
function edit(feature, title='') {
    mode(false);
    if (!feature.getGeometry().getLength()) {
        statusText('Choose two different points.');
        return;
    }
    pending = feature;
    source.addFeature(feature);
    $('name').value = title;
    $('number').value = source.getFeatures().length;
    $('length').textContent = distance(feature)+' · '+feature.getGeometry().getCoordinates().length+' points';
    $('editor').showModal();
}
draw.on('drawend', event => edit(event.feature));
$('example').onclick = () => {
    const points = [[32.86,39.93],[33.54,39.84],[34.72,39.82],[35.49,38.73],[34.71,38.62]];
    const feature = new ol.Feature(new ol.geom.LineString(points.map(p=>ol.proj.fromLonLat(p))));
    fit(feature);
    edit(feature,'Ankara to Cappadocia');
};
$('discard').onclick = () => $('editor').close();
$('editor').onclose = () => {
    if (pending) source.removeFeature(pending);
    pending = null;
};
const serialize = f => ({
    name:f.get('name'),number:f.get('number'),
    coordinates:f.getGeometry().getCoordinates().map(([x,y])=>({x,y}))
});
function updateCount() { $('count').textContent = source.getFeatures().length; }
$('form').onsubmit = async event => {
    event.preventDefault();
    const f = pending;
    f.setProperties({name:$('name').value.trim(),number:Number($('number').value)});
    pending = null;
    $('editor').close();
    updateCount();
    try {
        if (baseApiUrl) {
            const response = await fetch(baseApiUrl+'create',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(serialize(f))});
            if (!response.ok) throw Error();
        } else localStorage.setItem(key,JSON.stringify(source.getFeatures().map(serialize)));
        statusText('Saved · '+distance(f));
    } catch {
        statusText('Kept in this tab only. Export GeoJSON before leaving.');
    }
};
function exportLine(f) {
    const json = new ol.format.GeoJSON().writeFeature(f,{featureProjection:map.getView().getProjection()});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json],{type:'application/geo+json'}));
    a.download = 'route-'+f.get('number')+'.geojson';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function list() {
    const query = $('search').value.trim().toLowerCase();
    $('rows').replaceChildren();
    for (const f of source.getFeatures()) {
        const title = '#'+f.get('number')+' · '+f.get('name');
        if (!title.toLowerCase().includes(query)) continue;
        const article = document.createElement('article');
        article.innerHTML = '<strong></strong><p></p><button>Show on map</button><button>Export GeoJSON</button><details><summary>Coordinates · EPSG:3857</summary><pre></pre></details>';
        article.querySelector('strong').textContent = title;
        article.querySelector('p').textContent = distance(f);
        article.querySelector('pre').textContent = f.getGeometry().getCoordinates().join('\n');
        const [show,download] = article.querySelectorAll('button');
        show.onclick = () => { fit(f); $('archive').close(); };
        download.onclick = () => exportLine(f);
        $('rows').append(article);
    }
    if (!$('rows').childElementCount) $('rows').textContent = query ? 'No matching lines.' : 'Draw a line or try the sample to get started.';
}
$('library').onclick = () => { $('search').value = ''; list(); $('archive').showModal(); };
$('close').onclick = () => $('archive').close();
$('search').oninput = list;
async function load() {
    if (baseApiUrl) $('storage').textContent = 'Lines are shared with the configured map server.';
    try {
        const records = baseApiUrl ? await (await fetch(baseApiUrl+'getall')).json() : JSON.parse(localStorage.getItem(key)||'[]');
        const features = records.map(r=>new ol.Feature({
            name:r.name,number:r.number,geometry:new ol.geom.LineString(r.coordinates.map(c=>[c.x,c.y]))
        }));
        source.addFeatures(features);
        updateCount();
    } catch { statusText('Saved lines unavailable. You can still draw and export.'); }
}
load();
