"""Check the SDL output sample for sample with a short nonmusical stereo probe."""
from pathlib import Path
import os,struct,subprocess,sys,tempfile,wave
exe=Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory() as t:
    folder=Path(t)
    (folder/"audio").mkdir()
    raw=folder/"captured.raw"
    # Opposite-polarity ramps expose channel swaps, discontinuities and clipping.
    samples=[(i if i<1024 else 2047-i)*20 for i in range(2048)]
    probe=b"".join(struct.pack("<hh",x,-x//2) for x in samples)
    with wave.open(str(folder/"audio/A001.wav"),"wb") as w:
        w.setparams((2,2,44100,0,"NONE",""))
        w.writeframes(probe)
    env=dict(os.environ,SDL_AUDIO_DRIVER="disk",SDL_AUDIO_DISK_OUTPUT_FILE=str(raw),
             PE_STUDIO_ROOMS=str(folder/"Studio-Rooms.tsv"))
    subprocess.run([exe],env=env,check=True)
    data=raw.read_bytes()
    offset=data.find(probe)
    assert offset>=0,"No intact stereo block"
    data=data[offset:]
    loops=len(data)//len(probe)
    assert loops>=4 and data[:loops*len(probe)]==probe*loops
    print("Exact stereo PCM blocks",loops,"at 44100 Hz")
