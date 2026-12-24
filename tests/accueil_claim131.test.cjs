/* ─────────────────────────────────────────────────────────────────────────────
   ACCUEIL — « POUR DÉBUTER », « QUI RECRUTE ? », BANDEAU LINKEDIN,
   COMPTEURS D'EXPERTISE ET FILTRE « TYPE D'EMPLOYEUR » (CLAIM-131)

   Décidés par le propriétaire sur maquettes, les 15 et 16/12/2026 :
     • « Pour débuter » (médaillons N1) : 4 étapes (stages, alternances, VIE,
       premiers postes), chacune avec le nombre que l'API répond et le bon lien ;
     • « Qui recrute ? » (D3) : colonnes au bureau, barres horizontales sur
       téléphone, un type par élément, le nombre d'offres et d'employeurs ;
       les offres sans employeur (job_board) n'y figurent pas ; la section
       reste cachée quand les statistiques ne répondent pas ;
     • le lien d'un type ouvre la page des offres filtrée (« chez les … »),
       et la croix retire le filtre ;
     • retouches du 16/12/2026 : « Pour débuter » et « Qui recrute ? » dans une
       carte (marges comme « Nouvelles offres ») ; LinkedIn réduit à un logo
       dans le pied de page (clic : bulle « Bientôt ») ; formulaire d'alerte
       sous la recherche guidée, bouton corail, envoi à POST /alertes avec
       métier, branche et expertise, confirmation seulement sur réponse 2xx ;
     • le compteur de chaque pastille d'expertise égale le total de /jobs ;
     • contraste ≥ 4,5:1 de jour comme de nuit, sans débordement.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const aide = require('./aide-parcours.cjs');

const BUREAU = { viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

const enNombre = (n) => n.toLocaleString('fr-FR');
const norm = (t) => t.replace(/\s+/g, ' ').trim();

async function totalAPI(params) {
  const r = await fetch(`${aide.BASE}/api/v1/jobs?limit=1&per_page=1&page=1&${params}`);
  return (await r.json()).pagination.total;
}
async function statsAPI() {
  return (await fetch(`${aide.BASE}/api/v1/stats/published`)).json();
}

const LIBELLES = {
  assureur: 'Assureurs', cabinet_conseil: 'Cabinets de conseil', mutuelle: 'Mutuelles',
  bancassureur: 'Bancassureurs',
};

async function avecPage(format, options, corps) {
  await aide.demarrerServeur();
  await aide.demarrerNavigateur();
  try {
    await aide.controler({ reset: true, ...(options.controle || {}) });
    const { ctx, page } = await aide.ouvrirPage(format, { theme: options.theme });
    try {
      await corps(page);
    } finally {
      await ctx.close();
    }
  } finally {
    await aide.controler({ reset: true });
    await aide.arreterNavigateur();
    await aide.arreterServeur();
  }
}

test('Pour débuter — 4 étapes, nombres de l\'API et liens', async () => {
  await avecPage(BUREAU, {}, async (page) => {
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.locator('#pour-debuter').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => [...document.querySelectorAll('#pour-debuter .pd-n')]
      .every((e) => e.textContent.trim() !== '—'), null, { timeout: 15000 });
    const etapes = await page.evaluate(() => [...document.querySelectorAll('#pour-debuter .pd-etape')].map((a) => ({
      lien: a.getAttribute('href'), api: a.dataset.api,
      pas: a.querySelector('.pd-pas').textContent.trim(),
      nom: a.querySelector('.pd-nom').textContent.replace(/\s+/g, ' ').trim(),
      nb: a.querySelector('.pd-nb').textContent.replace(/\s+/g, ' ').trim(),
      detail: a.querySelector('.pd-detail').textContent, repartition: !!a.dataset.repartition,
    })));
    assert.deepEqual(etapes.map((e) => e.pas), ['1', '2', '3', '4']);
    assert.deepEqual(etapes.map((e) => e.lien), [
      '/job-board.html?contrat=stage', '/job-board.html?contrat=alternance',
      '/job-board.html?contrat=vie', '/job-board.html?experience=junior',
    ]);
    for (const e of etapes) {
      const n = await totalAPI(e.api);
      assert.equal(e.nb, n ? `${enNombre(n)} ${n > 1 ? 'offres' : 'offre'}` : 'Pas d\'offre en ce moment', `nombre de l'étape « ${e.nom} »`);
      // Le détail par métier atteint le total : « Métiers voisins » compte le reste (19/12/2026).
      if (e.repartition && n >= 10) {
        const a = await totalAPI(`${e.api}&specialty=actuariat`);
        const i = await totalAPI(`${e.api}&specialty=ia_data`);
        if (a + i === 0) continue;
        const nb = '\u00a0';
        const attendu = [`Actuariat${nb}${enNombre(a)}`, `IA${nb}/${nb}Data${nb}${enNombre(i)}`]
          .concat(n - a - i > 0 ? [`Métiers${nb}voisins${nb}${enNombre(n - a - i)}`] : []).join(' · ');
        assert.equal(e.detail, attendu, `détail de l'étape « ${e.nom} »`);
      }
    }
  });
});

test('Pour débuter — le détail atteint le total : « Métiers voisins » compte le reste (19/12/2026)', async () => {
  await avecPage(BUREAU, {}, async (page) => {
    // Réponses simulées : 12 premiers postes, dont 5 en Actuariat et 4 en IA / Data ; 30 stages, 18 + 12.
    const TOTAUX = { 'experience=junior': 12, 'experience=junior&specialty=actuariat': 5, 'experience=junior&specialty=ia_data': 4,
      'contract=stage': 30, 'contract=stage&specialty=actuariat': 18, 'contract=stage&specialty=ia_data': 12 };
    await page.route((u) => u.pathname.endsWith('/api/v1/jobs') && u.searchParams.get('limit') === '1', (route) => {
      const q = new URL(route.request().url()).searchParams;
      ['limit', 'per_page', 'page'].forEach((k) => q.delete(k));
      const cle = decodeURIComponent(q.toString());
      if (!(cle in TOTAUX)) return route.continue();
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], pagination: { total: TOTAUX[cle] } }) });
    });
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.locator('#pour-debuter').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => /Actuariat/.test(document.querySelector('#pour-debuter a[data-api="experience=junior"] .pd-detail').textContent), null, { timeout: 15000 });
    const detail = (api) => page.$eval(`#pour-debuter a[data-api="${api}"] .pd-detail`, (e) => e.textContent);
    const nb = '\u00a0';
    assert.equal(await detail('experience=junior'), `Actuariat${nb}5 · IA${nb}/${nb}Data${nb}4 · Métiers${nb}voisins${nb}3`, 'premiers postes : 5 + 4 + 3 = 12');
    // Quand tout est classé, pas de « Métiers voisins 0 ».
    assert.equal(await detail('contract=stage'), `Actuariat${nb}18 · IA${nb}/${nb}Data${nb}12`, 'stages : 18 + 12 = 30, sans « Métiers voisins »');
  });
});

test('Pour débuter — « — » quand l\'API tombe, jamais un faux chiffre', async () => {
  await avecPage(BUREAU, { controle: { pannes: ['/jobs'] } }, async (page) => {
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.locator('#pour-debuter').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    const nb = await page.$$eval('#pour-debuter .pd-n', (l) => l.map((e) => e.textContent.trim()));
    assert.deepEqual(nb, ['—', '—', '—', '—']);
  });
});

test('Qui recrute ? — types, offres et employeurs de /stats/published', async () => {
  await avecPage(BUREAU, {}, async (page) => {
    const stats = await statsAPI();
    const attendus = stats.by_company_type.filter((t) => LIBELLES[t.type] && t.jobs > 0)
      .sort((a, b) => b.jobs - a.jobs);
    assert.ok(attendus.length >= 3, 'le serveur de test doit fournir plusieurs types');
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#qui-recrute:not([hidden]) .qr-lien', { timeout: 15000 });
    const vu = await page.evaluate(() => ({
      sous: document.querySelector('#qr-sous').textContent.replace(/\s+/g, ' ').trim(),
      types: [...document.querySelectorAll('#qui-recrute .qr-lien')].map((a) => ({
        lien: a.getAttribute('href'),
        nom: a.querySelector('.qr-nom').textContent.replace(/\s+/g, ' ').trim(),
        n: a.querySelector('.qr-n').textContent.replace(/\s+/g, ' ').trim(),
        emp: a.querySelector('.qr-emp').textContent.replace(/\s+/g, ' ').trim(),
        logos: a.querySelectorAll('.qr-logo').length,
      })),
    }));
    assert.equal(vu.types.length, attendus.length, 'un élément par type connu, sans job_board');
    vu.types.forEach((t, i) => {
      const a = attendus[i];
      assert.equal(t.lien, `/job-board.html?type_employeur=${a.type}`);
      assert.equal(t.nom, LIBELLES[a.type]);
      assert.ok(t.n.startsWith(enNombre(a.jobs)), `offres de « ${t.nom} » : ${t.n}`);
      assert.ok(t.emp.startsWith(String(a.companies.length)), `employeurs de « ${t.nom} » : ${t.emp}`);
      assert.ok(t.logos >= 1 && t.logos <= 2, 'au plus 2 logos par type');
    });
    const offres = attendus.reduce((s, t) => s + t.jobs, 0);
    const employeurs = attendus.reduce((s, t) => s + t.companies.length, 0);
    assert.equal(vu.sous, `${enNombre(offres)} offres en ligne aujourd'hui chez ${employeurs} employeurs, par type.`);
  });
});

test('Qui recrute ? — sans statistiques, la section est cachée (pas de carte vide)', async () => {
  await avecPage(BUREAU, { controle: { statsKO: true } }, async (page) => {
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.oc', { timeout: 15000 });
    await page.waitForTimeout(1500);
    assert.equal(await page.isVisible('#qui-recrute'), false);
  });
});

test('Qui recrute ? — la bande de logos qui défile a disparu (CLAIM-156)', async () => {
  await avecPage(BUREAU, {}, async (page) => {
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#qr-graphe:not([hidden]) .qr-lien', { timeout: 15000 });
    const r = await page.evaluate(() => ({
      visible: document.querySelector('#qui-recrute').getClientRects().length > 0,
      bande: document.querySelectorAll('#employeurs, .employeurs-piste, .firme, .qr-employeurs-titre').length,
      texte: /Quelques employeurs relevés chaque matin/.test(document.body.innerText),
      lienBoard: document.querySelector('#lien-board').textContent.trim(),
    }));
    assert.equal(r.visible, true);
    assert.equal(r.bande, 0);
    assert.equal(r.texte, false);
    // Statistiques chargées (le graphe est visible) : le lien garde son texte, sans nombre.
    assert.equal(r.lienBoard, 'Voir toutes les offres →');
  });
});

test('CLAIM-156 — deux polices au plus et 16 tailles de texte au plus sur ordinateur', async () => {
  await avecPage(BUREAU, {}, async (page) => {
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#qr-graphe:not([hidden]) .qr-lien', { timeout: 15000 });
    const r = await page.evaluate(() => {
      const tailles = new Set(); const polices = new Set();
      for (const e of document.querySelectorAll('main *')) {
        if (!(e instanceof HTMLElement) || e.offsetParent === null) continue;
        if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const s = getComputedStyle(e);
        tailles.add(s.fontSize); polices.add(s.fontFamily.split(',')[0].replace(/["']/g, ''));
      }
      return { tailles: [...tailles], polices: [...polices].sort() };
    });
    assert.deepEqual(r.polices, ['Fraunces', 'Inter']);
    assert.ok(r.tailles.length <= 16, `${r.tailles.length} tailles : ${r.tailles.join(', ')}`);
  });
});

test('Type d\'employeur — le lien filtre la page des offres, la croix le retire', async () => {
  await avecPage(BUREAU, {}, async (page) => {
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#qui-recrute:not([hidden]) .qr-lien', { timeout: 15000 });
    await Promise.all([page.waitForURL(/type_employeur=assureur/),
      page.click('#qui-recrute a[href$="type_employeur=assureur"]')]);
    await page.waitForSelector('.pl-type', { timeout: 15000 });
    const n = await totalAPI('company_type=assureur');
    const tete = norm(await page.textContent('.pl-hd'));
    assert.ok(tete.includes(enNombre(n)), `le nombre affiché (${tete}) est celui de l'API (${n})`);
    assert.ok(tete.includes('chez les assureurs'), tete);
    const total = await totalAPI('');
    assert.ok(n < total, 'le filtre réduit bien la liste');
    await Promise.all([page.waitForURL((u) => !u.search.includes('type_employeur')), page.click('.pl-type-retirer')]);
    await page.waitForFunction(() => !document.querySelector('.pl-type'));
  });
});

test('Type d\'employeur — une valeur inconnue est ignorée', async () => {
  await avecPage(BUREAU, {}, async (page) => {
    await page.goto(aide.BASE + '/job-board.html?type_employeur=inconnu', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.pl-hd b', { timeout: 15000 });
    assert.equal(await page.$('.pl-type'), null);
  });
});

test('LinkedIn — un logo dans le pied de page, le clic affiche « Bientôt »', async () => {
  await avecPage(BUREAU, {}, async (page) => {
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
    assert.equal(await page.$('.bandeau-li'), null, 'plus de bandeau LinkedIn');
    assert.equal(await page.$eval('#ft-li', (b) => !!b.closest('#ft')), true, 'le logo est dans le pied de page');
    assert.equal(await page.isVisible('#ft-li-msg'), false);
    await page.click('#ft-li');
    assert.equal(norm(await page.textContent('#ft-li-msg')), 'Bientôt ! La page LinkedIn de Claim! arrive très vite.');
    assert.equal(await page.getAttribute('#ft-li', 'aria-expanded'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.isVisible('#ft-li-msg'), false);
  });
});

test('Rythme — seuls les 3 modules outils/data utilisent .panneau, tous alignés dans .env', async () => {
  await avecPage(BUREAU, {}, async (page) => {
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#qui-recrute:not([hidden])', { timeout: 15000 });
    const m = await page.evaluate(() => {
      const bord = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; };
      return {
        panneaux: [...document.querySelectorAll('main .panneau')].map((p) => p.closest('section')?.id),
        qr: bord('#qui-recrute .panneau'),
        am: bord('#acces-metiers > .env > .panneau'),
        pq: bord('#pourquoi-et-debuter > .env'),
        cf: bord('#carte-france > .env'),
        faq: bord('#faq > .env'),
        page: document.documentElement.clientWidth,
      };
    });
    assert.deepEqual(m.panneaux, ['nouvelles-offres', 'acces-metiers', 'qui-recrute']);
    assert.deepEqual(m.qr, m.am, 'Qui recrute ? et Par métier ont la même largeur');
    assert.deepEqual(m.pq, m.cf, 'les sections éditoriales partagent la même enveloppe .env');
    assert.deepEqual(m.cf, m.faq, 'le registre France et la FAQ partagent la même enveloppe .env');
    assert.ok(m.qr[0] > 0 && m.qr[1] < m.page, 'les cartes ne touchent pas les bords de la page');
  });
});

/* L'alerte : POST /alertes est intercepté ici (le serveur de test ne l'a pas). */
async function intercepterAlertes(page, statut) {
  const envois = [];
  await page.route('**/alertes', (route) => {
    envois.push(JSON.parse(route.request().postData() || '{}'));
    route.fulfill({ status: statut, contentType: 'application/json', body: '{}' });
  });
  return envois;
}

