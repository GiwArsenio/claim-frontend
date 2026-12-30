const {chromium}=require('playwright');
const {bloquerMesure}=require('./aide-mesure.cjs');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
(async()=>{
 const server=spawn('python3',['-m','http.server','8899'],{stdio:'ignore'});
 await new Promise(r=>setTimeout(r,800));
 const b=await chromium.launch({args:['--no-sandbox']});
 try {
 for(const width of [390,1440]) {
 const p=await b.newPage({viewport:{width,height:844}});
 await bloquerMesure(p);
 const errors=[]; p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://localhost:8899/job-board.html');
 await p.waitForTimeout(700);
 /* Business et Expertise n'apparaissent qu'une fois les offres reçues de l'API. */
 await p.waitForSelector('.fp-groupe[data-filtre="branche-filter"]:not(.fp-api-absente)',{state:'attached',timeout:20000});
 assert.equal(await p.locator('#filtres-panneau').isVisible(),false);
 assert.equal(await p.locator('#ats-filter, [data-filtre="ats-filter"], [data-categorie="ats-filter"]').count(),0,'le filtre Plateforme est revenu');
 assert.equal(await p.locator('.filtres-entrees .filtre-entree:visible').count(),width===390?3:4);
 /* Rangée : Filtres · Métier · Business (+ Date au bureau). « Plateforme » retiré le 28/12/2026. */
 assert.deepEqual(await p.locator('.filtres-entrees .filtre-entree:visible').allInnerTexts().then(t=>t.map(x=>x.trim())),
   width===390?['Filtres','Métier','Business']:['Filtres','Métier','Business','Date de publication']);
 for(const category of ['specialty-filter','branche-filter','date-filter']){
 if(width===390 && !['specialty-filter','branche-filter'].includes(category)) continue;
 await p.locator(`[data-categorie="${category}"]`).click();
 if(category==='specialty-filter'){
   /* « Métier » (14/12/2026) : spécialité, puis expertise quand l'API la fournit. */
   const vus=await p.locator('.fp-groupe:visible').evaluateAll(g=>g.map(e=>e.dataset.filtre));
   assert.equal(vus[0],'specialty-filter');
   assert(vus.every(f=>['specialty-filter','expertise-filter'].includes(f)),`Métier n’ouvre que ses groupes (${vus})`);
   assert.equal(await p.locator('#fp-titre').textContent(),'Métier');
   /* « Métiers voisins » seul : pas d'expertise à proposer (CLAIM-161). */
   await p.locator('.fp-groupe[data-filtre="specialty-filter"] [data-valeur="autre"]').click();
   assert.equal(await p.locator('#specialty-filter').inputValue(),'autre');
   assert.equal(await p.locator('.fp-groupe[data-filtre="expertise-filter"]').isVisible(),false);
 } else assert.equal(await p.locator('.fp-groupe:visible').count(),1,'une catégorie n’ouvre que ses valeurs');
 assert(await p.locator('#filtres-panneau').isVisible());
 /* Aucun bouton de la rangée ne disparaît à l'ouverture (28/12/2026). */
 assert.equal(await p.locator('.filtres-entrees .filtre-entree:visible').count(),width===390?3:4,`${category} ouvert : un bouton de filtre a disparu`);
 await p.waitForTimeout(150);
 const y=await p.locator(`.fp-groupe[data-filtre="${category}"]`).evaluate(e=>e.getBoundingClientRect().top);
 assert(y>=0 && y<844, `${category} doit être visible (${y})`);
 await p.locator('.fp-fermer').click();
 assert.equal(await p.locator('#filtres-panneau').isVisible(),false);
 }
 /* Grand panneau : Contrats puis Expérience en tête (14/12/2026). */
 await p.locator('#btn-filtres').click();
 const ordre=await p.locator('.fp-groupe').evaluateAll(g=>g.map(e=>e.dataset.filtre));
 assert.deepEqual(ordre.slice(0,2),['contract-filter','experience-filter']);
 /* Repères d'années, tirés des critères de la collecte (14/12/2026). */
 assert.deepEqual(await p.locator('.fp-groupe[data-filtre="experience-filter"] .fp-ans').allInnerTexts(),['0 à 2 ans','3 à 4 ans','5 ans et plus','Management']);
 await p.locator('.fp-fermer').click();
 await p.locator('#btn-filtres').click();
 await p.locator('.fp-groupe[data-filtre="contract-filter"] [data-valeur="cdi"]').click();
 await p.locator('.fp-groupe[data-filtre="contract-filter"] [data-valeur="cdd"]').click();
 assert.equal(await p.locator('#contract-filter').inputValue(),'cdi,cdd');
 await p.screenshot({path:`/tmp/filtres-${width}.png`});
 await p.locator('.fp-fermer').click();
 assert.equal(await p.locator('#contract-filter').inputValue(),'');
 await p.goto('http://localhost:8899/index.html');
 /* Pas de filtres sur l'accueil au téléphone (11/12/2026). */
 assert.equal(await p.locator('.filtres-entrees .filtre-entree:visible').count(),width===390?0:4);
 if(width===390){ assert.deepEqual(errors,[]); await p.close(); continue; }
 await p.locator('.filtres-entrees a').filter({hasText:'Métier'}).click();
 await p.waitForTimeout(300);
 assert(await p.locator('#filtres-panneau').isVisible());
 assert.equal(new URL(p.url()).hash,'#filtres-specialty-filter');
 assert.deepEqual(errors,[]);
 console.log(`OK ${width}px : quatre boutons, trois catégories, multichoix, annulation et lien accueil`);
 await p.close();
 }
 }finally{await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
