/* ─────────────────────────────────────────────────────────────────────────────
   ACCUEIL — « CARRIÈRE », « QUI RECRUTE ? », BANDEAU LINKEDIN,
   COMPTEURS D'EXPERTISE ET FILTRE « TYPE D'EMPLOYEUR » (CLAIM-131)

   Décidés par le propriétaire sur maquettes, les 15 et 16/12/2026 :
     • « À chaque étape de votre carrière » (CLAIM-203, 30/12/2026) : 7 étapes, du
       stage au management, avec le nombre que l'API répond et le bon lien ;
     • « Qui recrute ? » (D3) : colonnes au bureau, barres horizontales sur
       téléphone, un type par élément, le nombre d'offres et d'employeurs ;
       les offres sans employeur (job_board) n'y figurent pas ; la section
       reste cachée quand les statistiques ne répondent pas ;
     • le lien d'un type ouvre la page des offres filtrée (« chez les … »),
       et la croix retire le filtre ;
     • retouches du 16/12/2026 : « Qui recrute ? » dans une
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

/* « À chaque étape de votre carrière » (CLAIM-203) remplace « Pour débuter ». */
const ETAPES = [
  ['Stage', 'contrat=stage'], ['Alternance', 'contrat=alternance'], ['VIE', 'contrat=vie'],
  // Sans ce filtre de contrat, le niveau junior compte aussi les stages et les alternances.
  ['Premier poste', 'experience=junior&contrat=cdi,cdd,freelance,autre'],
  ['Poste confirmé', 'experience=confirmed'], ['Poste senior', 'experience=senior'], ['Management', 'experience=lead'],
];
const lireFiche = () => {
  const f = document.querySelector('.ca-fiche:not([hidden])');
  const vu = (e) => !!e && e.getClientRects().length > 0;
  const texte = (e) => e.textContent.replace(/\s+/g, ' ').trim();
  return {
    api: f.dataset.api, nb: vu(f.querySelector('.ca-nb')) ? texte(f.querySelector('.ca-nb')) : null,
    metiers: [...f.querySelectorAll('.ca-metiers a')].filter(vu).map((e) => [texte(e), e.getAttribute('href')]),
    barres: [...f.querySelectorAll('.ca-barre i')].filter(vu).length,
    note: vu(f.querySelector('.ca-note')) ? texte(f.querySelector('.ca-note')) : null,
    lien: f.querySelector('.ca-voir').getAttribute('href'), bouton: vu(f.querySelector('.ca-voir')),
    visibles: [...document.querySelectorAll('.ca-fiche')].filter((e) => getComputedStyle(e).visibility === 'visible').length,
    appuyes: [...document.querySelectorAll('.ca-choix [aria-pressed="true"]')].map(texte),
    hauteur: Math.round(document.querySelector('#carriere').getBoundingClientRect().height),
  };
};
const attendreFiche = (page) => page.waitForSelector('.ca-fiche:not([hidden])[data-etat="pret"]', { timeout: 15000 });

for (const [format, nom] of [[BUREAU, 'bureau'], [PHONE, 'téléphone']]) {
  test(`Carrière — 7 étapes, nombres de l'API, liens, hauteur fixe (${nom})`, async () => {
    await avecPage(format, {}, async (page) => {
      await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { const b = document.querySelector('#claim-consentement'); if (b) b.remove(); });
      await page.locator('#carriere').scrollIntoViewIfNeeded();
      assert.deepEqual((await page.$$eval('.ca-choix button', (l) => l.map((e) => e.textContent.trim()))), ETAPES.map((e) => e[0]));
      const hauteurs = [];
      for (const [libelle, params] of ETAPES) {
        await page.click(`.ca-choix button:text-is("${libelle}")`);
        await attendreFiche(page);
        const m = await page.evaluate(lireFiche);
        assert.deepEqual(m.appuyes, [libelle]);
        assert.equal(m.visibles, 1);
        assert.equal(m.lien, `/job-board.html?${params}`);
        assert.equal(m.api, params.replace('contrat=', 'contract='), 'le nombre et le lien demandent la même chose');
        hauteurs.push(m.hauteur);
        const n = await totalAPI(m.api);
        if (n === 0) {
          assert.equal(m.nb, null); assert.equal(m.bouton, false, 'pas de lien vers une page vide');
          assert.match(m.note, /^Pas d'offre en ce moment\./);
          continue;
        }
        assert.equal(norm(m.nb), norm(`${enNombre(n)} ${n > 1 ? 'offres' : 'offre'}`), libelle);
        assert.equal(m.bouton, true);
        const a = await totalAPI(`${m.api}&specialty=actuariat`);
        const i = await totalAPI(`${m.api}&specialty=ia_data`);
        const attendu = [['Actuariat', a, 'actuariat'], ['IA / Data', i, 'ia_data'], ['Métiers voisins', n - a - i, 'autre']]
          .filter((x) => x[1] > 0).map(([l, v, s]) => [norm(`${l} ${enNombre(v)}`), `/job-board.html?${params}&specialite=${s}`]);
        assert.deepEqual(m.metiers.map(([l, u]) => [norm(l), u]), attendu, `détail de « ${libelle} »`);
        assert.equal(m.barres, attendu.length);
      }
      assert.ok(Math.max(...hauteurs) - Math.min(...hauteurs) <= 1, `la section change de hauteur : ${hauteurs}`);
      const tailles = await page.evaluate(() => ['#titre-carriere', '.ca-question'].map((s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize)));
      assert.ok(tailles[1] < tailles[0], 'la question est plus petite que le titre');
      assert.ok(Math.min(...await page.$$eval('.ca-choix button, .ca-fiche:not([hidden]) a', (l) => l.filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().height))) >= 44);
    });
  });
}

