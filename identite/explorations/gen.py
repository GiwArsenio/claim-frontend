import json
T="#006876"
def tampon(c):
    return f'<span style="display: inline-block; font-weight: 900; letter-spacing: -.05em; line-height: 1; color: {c}; border: .09em solid {c}; border-radius: .2em; padding: .05em .3em .1em .26em; transform: rotate(-5deg)">Claim!</span>'
def pastille(c):
    return f'<span style="display: inline-flex; align-items: center; gap: .07em; font-weight: 900; letter-spacing: -.05em; line-height: 1; color: {c}">Claim<span style="display: inline-flex; align-items: center; justify-content: center; width: .8em; height: .8em; border-radius: 50%; background: #ffdcc2; color: #6d3a00; letter-spacing: 0"><span style="font-size: .62em">!</span></span></span>'
def surligneur(c,b):
    return f'<span style="position: relative; display: inline-block; font-weight: 900; letter-spacing: -.05em; line-height: 1; color: {c}; padding: 0 .12em"><span aria-hidden="true" style="position: absolute; left: 0; right: 0; top: 48%; height: .46em; background: {b}; border-radius: .06em; transform: rotate(-2deg)"></span><span style="position: relative">Claim!</span></span>'
def icon(inner):
    return f'<div style="width: 72px; height: 72px; border-radius: 16px; background: {T}; display: flex; align-items: center; justify-content: center; font-size: 34px; flex: none">{inner}</div>'
V=[
 ("Main.dc.html","Le tampon","1 · Le tampon","« Claim » veut dire revendiquer : le nom est encadré et légèrement incliné, comme un coup de tampon sur une candidature.",
  tampon("#fff"),tampon(T),tampon("#fff"),
  icon('<span style="display: inline-block; font-weight: 900; letter-spacing: -.05em; line-height: 1; color: #fff; border: 3px solid #fff; border-radius: 8px; padding: 2px 8px 4px 7px; transform: rotate(-5deg)">C!</span>')),
 ("Pastille.dc.html","La pastille","2 · La pastille","Le point d'exclamation devient une pastille de notification : une nouvelle offre vient d'arriver. Seule touche de couleur chaude.",
  pastille("#fff"),pastille(T),pastille("#fff"),
  icon(pastille("#fff").replace("Claim<","C<"))),
 ("Surligneur.dc.html","Le surligneur","3 · Le surligneur","Le nom est passé au surligneur, comme l'offre qu'on repère dans une liste. Le plus proche du logo actuel.",
  surligneur("#fff","#003f48"),surligneur("#00545f","#a8e8ef"),surligneur("#fff","#003f48"),
  icon(surligneur("#fff","#003f48").replace("Claim!","C!"))),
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
names=[v[0] for v in V]
json.dump({"v":3,"createdOnFiles":{"v":1,"at":"2026-12-08T12:00:00Z"},"title":"Claim! — 3 stylisations du logo","launch":{"view":"canvas"},"pages":[],
 "boards":{n:{"x":i*960,"y":0,"w":880,"h":560,"title":V[i][1]} for i,n in enumerate(names)},"order":names,
 "notes":{"titre":{"x":0,"y":-300,"text":"Claim! — 3 stylisations du logo","kind":"title1","maxW":2800}},"designSystems":[]},open("project/canvas.json","w"),ensure_ascii=False)
