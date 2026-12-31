import numpy as np, wave
sr=48000;T=22;N=sr*T;rng=np.random.default_rng(7);B=.5
dry=np.zeros((N,2));wet=np.zeros((N,2));duck=np.ones(N)
f=lambda m:440*2**((m-69)/12)
def add(x,t,g=1,pan=0,send=.2):
    i=int(round(t*sr));x=x[:max(0,N-i)];l=np.cos((pan+1)*np.pi/4);r=np.sin((pan+1)*np.pi/4)
    st=np.stack([x*l,x*r],1)*g*1.41;dry[i:i+len(x)]+=st;wet[i:i+len(x)]+=st*send
def tt(d):return np.arange(int(d*sr))/sr
def fade(x,a=.004,r=.02):
    n=int(a*sr);m=int(r*sr);x=x.copy();x[:n]*=np.linspace(0,1,n);x[-m:]*=np.linspace(1,0,m);return x
def mar(m,d=.7):
    t=tt(d);w=2*np.pi*f(m)*t;return fade(np.sin(w)*np.exp(-t*6)+.22*np.sin(3.93*w)*np.exp(-t*22)+.06*np.sin(9.2*w)*np.exp(-t*50),.002)
def pluck(m,d=.45):
    t=tt(d);x=sum(np.sin(2*np.pi*f(m)*k*t+k)*np.exp(-t*(5+3.2*k))/k for k in range(1,9));return fade(x*.6,.003)
def bass(m,d):
    t=tt(d);w=2*np.pi*f(m)*t;return fade(np.tanh(1.5*(np.sin(w)+.3*np.sin(2*w)*np.exp(-t*6)))*np.exp(-t*1.6)*.7,.006,.04)
def pad(ms,d):
    t=tt(d);x=np.zeros(len(t))
    for m in ms:
        for dt in(-.06,.05): x+=sum(np.sin(2*np.pi*f(m+dt)*k*t+m*k)/k**2.2 for k in(1,2,3,4))
    return fade(x/len(ms)/2,.12,.25)
def filt(x,lo,hi):
    F=np.fft.rfft(x);q=np.fft.rfftfreq(len(x),1/sr);F*=1/(1+(lo/np.maximum(q,1))**4)/(1+(q/hi)**4);return np.fft.irfft(F,len(x))
def kick():
    t=tt(.3);return fade(np.sin(2*np.pi*(47*t+(95/28)*(1-np.exp(-28*t))))*np.exp(-t*11),.001)
def clap():
    t=tt(.22);return fade(filt(rng.normal(size=len(t)),900,5200)*(np.exp(-t*26)+.5*np.exp(-np.abs(t-.012)*300)),.002)
def hat(d=.05):
    t=tt(d+.03);return fade(filt(rng.normal(size=len(t)),6500,12000)*np.exp(-t/d*3),.001)
def swoosh(d=.4):
    t=tt(d);return fade(filt(rng.normal(size=len(t)),500,2600)*np.sin(np.pi*t/d)**2,.02)
A,Fm,D,E=[57,61,64],[54,57,61],[50,57,62],[52,56,59]
ch={2:A,3:Fm,4:D,5:E,6:A,7:D,8:E,9:A,10:A}
# accroche : pin-pon (la-si) feutre
for i,m in enumerate([69,71,69,71]): add(mar(m,.8),i*B,.30,-.15 if i%2 else .15,.45)
add(pad([57,64],2.3),0,.10,0,.5);add(pad([52,59,64],2),2,.13,0,.5)
for i in range(4,8): add(hat(),i*B,.05,.2)
for t,m,p in((1,73,-.4),(1.5,76,-.2),(2,81,.4)): add(mar(m,.6),t,.26,p,.35)
for i in range(4): add(clap(),3+i*.25,.05+.035*i,0,.3)
t=tt(1);add(fade(filt(rng.normal(size=len(t)),1200,6000)*(t**2.2),.01,.02),3,.10,0,.3)
for i,m in enumerate([64,66,68,71]): add(pluck(m),3+i*.25,.13,0,.35)
# rythme
for bar in range(2,11):
    c=ch[bar];t0=bar*2;last=bar==10;root=c[0]-12
    add(pad([m+12 for m in c],2.25 if not last else 2),t0,.10 if not last else .08,0,.4)
    if last: continue
    for b in range(4):
        tb=t0+b*B
        if not(bar==9 and b==3):
            add(kick(),tb,.62,0,.02);i=int(tb*sr);L=int(.26*sr);duck[i:i+L]=np.minimum(duck[i:i+L],.5+.5*np.linspace(0,1,L)**.7)
        if b%2: add(clap(),tb,.20,0,.25)
        add(hat(.07),tb+.25,.085,.25);add(hat(.03),tb+.125,.03,-.25);add(hat(.03),tb+.375,.03,-.25)
    for x,dur in((0,.45),(.75,.22),(1.0,.4),(1.75,.22)): add(bass(root+(12 if x==1.75 else 0),dur),t0+x,.36,0,.03)
    arp=[c[0]+12,c[2]+12,c[1]+24,c[2]+12,c[0]+24,c[2]+12,c[1]+24,c[2]+24]
    q=.075 if 3<=bar<=6 else .10
    for i,m in enumerate(arp): add(pluck(m),t0+i*.25,q,.45*(-1)**i,.35)
# melodie
for t,m in((4,76),(4.5,73),(4.75,76),(5.25,78),(5.5,76),(14,74),(14.5,78),(15,76),(16,76),(16.5,80),(17,83),(17.5,80),(18,81),(18.5,76),(18.75,73),(19.25,76),(19.5,81)): add(mar(m,.9),t,.21,0,.4)
# effets, dans la tonalite
for t in(.5,4.5,7,9.5,12,16,18.5): add(swoosh(.36),t,.035,-.2,.3)
add(mar(88,.3),8,.13,.3,.3);add(mar(93,.4),8.125,.13,.3,.3)
for i,m in enumerate((81,85,88)): add(mar(m,.45),10+i*.5,.17,.3,.35)
add(mar(69,.3),9,.12,.3,.2)
for i,m in enumerate((69,73,76,81)): add(mar(m,.9),12+i*.0625,.14,.3,.45)
for i,m in enumerate((76,80,83,88)): add(mar(m,.9),15.5+i*.0625,.14,.4,.45)
# accord final
for m in(45,57,64,69,73): add(pluck(m,1.6),20,.13,0,.5)
add(kick(),20,.5);add(mar(69,1.4),20,.22,-.1,.5);add(mar(71,1.4),20.5,.16,.1,.5);add(mar(69,1.0),21,.16,-.1,.5)
# reverberation courte
n=int(1.3*sr);ti=np.arange(n)/sr;out=dry.copy();M=1<<int(np.ceil(np.log2(N+n)))
for c in(0,1):
    ir=filt(rng.normal(size=n),250,5000)*np.exp(-ti*5.2);ir/=np.sqrt((ir**2).sum())
    out[:,c]+=.55*np.fft.irfft(np.fft.rfft(wet[:,c],M)*np.fft.rfft(ir,M),M)[:N]
out*=(.72+.28*duck)[:,None]
out=np.tanh(out*1.15);out/=np.abs(out).max()/.84
k=int(.7*sr);out[-k:]*=np.linspace(1,0,k)[:,None]**1.5
w=wave.open('music.wav','wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((out*32767).astype('<i2').tobytes());w.close()
print('dB par mesure',[round(float(20*np.log10(np.sqrt((out[a*sr:(a+2)*sr]**2).mean())+1e-9)),1) for a in range(0,22,2)])
