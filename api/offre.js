// api/offre.js — Page d'une offre, rendue côté serveur.
// Adresse publique : /offre/{slug} (voir vercel.json).
//
// Rôle : donner à chaque offre une adresse réelle, avec son contenu, ses
// balises et son balisage JobPosting. Sans cela, les offres n'existent pas
// pour un moteur de recherche : le job board les affiche en JavaScript, sans
// que l'adresse change.
//
// Aucune donnée n'est inventée : tout vient de l'API. Les champs absents sont
// omis plutôt que comblés.

const API_BASE = process.env.API_URL || 'https://claim-api-production-06b3.up.railway.app/api/v1';
const SITE_URL = process.env.SITE_URL || 'https://claimyourjob.com/fr';
const { construireCorps, texteOriginal } = require('../src/pages/_offre-normalise.js');

// Profils d'entreprise : présentation, avantages, liens sociaux. Même source
// que le job board. La page ne doit pas tomber si ce fichier manque au
// déploiement : sans lui, la page se lit avec ce que l'API publie.
let ANNUAIRE = null;
try {
  ANNUAIRE = require('../assets/companies-data.js');
} catch (erreur) {
  console.error('[offre] annuaire des entreprises indisponible :', erreur.message);
}

// La casse de titre : une seule regle, partagee avec le board et le Worker.
// Ce fichier fait partie du depot : pas de repli, il est toujours la.
const casseTitre = require('../assets/casse-titre.js');

// Le lieu sans code pays brut : « Paris », « Casablanca (Maroc) ». Affichage
// seulement : le titre de page et les donnees structurees gardent la valeur
// de l'API.
const formaterLieu = require('../assets/lieu.js');

// Mise en forme de la description a l'affichage (puces, intertitres) : meme
// module que le board. Aucun mot n'est modifie.
const FORMAT_DESCRIPTION = require('../assets/description-format.js');

const LABELS_CONTRAT = {
  cdi: 'CDI', cdd: 'CDD', alternance: 'Alternance', stage: 'Stage',
  freelance: 'Freelance', interim: 'Intérim', vie: 'V.I.E',
};

// Vocabulaire attendu par les moteurs de recherche.
const TYPES_EMPLOI = {
  cdi: 'FULL_TIME', cdd: 'TEMPORARY', stage: 'INTERN',
  alternance: 'OTHER', freelance: 'CONTRACTOR', interim: 'TEMPORARY', vie: 'OTHER',
};

// Familles de compétences détectées à la lecture (voir config/skills.yaml côté
// API). Source unique : src/pages/_competences-familles.js. Le board reçoit la
// même table par scripts/aligner-familles.py.
const { SKILLS_FAMILIES } = require('../src/pages/_competences-familles.js');

// Bloc « compétences citées », groupé par famille. Vide si l'offre n'en cite
// aucune : la page ne doit pas afficher de section creuse.
function blocCompetences(job) {
  const skills = job && job.skills && typeof job.skills === 'object' ? job.skills : {};
  const familles = Object.keys(SKILLS_FAMILIES).filter(
    (f) => Array.isArray(skills[f]) && skills[f].length
  );
  if (!familles.length) return '';
  const blocs = familles
    .map(
      (f) => `<div class="comp-famille"><span class="comp-libelle">${echapper(SKILLS_FAMILIES[f])}</span>` +
        `<div class="comp-liste">${skills[f].map((label) => `<span class="comp-tag">${echapper(label)}</span>`).join('')}</div></div>`
    )
    .join('');
  return `<section class="competences"><h2>Compétences citées</h2>${blocs}
    <p class="comp-note">Repérées dans le texte de l'offre. Ce ne sont pas des valeurs validées par la curation.</p></section>`;
}

// « Souscription technique » n'est plus une spécialité (13/12/2026) : c'est une
// expertise d'Actuariat. L'entrée reste pour les anciennes données, que l'API
// renvoyait avec cette valeur : elles s'affichent « Actuariat ».
const LABELS_SPECIALITE = {
  actuariat: 'Actuariat', ia_data: 'IA / Data',
  souscription_technique: 'Actuariat', autre: 'Autre',
};

// Expertises et branches : des listes de libellés déjà prêts à afficher. Une
// API plus ancienne ne les envoie pas : on n'affiche alors rien.
function listeLibelles(valeur) {
  return Array.isArray(valeur)
    ? valeur.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim())
    : [];
}

// Télétravail (CLAIM-124) : `teletravail.libelle` si l'API l'envoie ; sinon repli
// sur remote_policy (hybrid, remote) ; sinon rien.
function libelleTeletravail(job) {
  const t = job && job.teletravail;
  if (t && typeof t === 'object' && typeof t.libelle === 'string' && t.libelle.trim()) return t.libelle.trim();
  if (job && job.remote_policy === 'hybrid') return 'Télétravail'; // plus de « partiel » affiché (14/12/2026, CLAIM-126)
  if (job && (job.remote_policy === 'remote' || job.remote_policy === 'full_remote')) return 'Télétravail total';
  return '';
}

const LABELS_EXPERIENCE = { junior: 'Junior', confirmed: 'Confirmé', senior: 'Senior', lead: 'Lead' };

// Adresse du balisage JobPosting (CLAIM-71) : « FR, Nanterre » donnait
// addressLocality « FR, Nanterre ». Le code pays va dans addressCountry
// (UK s'écrit GB en ISO 3166-1), la ville seule dans addressLocality. Une
// valeur qui n'est pas un lieu (formaterLieu la rend vide) n'est pas reprise.
function adresseStructuree(ville) {
  const brut = String(ville || '').trim();
  const m = brut.match(/^([A-Z]{2}),\s*(.+)$/);
  const pays = m ? (m[1] === 'UK' ? 'GB' : m[1]) : 'FR';
  const localite = m ? m[2].trim() : brut;
  return {
    addressCountry: pays,
    ...(localite && formaterLieu(brut) ? { addressLocality: localite } : {}),
  };
}

