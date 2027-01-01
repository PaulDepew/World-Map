"""A storyteller made out of Kokoro: every sentence gets its own pace, its own amount of feeling, and its own silence."""
import json,re,random,os,numpy as np,parselmouth,onnxruntime as ort
from parselmouth.praat import call
from kokoro_onnx import Kokoro
SR=24000
HERE=os.path.dirname(os.path.abspath(__file__)); MODEL=os.environ.get('KOKORO',HERE)
_o=ort.SessionOptions(); _o.intra_op_num_threads=int(os.environ.get('THREADS','2'))
k=Kokoro.from_session(ort.InferenceSession(MODEL+'/kokoro-v1.0.onnx',_o,providers=['CPUExecutionProvider']),MODEL+'/voices-v1.0.bin')
V=np.load(MODEL+'/voices-v1.0.bin'); EMMA=V['bf_emma']; MEAN=np.mean([V[n] for n in V.files if n[:2] in('af','bf')],0)
NAMES=json.load(open(HERE+'/names.json'))
# Words that are spelled alike and said differently, where the phonemizer chooses wrongly.
SPOTS=[(r"\bwound(?= (?:its|itself|themselves|their|her arms))","wˈaʊnd"),(r"(?<=shall )tear\b","tˈeə"),(r"(?<=[Ll]ong )live\b","lˈɪv"),(r"(?<=let him )live\b","lˈɪv"),(r"(?<=will you )live\b","lˈɪv"),(r"(?<=Will you )live\b","lˈɪv"),(r"(?<=will to )live\b","lˈɪv"),
(r"(?<=sealed with )lead\b","lˈɛd"),(r"(?<=Spoke to )wind\b","wˈɪnd"),(r"(?<=now )read\b","ɹˈɛd"),(r"(?<=sign that )read\b","ɹˈɛd"),(r"(?<=, he )read\b","ɹˈɛd"),(r"(?<=rode )does\b","dˈəʊz"),(r"(?<=the )does\b","dˈəʊz"),(r"(?<=will not )excuse\b","ɪkskjˈuːz"),(r"(?<=dared he )insult\b","ɪnsˈʌlt"),(r"\bMmm\b","mˈm"),(r"\b[Ww]h(?=[—-])","w"),(r"(?<=’d )use\b","jˈuːz")]
def owned(p): return p+('ɪz' if re.search('[szʃʒ]$',p) else 's' if re.search('[ptkfθ]$',p) else 'z')
def phon(t):
    """Phonemes, with the names said the way that Paul says them."""
    for r,p in SPOTS: t=re.sub(r,'\u27e6'+p+'\u27e7',t)
    for n,p in sorted(NAMES.items(),key=lambda x:-len(x[0])):
        t=re.sub(r'(?<![\w\u27e6])'+n+r'(’s|’(?=\s))?(?!\w)',lambda m,p=p:'\u27e6'+(owned(p) if m[1]=='’s' else p)+'\u27e7',t)
    out=''
    for part in re.split(r'(\u27e6.*?\u27e7)',t):
        if part.startswith('\u27e6'): out+=part[1:-1]
        elif re.search(r'\w',part): 
            q=k.tokenizer.phonemize(part,'en-gb').strip(); out+=(' ' if part[0]==' ' else '')+q+(' ' if part[-1]==' ' else '')
        else: out+=part
    return out
def style(lively,breath,wild):
    """Emma's own tone. Her melody is traded for that of livelier readers, by as much as the sentence wants."""
    s=EMMA.copy(); other=V['bf_alice'][:,:,128:]*(1-wild)+V['af_sarah'][:,:,128:]*wild
    s[:,:,128:]=EMMA[:,:,128:]*(1-lively)+other*lively
    if breath: s=s*(1-breath)+V['af_nicole']*breath
    s[:170]=s[170:171]                       # short sentences are read flat otherwise
    return s.astype(np.float32)