test('Carrière — réponses connues : détail égal au total, peu d\'offres, aucune offre', async () => {
  await avecPage(BUREAU, {}, async (page) => {
    const demandes = [];
    const TOTAUX = { 'contract=stage': [30, 18, 12], 'contract=alternance': [4, 1, 3], 'contract=vie': [0, 0, 0],
      'experience=junior&contract=cdi,cdd,freelance,autre': [12, 5, 4] };
    await page.route((u) => u.pathname.endsWith('/api/v1/jobs') && u.searchParams.get('limit') === '1', (route) => {
      const q = new URL(route.request().url()).searchParams;
      ['limit', 'per_page', 'page'].forEach((k) => q.delete(k));
      const sp = q.get('specialty'); q.delete('specialty');
      const cle = decodeURIComponent(q.toString());
      if (/^(contract|experience)=/.test(cle)) demandes.push(cle);
      if (!(cle in TOTAUX)) return route.continue();
      route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ data: [], pagination: { total: TOTAUX[cle][{ actuariat: 1, ia_data: 2 }[sp] || 0] } }) });
    });
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.locator('#carriere').scrollIntoViewIfNeeded();
    await attendreFiche(page);
    assert.deepEqual([...new Set(demandes)], ['contract=stage'], 'seule l\'étape ouverte interroge l\'API');
    const choisir = async (l) => { await page.click(`.ca-choix button:text-is("${l}")`); await attendreFiche(page); return page.evaluate(lireFiche); };
    assert.deepEqual((await page.evaluate(lireFiche)).metiers.map((m) => m[0]), ['Actuariat 18', 'IA / Data 12'], 'pas de « Métiers voisins 0 »');
    assert.deepEqual((await choisir('Premier poste')).metiers.map((m) => m[0]), ['Actuariat 5', 'IA / Data 4', 'Métiers voisins 3']);
    assert.equal((await choisir('Alternance')).note, 'La saison des alternances commence au printemps.');
    const vie = await choisir('VIE');
    assert.equal(vie.note, 'Pas d\'offre en ce moment. Elles s\'afficheront ici dès qu\'un employeur en publie.');
    assert.deepEqual([vie.nb, vie.bouton, vie.metiers.length], [null, false, 0]);
    const avant = demandes.length;
    await choisir('Stage');
    assert.equal(demandes.length, avant, 'une étape déjà lue n\'est pas redemandée');
  });
});

test('Carrière — les nombres sont là avant le défilement (CLAIM-209)', async () => {
  await avecPage(BUREAU, {}, async (page) => {
    let repondre;
    const attente = new Promise((r) => { repondre = r; });
    await page.route(/\/jobs\?limit=1&per_page=1&page=1&contract=stage/, async (route) => { await attente; await route.continue(); });
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'load' });
    await page.waitForSelector('#ca-1[data-etat="en-cours"]');
    const vus = () => page.evaluate(() => ['.ca-nb', '.ca-barre', '.ca-metiers b'].map((s) => getComputedStyle(document.querySelector('#ca-1 ' + s)).visibility));
    assert.deepEqual(await vus(), ['hidden', 'hidden', 'hidden'], 'pas de « — offres » pendant l\'attente');
    repondre();
    await attendreFiche(page);
    assert.deepEqual(await vus(), ['visible', 'visible', 'visible']);
    assert.equal(await page.evaluate(() => window.scrollY), 0, 'la page n\'a pas défilé');
    assert.match((await page.evaluate(lireFiche)).nb, /^\d+ offres?$/);
  });
});

test('Carrière — « — » quand l\'API tombe, jamais un faux chiffre, puis nouvel essai', async () => {
  await avecPage(BUREAU, { controle: { pannes: ['/jobs'] } }, async (page) => {
    await page.goto(aide.BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.locator('#carriere').scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    const m = await page.evaluate(lireFiche);
    assert.equal(m.nb, '— offres');
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#ca-1 .ca-nb')).visibility), 'visible', 'la panne se voit');
    assert.deepEqual(m.metiers.map((x) => x[0]), ['Actuariat —', 'IA / Data —', 'Métiers voisins —']);
    await aide.controler({ reset: true });
    await page.click('.ca-choix button:text-is("Stage")');
    await attendreFiche(page);
    assert.match((await page.evaluate(lireFiche)).nb, /^\d+ offres?$|^null$/);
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
        pq: bord('#ce-qui-change > .env'),
        cf: bord('#carte-france > .env'),
        faq: bord('#faq > .env'),
        page: document.documentElement.clientWidth,
      };
    });
    assert.deepEqual(m.panneaux, ['acces-metiers', 'qui-recrute', 'nouvelles-offres']);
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
      caTitre: min('#carriere h2'), caIntro: min('#carriere .marge-intro'), caQuestion: min('.ca-question'), caBoutons: min('.ca-choix button'),
      caQuand: min('.ca-quand'), caN: min('.ca-n'), caMetiers: min('.ca-metiers a'), caVoir: min('.ca-voir'),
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
        await page.locator('#carriere').scrollIntoViewIfNeeded();
        await page.waitForSelector('#qui-recrute:not([hidden]) .qr-barre', { timeout: 15000 });
        await attendreFiche(page);
        const m = await page.evaluate(mesurer);
        for (const [cle, v] of Object.entries(m.contrastes)) {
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
