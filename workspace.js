'use strict';
const $ = id => document.getElementById(id);
const compact = matchMedia('(max-width:740px)');
let language = navigator.language.startsWith('tr') ? 'tr' : 'en';
try {
    language = localStorage.getItem('ol.language') || language;
} catch { /* A restricted browser can still use the map. */ }
const t = (en,tr) => language === 'tr' ? tr : en;

const paths = {
    line:'M3 15h5v5H3zM16 4h5v5h-5zM8 16l8-8M4 3v7M1 6.5h6',
    table:'M2 4h20v16H2zM2 9h20M2 14h20M9 9v11',
    route:'M7 6h9a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h9M7 6a2.5 2.5 0 1 0-5 0 2.5 2.5 0 1 0 5 0M22 18a2.5 2.5 0 1 0-5 0 2.5 2.5 0 1 0 5 0',
    layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
    help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2M12 17h.1',
    plus:'M4 12h16M12 4v16',minus:'M4 12h16', close:'M5 5l14 14M19 5 5 19',
    fit:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6M8 16l4-8 4 5',
    extent:'M3 11l9-8 9 8M6 9v12h12V9M10 21v-7h4v7',
    upload:'M12 16V3m-6 6 6-6 6 6M3 14v6h18v-6',
    download:'M12 2v13M7 10l5 5 5-5M4 15v6h16v-6',
    point:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M1 12h6M17 12h6M12 1v6M12 17v6',
    edit:'M4 16 16 4l4 4L8 20H4zM13 7l4 4M4 20h16',
    trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    removePoint:'M2 5h5v5H2zM17 5h5v5h-5zM7 7.5h10M7 17h10',
    redo:'M15 4l6 6-6 6M21 10H10a6 6 0 0 0-6 6v4',
    undo:'M9 4 3 10l6 6M3 10h11q7 0 7 9',
    min:'M4 18h16',max:'M4 4h16v16H4z',restore:'M4 8h12v12H4zM8 8V4h12v12h-4'
};
function icon(name) {
    const el=document.createElementNS('http://www.w3.org/2000/svg','svg');
    for (const [k,v] of Object.entries({width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.75,'stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':true})) el.setAttribute(k,v);
    const path=document.createElementNS(el.namespaceURI,'path');
    path.setAttribute('d',paths[name]);
    el.append(path);
    return el;
}
function button(symbol,label,action) {
    const el=document.createElement('button');
    el.type='button';
    el.append(icon(symbol));
    el.title=label;
    el.setAttribute('aria-label',label);
    el.onclick=action;
    return el;
}
function translate() {
    document.documentElement.lang=language;
    document.title=t('OpenLayers · GIS workspace','OpenLayers · CBS çalışma alanı');
    $('lang').textContent=t('TR','EN');
    for (const el of document.querySelectorAll('[data-tr]')) {
        if (!el.dataset.en) el.dataset.en=el.textContent;
        el.textContent=t(el.dataset.en,el.dataset.tr);
        if (el.dataset.icon) el.prepend(icon(el.dataset.icon));
    }
    for (const el of document.querySelectorAll('[data-label]')) {
        el.title=t(...el.dataset.label.split('|'));
        el.setAttribute('aria-label',el.title);
        if (el.id==='search') el.placeholder=el.title;
    }
    for (const el of document.querySelectorAll('[data-icon]:not([data-tr])')) {
        if (!el.querySelector('svg')) el.prepend(icon(el.dataset.icon));
    }
}
translate();