test('Alerte — le résumé suit la recherche, l\'envoi porte métier, branche et expertise', async () => {
  await avecPage(BUREAU, { controle: { expertises: true } }, async (page) => {
    const envois = await intercepterAlertes(page, 202);
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
    assert.equal(norm(await page.textContent('#rg-resume')), 'Actuariat · IARD · toutes expertises');
    await page.click('#acces-metiers [data-choix="m"][data-valeur="ia_data"]');
    await page.click('#acces-metiers [data-choix="b"][data-valeur="Santé-Prévoyance"]');
    await page.click('#acces-metiers [data-choix="e"][data-valeur="Data scientist"]');
    assert.equal(norm(await page.textContent('#rg-resume')), 'IA / Data · Santé-Prévoyance · Data scientist');
    /* Le bouton est corail plein, « Voir les offres » seulement cerné (CLAIM-161). */
    const couleurs = await page.evaluate(() => [getComputedStyle(document.querySelector('.rg-alerte-cta')).backgroundColor,
      getComputedStyle(document.querySelector('#rg-bouton')).backgroundColor]);
    assert.equal(couleurs[0], 'rgb(176, 60, 23)');
    assert.notEqual(couleurs[1], couleurs[0]);
    /* Adresse invalide : message, aucun envoi. */
    await page.fill('#rg-alerte-mail', 'pas-une-adresse');
    await page.click('.rg-alerte-cta');
    assert.equal(norm(await page.textContent('#rg-alerte-err')), 'Indiquez une adresse e-mail valide.');
    assert.equal(envois.length, 0);
    /* Adresse valide, une fois par semaine. */
    await page.fill('#rg-alerte-mail', 'camille@exemple.fr');
    await page.selectOption('#rg-alerte-form select', 'hebdomadaire');
    await page.click('.rg-alerte-cta');
    await page.waitForSelector('#rg-alerte-ok:not([hidden])');
    assert.equal(await page.isVisible('#rg-alerte-form'), false);
    assert.deepEqual(envois, [{
      email: 'camille@exemple.fr',
      filtres: { specialty: 'ia_data', branche: 'Santé-Prévoyance', expertise: 'Data scientist' },
      libelles: ['IA / Data', 'Santé-Prévoyance', 'Data scientist'],
      frequence: 'hebdomadaire', site_web: '',
    }]);
  });
});

