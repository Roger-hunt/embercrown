"""Run optional Forma probes in a disposable directory, never over game files."""
import json
from pathlib import Path
import shutil
import struct
import subprocess
import tempfile


def stats(path):
    data = path.read_bytes()
    assert data[:4] == b'glTF'
    doc = json.loads(data[20:20+struct.unpack_from('<I', data, 12)[0]])
    counts = {k: len(doc.get(k, [])) for k in ('nodes', 'meshes', 'animations', 'skins', 'materials', 'textures')}
    primitives = [p for m in doc['meshes'] for p in m['primitives']]
    counts['faces'] = sum(doc['accessors'][p.get('indices', p['attributes']['POSITION'])]['count']//3 for p in primitives)
    counts['vertexColor'] = any('COLOR_0' in p['attributes'] for p in primitives)
    counts['weights'] = any('WEIGHTS_0' in p['attributes'] for p in primitives)
    return counts


def mcp(folder):
    messages = [
        dict(id=1, method='initialize', params=dict(protocolVersion='2024-11-05', capabilities={},
                                                   clientInfo=dict(name='embercrown-check', version='1'))),
        dict(method='notifications/initialized', params={}),
        dict(id=2, method='tools/list', params={}),
        dict(id=3, method='tools/call', params=dict(name='eval', arguments=dict(
            code='rim = box(4, 2, 0.4) | cut(cyl(0.5, 1))', strict=True, size=128,
            out=[str(folder/'mcp.png'), str(folder/'mcp.glb')]))),
    ]
    lines = ''.join(json.dumps(dict(jsonrpc='2.0', **m))+'\n' for m in messages)
    reply = subprocess.run(['forma-mcp'], cwd=folder, input=lines, text=True, capture_output=True, timeout=15, check=True)
    records = {item['id']: item['result'] for item in map(json.loads, reply.stdout.splitlines())}
    tools = sorted(t['name'] for t in records[2]['tools'])
    print(records[1]['serverInfo'], tools)
    assert {'eval', 'inspect', 'tx', 'export'} <= set(tools)
    assert not records[3].get('isError'), records[3]['content'][0]
    assert any(o['type']=='image' for o in records[3]['content'])
    assert (folder/'mcp.png').read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
    print('MCP preview and GLB', stats(folder/'mcp.glb'))


def check(folder):
    def run(pipe, *options):
        return subprocess.run(['forma', 'eval', *options], input=pipe+'\n', text=True,
                              cwd=folder, capture_output=True, timeout=30)

    sample = folder/'starshield.glb'
    shutil.copyfile(Path(__file__).resolve().parents[1]/'dist/starshield.glb', sample)
    part = run('rim = box(4, 2, 0.4) | cut(cyl(0.5, 1))', '--strict', '--no-fs',
               '--out', 'part.glb', '--render', 'part.png', '--size', '256')
    assert not part.returncode, part.stderr
    print('CSG', stats(folder/'part.glb'))
    shape = 'knight = load("starshield.glb")'
    options = ['--allow-import-dir', str(folder)]
    strict = run(shape, *options, '--strict')
    print('strict import', strict.returncode, (strict.stderr or strict.stdout)[:260])
    preview = run(shape, *options, '--no-strict', '--render', 'knight.png', '--size', '420',
                  '--view', 'iso', '--out', 'roundtrip.glb')
    assert not preview.returncode, preview.stderr
    for name in ('part.png', 'knight.png'):
        assert (folder/name).read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
    before, after = stats(sample), stats(folder/'roundtrip.glb')
    print('input', before, '\noutput', after)
    assert before['faces'] == after['faces'] > 0
    if before != after:
        print('Lossy import/export. Keep the original rig.')

    # Unlike the joint-parented sample, the old reference has weights and a texture.
    library = Path(__file__).resolve().parents[1]/'public/assets/models'
    for file in sorted(library.glob('*.glb')):
        info = stats(file)
        assert info['faces'] > 0, file
    print('Reference GLBs', len(list(library.glob('*.glb'))))
    source = folder/'weighted.glb'
    shutil.copyfile(library/'Knight.glb', source)
    weighted = run('model = load("weighted.glb")', *options, '--no-strict', '--out', 'flat.glb')
    assert not weighted.returncode, weighted.stderr
    print('weighted input', stats(source), '\nweighted output', stats(folder/'flat.glb'))


if __name__ == '__main__':
    subprocess.run(['forma', '--version'], check=True)
    with tempfile.TemporaryDirectory() as tmp:
        mcp(Path(tmp))
        check(Path(tmp))