// La source ne publie pas de date d'expiration : ne pas en fabriquer.
//
// La source ne publie pas de date d'expiration. Ne pas fabriquer de
// validThrough : ce champ doit représenter une expiration réelle, pas une
// durée choisie arbitrairement. Sa simple absence n'empêche pas l'indexation
// d'une page ; elle limite la richesse d'une annonce dans Google Jobs.
function echapper(valeur) {
  return String(valeur == null ? '' : valeur).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function decoderEntites(texte) {
  return String(texte || '')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
    .replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCharCode(parseInt(x, 16)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&');
}

function paragraphesDe(description) {
  let texte = decoderEntites(description || '');
  texte = texte.replace(/<\s*\/?\s*(p|div|br|li|tr|h[1-6]|section|article)\b[^>]*>/gi, '\n');
  for (let i = 0; i < 3 && /<\/?[a-z][\s\S]*>/i.test(texte); i += 1) {
    texte = decoderEntites(texte.replace(/<[^>]+>/g, ' '));
  }
  return texte.split(/\n+/).map((p) => p.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).filter((p) => /[0-9A-Za-zÀ-ɏ]/.test(p));
}

/* Texte de la balise description : le premier paragraphe qui dit quelque chose.
   Une annonce qui s'ouvre sur le nom de l'employeur seul (« MGEN ») donnait une
   description de 4 caractères, inutile dans les résultats de recherche. On
   prend le premier paragraphe d'au moins 40 caractères ; à défaut, on met les
   premiers bout à bout. */
function resumeDe(paragraphes) {
  const assez = paragraphes.find((p) => p.length >= 40);
  return assez || paragraphes.slice(0, 3).join(' ');
}

function blocSalaire(job) {
  if (!job.jev_publishable || job.jev_publishable.salaire !== true) return null;
  const bas = Number(job.jev_salaire_bas);
  const haut = Number(job.jev_salaire_haut);
  if (!Number.isFinite(bas) && !Number.isFinite(haut)) return null;
  const unite = /mensuel|mois/i.test(job.jev_salaire_periodicite || '') ? 'MONTH' : 'YEAR';
  const valeur = { '@type': 'QuantitativeValue', unitText: unite };
  if (Number.isFinite(bas)) valeur.minValue = bas;
  if (Number.isFinite(haut)) valeur.maxValue = haut;
  return { '@type': 'MonetaryAmount', currency: 'EUR', value: valeur };
}

async function construire(job, urlCanonique) {
  const societe = job.companies || {};
  const nomSociete = societe.name || job.source || '';

  // Identité de l'employeur : la même cascade que sur les cartes — le logo
  // publié par la source, puis la table partagée, puis les initiales sur la
  // teinte de sa fiche. Jamais de trou, et jamais deux rendus différents
  // selon la surface.
  const logoSociete = societe.logo_url
    || (ANNUAIRE && societe.slug ? ANNUAIRE.logoEntreprise(societe.slug) : null);
  // Hunter fournit le logo de certains employeurs : son usage gratuit demande
  // un lien de retour, posé en pied de page — et seulement quand il a servi.
  const logoParHunter = Boolean(logoSociete && logoSociete.indexOf('logos.hunter.io') === 0);
  const initialesSociete = ANNUAIRE ? ANNUAIRE.initiales(nomSociete) : '';
  const teinteSociete = (ANNUAIRE && societe.slug)
    ? ANNUAIRE.couleurEntreprise(societe.slug) : 'var(--teal)';
  const ville = job.ville || job.city || '';
  const contrat = job.contract_type || '';
  // « Alerte » : la page des offres, filtrée sur les critères de cette offre,
  // ouvre sa modale d'alerte (ancre #alerte). Seuls les critères publiés
  // sont repris, comme sur les pastilles.
  const lienAlerte = (() => {
    const p = new URLSearchParams();
    const villeSeule = String(ville).replace(/^[A-Z]{2},\s*/, '').trim();
    if (villeSeule) p.set('city', villeSeule);
    if (contrat && contrat !== 'autre') p.set('contract', contrat);
    const publie = job.jev_publishable || {};
    if (publie.specialty && job.jev_specialty && job.jev_specialty !== 'autre') p.set('specialty', job.jev_specialty);
    if (publie.experience && job.jev_experience && job.jev_experience !== 'not_specified') p.set('experience', job.jev_experience);
    const q = p.toString();
    return `/job-board.html${q ? `?${q}` : ''}#alerte`;
  })();
  const description = job.description_raw || '';
  const sections = Array.isArray(job.sections) ? job.sections : [];

  const premierParagraphe = resumeDe(paragraphesDe(description || job.description_clean || job.description_html || ''));
  // La description du document dépend d'un seul champ. Si le corps de
  // l'annonce est vide, la page serait publiée sans aucune meta description :
  // invisible dans les résultats de Google, sans que rien ne se plaigne.
  // Le titre sert de repli — il existe toujours.
  /* Le titre affiché passe par la casse de titre : la fiche, la balise
     <title>, l'og:title et les donnees structurees doivent dire la MEME
     chose. Une page dont l'onglet affiche « D'ETUDES » et le corps
     « d'Etudes » se lit comme deux documents differents. */
  const titreAffiche = casseTitre(job.title || '');

  const resume = (premierParagraphe || titreAffiche || '').slice(0, 155).trim();
  // Partage (CLAIM-71, décision du propriétaire du 21/12/2026) : titre
  // « Poste — Employeur, Ville | Claim! », le lieu sans code pays brut
  // (« Paris », pas « FR, Paris »). Le même titre sert à l'onglet et aux
  // aperçus de partage (LinkedIn, Google, X).
  const lieuPartage = formaterLieu(ville);
  const titrePage = lieuPartage
    ? `${titreAffiche} — ${nomSociete}, ${lieuPartage} | Claim!`
    : `${titreAffiche} — ${nomSociete} | Claim!`;
  // Description de partage : des faits, pas le début de l'annonce (souvent la
  // présentation de l'employeur, coupée au milieu d'une phrase). Seuls les
  // critères publiés sont repris, comme sur les pastilles.
  const publiePartage = job.jev_publishable || {};
  const specialitePartage = (publiePartage.specialty && job.jev_specialty && job.jev_specialty !== 'autre')
    ? job.jev_specialty : '';
  const descriptionPartage = [
    [
      contrat && contrat !== 'autre' ? (LABELS_CONTRAT[contrat] || contrat) : '',
      lieuPartage,
      specialitePartage ? (LABELS_SPECIALITE[specialitePartage] || '') : '',
    ].filter(Boolean).join(' · '),
    `Offre de ${nomSociete}, relevée sur son site carrières. La candidature se fait chez l'employeur.`,
  ].filter(Boolean).join('. ');
  // Image de partage : une par métier (variante A3, 1200 × 630), sinon
  // l'image générique. Adresse directe à la racine du domaine : l'ancienne
  // adresse /fr/assets/… passait par une redirection 301.
  const IMAGES_PARTAGE = {
    actuariat: 'partage-actuariat.png',
    souscription_technique: 'partage-actuariat.png',
    ia_data: 'partage-data-ia.png',
  };
  const imagePartage = `${new URL(SITE_URL).origin}/assets/${IMAGES_PARTAGE[specialitePartage] || 'og-image.png'}`;
  const altPartage = specialitePartage && IMAGES_PARTAGE[specialitePartage]
    ? `Claim! : une offre en ${specialitePartage === 'ia_data' ? 'data et IA' : 'actuariat'} dans l'assurance`
    : "Claim! : toutes les offres en actuariat, data et IA dans l'assurance";

  // Haut de la fiche : mêmes règles que la carte (décision du propriétaire,
  // 12/12/2026). Lieu, contrat, expérience, salaire en icône + texte ; la
  // spécialité seule en pastille. Lieu ou contrat vide (ou contrat « autre » =
  // inconnu) : rien.
  const ICONES_FAITS = {
    lieu: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    contrat: '<rect width="20" height="14" x="2" y="6" rx="2"/><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    experience: '<path d="M2 20h.01"/><path d="M7 20v-4"/><path d="M12 20v-8"/><path d="M17 20V8"/><path d="M22 4v16"/>',
    salaire: '<path d="M4 10h12"/><path d="M4 14h9"/><path d="M19 6a7.7 7.7 0 0 0-5.2-2A7.9 7.9 0 0 0 6 12c0 4.4 3.5 8 7.8 8 2 0 3.8-.8 5.2-2"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
    teletravail: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  };
  const fait = (cle, libelle, valeur) => `<span class="fait-offre" aria-label="${echapper(`${libelle} : ${valeur}`)}"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONES_FAITS[cle]}</svg><span>${echapper(valeur)}</span></span>`;
  const faits = [];
  const pastilles = [];
  const lieuAffiche = formaterLieu(ville);
  if (lieuAffiche) faits.push(fait('lieu', 'Localisation', lieuAffiche));
  if (contrat && contrat !== 'autre') faits.push(fait('contrat', 'Contrat', LABELS_CONTRAT[contrat] || contrat));
  if (job.jev_publishable && job.jev_publishable.experience && job.jev_experience) {
    faits.push(fait('experience', 'Expérience', LABELS_EXPERIENCE[job.jev_experience] || job.jev_experience));
  }
  if (job.jev_publishable && job.jev_publishable.salaire && job.jev_salaire_libelle) {
    faits.push(fait('salaire', 'Salaire', job.jev_salaire_libelle));
  }
  // Télétravail : seulement quand la source le dit (12/12/2026).
  // Libellé français de l'API (champ `teletravail`) ; repli sur remote_policy
  // pour une API plus ancienne. Jamais de valeur anglaise affichée.
  const teletravail = libelleTeletravail(job);
  if (teletravail) faits.push(fait('teletravail', 'Télétravail', teletravail));
  // Avantages (CLAIM-140, 18/12/2026) : sur la ligne d'infos, un élément par avantage.
  listeLibelles(job.avantages).forEach((x) => faits.push(fait('gift', 'Avantage', x)));
  if (job.jev_publishable && job.jev_publishable.specialty && job.jev_specialty) {
    pastilles.push(`<span class="pastille pastille-specialite">${echapper(LABELS_SPECIALITE[job.jev_specialty] || job.jev_specialty)}</span>`);
  }
  // Pastilles (CLAIM-140) : métier, puis business, puis expertises.
  listeLibelles(job.branches).forEach((x) => {
    pastilles.push(`<span class="pastille pastille-branche">${echapper(x)}</span>`);
  });
  listeLibelles(job.expertises).forEach((x) => {
    pastilles.push(`<span class="pastille pastille-expertise">${echapper(x)}</span>`);
  });

  // Priorité à la structure éditoriale de la source quand elle a été
  // conservée : paragraphes, puces et emphases sont ce que le lecteur attend.
  // Le HTML a été nettoyé à la collecte ; il ne contient que du texte et des
  // balises de lecture.
  const htmlSource = typeof job.description_html === 'string' ? job.description_html.trim() : '';
  const structureSource = htmlSource && /<(p|ul|ol|li|h[2-6]|blockquote)\b/i.test(htmlSource);

  let corps = '';
  if (structureSource) {
    corps = FORMAT_DESCRIPTION.formaterDescriptionHtml(htmlSource);
  } else if (sections.length) {
    corps = sections.map((s) => {
      const paragraphes = FORMAT_DESCRIPTION.blocsVersHtml(s.paragraphes || []);
      return `<section class="section"><h2>${echapper(s.titre)}</h2>${paragraphes}</section>`;
    }).join('');
  } else {
    corps = FORMAT_DESCRIPTION.blocsVersHtml(paragraphesDe(description));
  }

  corps = construireCorps(job, corps);
  const competences = blocCompetences(job);
  const original = texteOriginal(job.original);

  const offre = {
    '@context': 'https://schema.org/',
    '@type': 'JobPosting',
    title: titreAffiche,
    description: corps || `<p>${echapper(titreAffiche)}</p>`,
    hiringOrganization: {
      '@type': 'Organization',
      name: nomSociete,
      ...(societe.website_url ? { sameAs: societe.website_url } : {}),
    },
    jobLocation: {
      '@type': 'Place',
      address: {
        // « FR, Nanterre » : le pays et la ville séparés (CLAIM-71). Sans code
        // pays, la France reste la valeur par défaut, comme avant. Ni région ni
        // code postal : l'API ne les publie pas, rien n'est inventé.
        '@type': 'PostalAddress', ...adresseStructuree(ville),
      },
    },
    identifier: { '@type': 'PropertyValue', name: 'Claim!', value: job.id },
    // La candidature se termine sur l'annonce d'origine (source_url), chez
    // l'employeur : Claim! ne reçoit aucune candidature. directApply décrit
    // la candidature réelle, pas le souhait.
    directApply: false,
  };
  const datePublique = job.published_at || job.source_published_at || job.first_seen_at;
  if ((datePublique || '').length >= 10) {
    offre.datePosted = datePublique.slice(0, 10);
  }
  if (TYPES_EMPLOI[contrat]) offre.employmentType = TYPES_EMPLOI[contrat];
  const salaire = blocSalaire(job);
  if (salaire) offre.baseSalary = salaire;

  // ── Consentement CNIL ──
// Même bandeau que les pages statiques, en copie locale : le gabarit ne
// peut pas lire un fichier au moment de la réponse. En mode dégradé la
// mesure reste active — choix assumé, consigné en documentation.
const BLOC_CONSENTEMENT = `
<!-- ── Consentement CNIL ──
Deux issues, sans SDK ni tiers : rien n'est déposé ni lu depuis un domaine
étranger. L'acceptation et le refus ont même hauteur et même poids — la CNIL
demande que refuser soit aussi simple qu'accepter. En mode dégradé la mesure
reste active : le bandeau informe, il ne bloque rien (choix assumé, consigné
en documentation).
-->
<aside id="claim-consentement" class="consent" role="dialog" aria-live="polite"
       aria-labelledby="consent-titre" aria-describedby="consent-texte" hidden>
  <div class="consent-interieur">
    <div class="consent-corps">
      <span class="consent-sceau" aria-hidden="true"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5"/><path d="M8.5 8.5v.01"/><path d="M16 15.5v.01"/><path d="M12 12v.01"/><path d="M11 17v.01"/><path d="M7 14v.01"/></svg></span>
      <div>
        <p class="consent-titre" id="consent-titre">Mesure d'audience et parcours</p>
        <p class="consent-texte" id="consent-texte"><span class="consent-long">Claim! compte ses visites avec Google Analytics, pour savoir quelles pages servent. Cette mesure ne sert qu'à cela : ni publicité, ni profil, ni revente. Avec votre accord seulement, Microsoft Clarity observe aussi les parcours pour repérer ce qui bloque.</span><span class="consent-court">Visites comptées sans publicité ni profil ; Clarity avec votre accord seulement. <a href="/confidentialite.html">En savoir plus</a></span></p>
      </div>
    </div>
    <div class="consent-boutons">
      <button type="button" class="consent-accepter" data-consent="tout">Tout accepter</button>
      <button type="button" class="consent-refuser" data-consent="rien">Refuser</button>
    </div>
  </div>
</aside>

<script>
(function () {
  var CLE = 'claim-consentement';
  var racine = document.getElementById('claim-consentement');
  if (!racine) return;

  function lire() { try { return localStorage.getItem(CLE); } catch (e) { return null; } }
  function ecrire(v) { try { localStorage.setItem(CLE, v); } catch (e) { /* stockage refusé */ } }

  if (lire()) return;             // choix déjà exprimé : le bandeau ne revient pas
  racine.hidden = false;          // aucun traceur tiers : rien à bloquer au chargement

  racine.addEventListener('click', function (e) {
    var bouton = e.target.closest('button[data-consent]');
    if (!bouton) return;
    // Choix enregistré. En mode dégradé la mesure reste active : c'est un
    // choix assumé, pas un oubli.
    ecrire(bouton.getAttribute('data-consent'));
    racine.hidden = true;
    racine.setAttribute('aria-hidden', 'true');
  });
})();
</script>
<!-- Microsoft Clarity : chargé seulement après « Tout accepter ». Le
     fichier porte l'identifiant du projet et le signal de consentement. -->
<script src="/assets/clarity.js" defer></script>
`;

// Paramètres de mesure, sérialisés dans la page. Même vocabulaire que le
  // board, pour que les deux surfaces se lisent dans les mêmes rapports.
  // item_id et item_name ne sont pas des paramètres ordinaires : ils
  // n'existent que dans le tableau items[] du e-commerce. Au premier
  // niveau, GA4 les ignore en silence — et aucun tableau n'y est accepté
  // en dehors de items[].
  const mesure = {
    items: [{
      item_id:   String(job.id == null ? '' : job.id),
      item_name: titreAffiche,
    }],
    company_name:     nomSociete,
    // Même règle que les pastilles : une valeur non publiable n'est jamais
    // transmise. Sans cela, une offre « autre » envoyait job_specialty=autre.
    job_specialty:    (job.jev_publishable || {}).specialty ? job.jev_specialty : '',
    contract_type:    contrat,
    experience_level: (job.jev_publishable || {}).experience ? job.jev_experience : '',
    job_source:       job.source || '',
    view_context:     'standalone',
  };

  // La page ne depend que de sa propre offre : aucun aller-retour vers l'API
  // au-dela de l'annonce elle-meme.

  // Discret par construction : la tuile accompagne le nom de l'entreprise,
  // elle ne dispute pas la vedette au titre. L'initiale reste dessous : elle
  // s'efface dès que l'image est chargée, et reprend la main si elle échoue.
  const tuileSociete = (() => {
    const fond = echapper(teinteSociete);
    const inits = echapper(initialesSociete);
    // Un logo se pose sur fond clair : sur la couleur de la marque, il se
    // fond. La couleur reste pour la tuile des initiales.
    if (!logoSociete) return `<span class="slogo" style="background:${fond}">${inits}</span>`;
    // Un logo a fond sombre n'est pas inverse en mode nuit.
    const inversable = (ANNUAIRE && ANNUAIRE.logoInversable)
      ? ANNUAIRE.logoInversable(societe.slug || '') : true;
    // Ce logo n'existe qu'en version claire : il lui faut son fond.
    const surFondSombre = (ANNUAIRE && ANNUAIRE.logoSurFondSombre)
      ? ANNUAIRE.logoSurFondSombre(societe.slug || '') : false;
    return `<span class="slogo fond-logo${inversable ? ' logo-inversable' : ''}${surFondSombre ? ' logo-fond-sombre' : ''}"><span>${inits}</span>`
      + `<img src="${echapper(logoSociete)}" alt="Logo ${echapper(nomSociete)}" `
      + `width="26" height="26" onerror="this.remove()" onload="this.previousElementSibling.remove()"/></span>`;
  })();

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${echapper(titrePage)}</title>
${resume ? `<meta name="description" content="${echapper(resume)}">` : ''}
<link rel="canonical" href="${echapper(urlCanonique)}">
<link rel="icon" type="image/png" sizes="512x512" href="/assets/favicon.png"/>
<link rel="apple-touch-icon" sizes="180x180" href="/assets/apple-touch-icon.png"/>
<style> .ic{font-family:'Material Symbols Outlined';font-weight:normal;font-style:normal;line-height:1;letter-spacing:normal;text-transform:none;display:inline-block;white-space:nowrap;font-variation-settings:'FILL' 0,'wght' 400,'GRAD' 0,'opsz' 24;vertical-align:middle;}</style>
<meta property="og:type" content="article">
<meta property="og:site_name" content="Claim!">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${echapper(titrePage)}">
<meta property="og:url" content="${echapper(urlCanonique)}">
<meta property="og:description" content="${echapper(descriptionPartage)}">
<meta property="og:image" content="${echapper(imagePartage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${echapper(altPartage)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${echapper(titrePage)}">
<meta name="twitter:description" content="${echapper(descriptionPartage)}">
<meta name="twitter:image" content="${echapper(imagePartage)}">
<script type="application/ld+json">${JSON.stringify(offre)}</script>
<style>
 /* Les couleurs viennent de assets/theme.css (source unique). */
 * { box-sizing:border-box; }
 body { margin:0; font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; color:var(--encre); line-height:1.65; }
 .enveloppe { max-width:46rem; margin:0 auto; padding:1.5rem 1.25rem 4rem; }
 .retour { display:inline-block; margin-bottom:1.25rem; color:var(--teal); text-decoration:none; font-weight:600; font-size:.9375rem; }
 h1 { font-size:1.6rem; margin:0 0 .4rem; line-height:1.25; }
 .societe { display:flex; align-items:center; gap:.55rem; color:var(--gris); font-size:1rem; font-weight:600; margin-bottom:.9rem; }
 /* Tuile d'identité de l'employeur. Même dessin que les cartes, à l'échelle
    de la page de lecture : elle situe l'entreprise sans concurrencer le titre. */
 .slogo { width:26px; height:26px; border-radius:var(--r-m); flex-shrink:0; position:relative; overflow:hidden;
   display:inline-flex; align-items:center; justify-content:center; color: var(--blanc); font-weight:900;
   font-size:12px; letter-spacing:-.02em; }
 .slogo img { position:absolute; inset:0; width:100%; height:100%; object-fit:contain;
   border-radius:inherit; padding:2px; }
 /* Fond clair pour un logo ; la couleur de la marque garde les initiales. */
 /* La tuile porte un fond pris dans le theme : clair le jour, sombre la
    nuit. L'image n'a pas de fond — un filtre s'applique aussi au fond de
    l'element, et celui-ci s'inversait avec le logo.
    En mode nuit, seul le logo est inverse. */
 .slogo.fond-logo { background: var(--surface-2); }
 .slogo.fond-logo.logo-fond-sombre { background: #0b1c2c; }
 .slogo.fond-logo span { color: var(--encre-forte); }
 .slogo.fond-logo img { padding: 2px; }
 html[data-theme="nuit"] .slogo.fond-logo.logo-inversable img { filter: invert(1) hue-rotate(180deg); }
 .pastilles { display:flex; flex-wrap:wrap; gap:.4rem; margin-bottom:1.6rem; }
 /* Les gestes de la fiche, comme sur la page des offres (12/12/2026). */
 .dact { display:flex; flex-wrap:wrap; align-items:center; gap:.5rem; margin:-.4rem 0 1.6rem; }
 .bap, .bsh { display:inline-flex; align-items:center; justify-content:center; min-height:44px; font-family:inherit;
   font-size:.9375rem; font-weight:600; line-height:1; padding:0 1.1rem; border-radius:var(--r-m); text-decoration:none; white-space:nowrap; cursor:pointer; }
 .bap:link, .bap:visited { background:var(--corail-bouton); color:#fff; border:1px solid var(--corail-bouton); }
 .bap:hover { background:var(--corail-bouton-survol); border-color:var(--corail-bouton-survol); }
 .bsh { background:var(--surface); color:var(--corail-texte); border:1px solid var(--corail-bord); }
 .bsh:hover { background:var(--corail-pale); border-color:var(--corail-texte); }
 .bal:link, .bal:visited, .bal:hover { color:var(--corail-texte); }
 .copie-ok { margin:-1rem 0 1.4rem; font-size:.875rem; color:var(--gris); }
 .pastilles:empty { display:none; }
/* Pastilles : chaque badge tient sur sa ligne, sans jamais déborder. */
 .competences { margin:1.8rem 0 1.4rem; }
 .competences h2 { font-size:1rem; margin:0 0 .6rem; }
 .comp-famille { display:flex; flex-wrap:wrap; gap:.5rem .8rem; align-items:baseline; margin:0 0 .4rem; }
 .comp-libelle { font-size:.75rem; text-transform:uppercase; letter-spacing:.05em; color:var(--gris); min-width:9.5rem; }
 .comp-liste { display:flex; flex-wrap:wrap; gap:.35rem; }
 .comp-tag { display:inline-block; padding:2px 9px; border:1px solid var(--bord-carte); border-radius:var(--r-m); background:var(--surface-2); font-size:.75rem; font-weight:600; color:var(--encre-forte); }
 .comp-note { font-size:.75rem; color:var(--gris); margin:.7rem 0 0; }
 .pastille { display:inline-block !important; width:fit-content; max-width:100%; padding:3px 10px; border:1px solid var(--bord-carte); border-radius:var(--r-m); background:var(--surface-2); font-size:.75rem; font-weight:600; color:var(--encre-forte); overflow-wrap:anywhere; white-space:normal; line-height:1.4; }
 .pastille-ville { background:var(--teal-clair); border-color:var(--teal-bord); color:var(--teal-texte); }
 .pastille-salaire { background:var(--vert-clair); border-color:var(--vert-bord); color:var(--vert-texte); }
 .pastille-specialite { background:var(--teal-clair); border-color:var(--teal-bord); color:var(--teal-texte); }
 .pastille-branche { background:var(--vert-clair); border-color:var(--vert-bord); color:var(--vert-texte); }
 /* Haut de fiche (CLAIM-140) : lignes limitées (assets/cartes-lignes.js), le reste derrière « +X ». */
 .faits-offre > [hidden], .pastilles > [hidden] { display:none !important; }
 .plus-fait { appearance:none; border:0; background:none; cursor:pointer; font:inherit; font-size:.875rem; font-weight:700; color:var(--teal-texte); padding:0 .25rem; min-height:24px; }
 .plus-pastille { appearance:none; cursor:pointer; font:inherit; padding:3px 10px; border:1px solid var(--bord-carte); border-radius:var(--r-m); background:var(--surface); font-size:.75rem; font-weight:700; color:var(--teal-texte); line-height:1.4; }
 .plus-fait:focus-visible, .plus-pastille:focus-visible { outline:2px solid var(--teal); outline-offset:2px; }
 .faits-offre { display:flex; flex-wrap:wrap; align-items:center; gap:.45rem 1.1rem; margin-bottom:.7rem; }
 .faits-offre:empty { display:none; }
 .faits-offre:has(+ .pastilles:empty) { margin-bottom:1.6rem; }
 .fait-offre { display:inline-flex; align-items:center; gap:.35rem; font-size:.875rem; font-weight:600; color:var(--encre-forte); white-space:nowrap; }
 .fait-offre .ic { flex:none; width:16px; height:16px; color:var(--gris-icone); }
 h2 { font-size:1.0625rem; margin:1.8rem 0 .5rem; }
 p { margin:0 0 .7rem; color:var(--gris-texte); }
 /* Structure éditoriale venue de la source : listes, emphases, sous-titres. */
 ul, ol { margin:0 0 .9rem; padding-left:1.3rem; color:var(--gris-texte); }
 li { margin:.25rem 0; }
 li > ul, li > ol { margin:.25rem 0 .1rem; }
 strong, b { color:var(--encre); }
 em, i { font-style:italic; }
 h3, h4, h5, h6 { font-size:1rem; margin:1.2rem 0 .4rem; color:var(--encre); }
 blockquote { margin:0 0 .9rem; padding-left:.8rem; border-left:3px solid var(--teal-bord); color:var(--gris-texte); }
 a { color:var(--teal); }
 .pied { margin-top:2.5rem; padding-top:1.2rem; border-top:1px solid var(--bord); font-size:.875rem; color:var(--gris); }
 .pied a { color:var(--teal); font-weight:600; }

 /* ── La fiche est une carte sur le champ gris ──
    Le volet n'est plus blanc : la fiche se détache, comme sur le board.
    C'est la délimitation du modèle — elle se voit sans qu'on trace un trait. */
 @media (min-width: 769px) {
  body { background: var(--champ); }
  .page { padding: 1.25rem 1.25rem 3rem; }
  .enveloppe {
   background: var(--surface);
   border-radius: var(--r-l);
   box-shadow: var(--ombre-1);
  }
 }

 @media (min-width: 1120px) {
  /* Sur cette page, la colonne des offres n'existe pas : rien ne pousse le
     bloc d'un côté, il se centre, et la fiche prend sa largeur haute — la
     même que sur le board : elle doit se lire pareil partout. */
  .page { display: flex; justify-content: center; align-items: flex-start;
   padding-left: 2rem; padding-right: 2rem; }
  .enveloppe { flex-grow: 1; flex-shrink: 1; flex-basis: 46rem; max-width: 842px; }
 }
  /* ── En-tête et menu mobile du site (CLAIM-73, 17/12/2026) ──
     Demande du propriétaire : la fiche porte le même menu que les autres
     pages. Règles recopiées de l'en-tête de référence (cgu.html, bloc
     « RÉFÉRENTIEL ») et de son menu mobile, toutes limitées à #hd et
     #burger-menu pour ne rien changer au reste de la fiche. Seule différence :
     la police. La fiche ne charge aucune police web (règle vérifiée par
     tests/polices_locales.test.cjs) : l'en-tête y est dans la police du
     système, comme le reste de la fiche.
     La bascule de thème s'y range d'elle-même (assets/theme.js la pose dans
     #hd nav) : elle ne flotte plus par-dessus la fiche. */
  #hd { background: var(--teal-fond); position: sticky; top: 0; z-index: 200; line-height: 1.65; }
  #hd nav { display: flex; justify-content: space-between; align-items: center; padding: .75rem 2rem; }
  #hd .logo { font-size: 1.5rem; font-weight: 900; color: var(--blanc); letter-spacing: -.05em; text-decoration: none; }
  #hd .logo:hover { color: var(--blanc-survol); }
  #hd .nav-links { display: flex; gap: 2rem; }
  #hd .nav-links a { color: rgba(255, 255, 255, .8); text-decoration: none; font-size: .925rem; font-weight: 600; }
  #hd .nav-links a:hover { color: var(--blanc); }
  /* Zone de toucher de la navigation : 44 px de haut sans changer la mise en page. */
  #hd .nav-links a { position: relative; }
  #hd .nav-links a::before { content: ''; position: absolute; inset: -10px -8px; }
  #hd .nav-links a.on { color: var(--blanc); border-bottom: 2px solid #fff; padding-bottom: 2px; }
  #hd .nav-links a.on:hover { color: var(--blanc); border-bottom-color: var(--blanc-survol); }
  #hd .btn-cta { background: var(--surface); color: var(--teal); padding: .45rem 1.2rem;
    border-radius: var(--r-m); font-weight: 700; font-size: .925rem; border: none;
    cursor: pointer; font-family: inherit; white-space: nowrap;
    text-decoration: none; display: inline-block;
    transition: background .15s, border-color .15s, color .15s; }
  #hd .btn-cta:hover { background: var(--teal-survol-element); border-color: var(--teal); color: var(--encre); }
  #hd .btn-burger { display: none; flex-direction: column; justify-content: center; gap: 5px;
    width: 36px; height: 36px; background: rgba(255, 255, 255, .15);
    border: none; border-radius: var(--r-m); cursor: pointer;
    padding: 7px 8px; flex-shrink: 0; }
  #hd .btn-burger span { display: block; height: 2px; background: var(--surface);
    border-radius: var(--r-m); transition: transform .25s, opacity .2s; }
  #hd .btn-burger.open span:nth-child(1) { transform: translateY(7px) rotate(45deg); }
  #hd .btn-burger.open span:nth-child(2) { opacity: 0; }
  #hd .btn-burger.open span:nth-child(3) { transform: translateY(-7px) rotate(-45deg); }
  #burger-menu { display: none; }
  #burger-menu .bm-panel { background: var(--teal-fond); }
  #burger-menu .bm-head { display: flex; align-items: center; justify-content: space-between; padding: 1rem 1.25rem; }
  #burger-menu .bm-logo { font-size: 1.3rem; font-weight: 900; color: var(--blanc); letter-spacing: -.05em; text-decoration: none; }
  #burger-menu .bm-logo:hover { color: var(--blanc-survol); }
  #burger-menu .bm-close { background: none; border: none; color: var(--blanc); cursor: pointer; font-size: 1.4rem; padding: .2rem; }
  #burger-menu .bm-nav { flex: 1; display: flex; flex-direction: column; padding: .75rem 0; gap: .1rem; }
  #burger-menu .bm-nav a { display: flex; align-items: center; gap: .75rem; color: rgba(255, 255, 255, .85);
    padding: .7rem 1.25rem; text-decoration: none; font-weight: 600; }
  #burger-menu .bm-nav a.on { color: var(--blanc); background: var(--surbrillance); }
  #burger-menu .bm-nav a .ic { width: 20px; height: 20px; color: rgba(255, 255, 255, .6); }
  #burger-menu .bm-nav a.on .ic { color: rgba(255, 255, 255, .9); }
  #burger-menu .bm-footer { padding: 1rem 1.25rem 1.5rem; border-top: 1px solid rgba(255, 255, 255, .12);
    display: flex; flex-direction: column; }
  #burger-menu .bm-footer .btn-cta { display: flex; justify-content: center; align-self: stretch;
    box-sizing: border-box; width: auto; margin: 0; background: var(--surface); color: var(--teal);
    font-weight: 700; text-decoration: none;
    padding: .65rem 1rem; font-size: .925rem; border-radius: var(--r-m); }
  #burger-menu .bm-mentions { display: flex; gap: 1rem; margin-top: 1rem; flex-wrap: wrap; }
  #burger-menu .bm-mentions a { color: rgba(255,255,255,.6); font-size: .75rem; text-decoration: none; display: inline-block; padding: .5rem 0; }
  #burger-menu .bm-mentions a:hover { color: var(--blanc); text-decoration: underline; }
  @media (max-width: 768px) {
    #hd nav { padding: .6rem 1rem; }
    #hd .nav-links, #hd .btn-cta { display: none; }
    #hd .btn-burger { display: flex; }
    #burger-menu { display: block; position: fixed; inset: 0; z-index: 300; pointer-events: none; }
    #burger-menu.open { pointer-events: all; }
    #burger-menu .bm-overlay { position: absolute; inset: 0; background: rgba(0,0,0,.5); opacity: 0; transition: opacity .2s; }
    #burger-menu.open .bm-overlay { opacity: 1; }
    #burger-menu .bm-panel { position: absolute; top: 0; right: 0; bottom: 0; width: min(20rem, 86vw);
      display: flex; flex-direction: column; transform: translateX(100%);
      transition: transform .25s cubic-bezier(.4,0,.2,1); }
    #burger-menu.open .bm-panel { transform: translateX(0); }
  }
  /* ── Bandeau de consentement ── */
  /* ── Bandeau de consentement ──
     Deux issues de même rang : l'acceptation éclaire, elle n'écrase pas le
     refus. Couleurs, rayons, ombre et typographie sont ceux du site. */
  .consent {
    position: fixed; inset: auto 0 0 0; z-index: 900;
    background: var(--surface); border-top: 1px solid var(--bord);
    box-shadow: 0 -10px 30px rgba(25, 44, 52, .10);
    padding: 1.15rem 0;
    animation: consent-entree .3s cubic-bezier(.2, .8, .3, 1);
  }
  @keyframes consent-entree { from { transform: translateY(100%); } to { transform: translateY(0); } }
  @media (prefers-reduced-motion: reduce) {
    .consent { animation: none; }
  }
  
  .consent-interieur {
    max-width: 46rem; margin: 0 auto; padding: 0 2rem;
    display: grid; grid-template-columns: minmax(0, 1fr) auto;
    gap: .9rem 1.8rem; align-items: center;
  }
  
  .consent-corps { display: flex; gap: .85rem; align-items: flex-start; min-width: 0; }
  
  /* Le sceau : même teinte que les pastilles du board. */
  .consent-sceau {
    flex: 0 0 auto; width: 38px; height: 38px; border-radius: 50%;
    display: grid; place-items: center;
    background: var(--teal-clair); border: 1px solid var(--teal-bord);
    color: var(--teal);
  }
  .consent-sceau .ic { width: 20px; height: 20px; }
  
  .consent-titre {
    margin: 0 0 .1rem; font-size: .9375rem; font-weight: 700;
    color: var(--encre); line-height: 1.35; letter-spacing: -.005em;
  }
  .consent-texte {
    margin: 0; font-size: .8125rem; color: var(--gris);
    line-height: 1.55; max-width: 48rem;
  }
  
  .consent-boutons { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }
  
  .consent button {
    font: inherit; font-size: .8125rem; font-weight: 600;
    height: 40px; padding: 0 1.1rem; border-radius: var(--r-m);
    cursor: pointer; white-space: nowrap;
    transition: background .15s ease, border-color .15s ease, color .15s ease;
  }
  .consent button:focus-visible { outline: 2px solid var(--teal); outline-offset: 2px; }
  
  /* Accepter : la couleur de la marque, pleine. */
  .consent-accepter { background: var(--teal); color: var(--blanc); border: 1px solid var(--teal); }
  .consent-accepter:hover { background: var(--teal-fonce); border-color: var(--teal-fonce); }
  
  /* Refuser : même hauteur, même poids typographique, un trait franc — jamais
     grisé, jamais relégué. C'est la recommandation de la CNIL : refuser doit
     être aussi simple qu'accepter. */
  .consent-refuser { background: var(--surface); color: var(--encre); border: 1px solid var(--bord-fort); }
  .consent-refuser:hover { background: var(--champ); border-color: var(--bord-fort); }
  
  /* Version courte du texte : le texte complet reste affiché sur grand écran,
     et la page Confidentialité le détaille (CLAIM-112). */
  .consent-court { display: none; }
  @media (max-width: 780px) {
    .consent { padding: .95rem 0; }
    .consent-interieur { grid-template-columns: 1fr; padding: 0 1.1rem; gap: .8rem; }
    .consent-texte { font-size: .8125rem; }
    .consent-boutons { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; }
    .consent button { height: 42px; padding: 0 .75rem; }
    .consent-sceau, .consent-titre, .consent-long { display: none; }
    .consent-court { display: inline; }
    .consent-court a { color: var(--teal); font-weight: 600; text-decoration: underline; }
    .consent { padding: .7rem 0; }
    .consent-interieur { gap: .55rem; }
    /* Téléphone : une carte détachée des bords, plus basse (12/12/2026). */
    .consent { left: .7rem; right: .7rem; bottom: .7rem; padding: .6rem 0; border: 1px solid var(--bord-carte);
      border-radius: var(--r-m); box-shadow: var(--ombre-forte); }
    .consent-interieur { padding: 0 .8rem; gap: .5rem; }
    .consent-texte { font-size: .75rem; }
    .consent button { height: 44px; }
  }

  /* Le pied de navigation. La fiche n'en avait aucun : depuis
     /offre/{slug}, les mentions legales etaient inatteignables. La teinte
     et la structure sont celles du pied de l'accueil et du board. */
  #ft { background: var(--teal-fond); color: rgba(255,255,255,0.9);
        padding: .625rem 1.375rem .5rem; display: flex; flex-direction: column; gap: .4rem;
        border-top: 2px solid rgba(255,255,255,.28); }
  #ft .ft-top { display: flex; align-items: center; justify-content: space-between;
                gap: 1rem; flex-wrap: wrap; max-width: 62rem; margin: 0 auto; width: 100%; }
  #ft .ft-logo { font-size: .9375rem; font-weight: 900; color: var(--blanc);
                 letter-spacing: -.05em; text-decoration: none; display: inline-block; padding: .4rem 0; }
  #ft .ft-logo:hover { color: var(--blanc-survol); }
  #ft .ft-links { display: flex; gap: .4rem; flex-wrap: wrap; }
  #ft .ft-links a { color: rgba(255,255,255,0.9); text-decoration: none; font-size: .75rem;
                    font-weight: 500; padding: .4rem .6rem; border-radius: var(--r-m);
                    border: 1px solid rgba(255,255,255,.15); transition: background .15s, color .15s; }
  #ft .ft-links a:hover { background: var(--surbrillance); color: var(--blanc); }
  #ft .ft-copy { font-size: .75rem; color: rgba(255,255,255,0.9); margin-top: .15rem; }