test('Alerte — un refus de l\'API n\'affiche jamais la confirmation', async () => {
  for (const [statut, texte] of [[500, "L'alerte n'a pas pu être créée. Rien n'a été conservé : réessayez plus tard."],
    [429, 'Trop de demandes depuis votre connexion. Réessayez dans quelques minutes.']]) {
    await avecPage(BUREAU, {}, async (page) => {
      await intercepterAlertes(page, statut);
      await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
      await page.fill('#rg-alerte-mail', 'camille@exemple.fr');
      await page.click('.rg-alerte-cta');
      await page.waitForSelector('#rg-alerte-err:not([hidden])');
      assert.equal(norm(await page.textContent('#rg-alerte-err')), texte);
      assert.equal(await page.isVisible('#rg-alerte-ok'), false);
      assert.equal(await page.isVisible('#rg-alerte-form'), true);
    });
  }
});

/* Le jeu de test n'a aucune offre de spécialité « actuariat » ou « ia_data » :
   tous les totaux y valent 0. La réponse de /jobs/facettes est donc simulée
   ici ; l'égalité avec /jobs est tenue par les tests de l'API (PR claim-api #317). */
test('Compteurs d\'expertise — affichés tels que /jobs/facettes les répond', async () => {
  await avecPage(BUREAU, { controle: { expertises: true } }, async (page) => {
    const appels = [];
    await page.route('**/jobs/facettes?*', (route) => {
      const u = new URL(route.request().url());
      appels.push(u.search);
      const expertise = u.searchParams.get('specialty') === 'ia_data'
        ? { 'Data scientist': 1234, 'Data engineer': 7 } : { 'ALM': 3 };
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ total: 1300, expertise }) });
    });
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.click('#acces-metiers [data-choix="m"][data-valeur="ia_data"]');
    await page.click('#acces-metiers [data-choix="b"][data-valeur=""]');
    await page.waitForFunction(() => {
      const b = document.querySelector('#acces-metiers [data-choix="e"][data-valeur="Data engineer"] .rg-tc');
      return b && b.textContent.trim() === '7';
    }, null, { timeout: 15000 });
    const tags = await page.$$eval('#acces-metiers .rg-tags[data-metier="ia_data"] .rg-tag', (l) =>
      Object.fromEntries(l.map((b) => [b.dataset.valeur, {
        n: b.querySelector('.rg-tc').textContent.replace(/\s/g, ' ').trim(), vide: b.classList.contains('vide') }])));
    assert.deepEqual(tags['Data scientist'], { n: '1 234', vide: false });
    assert.deepEqual(tags['Data engineer'], { n: '7', vide: false });
    for (const [v, t] of Object.entries(tags)) {
      if (v !== 'Data scientist' && v !== 'Data engineer') assert.deepEqual(t, { n: '0', vide: true }, v);
    }
    assert.ok(appels.includes('?specialty=ia_data'), `appel sans branche attendu : ${appels.join(' ')}`);
    assert.ok(appels.includes('?specialty=ia_data&branche=IARD'), 'appel avec la branche choisie');
  });
});

