'use strict';

// Only the working copy participates in Modify. Records, exports and other
// tabs continue to see the committed geometry until the write succeeds.
const working=new ol.source.Vector({wrapX:false});
const handle=(radius,color,geometry)=>new ol.style.Style({
    geometry, image:new ol.style.Circle({radius,fill:new ol.style.Fill({color}),
        stroke:new ol.style.Stroke({color:'#00617a',width:2})})
});
const handles=handle(5,'white',f=>new ol.geom.MultiPoint(geometry(f)));
const focusPoint=handle(7,'#ffbd52',f=>new ol.geom.Point(geometry(f)[revision.vertex]));
const editingLayer=new ol.layer.Vector({source:working,style:()=>[
    ...styles.saved,handles,...(revision?.vertex>=0?[focusPoint]:[])
]});
map.addLayer(editingLayer);
const modify=new ol.interaction.Modify({
    source:working, pixelTolerance:11, snapToPointer:false,
    deleteCondition:()=>false,
    style:handle(7,'#ffa63a77')
});
modify.setActive(false);
map.addInteraction(modify);

function vertexAt(pixel) {
    let best=-1, tolerance=12;
    geometry(revision.draft).forEach((xy,i)=>{
        const [x,y]=map.getPixelFromCoordinate(xy);
        const d=Math.hypot(x-pixel[0],y-pixel[1]);
        if (d<=tolerance) { tolerance=d; best=i; }
    });
    return best;
}
function revisionInfo() {
    const {draft,vertex,history,index,busy}=revision;
    const count=geometry(draft).length;
    $('length').textContent=description(draft);
    $('editStats').textContent=description(draft)+(vertex<0?'':t(' · Vertex ',' · Seçili nokta ')+(vertex+1));
    $('editUndo').disabled=busy || index===0;
    $('editRedo').disabled=busy || index===history.length-1;
    $('removeVertex').disabled=busy || vertex<0 || count<=2;
    editingLayer.changed();
}
function remember(vertex) {
    const r=revision, points=geometry(r.draft);
    if (JSON.stringify(points)!==JSON.stringify(r.history[r.index])) {
        r.history.splice(r.index+1);
        r.history.push(points);
        if (r.history.length>100) r.history.shift();
        r.index=r.history.length-1;
    }
    r.vertex=vertex;
    revisionInfo();
}
modify.on('modifyend',e=>{
    if (revision) remember(vertexAt(e.mapBrowserEvent.pixel));
});
map.on('click',e=>{
    if (!revision || revision.busy) return;
    revision.vertex=vertexAt(e.pixel);
    revisionInfo();
});
function restoreStep(delta) {
    const r=revision;
    if (!r || r.busy || !r.history[r.index+delta]) return;
    r.vertex=-1;
    r.index+=delta;
    r.draft.getGeometry().setCoordinates(r.history[r.index]);
    revisionInfo();
}
$('editUndo').onclick=()=>restoreStep(-1);
$('editRedo').onclick=()=>restoreStep(1);
$('removeVertex').onclick=()=>{
    const r=revision;
    if (!r || r.busy || r.vertex<0) return;
    const points=geometry(r.draft);
    if (points.length<=2) return;
    points.splice(r.vertex,1);
    r.vertex=-1;
    r.draft.getGeometry().setCoordinates(points);
    remember(-1);
};

const doubleZoom=map.getInteractions().getArray().find(i=>i instanceof ol.interaction.DoubleClickZoom);
function editorMode(on) {
    // OpenLayers can count rapid selections of different points as a double click.
    doubleZoom.setActive(!on);
    const h=$('editorTitle');
    h.dataset.en=on?'Edit line':'Create polyline';
    h.dataset.tr=on?'Çizgiyi düzenle':'Yeni çizgi';
    h.dataset.icon=on?'edit':'line';
    $('draw').disabled=$('example').disabled=$('linesOn').disabled=on;
    $('editBar').hidden=!on;
    $('exportDraft').hidden=true;
    $('editorTask').querySelector('svg').replaceWith(icon(h.dataset.icon));
    $('map').classList.toggle('modifying',on);
    desk.labels();
    lines.changed();
    list();
}
function canChange(f) {
    if (!f || !source.hasFeature(f) || saving.has(f)) return false;
    if (draw.getActive() || pending || revision) {
        if (pending || revision) desk.open('editor');
        notify(t('Finish or cancel the current line first.','Önce mevcut çizgiyi bitir veya iptal et.'));
        return false;
    }
    return true;
}
function startRevision(f) {
    if (!canChange(f)) return;
    const draft=f.clone();
    revision={original:f,draft,history:[geometry(draft)],index:0,vertex:-1,busy:false};
    notify('');
    selectLine(f);
    desk.minimize($('inspector'),true);
    if (!$('archive').hidden) desk.minimize($('archive'));
    working.addFeature(draft);
    modify.setActive(true);
    $('name').value=f.get('name');
    $('number').value=f.get('number');
    editorMode(true);
    revisionInfo();
    if (compact.matches) desk.minimize($('editor'));
    else desk.open('editor');
    fit(draft.getGeometry().getExtent());
    $('map').focus({preventScroll:true});
}
function stopRevision() {
    if (!revision || revision.busy) return;
    const original=revision.original;
    modify.setActive(false);
    working.clear();
    revision=null;
    desk.minimize($('editor'),true);
    editorMode(false);
    selectLine(source.hasFeature(original)?original:null);
}
$('editDetails').onclick=()=>desk.open('editor');
$('editCancel').onclick=stopRevision;
$('editSave').onclick=()=>{
    if (!$('form').checkValidity()) desk.open('editor');
    $('form').requestSubmit();
};
$('editLine').onclick=()=>startRevision(selected);
$('deleteLine').onclick=()=>askDelete(selected);

