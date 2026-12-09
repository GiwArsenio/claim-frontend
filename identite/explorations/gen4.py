import json
T="#006876"
W='font-weight: 900; letter-spacing: -.05em; line-height: 1'
def wrap(c,bands,word,pad="0 .12em"):
    return f'<span style="position: relative; display: inline-block; {W}; color: {c}; padding: {pad}">{bands}<span style="position: relative">{word}</span></span>'
def band(b,css):
    return f'<span aria-hidden="true" style="position: absolute; background: {b}; border-radius: .06em; {css}"></span>'
def trait(c,b,word="Claim!"):
    return wrap(c,band(b,"left: 0; right: 0; top: 84%; height: .2em; transform: rotate(-2deg)"),word,"0 .12em .12em")
def plein(c,b,word="Claim!"):
    return wrap(c,band(b,"left: 0; right: 0; top: -6%; height: 1.12em; transform: rotate(-2deg)"),word,"0 .2em")
def double(c,b,word="Claim!"):
    return wrap(c,band(b,"left: 0; right: 38%; top: 30%; height: .34em; transform: rotate(-2deg)")+band(b,"left: 30%; right: 0; top: 56%; height: .34em; transform: rotate(-1deg)"),word)
def icon(inner,fs=34):
    return f'<div style="width: 72px; height: 72px; border-radius: 16px; background: {T}; display: flex; align-items: center; justify-content: center; font-size: {fs}px; flex: none">{inner}</div>'
D,P="#003f48","#a8e8ef"
V=[
 ("SurligneurTrait.dc.html","Surligneur · le trait","3a · Le trait","Le surlignage descend sous le mot et devient un trait de feutre épais. Les lettres restent entièrement dégagées : la plus lisible en petit.",
  trait("#fff",P),trait("#00545f",P),trait("#fff",P),icon(trait("#fff",P,"C!"))),
 ("SurligneurPlein.dc.html","Surligneur · le plein","3b · Le plein","Le surlignage couvre toute la hauteur du mot, comme un passage de surligneur bien appuyé. La plus visible, avec la même pastille claire sur les deux fonds.",
  plein(D,P),plein("#00545f",P),plein(D,P),icon(plein(D,P,"C!"),30)),
 ("SurligneurDouble.dc.html","Surligneur · le double passage","3c · Le double passage","Deux coups de surligneur décalés, l'un sur le début du mot, l'autre sur la fin. Le geste fait plus « à la main », moins régulier.",
  double("#fff",D),double("#00545f",P),double("#fff",D),icon(double("#fff",D,"C!"))),
]
for f,title,h1,txt,big_t,big_w,small,ic in V:
    html=f'''<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;900&display=swap">
<style>
body{{margin:0;font-family:'Inter',system-ui,sans-serif}}
</style>
</helmet>
<div style="width: 880px; height: 560px; box-sizing: border-box; display: flex; flex-direction: column; background: #fff; font-family: 'Inter', system-ui, sans-serif">
<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); height: 380px">
<div style="background: {T}; display: flex; align-items: center; justify-content: center; font-size: 84px">{big_t}</div>
<div style="background: #fff; display: flex; align-items: center; justify-content: center; font-size: 84px">{big_w}</div>
</div>
<div style="flex: 1; border-top: 1px solid #dfe7ea; padding: 0 40px; display: flex; align-items: center; gap: 28px">
{ic}
<div style="width: 190px; height: 52px; border-radius: 8px; background: {T}; display: flex; align-items: center; padding: 0 20px; box-sizing: border-box; font-size: 24px; flex: none">{small}</div>
<div style="display: flex; flex-direction: column; gap: 8px; min-width: 0">
<h1 style="margin: 0; font-size: 20px; font-weight: 700; color: #14232a">{h1}</h1>
<p style="margin: 0; font-size: 14px; line-height: 1.45; color: #4c6069">{txt}</p>
</div>
</div>
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":880,"height":560}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''
    open("project/"+f,"w").write(html)
c=json.load(open("project/canvas.json"))
for i,v in enumerate(V):
    c["boards"][v[0]]={"x":i*960,"y":2340,"w":880,"h":560,"title":v[1]}
    c["order"].append(v[0])
c["notes"]["titre3"]={"x":0,"y":2040,"text":"Variantes de la piste 3 — le surligneur","kind":"title1","maxW":2800}
json.dump(c,open("project/canvas.json","w"),ensure_ascii=False)
