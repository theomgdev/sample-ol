"""Import actual downloads via drag/drop and the system file chooser."""
import json
from workspace import KEY, server, sync_playwright
from revision import open_page, sample

def file(name,obj):
    text=obj if isinstance(obj,str) else json.dumps(obj)
    return dict(name=name,mimeType='application/geo+json',buffer=text.encode())

def drop(page,files):
    page.wait_for_function("!document.querySelector('#importBtn').disabled")
    transfer=page.evaluate_handle("""files=>{
        const dt=new DataTransfer();
        files.forEach(([name,text])=>dt.items.add(new File([text],name,{type:'application/geo+json'})));
        return dt;
    }""",[[f['name'],f['buffer'].decode()] for f in files])
    target=page.locator('#map .ol-viewport')
    target.dispatch_event('dragover',dict(dataTransfer=transfer))
    assert page.is_visible('#dropZone')
    target.dispatch_event('drop',dict(dataTransfer=transfer))
    assert not page.is_visible('#dropZone')
    transfer.dispose()

def test(browser,url,touch=False):
    ctx=browser.new_context(locale='tr-TR' if touch else 'en-US',has_touch=touch,
                            viewport=dict(width=375 if touch else 1280,height=812 if touch else 720))
    errors=[]
    ctx.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))
    ctx.route('https://**/*',lambda r:r.abort())
    p=open_page(ctx,url)
    sample(p)
    p.click('#library')
    with p.expect_download() as d:
        p.click('#rows button:nth-child(3)' if touch else '#exportAll')
    exported=file(d.value.suggested_filename,d.value.path().read_text('utf8'))
    def records():
        return p.evaluate('k=>JSON.parse(localStorage.getItem(k))',KEY)
    original=records()[0]
    p.evaluate('k=>localStorage.removeItem(k)',KEY)
    p.reload()
    if touch:
        with p.expect_file_chooser() as picker:
            p.tap('#importBtn')
        picker.value.set_files(exported)
    else:
        drop(p,[exported])
    p.wait_for_function('records().length===1')
    p.reload()
    result=records()[0]
    assert result['name']==original['name'] and result['number']==original['number']
    assert len(result['coordinates'])==len(original['coordinates'])
    for a,b in zip(result['coordinates'],original['coordinates']):
        assert max(abs(a[k]-b[k]) for k in ['x','y'])<1e-6
    p.click('#library')
    with p.expect_file_chooser() as picker:
        p.click('#importRecords')
    picker.value.set_files(exported)
    p.wait_for_selector('#copiesOption')
    assert p.is_disabled('#confirmImport')
    p.keyboard.press('Escape')
    assert records()==[result]
    p.click('#rows button:nth-child(4)')
    p.wait_for_function('!!revision')
    drop(p,[exported])
    assert p.evaluate('!!revision') and not p.is_visible('#importPrompt')
    p.click('#editCancel' if touch else '#discard')
    multi=dict(type='MultiLineString',coordinates=[[[28,40],[29,41]],[[30,39,10],[31,39,11]]])
    f=file('Kıyı.geojson',dict(type='Feature',geometry=multi,properties={'name':'Kıyı'}))
    bad=file('bad.json','{')
    point=file('point.geojson',dict(type='Point',coordinates=[5,6]))
    invalid=file('invalid.json',dict(type='LineString',coordinates=[[1,2],[3,110]]))
    drop(p,[bad,point,f,invalid])
    p.wait_for_selector('#importPrompt')
    assert p.locator('#importIssues li').count()==3
    assert records()==[result]
    p.click('#confirmImport')
    p.wait_for_function('records().length===3')
    assert [r['name'] for r in records()]==['Line','Kıyı','Kıyı']
    assert [r['number'] for r in records()]==[10,1,2]
    assert records()[0]==result
    p.wait_for_function("""() => records().filter(f=>f.get('name')==='Kıyı').every(f=>
       geometry(f).every(xy=>{const [x,y]=map.getPixelFromCoordinate(xy);
          return $('map').contains(document.elementFromPoint(x,y+$('map').getBoundingClientRect().top));}))""")
    drop(p,[bad])
    p.wait_for_selector('#importPrompt')
    assert p.is_hidden('#confirmImport')
    p.click('#stopImport')
    assert len(records())==3
    drop(p,[exported])
    p.check('#includeCopies')
    p.click('#confirmImport')
    p.wait_for_function('records().length===4')
    assert records()[3]['name']==original['name']
    assert not errors,errors
    ctx.close()
    print('GeoJSON round trip, drop, chooser, duplicates, mixed files, edit guard passed',
        'touch' if touch else 'mouse',flush=True)

def failures(browser,url):
    ctx=browser.new_context(locale='en-US')
    ctx.route('https://**/*',lambda r:r.abort())
    p=open_page(ctx,url)
    projected=file('Roads.json',dict(type='LineString',crs=dict(type='name',properties=dict(name='EPSG:3857')),
                            coordinates=[[3500000,4700000],[3640000,4800000]]))
    p.evaluate("k=>localStorage.setItem(k,'invalid')",KEY)
    drop(p,[projected])
    p.wait_for_selector('#importPrompt')
    assert p.evaluate("k=>localStorage.getItem(k)==='invalid' && records().length===0",KEY)
    p.click('#stopImport')
    p.evaluate('k=>localStorage.removeItem(k)',KEY)
    drop(p,[projected])
    p.wait_for_function('records().length===1')
    assert p.evaluate('geometry(records()[0])[0]')==[3500000,4700000]
    p.click('#draw')
    p.mouse.click(450,280)
    drop(p,[projected])
    assert p.is_enabled('#undo') and p.is_visible('#drawBar')
    ctx.close()
    print('Projected coordinates, corrupt storage and active drawing passed',flush=True)

def server_mode(browser,url):
    ctx=browser.new_context(locale='en-US')
    ctx.route('https://**/*',lambda r:r.abort())
    created=[]
    def handler(route):
        if route.request.method=='GET':
            route.fulfill(json=[])
        elif created:
            route.fulfill(status=503)
        else:
            created.append(route.request.post_data_json)
            route.fulfill(json=dict(id=42,**created[0]))
    ctx.route('**/drawings/*',handler)
    p=open_page(ctx,url,url.rstrip('/'))
    f=file('roads.json',dict(type='MultiLineString',coordinates=[[[20,30],[21,31]],[[22,32],[23,33]]]))
    drop(p,[f])
    p.wait_for_selector('#importPrompt')
    assert not created
    p.click('#stopImport')
    drop(p,[f])
    p.click('#confirmImport')
    p.wait_for_function("document.querySelector('#importSummary').textContent.includes('1 / 2')")
    assert len(created)==1 and created[0]['name']=='roads'
    assert p.evaluate('records().length===1 && serverIds.get(records()[0])===42')
    assert p.evaluate('k=>localStorage.getItem(k)',KEY) is None
    ctx.close()
    print('Simulated API consent, confirmed IDs and partial failure passed',flush=True)

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome')
        test(browser,url)
        test(browser,url,True)
        failures(browser,url)
        server_mode(browser,url)
        browser.close()