test('Compteurs d\'expertise — aucun chiffre quand /jobs/facettes tombe', async () => {
  await avecPage(BUREAU, { controle: { pannes: ['/jobs/facettes'] } }, async (page) => {
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.querySelector('#acces-metiers .rg-n.attente'), null, { timeout: 15000 });
    await page.waitForTimeout(800);
    assert.equal(await page.$$eval('#acces-metiers .rg-tc', (l) => l.length), 0);
  });
});

function mesurer() {
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const fond = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const c = rgb(getComputedStyle(e).backgroundColor);
      if (c.length === 3 || (c.length === 4 && c[3] > 0.9)) return c.slice(0, 3);
    }
    return [255, 255, 255];
  };
  const ratio = (el) => {
    const a = lum(rgb(getComputedStyle(el).color).slice(0, 3)); const b = lum(fond(el));
    return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2);
  };
  const min = (sel) => {
    const l = [...document.querySelectorAll(sel)].filter((e) => e.offsetParent || e.getClientRects().length);
    return l.length ? Math.min(...l.map(ratio)) : null;
  };
  // Au téléphone, les types au-delà du cinquième sont repliés (CLAIM-159).
  const barres = [...document.querySelectorAll('#qui-recrute .qr-barre')].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect());
  return {
    contrastes: {
      pdTitre: min('#pour-debuter h2'), pdQuand: min('.pd-quand'), pdNom: min('.pd-nom'), pdNb: min('.pd-nb'),
      pdDetail: min('.pd-detail'), pdPas: min('.pd-pas span'),
      qrTitre: min('#qui-recrute h2'), qrSous: min('#qr-sous'), qrNom: min('.qr-nom'), qrEmp: min('.qr-emp'),
      qrN: min('.qr-n'), alTitre: min('.rg-alerte-texte b'), alResume: min('#rg-resume'),
      alCta: min('.rg-alerte-cta'), alChamp: min('.rg-alerte-champ'),
    },
    // Au bureau : colonnes (plus hautes que larges, alignées en bas) ;
    // sur téléphone : barres (plus larges que hautes, l'une sous l'autre).
    colonnes: barres.every((r) => r.height >= r.width * 0.9) && new Set(barres.map((r) => Math.round(r.bottom))).size === 1,
    horizontales: barres.every((r) => r.width > r.height) && barres.every((r, i) => i === 0 || r.top > barres[i - 1].top),
    deborde: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  };
}