class ChangedRecord extends Error {}
function writeLocal(original,replacement) {
    const data=readLocal();
    // A private ID (or legacy position) and the entire snapshot must match.
    // Names and displayed numbers are not unique.
    const i=data.findIndex((row,index)=>persisted.get(signatureOf(row,index))===original);
    if (i<0) {
        reconcile(data);
        throw new ChangedRecord();
    }
    const oldKey=signatureOf(data[i],i);
    if (replacement) data[i]={...data[i],...serialize(replacement),localId:data[i].localId || crypto.randomUUID?.()};
    else data.splice(i,1);
    localStorage.setItem(key,JSON.stringify(data));
    persisted.delete(oldKey);
    if (replacement) {
        persisted.set(signatureOf(data[i],i),original);
    }
    reconcile(data);
}
async function writeServer(original,replacement) {
    const id=serverIds.get(original);
    if (!Number.isInteger(id)) throw new ChangedRecord();
    const check=await fetch(baseApiUrl+'getbyid/'+id,{cache:'no-store'});
    if (!check.ok) throw Error();
    const [row]=await check.json();
    const current=featureFromRecord(row);
    if (!current || row.id!==id ||
        JSON.stringify(serialize(current))!==JSON.stringify(serialize(original))) throw new ChangedRecord();
    const response=replacement?
        await fetch(baseApiUrl+'update',{method:'PUT',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({id,...serialize(replacement)})}):
        await fetch(baseApiUrl+'delete/'+id,{method:'DELETE'});
    if (!response.ok) throw Error();
}
async function changeRecord(original,replacement) {
    if (!source.hasFeature(original)) throw new ChangedRecord();
    if (!unsaved.has(original)) {
        if (baseApiUrl) await writeServer(original,replacement);
        else await withLocalLock(()=>writeLocal(original,replacement));
    }
    if (replacement) {
        original.setProperties({name:replacement.get('name'),number:replacement.get('number')});
        original.setGeometry(replacement.getGeometry().clone());
    } else {
        if (selected===original) selectLine(null);
        unsaved.delete(original);
        source.removeFeature(original);
    }
    storageLabel();
    list();
}
function changeError(e) {
    notify(e instanceof ChangedRecord?
        t('This record changed elsewhere. Reload before editing it again.','Kayıt başka yerde değişti. Yeniden düzenlemeden önce sayfayı yenile.'):
        t('Write failed. Check storage or the connection.','İşlem kaydedilemedi. Kayıt alanını veya bağlantıyı kontrol et.'));
}
function setBusy(busy) {
    revision.busy=busy;
    modify.setActive(!busy);
    for (const el of [...$('form').elements,$('editSave'),$('editCancel')]) el.disabled=busy;
    revisionInfo();
}
$('exportDraft').onclick=()=>{
    const copy=revision.draft.clone();
    copy.setProperties({name:$('name').value.trim(),number:Number($('number').value)});
    download([copy],true);
};
async function saveRevision() {
    if (!revision || revision.busy) return;
    const {original,draft}=revision;
    if (!meters(draft)) return notify(t('Use two different points.','İki farklı nokta seç.'));
    draft.setProperties({name:$('name').value.trim(),number:Number($('number').value)});
    setBusy(true);
    try {
        await changeRecord(original,draft);
    } catch (e) {
        setBusy(false);
        $('exportDraft').hidden=false;
        desk.revealMap();
        changeError(e);
        return;
    }
    setBusy(false);
    $('search').value='';
    stopRevision();
    notify(unsaved.has(original)?t('Changed in this tab only. Export GeoJSON.','Yalnızca bu sekmede güncellendi. GeoJSON olarak indir.'):
        t('Updated','Güncellendi')+' · '+description(original));
}
function askDelete(f) {
    if (!canChange(f)) return;
    const dialog=$('deletePrompt');
    $('deleteTarget').textContent='#'+f.get('number')+' · '+f.get('name')+' · '+description(f);
    dialog.returnValue='cancel';
    dialog.onclose=async()=>{
        if (dialog.returnValue!=='delete') return;
        saving.add(f);
        list();
        try {
            await changeRecord(f,null);
            notify(t('Deleted','Silindi')+' · '+f.get('name'));
        } catch (e) {
            changeError(e);
        } finally {
            saving.delete(f);
            list();
        }
    };
    dialog.showModal();
}