// Independent work windows share a taskbar, but retain their own positions and form state.
const desk=(() => {
    const area=$('workspace');
    const panels=[...area.querySelectorAll('.window')];
    const stack=[];
    const triggers={layers:'layersBtn',archive:'library',help:'helpBtn'};
    const task = w => $(w.id+'Task');
    const active=()=>panels.find(w=>!w.hidden && w.classList.contains('front'));
    function update(w) {
        const front=active()===w;
        task(w).setAttribute('aria-pressed',front);
        if (triggers[w.id]) $(triggers[w.id]).setAttribute('aria-pressed',!w.hidden);
    }
    function front(w) {
        if (w) {
            const i=stack.indexOf(w);
            if (i!==-1) stack.splice(i,1);
            stack.push(w);
        }
        for (const p of panels) {
            p.classList.toggle('front',p===w);
            p.style.zIndex=2+stack.indexOf(p);
        }
        area.classList.toggle('sheet-open',!!w && compact.matches);
        panels.forEach(update);
    }
    function place(w,x,y) {
        if (compact.matches || w.classList.contains('max')) return;
        w.style.left=Math.max(0,Math.min(x,area.clientWidth-w.offsetWidth))+'px';
        w.style.top=Math.max(0,Math.min(y,area.clientHeight-w.offsetHeight))+'px';
    }
    function minimize(w,close=false) {
        const wasFront=active()===w;
        w.hidden=true;
        w.classList.remove('front');
        task(w).hidden=close;
        update(w);
        if (wasFront) front(stack.findLast(p=>!p.hidden));
        if (w.contains(document.activeElement)) $('map').focus({preventScroll:true});
    }
    function hideAll() {
        panels.filter(w=>!w.hidden).forEach(w=>minimize(w));
    }
    function revealMap() {
        if (compact.matches) return hideAll();
        for (const w of panels) {
            if (!w.hidden && (w.classList.contains('max') ||
                w.offsetWidth*w.offsetHeight>area.clientWidth*area.clientHeight*.65)) minimize(w);
        }
    }
    function fitPadding() {
        revealMap();
        // Fit the route in usable map space. Keep the records and coordinates
        // available alongside it whenever there is enough room.
        const width=area.clientWidth, height=area.clientHeight;
        const reserve=$('editBar').hidden ? 44 : $('editBar').offsetHeight+52;
        let box=[24,24,width-68,Math.max(60,height-reserve)];
        const size=([l,t,r,b])=>Math.max(0,r-l)*Math.max(0,b-t);
        const minimum=size(box)*.2;
        for (const id of ['archive','inspector','editor','layers','help']) {
            const w=$(id);
            if (w.hidden) continue;
            const [l,t,r,b]=box;
            const x=w.offsetLeft,y=w.offsetTop,endX=x+w.offsetWidth,endY=y+w.offsetHeight;
            if (x>=r || y>=b || endX<=l || endY<=t) continue;
            const options=[[l,t,x-16,b],[endX+16,t,r,b],[l,t,r,y-16],[l,endY+16,r,b]];
            const best=options.filter(([left,top,right,bottom])=>right-left>=230 && bottom-top>=150)
                .sort((a,b)=>size(b)-size(a))[0];
            if (best && size(best)>=minimum) box=best;
            else minimize(w);
        }
        const [l,t,r,b]=box;
        return [t,width-r,height-b,l];
    }
    function open(id) {
        const w=$(id);
        if (compact.matches && w.hidden) hideAll();
        task(w).hidden=false;
        w.hidden=false;
        front(w);
        const right=area.clientWidth-w.offsetWidth-72;
        const bottom=area.clientHeight-w.offsetHeight-40;
        const start={layers:[16,16],editor:[right,16],archive:[16,bottom],inspector:[right,bottom],
            help:[(area.clientWidth-w.offsetWidth)/2,32]};
        if (!compact.matches) place(w,...(w.style.left ? [w.offsetLeft,w.offsetTop] : start[id]));
        w.focus({preventScroll:true});
    }
    function toggle(id) {
        const w=$(id);
        if (w===active()) minimize(w);
        else open(id);
    }
    function maximize(w) {
        const maximized=w.classList.toggle('max');
        const ctl=w.querySelector('.maximize');
        ctl.replaceChildren(icon(maximized?'restore':'max'));
        ctl.dataset.label=maximized?'Restore|Geri yükle':'Maximize|Ekranı kapla';
        ctl.title=t(...ctl.dataset.label.split('|'));
        ctl.setAttribute('aria-label',ctl.title);
        if (!maximized) place(w,w.offsetLeft,w.offsetTop);
    }
    for (const w of panels) {
        const h=w.querySelector('h2');
        h.id=w.id+'Title';
        w.setAttribute('aria-labelledby',h.id);
        w.tabIndex=-1;
        const bar=document.createElement('div');
        bar.className='bar';
        const item=button(h.dataset.icon,h.textContent,()=>toggle(w.id));
        item.id=w.id+'Task';
        item.hidden=true;
        item.setAttribute('aria-controls',w.id);
        const label=document.createElement('span');
        item.append(label);
        $('tasks').append(item);
        const min=button('min','',()=>minimize(w));
        min.dataset.label='Minimize|Küçült';
        const max=button('max','',()=>maximize(w));
        max.className='maximize';
        max.dataset.label='Maximize|Ekranı kapla';
        bar.append(h,min,max);
        // A draft stays available until explicitly saved or discarded.
        if (w.id!=='editor') {
            const close=button('close','',()=>minimize(w,true));
            close.dataset.label='Close|Kapat';
            bar.append(close);
        }
        w.prepend(bar);
        w.addEventListener('pointerdown',()=>front(w),true);
        w.addEventListener('focusin',()=>front(w));
        h.ondblclick=()=>maximize(w);
        h.onpointerdown=e=>{
            if (e.button!==0 || compact.matches || w.classList.contains('max')) return;
            const dx=e.clientX-w.offsetLeft,dy=e.clientY-w.offsetTop;
            h.setPointerCapture(e.pointerId);
            h.onpointermove=p=>place(w,p.clientX-dx,p.clientY-dy);
            h.onlostpointercapture=()=>{ h.onpointermove=null; };
        };
        const observer=new ResizeObserver(()=>{
            if (!w.hidden && !compact.matches && !w.classList.contains('max')) {
                const pos=[w.offsetLeft,w.offsetTop];
                if (w.style.left) place(w,...pos);
            }
        });
        observer.observe(w);
    }
    function labels(){
        translate();
        panels.forEach(w=>{
            const title=w.querySelector('h2').textContent;
            task(w).querySelector('span').textContent=title;
            task(w).title=title;
            task(w).setAttribute('aria-label',title);
        });
    }
    labels();
    window.addEventListener('resize',()=>{
        area.classList.toggle('sheet-open',!!active() && compact.matches);
        if (compact.matches) {
            const keep=active();
            panels.filter(w=>!w.hidden && w!==keep).forEach(w=>minimize(w));
        } else {
            for(const w of panels) if (!w.hidden) place(w,w.offsetLeft,w.offsetTop);
        }
    });
    return {open,toggle,minimize,active,revealMap,fitPadding,labels};
})();
