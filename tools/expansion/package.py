"""Create offline portable archives using verified official Electron binaries."""
from pathlib import Path
import json, hashlib, urllib.request, sys, subprocess, zipfile, tempfile
base=Path(__file__).resolve().parent
cache=Path(sys.argv[1]) if len(sys.argv)>1 else base/'build'
cache.mkdir(exist_ok=True,parents=True)
output=Path(sys.argv[3]) if len(sys.argv)>3 else cache
output.mkdir(exist_ok=True,parents=True)
for osname,sha in [('win32','4478410a35a8399b7745085096695a37877f176755182a71e27eddc245cd98d5'),('linux','92e8b031fa5327c78a972279fd75fc8503fcd1773401809f4557e4de583eabd1')]:
    if len(sys.argv)>2 and sys.argv[2]!=osname: continue
    archive=cache/f'electron-v39.8.10-{osname}-x64.zip'
    if not archive.exists():
        urllib.request.urlretrieve('https://github.com/electron/electron/releases/download/v39.8.10/'+archive.name,archive)
    if hashlib.sha256(archive.read_bytes()).hexdigest()!=sha: raise ValueError('Unexpected Electron checksum')
    binary='electron.exe' if osname=='win32' else 'electron'
    target='ExpansionStudio.exe' if osname=='win32' else 'ExpansionStudio'
    with zipfile.ZipFile(archive) as src,zipfile.ZipFile(output/f'ExpansionStudio-{osname}-x64.zip','w',zipfile.ZIP_DEFLATED,compresslevel=2) as out:
        for entry in src.infolist():
            if entry.filename=='resources/default_app.asar':continue
            blob=src.read(entry)
            if entry.filename==binary:entry.filename=target
            entry.filename='ExpansionStudio/'+entry.filename
            out.writestr(entry,blob,compresslevel=2)
        folder='ExpansionStudio/resources/app/'
        for name in ['desktop.cjs','bridge.cjs','preload.cjs','native-install.cjs','game-launch.cjs','ExpansionStudio.html']:
            out.write(base/name,folder+name)
        out.writestr(folder+'package.json',json.dumps(dict(name='expansion-studio',version='0.11.0',main='desktop.cjs')))
        out.write(base/'README.md','ExpansionStudio/START-HERE.md')
        script='Start-Live.cmd' if osname=='win32' else 'Start-Live.sh'
        out.write(base/script,'ExpansionStudio/'+script)
