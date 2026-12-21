"""Run the optional .NET 7 API against a private, disposable drawing file."""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from shutil import copytree, ignore_patterns
from subprocess import Popen, PIPE, STDOUT, run
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]


def check(url, folder):
    def request(method, path, record=None):
        payload = json.dumps(record).encode() if record else None
        req = Request(url + '/drawings/' + path, data=payload, method=method,
                      headers={'Content-Type': 'application/json'})
        with urlopen(req, timeout=10) as response:
            return json.loads(response.read() or b'null')

    def create(i):
        return request('POST', 'create', dict(name=f'Line {i}', number=i,
                       coordinates=[dict(x=10, y=10), dict(x=11, y=11)]))

    assert request('GET', 'getall') == []
    with ThreadPoolExecutor(max_workers=8) as pool:
        records = list(pool.map(create, range(1, 21)))
    assert len({r['id'] for r in records}) == 20
    assert sorted(request('GET', 'getall'), key=lambda r: r['number']) == records
    line = records[0]
    line['name'] = 'Updated'
    request('PUT', 'update', line)
    assert request('GET', f"getbyid/{line['id']}") == [line]
    request('DELETE', f"delete/{line['id']}")
    assert request('GET', f"getbyid/{line['id']}") == []
    assert len(json.loads((folder/'Json'/'Drawings.json').read_text('utf8'))) == 19
    print('Empty directory, 20 concurrent creates, read, update and delete passed')


if __name__ == '__main__':
    with TemporaryDirectory(prefix='sample-ol-api-') as tmp:
        folder = Path(tmp) / 'API'
        copytree(ROOT / 'API', folder, ignore=ignore_patterns('Json', 'bin', 'obj', 'Properties'))
        run(['dotnet', 'build', '--disable-build-servers'], cwd=folder, check=True)
        with Popen(['dotnet', 'bin/Debug/net7.0/API.dll', '--urls', 'http://127.0.0.1:0'],
                   cwd=folder, stdout=PIPE, stderr=STDOUT, text=True, errors='replace') as proc:
            try:
                for line in proc.stdout:
                    if 'http://127.0.0.1:' in line:
                        url=line[line.index('http://'):].strip()
                        if '--browser' in sys.argv:
                            import revision
                            with revision.server() as ui, revision.sync_playwright() as pw:
                                browser=pw.chromium.launch(channel='chrome')
                                revision.check(browser,ui,api=url)
                                browser.close()
                        check(url, folder)
                        break
                else:
                    raise RuntimeError('API failed to start')
            finally:
                proc.terminate()