for (const [nom, format] of [['bureau 1440 px', BUREAU], ['téléphone 390 px', PHONE]]) {
  for (const theme of ['jour', 'nuit']) {
    test(`Accueil CLAIM-131 — ${nom}, ${theme} : mise en page et lisibilité`, async () => {
      await avecPage(format, { theme }, async (page) => {
        await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
        await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
        await page.locator('#pour-debuter').scrollIntoViewIfNeeded();
        await page.waitForSelector('#qui-recrute:not([hidden]) .qr-barre', { timeout: 15000 });
        await page.waitForFunction(() => [...document.querySelectorAll('#pour-debuter .pd-n')]
          .every((e) => e.textContent.trim() !== '—'), null, { timeout: 15000 });
        const m = await page.evaluate(mesurer);
        for (const [cle, v] of Object.entries(m.contrastes)) {
          // Le détail et le numéro d'étape n'existent pas au téléphone (CLAIM-159).
          if (format === PHONE && ['pdDetail', 'pdPas'].includes(cle)) { assert.equal(v, null, cle); continue; }
          assert.ok(v !== null, `élément « ${cle} » introuvable`);
          assert.ok(v >= 4.5, `contraste « ${cle} » ${v}:1 sous 4,5:1 (${theme})`);
        }
        if (format === BUREAU) {
          assert.ok(m.colonnes, 'au bureau, « Qui recrute ? » est en colonnes');
        } else {
          assert.ok(m.horizontales, 'sur téléphone, « Qui recrute ? » est en barres horizontales');
        }
        assert.equal(m.deborde, false, 'aucun débordement horizontal');
      });
    });
  }
}
