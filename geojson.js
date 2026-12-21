'use strict';

(() => {
    const dialog=$('importPrompt'), picker=$('importFiles'), overlay=$('dropZone');
    let importing=false;

    // GeoJSON defaults to longitude/latitude. Some older GIS exports include a CRS.
    function projection(crs) {
        const name=crs?.properties?.name;
        if (typeof name!=='string') return null;
        if (/CRS:?84$/i.test(name)) return 'EPSG:4326';
        const match=name.match(/(?:^|:)EPSG:(?:[^:]*:)?(4326|3857)$/i);
        return match?'EPSG:'+match[1]:null;
    }
    function readLine(coords,crs) {
        if (!Array.isArray(coords) || coords.length<2) return null;
        const points=[];
        for (const p of coords) {
            if (!Array.isArray(p) || p.length<2 || !p.every(Number.isFinite)) return null;
            const [x,y]=p;
            if (crs==='EPSG:4326') {
                if (Math.abs(x)>180 || Math.abs(y)>90) return null;
                points.push(ol.proj.fromLonLat([x,y]));
            } else {
                if (Math.abs(x)>20037509 || Math.abs(y)>20037509) return null;
                points.push([x,y]);
            }
        }
        const line=new ol.geom.LineString(points);
        return ol.sphere.getLength(line)>0?line:null;
    }
    function parse(root,file,batch) {
        const stem=file.name.replace(/\.(geo)?json$/i,'').trim() || t('Line','Çizgi');
        const issues=new Map();
        const skip=message=>issues.set(message,(issues.get(message)||0)+1);
        function add(coords,props,crs) {
            const line=readLine(coords,crs);
            if (!line) return skip(t('invalid line or coordinates','geçersiz çizgi veya koordinat'));
            const name=typeof props?.name==='string' && props.name.trim() || stem;
            const num=typeof props?.number==='string' && props.number.trim()?Number(props.number):props?.number;
            const number=Number.isInteger(num) && num>=-2147483648 && num<=2147483647?num:null;
            batch.lines.push(new ol.Feature({name:name.slice(0,90),number,geometry:line}));
            batch.points+=coords.length;
            if (batch.lines.length>2000 || batch.points>150000) throw new RangeError();
        }
        function visit(item,props,crs,depth) {
            if (depth>32) throw new RangeError();
            if (item?.crs!=null) crs=projection(item.crs);
            if (!crs) return skip(t('unsupported coordinate system','desteklenmeyen koordinat sistemi'));
            const next=child=>visit(child,props,crs,depth+1);
            switch (item?.type) {
                case 'FeatureCollection':
                    if (Array.isArray(item.features) && item.features.length) return item.features.forEach(next);
                    break;
                case 'Feature':
                    return visit(item.geometry,item.properties,crs,depth+1);
                case 'GeometryCollection':
                    if (Array.isArray(item.geometries) && item.geometries.length) return item.geometries.forEach(next);
                    break;
                case 'LineString': return add(item.coordinates,props,crs);
                case 'MultiLineString':
                    if (Array.isArray(item.coordinates) && item.coordinates.length)
                        return item.coordinates.forEach(coords=>add(coords,props,crs));
                    break;
                default:
                    return skip(t('not a line','çizgi olmayan öğe'));
            }
            skip(t('empty or invalid collection','boş veya hatalı koleksiyon'));
        }
        visit(root,null,'EPSG:4326',0);
        for (const [message,n] of issues) batch.issues.push(file.name+' · '+n+' '+message);
    }

    // Ignore sub-millimetre projection noise when a file has just been exported.
    function routeKey(f) {
        return JSON.stringify([f.get('name'),geometry(f).map(p=>p.map(v=>v.toFixed(4)))]);
    }
    function prepare(batch) {
        const existing=new Map(), used=new Set();
        for (const f of records()) {
            const k=routeKey(f);
            if (!existing.has(k)) existing.set(k,new Set());
            existing.get(k).add(f.get('number'));
            used.add(f.get('number'));
        }
        for (const f of batch.lines) if (f.get('number')!==null) used.add(f.get('number'));
        let next=1;
        for (const f of batch.lines) {
            const matches=existing.get(routeKey(f));
            const num=f.get('number');
            if (matches && (num===null || matches.has(num))) batch.copies.add(f);
            if (num===null) {
                while (used.has(next)) next++;
                f.set('number',next++);
            }
        }
    }
    function review(summary,issues=[],count=0,copies=0) {
        $('importSummary').textContent=summary;
        $('importIssues').replaceChildren(...issues.map(text=>{
            const li=document.createElement('li');
            li.textContent=text;
            return li;
        }));
        $('copiesOption').hidden=!copies;
        $('copiesLabel').textContent=t('Also import '+copies+(copies===1?' matching record':' matching records'),copies+' eşleşen kaydı da ekle');
        const include=$('includeCopies'), confirm=$('confirmImport');
        include.checked=false;
        confirm.hidden=!count;
        include.onchange=()=>{confirm.disabled=count===copies && !include.checked;};
        include.onchange();
        $('stopImport').textContent=count?t('Cancel','Vazgeç'):t('Close','Kapat');
        dialog.returnValue='cancel';
        return new Promise(resolve=>{
            dialog.onclose=()=>resolve(dialog.returnValue==='import');
            dialog.showModal();
        });
    }

    function showImported(lines) {
        const filtered=!!$('search').value;
        $('search').value='';
        if (baseApiUrl || filtered) list();
        if (pending || revision || draw.getActive()) return;
        selectLine(null);
        if (!$('archive').hidden) desk.minimize($('archive'));
        const extent=ol.extent.createEmpty();
        for (const f of lines) ol.extent.extend(extent,f.getGeometry().getExtent());
        fit(extent);
    }
    async function importFiles(files) {
        if (!files.length || importing || $('deletePrompt').open) return;
        if (pending || revision || draw.getActive()) {
            notify(t('Save or cancel the current line before importing.','Önce mevcut çizgiyi kaydet veya iptal et.'));
            return;
        }
        importing=true;
        $('importBtn').disabled=$('importRecords').disabled=true;
        try {
            if (files.length>50 || files.reduce((sum,f)=>sum+f.size,0)>10*1024*1024)
                return await review(t('Choose up to 50 files totalling 10 MB or less.','En çok 50 dosya ve toplam 10 MB seç.'));
            const batch={lines:[],points:0,issues:[],copies:new Set()};
            for (const file of files) {
                let data;
                try {
                    data=JSON.parse(await file.text());
                } catch {
                    batch.issues.push(file.name+t(' · Could not read JSON',' · JSON okunamadı'));
                    continue;
                }
                parse(data,file,batch);
            }
            const count=batch.lines.length;
            if (!count) return await review(t('No usable lines. Choose GeoJSON with LineString or MultiLineString geometry.',
                'Kullanılabilir çizgi yok. LineString veya MultiLineString içeren bir GeoJSON seç.'),batch.issues);
            await initialLoad;
            prepare(batch);
            let lines=batch.lines;
            if (baseApiUrl || batch.copies.size || batch.issues.length) {
                let summary=t(count+(count===1?' valid line · ':' valid lines · ')+batch.points+' points',count+' geçerli çizgi · '+batch.points+' nokta');
                if (baseApiUrl) summary+='\n'+t('These lines will be sent to ','Çizgilerin gönderileceği sunucu — ')+baseApiUrl;
                if (!await review(summary,batch.issues,count,batch.copies.size)) return;
                if (!$('includeCopies').checked) lines=lines.filter(f=>!batch.copies.has(f));
            }
            if (!lines.length) return;
            if (baseApiUrl) {
                const saved=[];
                try {
                    for (const f of lines) {
                        $('status').textContent=t('Importing ','İçe aktarılıyor ')+(saved.length+1)+' / '+lines.length;
                        await createOnServer(f);
                        saved.push(f);
                    }
                } catch {
                    $('status').textContent='';
                    if (saved.length) {
                        source.addFeatures(saved);
                        showImported(saved);
                    }
                    return await review(t('Server stopped responding. Confirmed records — ','Sunucu kaydı tamamlanamadı. Doğrulanan kayıt — ')+saved.length+' / '+lines.length);
                }
                source.addFeatures(saved);
            } else {
                await withLocalLock(()=>appendLocal(lines));
            }
            showImported(lines);
            notify(t('Imported '+lines.length+(lines.length===1?' line':' lines'),lines.length+' çizgi içe aktarıldı'));
        } catch (e) {
            await review(e instanceof RangeError?
                t('Split the file into smaller collections (2,000 lines, 150,000 points, 32 levels maximum).',
                  'Dosyayı daha küçük parçalara ayır (en fazla 2.000 çizgi, 150.000 nokta, 32 düzey).'):
                t('Could not import. Check browser storage and file format.',
                  'İçe aktarılamadı. Tarayıcı kayıt alanını ve dosya biçimini kontrol et.'));
        } finally {
            importing=false;
            $('importBtn').disabled=$('importRecords').disabled=false;
        }
    }
    $('importBtn').onclick=$('importRecords').onclick=()=>picker.click();
    picker.onchange=()=>{
        const files=Array.from(picker.files);
        picker.value='';
        importFiles(files);
    };

    // Never let a file drop navigate away from a drawing, even over a window.
    const isFile=e=>e.dataTransfer?.types.includes('Files');
    document.addEventListener('dragover',e=>{
        if (!isFile(e)) return;
        e.preventDefault();
        const allowed=!importing && !$('deletePrompt').open && $('workspace').contains(e.target);
        e.dataTransfer.dropEffect=allowed?'copy':'none';
        overlay.hidden=!allowed;
    });
    document.addEventListener('dragleave',e=>{
        if (!e.relatedTarget) overlay.hidden=true;
    });
    document.addEventListener('dragend',()=>{overlay.hidden=true;});
    document.addEventListener('drop',e=>{
        overlay.hidden=true;
        if (!isFile(e)) return;
        e.preventDefault();
        if ($('workspace').contains(e.target)) importFiles(Array.from(e.dataTransfer.files));
    });
})();
