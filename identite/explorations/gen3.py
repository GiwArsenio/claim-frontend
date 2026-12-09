import json
T="#006876"
W='font-weight: 900; letter-spacing: -.05em; line-height: 1'
def histo(c,a,word="Claim"):
    b=lambda h,col: f'<span style="display: block; width: .15em; height: {h}em; background: {col}; border-radius: .03em"></span>'
    return (f'<span style="display: inline-flex; align-items: baseline; {W}; color: {c}">{word}'
            f'<span aria-hidden="true" style="display: inline-flex; align-items: flex-end; gap: .07em; margin-left: .1em">{b(.26,a)}{b(.46,a)}'
            f'<span style="display: flex; flex-direction: column; gap: .07em">{b(.5,c)}<span style="display: block; width: .15em; height: .15em; background: {c}; border-radius: 50%"></span></span></span></span>')
def relief(c,s,word="Claim!"):
    return f'<span style="display: inline-block; {W}; color: {c}; text-shadow: .06em .06em 0 {s}">{word}</span>'
def plume(c,word="Claim!"):
    return f'<span style="display: inline-block; font-family: \'Fraunces\', Georgia, serif; font-style: italic; font-weight: 700; letter-spacing: -.03em; line-height: 1; color: {c}">{word}</span>'
def icon(inner,fs=36):
    return f'<div style="width: 72px; height: 72px; border-radius: 16px; background: {T}; display: flex; align-items: center; justify-content: center; font-size: {fs}px; flex: none">{inner}</div>'
FR='&family=Fraunces:ital,opsz,wght@1,9..144,700'
V=[
 ("Histogramme.dc.html","L'histogramme","7 · L'histogramme","Le point d'exclamation est la plus haute barre d'un petit graphique qui monte : un clin d'œil aux métiers de l'actuariat et de la data.",
  histo("#fff","#a8e8ef"),histo(T,"#008b9e"),histo("#fff","#a8e8ef"),icon(histo("#fff","#a8e8ef","C"),34),""),
 ("Relief.dc.html","Le relief","8 · Le relief","Le nom actuel, doublé d'une ombre franche et décalée, façon autocollant. Plus de présence sans changer de police ni de couleur.",
  relief("#fff","#003f48"),relief(T,"#a8e8ef"),relief("#fff","#003f48"),icon(relief("#fff","#003f48","C!")),""),
 ("Plume.dc.html","La plume","9 · La plume","Un changement de registre : une police à empattements en italique, plus éditoriale et plus haut de gamme, proche des codes de l'assurance.",
  plume("#fff"),plume(T),plume("#fff"),icon(plume("#fff","C!"),38),FR),
]
for f,title,h1,txt,big_t,big_w,small,ic,font in V:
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
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;900{font}&display=swap">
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
    c["boards"][v[0]]={"x":i*960,"y":1360,"w":880,"h":560,"title":v[1]}
    c["order"].append(v[0])
json.dump(c,open("project/canvas.json","w"),ensure_ascii=False)
