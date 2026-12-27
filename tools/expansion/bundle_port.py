"""Combine a Studio portable archive and its matching, mod-enabled port binary."""
from pathlib import Path
import argparse
import hashlib
import shutil
import zipfile

here = Path(__file__).resolve().parent
root = here.parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--consume-editor',action='store_true',help='Move a temporary editor archive into the output before adding the game')
parser.add_argument('editor', type=Path)
parser.add_argument('port', type=Path)
parser.add_argument('output', type=Path)
args = parser.parse_args()
windows = args.port.suffix.lower() == '.exe'
script = 'Start-Live.cmd' if windows else 'Start-Live.sh'
binary = 'parasite-eve-pc' + ('.exe' if windows else '')
with zipfile.ZipFile(args.editor) as z:
    assert z.read('ExpansionStudio/resources/app/ExpansionStudio.html') == (here / 'ExpansionStudio.html').read_bytes()
    assert z.read('ExpansionStudio/resources/app/bridge.cjs') == (here / 'bridge.cjs').read_bytes()
    assert 'ExpansionStudio/'+script in z.namelist()
with args.port.open('rb') as f:
    assert f.read(2) == (b'MZ' if windows else b'\x7fE')
if args.consume_editor:
    args.output.hardlink_to(args.editor)
    args.editor.unlink()
else:
    with args.editor.open('rb') as src, args.output.open('xb') as dest:
        shutil.copyfileobj(src, dest)
with zipfile.ZipFile(args.output, 'a', zipfile.ZIP_DEFLATED, compresslevel=2) as z:
    prefix = 'ExpansionStudio/Game/'
    z.write(args.port, prefix+binary)
    z.write(here/script, prefix+script)
    if windows:
        z.write(here/"Check-Six.cmd", prefix+"Check-Six.cmd")
        for test in ["enemy_import_fights.py","studio_arena_fresh.py"]:
            z.write(root/"tests"/test, prefix+"checks/"+test)
    for file in ['README.md', 'CHANGELOG.md', 'LICENSE.md', 'THIRD_PARTY_NOTICES.md',
                 'docs/MODS.md', 'docs/CODE_ORGANIZATION.md', 'mods/README.md']:
        z.write(root/file, prefix+file)
    z.write(root/'localization/lang-folder-readme.txt', prefix+'lang/README.txt')
    for f in sorted((root/'mods/fonts').iterdir()):
        if f.is_file():
            z.write(f, prefix+f.relative_to(root).as_posix())
    for f in sorted((root/'third_party/psyz').rglob('*')):
        if '.git' not in f.parts and f.is_file() and f.name.upper().startswith(('LICENSE','COPYING','NOTICE','COPYRIGHT')):
            z.write(f, prefix+'licenses/'+f.relative_to(root).as_posix())
    z.writestr('ExpansionStudio/OPEN-FIRST.txt',
        'Extract the entire folder. Start ExpansionStudio'+('.exe' if windows else '')+
        ' and choose your North American disc image.\n'
        'In Studio, open Game content to install supported changes and start the bundled game.\n'
        'In the game, turn on F1 > Manage mods > All mods and restart if needed.\n'
        'The matching PC port is in Game. Run Game/'+binary+' for ordinary play.\n'
        'For live controls use Game/'+script+' instead. Keep the game running.\n'
        'In Dialogue choose Read recent dialogue after opening a conversation.\n'
        'For room-specific edits choose Only M… before typing. Save .pelang, then in the game\n'
        'use F1 > Language > Add a translation, choose Studio Dialogue and restart.\n'
        'For model fitting, import a humanoid GLB through F1 > Import.\n'
        'See START-HERE.md for editor instructions. Use the Game copy of the live launcher.\n')
with zipfile.ZipFile(args.output) as z:
    assert z.testzip() is None
    assert z.read(prefix+binary) == args.port.read_bytes()
    assert not any(name.lower().endswith(('.iso','.bin','.img','.cue','.glb','.pelang')) for name in z.namelist() if name not in ('ExpansionStudio/snapshot_blob.bin','ExpansionStudio/v8_context_snapshot.bin'))
with args.output.open('rb') as f:
    print(hashlib.file_digest(f,'sha256').hexdigest(),args.output.name)