/* ── PIED SUR TELEPHONE ───────────────────────────────────────────────
   Le logo et les liens partagent une ligne ; la copie passe dessous.
   Sans cela, le logo prenait une ligne entiere pour rien, et la copie
   s'etalait sur cinq lignes dans le pied cantonne a la colonne de
   gauche du board. display: contents promeut les enfants du div au
   rang de flex ; order les replace.

   Le gap du ft-top passe de 1rem a .4rem : a 320 px, le logo (45 px)
   et les liens (267 px) ne tenaient pas dans 288 px avec 16 px de
   separation. Les liens sont resserres pour que « Confidentialite »
   ne passe pas a la ligne.

   Ces regles viennent apres le bloc principal du footer : en CSS, la
   regle qui vient plus tard gagne. */
  @media (max-width: 768px) {
    #ft .ft-top { flex-wrap: wrap; align-items: center; gap: .4rem; }
    #ft .ft-top > div:first-child { display: contents; }
    #ft .ft-logo { order: 1; }
    #ft .ft-links { order: 2; gap: .3rem; }
    #ft .ft-copy { order: 3; flex-basis: 100%; margin-top: 0; gap: .12rem; }
  }

/* Sous 380 px, la copie tient sur deux lignes seulement a cette taille.
   Au-dessus, elle tient deja en deux lignes : inutile de la reduire la
   ou elle n'a pas besoin de l'etre. */
  @media (max-width: 380px) {
    #ft .ft-copy { font-size: .75rem; line-height: 1.3; }
    #ft .ft-copy .heart { font-size: .75rem; }
  }
  @media (max-width: 768px) {
    #ft { padding: .625rem 1rem .5rem; }
  }
