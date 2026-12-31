s=open('stage.html').read()
def r(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a); s=s.replace(a,b)
r('<img src="crf-logo.svg" style="width:220px;margin-bottom:18px">','<img src="logo-croix-rouge-francaise.png" style="width:224px;margin-bottom:22px">')
r('left:93px;top:270px;width:310px','left:93px;top:262px;width:310px')
r('left:58px;top:236px;width:380px;height:480px','left:53px;top:222px;width:390px;height:490px')
r('13:58','15:40')
r('.win iframe{width:1440px;height:704px;transform:scale(1.2222)}','.win iframe{width:1440px;height:704px}')
r("top:215px;display:flex","top:250px;display:flex"); r("top:540px;display:flex","top:575px;display:flex"); r("top:735px;text-align","top:765px;text-align")
r("d.head.appendChild(s);","d.head.appendChild(s);if(id[0]=='d')d.body.style.paddingBottom='700px';")
a=s.index("  const Y=cl(1e4"); b=s.index("const af=t>=15.5")
s=s[:a]+"""  const Y=F.sy??=(()=>{const w=$('d2').contentWindow;w.scrollTo(0,0);return F.card.getBoundingClientRect().bottom-428})();
  const mv=io(P(t,14.5,.9)),y=mv*Y,k=1.2222*(1+.35*mv),tx=1756-1440*k;"""+s[b:]
r("const z=1+.1*io(P(t,15.1,1.1));S($('win'),1-ex,`translateY(${(1-p)*760}px) scale(${z})`);","for(const i of ['d1','d2'])$(i).style.transform=`translateX(${tx}px) scale(${k})`;S($('win'),1-ex,`translateY(${(1-p)*760}px)`);")
r("k=1.2222,m=6+12*out(g);","m=0;")
r("R.style.left=r.left*k-m+'px';R.style.top=r.top*k-m+'px';R.style.width=r.width*k+2*m+'px';R.style.height=r.height*k+2*m+'px';","")
r("R.style.left=r.left*k-8+'px'","R.style.left=tx+r.left*k-8+'px'")
open('stage.html','w').write(s)
