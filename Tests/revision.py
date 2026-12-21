"""Browser regression checks for editing saved polylines."""
import json
from workspace import KEY, server, sync_playwright

def open_page(ctx,url,api=None):
    p=ctx.new_page()
    p.set_default_timeout(5000)
    if api:
        def configure(route):
            response=route.fetch()
            js=response.text().replace("const baseApiUrl = ''",f"const baseApiUrl = '{api}/drawings/'")
            route.fulfill(response=response,body=js)
        p.route('**/main.js*',configure)
    p.goto(url)
    p.wait_for_selector('#boot',state='detached')
    return p

def sample(p):
    p.click('#example')
    p.fill('#name','Line')
    p.fill('#number','10')
    p.click('#form .primary')
    p.wait_for_function('!saving.size && !unsaved.size')

def vertices(p):
    p.wait_for_function('revision && !view.getAnimating()')
    p.evaluate('map.renderSync()')
    return p.evaluate("""geometry(revision.draft).map(c=>{
        const [x,y]=map.getPixelFromCoordinate(c);
        return [x,y+$('map').getBoundingClientRect().top];
    })""")

def check(browser,url,touch=False,api=None):
    ctx=browser.new_context(locale='tr-TR' if touch else 'en-US',has_touch=touch,
        viewport=dict(width=390 if touch else 1280,height=844 if touch else 720))
    errors=[]
    ctx.on('page',lambda p:p.on('pageerror',lambda e:errors.append(str(e))))
    ctx.route('https://**/*',lambda r:r.abort())
    p=open_page(ctx,url,api)
    sample(p)
    sample(p)
    p.reload()
    p.wait_for_function("records().length===2")
    p.click('#library')
    row=p.locator('#rows tr').first
    row.locator('button').nth(1).click()
    p.click('#editLine')
    pts=vertices(p)
    x,y=pts[2]
    if touch:
        session=ctx.new_cdp_session(p)
        for action,offset in [('touchStart',0),('touchMove',14),('touchMove',34),('touchEnd',None)]:
            points=[] if offset is None else [dict(x=x,y=y+offset)]
            session.send('Input.dispatchTouchEvent',dict(type=action,touchPoints=points))
    else:
        p.mouse.move(x,y)
        p.mouse.down()
        p.mouse.move(x,y+34,steps=6)
        p.mouse.up()
    p.wait_for_function('revision.index===1')
    moved=vertices(p)
    assert moved[2][1]-y>25 and moved[1]==pts[1]
    assert p.evaluate("geometry(revision.original)[2][1]!==geometry(revision.draft)[2][1]")
    p.click('#editUndo')
    assert vertices(p)==pts
    p.keyboard.press('Control+y')
    assert vertices(p)==moved
    # A tap adds a vertex to a segment. Remove just that point, then restore it.
    point=p.touchscreen.tap if touch else p.mouse.click
    point((pts[0][0]+pts[1][0])/2,(pts[0][1]+pts[1][1])/2)
    assert len(vertices(p))==6
    p.click('#removeVertex')
    assert vertices(p)==moved
    p.keyboard.press('Control+z')
    assert len(vertices(p))==6
    if touch:
        p.tap('#editDetails')
    p.fill('#name','Revised')
    p.fill('#number','21')
    p.click('#form .primary')
    p.wait_for_function('!revision')
    p.reload()
    p.wait_for_function("records().length===2")
    p.click('#library')
    p.fill('#search','Revised')
    row.locator('button').nth(1).click()
    assert p.locator('#coords tr').count()==6
    with p.expect_download() as d:
        p.click('#saveGeo')
    obj=json.loads(d.value.path().read_text('utf8'))
    assert obj['properties']==dict(name='Revised',number=21)
    assert len(obj['geometry']['coordinates'])==6
    p.click('#deleteLine')
    p.keyboard.press('Escape')
    assert p.is_visible('#inspector') and p.inner_text('#count')=='2'
    p.click('#editLine')
    pts=vertices(p)
    while len(pts)>2:
        point(*pts[-1])
        assert p.is_enabled('#removeVertex')
        p.click('#removeVertex')
        pts=vertices(p)
    point(*pts[-1])
    assert p.is_disabled('#removeVertex')
    p.click('#editCancel' if touch else '#discard')
    assert p.evaluate('geometry(selected).length')==6
    p.click('#library')
    row.locator('button').nth(4).click()
    assert 'Revised' in p.inner_text('#deleteTarget')
    p.click('#deletePrompt .primary')
    p.wait_for_function('!saving.size && records().length===1')
    p.reload()
    p.wait_for_function('records().length===1')
    assert p.evaluate("serialize(records()[0]).name")=='Line'
    if api:
        p.click('#library')
        row.locator('button').nth(4).click()
        p.click('#deletePrompt .primary')
        p.wait_for_function('!saving.size && !records().length')
    assert not errors,errors
    ctx.close()
    print('Revision, undo, insert, remove, cancel, export and delete passed',
          'API' if api else 'local','touch' if touch else 'mouse',flush=True)

def conflicts(browser,url):
    ctx=browser.new_context(locale='en-US')
    ctx.route('https://**/*',lambda r:r.abort())
    a=open_page(ctx,url)
    sample(a)
    one=a.evaluate('k=>JSON.parse(localStorage.getItem(k))[0]',KEY)
    one.pop('localId',None)
    a.evaluate('([k,line])=>localStorage.setItem(k,JSON.stringify([line,line]))',[KEY,one])
    a.reload()
    a.click('#library')
    a.locator('#rows tr').first.locator('button').nth(4).click()
    a.click('#deletePrompt .primary')
    a.wait_for_function('!saving.size && records().length===1')
    b=open_page(ctx,url)
    for page in (a,b):
        if page.is_hidden('#archive'):
            page.click('#library')
        page.click('#rows button:nth-child(4)')
        page.fill('#name','First' if page==a else 'Second')
    a.keyboard.press('Control+s')
    a.wait_for_function('!revision')
    b.click('#form .primary')
    b.wait_for_selector('#exportDraft')
    assert b.input_value('#name')=='Second'
    with b.expect_download() as d:
        b.click('#exportDraft')
    assert json.loads(d.value.path().read_text('utf8'))['properties']['name']=='Second'
    assert b.evaluate('k=>JSON.parse(localStorage.getItem(k)).map(r=>r.name)',KEY)==['First']
    ctx.close()
    print('Legacy duplicates, concurrent edits and draft recovery passed',flush=True)

if __name__=='__main__':
    with server() as url,sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome')
        check(browser,url)
        check(browser,url,True)
        conflicts(browser,url)
        browser.close()