</style>
<!-- Google tag (gtag.js) -->
<script>
  /* Navigateur automatisé (navigator.webdriver === true) : la balise n'est pas
     chargée, pour que nos tests ne comptent pas comme des visiteurs (CLAIM-74).
     Pour un humain, rien ne change. */
  (function () {
    if (navigator.webdriver === true) return;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=G-SKQQXZW4LH';
    document.head.appendChild(s);
  })();
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-SKQQXZW4LH');
</script>
<script>window.__claimMesure = ${JSON.stringify(mesure).replace(/</g, '\\u003c')};</script>
<script src="/assets/icones.js"></script>
<script src="/assets/cartes-lignes.js" defer></script>
<link rel="stylesheet" href="/assets/theme.css">
<script>(function(){try{var t=localStorage.getItem('claim-theme');if(t==='nuit'||(!t&&window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.setAttribute('data-theme','nuit');}}catch(e){}})();</script>
<script src="/assets/theme.js" defer></script>
</head>
<body>
<a class="skip-link" href="#contenu">Aller au contenu</a>
${BLOC_CONSENTEMENT}
<header id="hd">
  <nav>
    <div style="display:flex;align-items:center;gap:2.5rem;">
      <a class="logo" href="/">Claim!</a>
      <div class="nav-links">
      <a href="/job-board.html" class="on">Offres d'emploi</a>
      <a href="/claim-entreprises.html">Entreprises</a>
      <a href="/claim-observatoire.html">Observatoire de l'assurance</a>
      </div>
    </div>
    <div style="display:flex;align-items:center;gap:.75rem;">
      <a class="btn-cta" href="/contact.html">Contactez-nous</a>
      <button class="btn-burger" id="btn-burger" onclick="toggleBurger()" aria-label="Menu" aria-expanded="false" aria-controls="burger-menu">
        <span></span><span></span><span></span>
      </button>
    </div>
  </nav>
</header>
<div class="page">
<main id="contenu" class="enveloppe fiche-haut" tabindex="-1">
  <a class="retour" id="retour-offre" href="/job-board.html">← Toutes les offres</a>
  <h1>${echapper(titreAffiche)}</h1>
  <div class="societe">${tuileSociete}<span>${echapper(nomSociete)}</span></div>
  <div class="faits-offre">${faits.join('')}</div>
  <div class="pastilles">${pastilles.join('')}</div>
  <div class="dact">
    ${job.source_url ? `<a class="bap" href="${echapper(job.source_url)}" target="_blank" rel="nofollow noopener" data-sortie="annonce">Postuler</a>` : ''}
    <a class="bsh bal" href="${echapper(lienAlerte)}" rel="nofollow">Alerte</a>
    <button class="bsh" type="button" id="partager-offre" data-url="${echapper(urlCanonique)}" data-titre="${echapper(titreAffiche)}">Partager</button>
  </div>
  <p class="copie-ok" id="copie-ok" role="status" aria-live="polite" hidden>Lien de l'offre copié</p>
  ${corps || '<p>Description non disponible.</p>'}
  ${competences}
  ${original}
  ${logoParHunter ? `<div class="pied">Logo : <a href="https://hunter.io" rel="noopener" target="_blank">Hunter.io</a>.</div>` : ''}
</main>
</div>
<script>
/* Le retour vise la CARD cliquee, pas seulement la section.
   Le slug est memorise au clic ; sans lui, on retombe sur la section.
   Ce comportement appartient a la SOURCE : sans lui ici, le script de la
   copie s'arretait au « if (!a) return; » et le retour ne faisait rien —
   silencieusement, pour toutes les fiches. */
(function () {
  try {
    var r = document.referrer || '';
    var h = location.host;
    if (!r || r.indexOf(h) === -1) return;
    var u = new URL(r);
    var p = u.pathname;
    if (!p || p.indexOf('/offre/') !== -1) return;
    var a = document.getElementById('retour-offre');
    if (!a) return;
    if (p === '/' || p === '/fr/') {
      var slug = null;
      try { slug = sessionStorage.getItem('claim-card-cliquee'); } catch (e) {}
      a.href = p + (slug ? '#card-' + slug : '#dernieres-offres');
    } else {
      a.href = p;
    }
  } catch (e) {}
})();</script>
<script>
/* Partager : la feuille de partage du téléphone, sinon la copie du lien. */
(function () {
  var b = document.getElementById('partager-offre');
  if (!b) return;
  b.addEventListener('click', function () {
    var url = b.getAttribute('data-url'), titre = b.getAttribute('data-titre') || 'Offre';
    function copie() {
      var ok = document.getElementById('copie-ok');
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { if (ok) ok.hidden = false; },
        function () { window.prompt('Copiez le lien de cette offre :', url); });
      else window.prompt('Copiez le lien de cette offre :', url);
    }
    if (navigator.share) navigator.share({ title: titre, url: url }).catch(copie); else copie();
  });
})();
</script>
<footer id="ft">
  <div class="ft-top">
    <div>
      <a class="ft-logo" href="/">Claim!</a>
      <div class="ft-copy">© 2026 Claim your job</div>
    </div>
    <div class="ft-links">
      <a href="/a-propos.html">À propos</a>
      <a href="/cgu.html">CGU</a>
      <a href="/confidentialite.html">Confidentialité</a>
      <a href="/mentions-legales.html">Mentions légales</a>
      <a href="/contact.html">Contact</a>
    </div>
  </div>