def sway(a,wide,lift,rng):
    """Widens the melody around its middle, lifts it a little, and lets it waver."""
    s=parselmouth.Sound(a.astype(np.float64),SR); m=call(s,'To Manipulation',.01,120,420); t=call(m,'Extract pitch tier')
    n=call(t,'Get number of points')
    if n<4: return a
    pts=[(call(t,'Get time from index',i+1),call(t,'Get value at index',i+1)) for i in range(n)]
    mid=np.exp(np.median(np.log([p for _,p in pts]))); ph=rng.random()*6
    call(t,'Remove points between',0,len(a)/SR)
    for x,p in pts: call(t,'Add point',x,float(np.clip(mid*lift*(p/mid)**wide*(1+.012*np.sin(x*2.1+ph)),105,430)))
    call([m,t],'Replace pitch tier'); return call(m,'Get resynthesis (overlap-add)').values[0].astype(np.float32)
def sentences(t):
    t=re.sub(r'\s+',' ',re.sub(r'[*_]','',t)).strip(); t=re.sub(r'[‘\x27](em|cause)\b',r'’\1',t).replace('\x27','’')
    return [s for s in re.split(r'(?<=[.!?…][”’"])\s+|(?<=[.!?…])\s+(?=[“‘A-Z])',t) if s]
def tell(text,feel=1.1,pace=1.28,seed=1,kind='line'):
    """Reads one line of a story. Gives the sound, and [share of the letters, seconds] for the start of each sentence."""
    rng=random.Random(seed+len(text)); out=[]; marks=[]; drift=0; quoted=False; now=0; seen=0
    if kind in('beat','voice'): pace*=.92
    if kind in('verse','title'): pace*=.93
    if kind=='verse': S=[x for x in re.sub(r'[*_]','',text).split('\n') if x.strip()]
    else: S=sentences(text)
    if kind in('caption','verse') and not re.search(r'[.!?…,;:—][”’]?$',S[-1]): S[-1]+=','   # the sentence goes on in the next caption
    total=sum(map(len,S))
    for i,s in enumerate(S):
        w=len(s.split()); talk='“' in s or quoted
        if '“' in s or '”' in s: quoted=s.rfind('“')>s.rfind('”')
        drift=.5*drift+rng.uniform(-.055,.055)*feel
        sp=pace*(1+drift); lively=min(1,.55*feel+rng.uniform(-.1,.15)); wide=1+.06*feel; lift=1.; before=.13 if kind!='verse' else .1
        if talk: sp*=1.04; lively=min(1,lively+.3); wide+=.08*feel; lift=1.03
        if '!' in s or kind=='shout': sp*=1.04; wide+=.1*feel; lift*=1.04
        if '?' in s: wide+=.08*feel; lift*=1.02
        low=w<=6 and not talk and kind not in('verse','shout','title')  # a short line after a long one is where the story leans in
        if low: sp*=1-.13*feel; before=.3
        elif i==len(S)-1 and not talk: sp*=1-.05*feel
        p=phon(s)
        if not re.search(r'\w',p): continue
        a,_=k.create(p,voice=style(lively,min(.4,.22*feel) if low else 0,min(1,.35*feel)),speed=float(np.clip(sp,.75,1.75)),is_phonemes=True,sentence_pause=0,clause_pause=.06)
        loud=np.flatnonzero(np.abs(a)>.008)
        if len(loud): a=a[max(0,loud[0]-int(.03*SR)):loud[-1]+int(.09*SR)]
        a=sway(a,wide,lift,rng).copy(); f=240; a[:f]*=np.linspace(0,1,f);a[-f:]*=np.linspace(1,0,f)
        if out: out.append(np.zeros(int(SR*before),np.float32)); now+=len(out[-1])
        marks.append([round(seen/total,3),round(now/SR,2)]); seen+=len(s)
        out.append(a); now+=len(a)
    return np.concatenate(out),marks
