import json
T="#006876"
W='font-weight: 900; letter-spacing: -.05em; line-height: 1'
def symbole(c):
    return f'<svg viewBox="0 0 100 100" aria-hidden="true" style="width: 1em; height: 1em; flex: none; display: block"><path d="M 80 27 A 38 38 0 1 0 80 73" fill="none" stroke="{c}" stroke-width="16"></path><rect x="48" y="31" width="13" height="25" rx="2" fill="{c}"></rect><circle cx="54.5" cy="67" r="7.5" fill="{c}"></circle></svg>'
def mono(c):
    return f'<span style="display: inline-flex; align-items: center; gap: .22em; {W}; color: {c}">{symbole(c)}<span>Claim!</span></span>'
def bouton(bg,c):
    return f'<span style="display: inline-block; {W}; background: {bg}; color: {c}; border-radius: 999px; padding: .2em .5em .26em .46em">Claim!</span>'
def elan(c,a):
    return f'<span style="display: inline-flex; align-items: baseline; {W}; color: {c}">claim<span style="display: inline-block; color: {a}; transform: rotate(14deg); transform-origin: 50% 100%; margin-left: .06em">!</span></span>'
def icon(inner,fs=34):
    return f'<div style="width: 72px; height: 72px; border-radius: 16px; background: {T}; display: flex; align-items: center; justify-content: center; font-size: {fs}px; flex: none">{inner}</div>'
V=[
 ("Monogramme.dc.html","Le monogramme","4 · Le monogramme","Un vrai symbole à côté du nom : un C en anneau qui abrite le point d'exclamation. Il vit seul en icône, en onglet ou sur les réseaux.",
  mono("#fff"),mono(T),mono("#fff"),icon(symbole("#fff"),48)),
 ("Bouton.dc.html","Le bouton","5 · Le bouton","Le logo est le bouton sur lequel on clique pour saisir une offre : une forme pleine et arrondie, qui s'inverse selon le fond.",
  bouton("#fff",T),bouton(T,"#fff"),bouton("#fff",T),
  icon(f'<span style="display: flex; align-items: center; justify-content: center; width: 54px; height: 54px; border-radius: 50%; background: #fff; color: {T}; {W}; font-size: 28px">C!</span>')),
 ("Elan.dc.html","L'élan","6 · L'élan","Tout en minuscules, plus chaleureux, avec un point d'exclamation qui penche vers l'avant et prend une teinte plus vive.",
  elan("#fff","#a8e8ef"),elan(T,"#008b9e"),elan("#fff","#a8e8ef"),
  icon(elan("#fff","#a8e8ef").replace("claim<","c<"),40)),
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
<div style="background: {T}; display: flex; align-items: center; justify-content: center; font-size: 80px">{big_t}</div>
<div style="background: #fff; display: flex; align-items: center; justify-content: center; font-size: 80px">{big_w}</div>
</div>
<div style="flex: 1; border-top: 1px solid #dfe7ea; padding: 0 40px; display: flex; align-items: center; gap: 28px">
{ic}
<div style="width: 190px; height: 52px; border-radius: 8px; background: {T}; display: flex; align-items: center; padding: 0 20px; box-sizing: border-box; font-size: 22px; flex: none">{small}</div>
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
    c["boards"][v[0]]={"x":i*960,"y":680,"w":880,"h":560,"title":v[1]}
    c["order"].append(v[0])
c["notes"]["titre"]["text"]="Claim! — stylisations du logo"
json.dump(c,open("project/canvas.json","w"),ensure_ascii=False)