</footer>
<div id="burger-menu">
  <div class="bm-overlay" onclick="closeBurger()"></div>
  <div class="bm-panel">
    <div class="bm-head">
      <a class="bm-logo" href="/" onclick="closeBurger()">Claim!</a>
      <button class="bm-close" onclick="closeBurger()" aria-label="Fermer le menu">
        <svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
      </button>
    </div>
    <nav class="bm-nav" aria-label="Navigation principale">
      <a href="/" onclick="closeBurger()"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>Accueil</a>
      <a href="/job-board.html" class="on" onclick="closeBurger()"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect width="20" height="14" x="2" y="6" rx="2"/><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>Offres d'emploi</a>
      <a href="/claim-entreprises.html" onclick="closeBurger()"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/></svg>Entreprises</a>
      <a href="/claim-observatoire.html" onclick="closeBurger()"><svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></svg>Observatoire de l'assurance</a>
    </nav>
    <div class="bm-footer">
      <a class="btn-cta" href="/contact.html" onclick="closeBurger()">Contactez-nous</a>
      <div class="bm-mentions">
        <a href="/a-propos.html" onclick="closeBurger()">À propos</a>
        <a href="/cgu.html" onclick="closeBurger()">CGU</a>
        <a href="/confidentialite.html" onclick="closeBurger()">Confidentialité</a>
        <a href="/mentions-legales.html" onclick="closeBurger()">Mentions légales</a>
      </div>
    </div>
  </div>
