"""Records the lines that have no recording yet, and takes away those that no line uses. See "Narration" in the README.

KOKORO=<folder with the model> python3 tools/narrate/record.py [story ...]
"""
import json,os,re,subprocess,sys,zlib,numpy as np
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'))
from teller import tell,SR
lines=json.loads(subprocess.run(['node',ROOT+'/tools/narrate/lines.mjs'],capture_output=True,text=True,check=True).stdout)

def level(a):
    """Brings a line most of the way to one loudness, so that a quiet line is still a little quieter."""
    f=a[:len(a)//480*480].reshape(-1,480); r=np.sqrt((f**2).mean(1)); r=r[r>.01]
    return a*(.1/np.sqrt((r**2).mean()))**.8 if len(r) else a

def save(a,path):
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-af','highpass=f=60,alimiter=limit=0.85:level=false','-c:a','libmp3lame','-b:a','48k','-map_metadata','-1',path],input=level(a).astype('<f4').tobytes(),check=True)

for story in sys.argv[1:] or lines:
    sounds=f'{ROOT}/assets/voice/{story}'; index=f'{ROOT}/data/voice/{story}.json'
    os.makedirs(sounds,exist_ok=True); os.makedirs(os.path.dirname(index),exist_ok=True)
    had=json.load(open(index)) if os.path.exists(index) else {}; made={}
    def keep(): json.dump(made,open(index,'w'),separators=(',',':'))
    for n,line in enumerate(lines[story]):
        key=line['key']
        if key in made: continue
        if key in had and os.path.exists(f'{sounds}/{key}.mp3'): made[key]=had[key]; continue
        a,marks=tell(line['text'],seed=zlib.crc32(key.encode())%99991,kind=line['kind'])
        save(a,f'{sounds}/{key}.mp3'); made[key]=[round(len(a)/SR,2),marks]
        if n%5==0: json.dump({**had,**made},open(index,'w'),separators=(',',':')); print(story,n,'of',len(lines[story]),flush=True)
    keep()
    for file in os.listdir(sounds):
        if file[:-4] not in made: os.remove(f'{sounds}/{file}')
    print(story,'done',round(sum(v[0] for v in made.values())),'seconds',flush=True)