</div>
<script>
/* Menu mobile : le même que sur les autres pages (cgu.html). */
function toggleBurger() {
  var m = document.getElementById('burger-menu');
  var b = document.getElementById('btn-burger');
  if (!m) return;
  var ouvert = m.classList.toggle('open');
  if (b) b.setAttribute('aria-expanded', ouvert ? 'true' : 'false');
  document.body.style.overflow = ouvert ? 'hidden' : '';
}
function closeBurger() {
  var m = document.getElementById('burger-menu');
  var b = document.getElementById('btn-burger');
  if (m) m.classList.remove('open');
  if (b) b.setAttribute('aria-expanded', 'false');
  document.body.style.overflow = '';
}
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') closeBurger();
});
</script>
<script>
  (function () {
    var d = window.__claimMesure || {};
    if (typeof gtag !== 'function') return;
    var p = {};
    // items est une liste d'objets (format e-commerce de GA4) : la convertir
    // en texte enverrait « [object Object] » et perdrait le nom de l'offre.
    // Chaque champ de chaque élément est borné à 100 caractères, comme les
    // autres paramètres.
    function borne(v) { return String(v).slice(0, 100); }
    Object.keys(d).forEach(function (k) {
      if (d[k] === '' || d[k] == null) return;
      if (Array.isArray(d[k])) {
        p[k] = d[k].map(function (el) {
          var o = {};
          Object.keys(el || {}).forEach(function (c) {
            if (el[c] !== '' && el[c] != null) o[c] = borne(el[c]);
          });
          return o;
        });
        return;
      }
      p[k] = borne(d[k]);
    });
    // Entrée sur une page d'offre : c'est la consultation.
    gtag('event', 'view_item', p);
    // Le lien vers l'annonce d'origine est la seule sortie de la page. C'est
    // lui qui porte l'intention de candidature — pas une candidature envoyée :
    // Claim! ne voit pas ce qui se passe ensuite chez l'employeur.
    document.querySelectorAll('a[data-sortie="annonce"]').forEach(function (sortie) {
      sortie.addEventListener('click', function () { gtag('event', 'job_apply_click', p); });
    });
  })();
</script>
<script>
  /* Haut de fiche (CLAIM-140) : 2 lignes au plus au téléphone, 1 ligne d'infos sur
     ordinateur ; le reste derrière « +X » (assets/cartes-lignes.js, chargé en defer). */
  document.addEventListener('DOMContentLoaded', function () {
    if (!window.CARTES_LIGNES) return;
    CARTES_LIGNES.ajusterFiche(document.getElementById('contenu'));
    CARTES_LIGNES.installer();
  });
</script>
</body>
</html>`;
  return { html, resume };
}

const PAGE_ABSENTE = (titre, message) => `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${titre}</title><meta name="robots" content="noindex"><link rel="canonical" href="${SITE_URL}/job-board.html"></head><body style="font-family:system-ui;padding:2rem"><h1>${titre}</h1><p>${message}</p></body></html>`;

module.exports = async (req, res) => {
  const brut = (req.query && req.query.slug) || '';
  let slug = String(brut).trim();
  try { slug = decodeURIComponent(slug); } catch (e) { /* slug mal encodé : on garde tel quel */ }

  if (!slug) {
    res.status(404).send(PAGE_ABSENTE('Offre introuvable', 'Cette adresse ne correspond à aucune offre.'));
    return;
  }

  try {
    const reponse = await fetch(`${API_BASE}/jobs/${encodeURIComponent(slug)}`);
    if (!reponse.ok) {
      // Une offre retirée doit répondre 404 : c'est ce que le sitemap garantit.
      res.status(404).send(PAGE_ABSENTE('Offre introuvable',
        `Cette offre n'est plus en ligne. <a href="${SITE_URL}/job-board.html">Voir les offres actuelles</a>.`));
      return;
    }
    const job = await reponse.json();
    // Une fiche de test ne se visite pas : 404, comme une offre retirée.
    if (job.source === 'test_source' || String(job.slug || '').startsWith('test-')) {
      res.status(404).send(PAGE_ABSENTE('Offre introuvable',
        `Cette offre n'est plus en ligne. <a href="${SITE_URL}/job-board.html">Voir les offres actuelles</a>.`));
      return;
    }
    const urlCanonique = `${SITE_URL}/offre/${encodeURIComponent(job.slug || slug)}`;
    const { html } = await construire(job, urlCanonique);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
    res.status(200).send(html);
  } catch (erreur) {
    // Ne jamais rendre une page vide en silence : une panne doit se voir.
    console.error('[offre] echec pour', slug, erreur);
    res.status(502).send(PAGE_ABSENTE('Service momentanément indisponible',
      `<a href="${SITE_URL}/job-board.html">Retour aux offres</a>`));
  }
};
