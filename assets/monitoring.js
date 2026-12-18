// ─────────────────────────────────────────────────────────────────────────────
// CLAIM! — client du dashboard de monitoring
//
// Quatre règles tiennent ce fichier :
//
// 1. Une donnée absente ne s'affiche jamais comme zéro. L'API le dit
//    (`status: "unavailable"`) ; l'interface écrit « Non disponible » et
//    la raison. Un 0 ferait croire à une absence d'activité.
// 2. Une réponse tardive ne remplace jamais une réponse récente. Chaque
//    chargement porte un numéro ; seul le dernier a le droit d'écrire.
// 3. Un échec de chargement conserve l'affichage précédent et le signale.
// 4. Un jour sans passage n'est pas un jour à zéro : `null` et `0` sont
//    dessinés différemment. C'est la différence entre « je n'ai pas
//    regardé » et « j'ai regardé, il n'y avait rien ».
// ─────────────────────────────────────────────────────────────────────────────

(function () {
  'use strict';

  const API = '/monitoring/api';
  const etat = {
    periode: 7, onglet: 'apercu', chargement: 0, sessionValide: true, rapproStatut: 'open',
    // Lot E : la pagination des cas limites. Une page est un choix de
    // lecture, pas une mesure : elle ne change pas les comptes.
    casLimitesPage: 1, casLimitesTotal: 0, casLimites: [], casLimitesParPage: 10,
    // L'aperçu reste en mémoire : le changer d'onglet ne doit pas le
    // refaire calculer. Il n'est réécrit que par un vrai rafraîchissement.
    apercuCharge: false, apercuPeriode: null,
  };

  const $ = (id) => document.getElementById(id);

  // ── Formatage ────────────────────────────────────────────────────────────

  const nombre = new Intl.NumberFormat('fr-FR');
  const dateHeure = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
  });
  const heureSeule = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
  const jourCourt = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' });

  function heure(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : dateHeure.format(d);
  }
  function depuis(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    const min = Math.round((Date.now() - d.getTime()) / 60000);
    if (min < 1) return 'à l’instant';
    if (min < 60) return `il y a ${min} min`;
    const h = Math.round(min / 60);
    if (h < 48) return `il y a ${h} h`;
    return `il y a ${Math.round(h / 24)} j`;
  }
  function valeur(v) {
    if (v === null || v === undefined) return '—';
    if (typeof v !== 'number') return String(v);
    return nombre.format(v);
  }
  function part(p) {
    if (p === null || p === undefined) return '—';
    return `${String(p).replace('.', ',')} %`;
  }
  function echapper(t) {
    if (t === null || t === undefined) return '';
    return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function jourLisible(iso) {
    const d = new Date(`${iso}T12:00:00Z`);
    return Number.isNaN(d.getTime()) ? iso : jourCourt.format(d);
  }
  function duree(min) {
    if (min === null || min === undefined) return '—';
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60);
    return `${h} h ${String(min % 60).padStart(2, '0')}`;
  }

  // ── Micro-visualisations ─────────────────────────────────────────────────

  function eticelle(serie, jours) {
    if (!Array.isArray(serie) || !serie.length
        || serie.every((v) => v === null || v === undefined)) {
      return '<span class="eticelle eticelle--absente">aucun passage</span>';
    }
    const valeurs = serie.filter((v) => typeof v === 'number');
    const max = valeurs.length ? Math.max(...valeurs, 1) : 1;
    const barres = serie.map((v, i) => {
      const titre = `${jourLisible(jours[i])} : ${v === null ? 'aucun passage' : `${v} offre(s)`}`;
      if (v === null || v === undefined) return `<i data-vide="1" style="height:3px" title="${echapper(titre)}"></i>`;
      if (v === 0) return `<i data-zero="1" style="height:4px" title="${echapper(titre)}"></i>`;
      return `<i style="height:${Math.max(4, Math.round((v / max) * 18))}px" title="${echapper(titre)}"></i>`;
    });
    return `<span class="eticelle" aria-hidden="true">${barres.join('')}</span>`;
  }

  function serieVerdict(serie, jours) {
    const zone = $('verdict-serie');
    if (!Array.isArray(serie) || !serie.length) {
      zone.innerHTML = '';
      $('verdict-legende').textContent = 'Aucune exécution enregistrée sur la période';
      $('verdict-jours').innerHTML = '';
      return;
    }
    const max = Math.max(...serie.map((j) => j.runs || 0), 1);
    zone.innerHTML = serie.map((j, i) => {
      const libelle = `${jourLisible(jours[i])} : ${j.runs} passage(s), ${j.succes} réussi(s), ${j.echecs} en échec`;
      if (!j.runs) return `<div class="verdict__jour verdict__jour--vide" title="${echapper(libelle)}"></div>`;
      const hOk = j.succes ? Math.max(3, Math.round((j.succes / max) * 76)) : 0;
      const hKo = j.echecs ? Math.max(3, Math.round((j.echecs / max) * 76)) : 0;
      return `<div class="verdict__jour" title="${echapper(libelle)}">
        ${hOk ? `<span class="verdict__seg verdict__seg--ok" style="height:${hOk}px"></span>` : ''}
        ${hKo ? `<span class="verdict__seg verdict__seg--ko" style="height:${hKo}px"></span>` : ''}
      </div>`;
    }).join('');
    $('verdict-jours').innerHTML = jours.slice(-serie.length)
      .map((j) => `<span>${echapper(String(new Date(`${j}T12:00:00Z`).getUTCDate()))}</span>`).join('');
    const total = serie.reduce((s, j) => s + (j.runs || 0), 0);
    const echecs = serie.reduce((s, j) => s + (j.echecs || 0), 0);
    $('verdict-legende').textContent = `${nombre.format(total)} passages · ${nombre.format(echecs)} en échec`;
  }

  // ── Réseau ───────────────────────────────────────────────────────────────

  async function appeler(chemin, options) {
    const reponse = await fetch(API + chemin, {
      credentials: 'same-origin', headers: { Accept: 'application/json' }, ...(options || {})
    });
    if (reponse.status === 401) { basculerConnexion(false); throw new Error('Session requise'); }
    let corps = null;
    try { corps = await reponse.json(); } catch (e) { corps = null; }
    if (!reponse.ok) {
      const err = new Error((corps && corps.detail) || `HTTP ${reponse.status}`);
      err.statut = reponse.status;
      throw err;
    }
    return corps;
  }

  function bandeau(message, ton) {
    const zone = $('bandeau');
    if (!message) { zone.hidden = true; zone.textContent = ''; return; }
    zone.hidden = false;
    zone.dataset.ton = ton || 'inconnu';
    zone.textContent = message;
  }

  // ── Session ──────────────────────────────────────────────────────────────

  function basculerConnexion(connecte) {
    etat.sessionValide = connecte;
    $('contenu').hidden = !connecte;
    $('etat-initial').hidden = connecte;
    if (!connecte) { const c = $('cle'); if (c) c.focus(); }
  }

  async function soumettreConnexion(evenement) {
    evenement.preventDefault();
    const champ = $('cle');
    const zoneErreur = $('erreur-connexion');
    const bouton = evenement.target.querySelector('button');
    zoneErreur.textContent = '';
    bouton.disabled = true;
    try {
      const reponse = await fetch(`${API}/session`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: champ.value })
      });
      if (reponse.ok) { champ.value = ''; basculerConnexion(true); chargerTout({ apercu: true }); return; }
      zoneErreur.textContent =
        reponse.status === 429 ? 'Trop de tentatives. Réessayez dans quelques minutes.'
          : reponse.status === 503 ? 'Le monitoring n’est pas configuré côté serveur.'
            : 'Clé refusée.';
      champ.value = ''; champ.focus();
    } catch (e) {
      zoneErreur.textContent = 'Service injoignable.';
    } finally { bouton.disabled = false; }
  }

  async function fermerSession() {
    try { await appeler('/session', { method: 'DELETE' }); } catch (e) { /* déjà expirée */ }
    basculerConnexion(false);
  }

  // ── Vue d'ensemble ───────────────────────────────────────────────────────

  // Seules ces mesures occupent la grille : les autres ne sont pas des
  // nombres, et les poser au même poids visuel aplatissait la hiérarchie.
  // `offres_publiees` n'est pas affiché : il vaut exactement `offres_coeur`
// (le prédicat de publication porte sur la classification). Deux fois le
// même nombre fait douter de la mesure. On montre l'entonnoir.
  const CHIFFRES_AFFICHES = ['offres_coeur', 'offres_actives', 'a_classer', 'nouveautes'];

  function rendreChiffres(cartes) {
    const retenues = CHIFFRES_AFFICHES
      .map((cle) => cartes.find((c) => c.key === cle))
      .filter(Boolean);

    $('chiffres').innerHTML = retenues.map((c) => {
      const indisponible = c.status === 'unavailable';
      const texte = typeof c.value === 'string';
      const corps = indisponible
        ? 'Non disponible'
        : `${echapper(valeur(c.value))}${c.unit ? ` <small>${echapper(c.unit)}</small>` : ''}`;
      return `<div class="chiffre" data-etat="${indisponible ? 'unavailable' : 'available'}" data-ton="${echapper(c.tone || 'neutre')}" data-type="${texte ? 'texte' : 'nombre'}">
        <p class="chiffre__etiquette">${echapper(c.label)}</p>
        <p class="chiffre__valeur">${corps}</p>
        <p class="chiffre__note">${echapper(indisponible ? (c.reason || 'Donnée absente') : (c.detail || ''))}</p>
      </div>`;
    }).join('');

    const indisponibles = cartes.filter((c) => c.status === 'unavailable');
    const note = $('note-mesures');
    if (!indisponibles.length) { note.hidden = true; note.textContent = ''; }
    else {
      note.hidden = false;
      note.innerHTML = 'Mesures non branchées : ' +
        indisponibles.map((c) => `<strong>${echapper(c.label)}</strong>`).join(', ') +
        '. Elles sont inconnues, pas nulles.';
    }
  }

  function rendreVerdict(donnees) {
    const c = donnees.collection;
    $('verdict').dataset.etat = c.statut;
    $('verdict-mot').textContent = { ok: 'Saine', degrade: 'Dégradée', rompu: 'Rompue' }[c.statut] || 'Indéterminée';
    $('verdict-phrase').textContent = c.diagnostic || '—';
    serieVerdict(donnees.serie || [], donnees.jours || []);
  }

  function rendreEtatService(probes) {
    const zone = $('etat-service');
    if (!probes) { zone.hidden = true; return; }
    const sondes = probes.sondes || [];
    const toutOk = (probes.base || {}).disponible !== false && sondes.every((s) => s.disponible);
    zone.hidden = false;
    zone.dataset.etat = toutOk ? 'ok' : 'critique';
    $('etat-service-texte').textContent = toutOk ? 'Service disponible' : 'Service dégradé';
    zone.title = sondes.map((s) => `${s.nom} : ${s.disponible ? 'ok' : 'injoignable'} (${s.latence_ms} ms)`).join(' · ');
  }

  /* Ligne du cron dans la vue d'ensemble. Elle répond à une question que
     la carte « sources récentes » ne pose pas : le passage prévu a-t-il eu
     lieu, et jusqu'à quand a-t-il tourné ? */
  function rendreLigneCron(cron) {
    const zone = $('ligne-cron');
    if (!cron) { zone.hidden = true; return; }
    zone.hidden = false;
    zone.dataset.etat = cron.statut;

    const libelle = { ok: 'terminé', en_cours: 'en cours', bloque: 'bloqué', retard: 'en retard', inconnu: 'inconnu' }[cron.statut] || cron.statut;
    const d = cron.dernier;
    const details = d
      ? `Dernier passage ${jourLisible(d.business_date_utc)} · ${heureSeule.format(new Date(d.started_at))}${d.finished_at ? ` → ${heureSeule.format(new Date(d.finished_at))}` : ' → non terminé'}`
      : 'Aucun passage enregistré';
    const prochain = cron.prochain
      ? `Prochain prévu ${jourLisible(cron.prochain.slice(0, 10))} à ${heureSeule.format(new Date(cron.prochain))} (UTC)`
      : '';

    zone.innerHTML = `
      <span class="ligne-cron__etat">
        <i class="temoin-etat"></i>Cron ${echapper(libelle)}
      </span>
      <span class="ligne-cron__detail">${echapper(details)}</span>
      ${prochain ? `<span class="ligne-cron__suite">${echapper(prochain)}</span>` : ''}
      <button type="button" class="lien" data-onglet="cron">Détail →</button>`;
  }

  function rendreSourcesApercu(donnees) {
    const zone = $('sources-apercu');
    const jours = donnees.jours || [];
    if (!donnees.sources || !donnees.sources.length) {
      zone.innerHTML = '<p class="vide">Aucune source activée lue.</p>';
      return;
    }
    const rang = { erreur: 0, bloquee: 1, jamais: 2, indisponible: 3, retard: 4, ok: 5 };
    const triees = [...donnees.sources].sort((a, b) => {
      const d = (rang[a.etat] ?? 9) - (rang[b.etat] ?? 9);
      return d !== 0 ? d : (b.total_found || 0) - (a.total_found || 0);
    });
    const libelles = { ok: 'à jour', retard: 'en retard', erreur: 'en erreur', bloquee: 'bloquée', jamais: 'jamais', indisponible: 'page indisponible' };
    zone.innerHTML = triees.slice(0, 6).map((s) => {
      const ton = s.etat === 'ok' ? 'ok' : (s.etat === 'retard' || s.etat === 'indisponible' ? 'attention' : 'critique');
      return `<div class="ligne-source">
        <span><span class="ligne-source__nom">${echapper(s.source_slug)}</span><span class="ligne-source__ats">${echapper(s.ats_type || '')}</span></span>
        ${eticelle(s.etincelle, jours)}
        <span class="pastille" data-etat="${ton}">${libelles[s.etat] || s.etat}</span>
      </div>`;
    }).join('');
  }

  function rendreAlertes(alertes, zone, limite) {
    const visibles = (alertes || []).filter((a) => !a.acquittee);
    if (!visibles.length) {
      zone.innerHTML = '<li class="vide">Aucune anomalie détectée sur la période.</li>';
      return;
    }
    zone.innerHTML = visibles.slice(0, limite || 100).map((a) => `
      <li class="alerte" data-gravite="${echapper(a.gravite)}" data-acquittee="false" data-cle="${echapper(a.key)}">
        <div class="alerte__corps">
          <p class="alerte__titre">${echapper(a.titre)}</p>
          ${a.detail ? `<p class="alerte__detail">${echapper(a.detail)}</p>` : ''}
          ${a.rule === 'doublons' && a.preuve ? `
          <details class="alerte__preuve">
            <summary>Preuve — ${a.preuve.communes} offre(s) partagée(s)</summary>
            <ul>
              ${(a.preuve.urls || []).map((u) => `<li><code>${echapper(u)}</code></li>`).join('')}
            </ul>
          </details>` : ''}
        </div>
        ${a.rule === 'doublons' && a.preuve
          ? `<button type="button" class="alerte__decision" data-accepter="${echapper(a.preuve.paire)}">Accepter la redondance</button>`
          : ''}
        <button type="button" class="alerte__ack" data-ack="${echapper(a.key)}">Prendre en charge</button>
      </li>`).join('');
  }

  // Décision sur une redondance : accepter dit « c'est connu, c'est normal ».
  // Le garde-fou continue de mesurer, mais ne réalerte plus à chaque passage.
  document.addEventListener('click', async (e) => {
    const bouton = e.target.closest('[data-accepter]');
    if (!bouton) return;
    const paire = bouton.getAttribute('data-accepter');
    if (!paire) return;
    if (!window.confirm(`Accepter la redondance ${paire} ?\n\nCette paire ne sera plus signalée. La décision reste lisible et peut être révoquée.`)) return;
    bouton.disabled = true;
    try {
      await appeler(`/redondances/${encodeURIComponent(paire)}/accepter`, {
        method: 'POST', body: JSON.stringify({ motif: 'Acceptée depuis le dashboard.' })
      });
      await rafraichirApercu();
    } catch (err) {
      bouton.disabled = false;
      window.alert(`Acceptation impossible : ${err.message || err}`);
    }
  });

  async function chargerApercu() {
    const numero = ++etat.chargement;
    await rafraichirApercu();
    // Le cache ne compte que si le chargement est le dernier en cours :
    // une réponse tardive ne doit pas marquer un aperçu périmé comme frais.
    if (numero === etat.chargement) {
      etat.apercuCharge = true;
      etat.apercuPeriode = etat.periode;
    }
  }

  async function rafraichirApercu() {
    const [apercu, sources, alertes] = await Promise.all([
      appeler(`/overview?period=${etat.periode}`),
      appeler(`/sources?period=${etat.periode}`),
      appeler(`/alerts?period=${etat.periode}`)
    ]);
    rendreVerdict(apercu);
    rendreEtatService(apercu.probes);
    rendreLigneCron(apercu.cron);
    rendreLigneClassification(apercu.etat_classification);
    rendreChiffres(apercu.cards);
    rendreSourcesApercu(sources);
    rendreAlertes(alertes.alertes, $('alertes-apercu'), 5);
    $('compte-alertes').textContent = `${alertes.ouverts} à traiter`;
    $('compte-alertes').title = `${alertes.ouverts} non prise(s) en charge sur ${alertes.total} anomalie(s) détectée(s)`;
    const c = apercu.collection;
    $('horodatage').textContent =
      `Données au ${heure(apercu.generated_at)} · ${c.sources_a_jour} sources à jour sur ${c.sources_attendues} · période ${apercu.period_days} jours`;
  }

  // ── Cron ─────────────────────────────────────────────────────────────────

  function rendreCron(d) {
    const r = d.resume;
    const dernier = d.dernier || {};
    const cartes = [
      {
        etiquette: 'Verdict', valeur: { ok: 'Terminé', en_cours: 'En cours', bloque: 'Bloqué', retard: 'En retard', inconnu: 'Inconnu' }[r.statut] || r.statut,
        note: r.diagnostic, ton: r.statut === 'ok' ? 'ok' : (r.statut === 'inconnu' ? 'neutre' : 'attention')
      },
      {
        etiquette: 'Dernier passage', valeur: duree(dernier.duree_minutes),
        note: dernier.started_at ? `${heure(dernier.started_at)} → ${dernier.finished_at ? heure(dernier.finished_at) : 'en cours'} ` : '—',
        ton: 'neutre'
      },
      {
        etiquette: 'Sources traitées', valeur: `${dernier.sources_traitees ?? 0} / ${dernier.sources_attendues ?? 0}`,
        note: r.prochain ? `Prochain prévu ${heure(r.prochain)}` : 'Aucun horaire configuré',
        ton: (dernier.sources_traitees === dernier.sources_attendues && dernier.sources_attendues) ? 'ok' : 'attention'
      }
    ];
    $('cron-chiffres').innerHTML = cartes.map((c) => `<div class="chiffre" data-ton="${c.ton}">
        <p class="chiffre__etiquette">${echapper(c.etiquette)}</p>
        <p class="chiffre__valeur" data-type="texte">${echapper(c.valeur)}</p>
        <p class="chiffre__note">${echapper(c.note || '')}</p>
      </div>`).join('');

    $('cron-mention').textContent = `horaires UTC : ${(r.horaires_utc || []).join(' h, ')} h`;

    const libellesEtat = { completed: ['terminé', 'ok'], open: ['ouvert', 'attention'], failed: ['échoué', 'critique'] };
    $('corps-batchs').innerHTML = d.batchs.length
      ? d.batchs.map((b) => {
        const [texte, ton] = libellesEtat[b.status] || [b.status, 'inconnu'];
        return `<tr>
          <td>${echapper(jourLisible(b.business_date_utc))}</td>
          <td><span class="pastille" data-etat="${ton}">${texte}</span></td>
          <td>${heure(b.started_at)}</td>
          <td>${b.finished_at ? heure(b.finished_at) : '—'}</td>
          <td class="num">${b.started_at && b.finished_at ? duree(Math.round((new Date(b.finished_at) - new Date(b.started_at)) / 60000)) : '—'}</td>
          <td class="num" title="${b.sources_attendues ? '' : 'Le passage n’a déclaré aucune source attendue'}">${b.sources_attendues ? b.sources_attendues : '—'}</td>
        </tr>`;
      }).join('')
      : '<tr><td colspan="6" class="vide">Aucun passage enregistré sur la période.</td></tr>';

    const par = d.work_items.par_statut || {};
    const total = d.work_items.total || 0;
    $('cron-items').textContent = total ? `${total} source(s)` : '';
    if (!total) {
      $('cron-repartition').innerHTML = '<p class="vide">Aucune source détaillée pour ce passage.</p>';
      return;
    }
    const entrees = Object.entries(par).sort((a, b) => b[1] - a[1]);
    const tonDe = (s) => (s === 'success' ? 'ok' : (s === 'error' || s === 'failed' ? 'critique' : 'attention'));
    $('cron-repartition').innerHTML = `
      <div class="barre-repartition" role="img" aria-label="${echapper(entrees.map(([s, n]) => `${n} ${s}`).join(', '))}">
        ${entrees.map(([s, n]) => `<span data-etat="${tonDe(s)}" style="width:${(100 * n) / total}%"></span>`).join('')}
      </div>
      <div class="repartition__legende">
        ${entrees.map(([s, n]) => `<span class="pastille" data-etat="${tonDe(s)}">${echapper(s)} · ${n}</span>`).join('')}
      </div>`;
  }

  async function chargerCron() {
    rendreCron(await appeler(`/cron?period=${etat.periode}`));
  }

  // ── Traitements de l'agent ───────────────────────────────────────────────
  //
  // Interface de SUIVI : elle montre ce que l'agent a vu, dit et fait, et
  // n'écrit rien. Les trois règles du fichier s'appliquent ici :
  //  - un journal illisible s'affiche « Non disponible » avec sa raison, jamais
  //    comme zéro ;
  //  - « non démarré » n'est pas une panne : tant que l'agent n'existe pas,
  //    c'est l'état normal, il ne s'affiche donc pas en rouge ;
  //  - tout ce qui vient du journal passe par `echapper`.

  const TYPES_AGENT = {
    alerte_recue: ['Alerte reçue', 'attention'],
    diagnostic: ['Diagnostic', 'inconnu'],
    battement: ['Battement', 'inconnu'],
    proposition: ['Proposition', 'attention'],
    validation: ['Validation', 'ok'],
    action: ['Action', 'ok'],
    resultat: ['Résultat', 'ok']
  };
  // Ce que l'agent PROPOSERAIT, pas une demande en attente (18/12/2026) :
  // « À valider » laissait croire qu'un clic était attendu. En phase 1
  // (observation), l'agent n'agit pas et aucune validation n'existe.
  const PALIERS_AGENT = { 1: 'Il pourrait le faire seul', 2: 'Avec ton accord', 3: 'Toi seul' };
  const ETATS_AGENT = {
    non_demarre: ['Non démarré', 'neutre'],
    actif: ['Actif', 'ok'],
    silencieux: ['Silencieux', 'critique'],
    inconnu: ['Inconnu', 'inconnu']
  };

  function rendreAgent(d) {
    const journal = d.journal || {};
    const agent = d.agent || {};
    const [libelleAgent, tonAgent] = ETATS_AGENT[agent.statut] || [agent.statut || 'Inconnu', 'inconnu'];
    const noteAgent = [agent.diagnostic, agent.dernier_battement ? `Dernier signe : ${depuis(agent.dernier_battement)}` : '']
      .filter(Boolean).join(' ');

    if (!journal.disponible) {
      $('agent-chiffres').innerHTML = `<div class="chiffre" data-ton="inconnu">
          <p class="chiffre__etiquette">Journal de l’agent</p>
          <p class="chiffre__valeur" data-type="texte">Non disponible</p>
          <p class="chiffre__note">${echapper(journal.raison || 'Lecture impossible.')}</p>
        </div>`;
      $('agent-mention').textContent = '';
      $('corps-agent').innerHTML = '<tr><td colspan="4" class="vide">Journal non disponible : aucune valeur n’est affichée plutôt qu’un zéro.</td></tr>';
      return;
    }

    const c = d.comptes || {};
    const jours = d.period_days || etat.periode;
    const sansAction = !(c.action || 0) && !(c.proposition || 0);
    const cartes = [
      { etiquette: 'Agent', valeur: libelleAgent, note: noteAgent, ton: tonAgent },
      { etiquette: 'Alertes reçues', valeur: nombre.format(c.alerte_recue || 0), note: `sur ${jours} jour(s)`, ton: 'neutre' },
      { etiquette: 'Diagnostics', valeur: nombre.format(c.diagnostic || 0), note: 'Ce que l’agent a lu et conclu', ton: 'neutre' },
      {
        etiquette: 'Actions', valeur: nombre.format(c.action || 0),
        note: sansAction ? 'Phase d’observation : l’agent diagnostique, il n’agit pas' : `${nombre.format(c.proposition || 0)} proposition(s)`,
        ton: 'neutre'
      }
    ];
    $('agent-chiffres').innerHTML = cartes.map((x) => `<div class="chiffre" data-ton="${x.ton}">
        <p class="chiffre__etiquette">${echapper(x.etiquette)}</p>
        <p class="chiffre__valeur" data-type="texte">${echapper(x.valeur)}</p>
        <p class="chiffre__note">${echapper(x.note || '')}</p>
      </div>`).join('');

    const evenements = d.evenements || [];
    $('agent-mention').textContent = [
      `${jours} j`,
      `${nombre.format(c.battement || 0)} battement(s) non listé(s)`,
      d.tronque ? `${evenements.length} derniers événements` : ''
    ].filter(Boolean).join(' · ');

    $('corps-agent').innerHTML = evenements.length
      ? evenements.map((e) => {
        const [texte, ton] = TYPES_AGENT[e.type] || [e.type || '?', 'inconnu'];
        const detail = e.detail
          ? `<details class="agent-detail"><summary>Détail${e.detail_tronque ? ' (tronqué)' : ''}</summary><pre>${echapper(e.detail)}</pre></details>`
          : '';
        const cle = e.alert_key ? `<span class="agent-cle">${echapper(e.alert_key)}</span>` : '';
        return `<tr>
          <td title="${echapper(e.created_at || '')}">${heure(e.created_at)}<span class="agent-depuis">${depuis(e.created_at)}</span></td>
          <td><span class="pastille" data-etat="${ton}">${echapper(texte)}</span></td>
          <td>${echapper(e.resume)}${cle}${detail}</td>
          <td>${echapper(PALIERS_AGENT[e.palier] || '—')}</td>
        </tr>`;
      }).join('')
      : '<tr><td colspan="4" class="vide">Aucun événement sur la période.</td></tr>';
  }

  async function chargerAgent() {
    rendreAgent(await appeler(`/agent?period=${etat.periode}`));
  }

  // ── Sources ──────────────────────────────────────────────────────────────

  function rendreTableauSources(donnees) {
    const corps = $('corps-sources');
    const jours = donnees.jours || [];
    if (!donnees.sources.length) {
      corps.innerHTML = '<tr><td colspan="5" class="vide">Aucune source activée lue.</td></tr>';
      return;
    }
    const libelles = { ok: ['à jour', 'ok'], retard: ['en retard', 'attention'], erreur: ['en erreur', 'critique'], bloquee: ['bloquée', 'critique'], jamais: ['jamais collectée', 'critique'], indisponible: ['page indisponible', 'attention'] };
    const rang = { erreur: 0, bloquee: 1, jamais: 2, indisponible: 3, retard: 4, ok: 5 };
    const triees = [...donnees.sources].sort((a, b) => (rang[a.etat] ?? 9) - (rang[b.etat] ?? 9) || a.source_slug.localeCompare(b.source_slug));
    corps.innerHTML = triees.map((s) => {
      const [texte, ton] = libelles[s.etat] || ['inconnu', 'inconnu'];
      const erreur = s.erreur ? `<span class="message-erreur" title="${echapper(s.erreur)}">${echapper(s.erreur)}</span>` : '';
      return `<tr>
        <td><strong>${echapper(s.source_slug)}</strong>${s.ats_type ? `<span class="ligne-source__ats">${echapper(s.ats_type)}</span>` : ''}${erreur}</td>
        <td><span class="pastille" data-etat="${ton}">${texte}</span></td>
        <td class="col-serie">${eticelle(s.etincelle, jours)}</td>
        <td><span title="${s.dernier_succes ? echapper(heure(s.dernier_succes)) : ''}">${s.dernier_succes ? depuis(s.dernier_succes) : '—'}</span></td>
        <td class="num">${valeur(s.total_found)}</td>
      </tr>`;
    }).join('');
  }

  async function chargerCollecte() {
    const donnees = await appeler(`/sources?period=${etat.periode}`);
    rendreTableauSources(donnees);
    $('aide-collecte').textContent =
      `${donnees.verdict.diagnostic} Retard au-delà de ${donnees.verdict.seuils.retard_heures} h, blocage au-delà de ${donnees.verdict.seuils.blocage_heures} h.`;
  }

  // ── Offres ───────────────────────────────────────────────────────────────

  function rendreClassification(d) {
    const c = d.classification;
    const lignes = [
      ['Offres actives', valeur(c.actifs), 'neutre'],
      ['Cœur de cible', `${valeur(c.coeur)} <small>${part(c.part_coeur)}</small>`, 'ok'],
      ['Exclues', valeur(c.exclu), 'neutre'],
      ['À classer', `${valeur(c.a_classer)} <small>${part(c.part_a_classer)}</small>`, c.a_classer ? 'attention' : 'ok'],
      ['Classées', valeur(c.classes), 'neutre'],
      ['Curation en attente', valeur(c.curation_attente), c.curation_attente ? 'attention' : 'ok'],
      ['Cas limites', valeur(c.cas_limites), c.cas_limites ? 'attention' : 'ok'],
      ['Échecs de curation', valeur(c.curation_echec), c.curation_echec ? 'critique' : 'ok']
    ];
    $('bloc-classification').innerHTML =
      `<div class="grille-chiffres">${lignes.map(([k, v, ton]) => `
        <div class="mini-chiffre" data-ton="${ton}">
          <p class="mini-chiffre__etiquette">${echapper(k)}</p>
          <p class="mini-chiffre__valeur">${v}</p>
        </div>`).join('')}</div>` +
      (d.alertes.length
        ? `<ul class="constats">${d.alertes.map((a) => `<li data-gravite="${echapper(a.gravite)}">
            <strong>${echapper(a.titre)}</strong><span>${echapper(a.detail)}</span></li>`).join('')}</ul>`
        : '<p class="vide">Aucune anomalie de classification.</p>');
  }

  function rendreQualite(q) {
    $('corps-champs').innerHTML = q.champs.map((c) => `<tr>
      <td><code>${echapper(c.champ)}</code></td>
      <td class="num">${valeur(c.manquants)}</td>
      <td class="num">${part(c.part)}</td>
    </tr>`).join('');

    const ecart = q.ecart_coeur_publie;
    const lignes = [
      ['Offres publiées', valeur(q.published)],
      ['Liens vérifiés valides', valeur(q.liens.verifies_valides)],
      ['Liens non vérifiés', `${valeur(q.liens.non_verifies)} (${part(q.liens.part_non_verifies)})`],
      ['Écart cœur / publié', ecart.status === 'available' ? valeur(ecart.value) : 'non discriminant']
    ];
    $('detail-qualite').innerHTML = lignes.map(([k, v]) => `<dt>${echapper(k)}</dt><dd>${echapper(v)}</dd>`).join('');
    $('aide-offres').textContent = `${valeur(q.published)} offres publiées — les parts sont calculées sur ce total.`;
  }

  /* Les deux mesures de classification.
     Même échelle temporelle, même gabarit : deux graphiques qui se
     ressemblent mais ne disent pas la même chose. L'un rejoue l'état des
     offres à la fin de chaque journée — reconstitué. L'autre compte les
     décisions de chaque passage — mesuré, exact, et il ne commence qu'à
     l'instrumentation. Le dire est la moitié du travail. */

  // Complète une série sur la grille commune des jours. Un jour absent
  // n'est pas un zéro : c'est un jour sans donnée, et il se distingue.
  function _completerSurJours(serie, jours) {
    const parJour = new Map((serie || []).map((j) => [j.jour, j]));
    if (!jours || !jours.length) return serie || [];
    return jours.map((jour) => parJour.get(jour) || {
      jour,
      passages: 0,
      mesures: 0,
      creees: 0,
      classees: 0,
      non_classees: 0,
      sans_description: 0,
      sans_activite: true,
    });
  }

  // Un repère de dates sous les deux graphiques. Sans lui, deux échelles
  // temporelles différentes rendent la comparaison impossible.
  //
  // Sur un écran étroit, trente dates côte à côte sont illisibles : on
  // n'en montre qu'une sur cinq. La grille ne change pas — les colonnes
  // restent alignées — seule l'étiquette s'espace.
  function rendreDates(jours, zone) {
    if (!zone) return;
    const etroits = window.matchMedia('(max-width: 720px)').matches;
    const pas = etroits ? 7 : 1;
    zone.innerHTML = (jours || []).map((j, i) => {
      const d = new Date(`${j}T12:00:00Z`);
      const numero = Number.isNaN(d.getTime()) ? '' : String(d.getUTCDate());
      if (i % pas !== 0 && i !== (jours || []).length - 1) {
        return '<span aria-hidden="true"></span>';
      }
      return `<span title="${echapper(j)}">${echapper(numero)}</span>`;
    }).join('');
  }

  function rendreHistorique(historique, zone, legende, zoneDates) {
    if (!historique || !historique.length) {
      zone.innerHTML = '<p class="vide">Aucun historique disponible.</p>';
      legende.textContent = '';
      if (zoneDates) zoneDates.innerHTML = '';
      return;
    }
    const max = Math.max(...historique.map((j) => j.creees || 0), 1);
    // L'échelle porte l'unité : sans elle, la hauteur des barres n'a pas
    // de sens. C'est le maximum de la série, pas un maximum théorique.
    zone.innerHTML = `<span class="mesure__echelle" aria-hidden="true">max ${nombre.format(max)}</span>`
      + historique.map((j) => {
        // Un jour sans création n'est pas une barre à zéro : c'est un
        // jour sans activité. La différence se voit — un point, pas une
        // colonne — et surtout pas une barre « 0 % classées ».
        if (j.sans_activite || !j.creees) {
          const titre = `${j.jour} : aucune offre créée`;
          return `<div class="mesure__colonne" data-sans-activite="true" title="${echapper(titre)}"></div>`;
        }
        const crees = j.creees || 0;
        const classees = j.classees || 0;
        const hTotal = Math.max(6, Math.round((crees / max) * 88));
        const hClasse = Math.round((classees / Math.max(crees, 1)) * hTotal);
        const hReste = Math.max(0, hTotal - hClasse);
        const part = j.part_classee === null || j.part_classee === undefined
          ? '—'
          : `${j.part_classee} %`;
        const titre = `${j.jour} : ${classees} classée(s) sur ${crees} créée(s) — ${part}`;
        return `<div class="mesure__colonne" title="${echapper(titre)}">
          ${hReste ? `<span class="mesure__part" data-etat="non-classe" style="height:${hReste}px"></span>` : ''}
          ${hClasse ? `<span class="mesure__part" data-etat="classe" style="height:${hClasse}px"></span>` : ''}
        </div>`;
      }).join('');

    const totalCrees = historique.reduce((s, j) => s + (j.creees || 0), 0);
    const totalClasses = historique.reduce((s, j) => s + (j.classees || 0), 0);
    const part = totalCrees ? Math.round((100 * totalClasses) / totalCrees) : null;
    const sansActivite = historique.filter((j) => j.sans_activite || !j.creees).length;
    legende.innerHTML = `<span>${nombre.format(totalCrees)} créées · ${nombre.format(totalClasses)} classées</span>
      <span class="mesure__cle"><i data-etat="classe"></i>classées<i data-etat="non-classe"></i>non classées</span>
      <span>${part === null ? '—' : `${part} % classées`}</span>
      ${sansActivite ? `<span>${sansActivite} jour(s) sans création</span>` : ''}`;
    rendreDates(historique.map((j) => j.jour), zoneDates);
  }

  /* Mesure par passage : ce que chaque passage a produit. Un jour dont
     les passages ne portent pas de compteur n'est pas mesuré : le point
     le dit, et la légende l'annonce. */
  function rendrePassages(serie, zone, legende, zoneDates) {
    if (!serie || !serie.length) {
      zone.innerHTML = '<p class="vide">Aucune mesure disponible.</p>';
      legende.textContent = '';
      if (zoneDates) zoneDates.innerHTML = '';
      return 0;
    }
    const max = Math.max(...serie.map((j) => j.classees || 0), 1);
    zone.innerHTML = `<span class="mesure__echelle" aria-hidden="true">max ${nombre.format(max)}</span>`
      + serie.map((j) => {
        const nonMesure = j.passages > 0 && j.mesures === 0;
        const titre = nonMesure
          ? `${j.jour} : ${j.passages} passage(s), non mesuré(s)`
          : `${j.jour} : ${j.classees} décision(s) sur ${j.mesures} passage(s) mesuré(s)`;
        const h = Math.max(3, Math.round(((j.classees || 0) / max) * 88));
        return `<div class="mesure__colonne" data-non-mesure="${nonMesure}" title="${echapper(titre)}">
          ${j.classees ? `<span class="mesure__part" data-etat="classe" style="height:${h}px"></span>` : ''}
        </div>`;
      }).join('');

    const nonMesures = serie.filter((j) => j.passages > 0 && j.mesures === 0).length;
    const mesures = serie.filter((j) => j.mesures > 0).length;
    // La légende doit dire ce que CHAQUE signe veut dire. Sans la clé du
    // point « non mesuré », un lecteur prend le point pour une barre à
    // zéro — et la conclusion inverse, « la cascade a tourné et n'a rien
    // décidé », alors que personne ne l'a mesuré.
    legende.innerHTML = `<span>${mesures} jour(s) mesuré(s)</span>
      <span class="mesure__cle"><i data-etat="classe"></i>décisions de classification</span>
      ${nonMesures ? `<span class="mesure__cle"><i data-etat="non-mesure"></i>non mesuré</span>` : ''}`;
    rendreDates(serie.map((j) => j.jour), zoneDates);
    return nonMesures;
  }


  /* Ligne de la classification, dans la vue d'ensemble.
     Le meme gabarit que la ligne du cron : un etat, une phrase, un lien
     vers le detail. La question « la cascade a-t-elle tourne ? » se pose
     des la premiere page — c'est une question de sante du service, et
     elle ne se lisait qu'en ouvrant un onglet ou rien n'y menait. */
  function rendreLigneClassification(etat) {
    const zone = $('ligne-classification');
    if (!etat) { zone.hidden = true; return; }
    zone.hidden = false;
    zone.dataset.etat = etat.statut;

    const libelle = {
      mesuree: 'mesurée',
      non_instrumentee: 'non instrumentée',
      inconnue: 'inconnue',
    }[etat.statut] || etat.statut;

    // L'etat « mesuree » est neutre : il dit que la cascade est
    // mesurable, pas qu'elle va bien. Le detail porte le reste.
    let detail = etat.diagnostic;
    if (etat.statut === 'mesuree' && etat.depuis) {
      detail += ` Mesurée depuis le ${jourLisible(etat.depuis)}.`;
    }
    if (etat.statut === 'non_instrumentee' && etat.jours_non_mesures) {
      detail += ` ${etat.jours_non_mesures} jour(s) sans mesure sur la période.`;
    }

    zone.innerHTML = `
      <span class="ligne-cron__etat">
        <i class="temoin-etat"></i>Classification ${echapper(libelle)}
      </span>
      <span class="ligne-cron__detail">${echapper(detail)}</span>
      <button type="button" class="lien" data-onglet="offres">Détail →</button>`;
  }

  async function chargerOffres() {
    const [qualite, classification] = await Promise.all([
      appeler('/quality'),
      appeler('/classification')
    ]);
    rendreClassification(classification);
    rendreQualite(qualite);
    // Lot D + E : la décomposition par source et l'arbitrage des cas
    // limites. Indépendants des deux appels ci-dessus : leur échec ne
    // doit pas masquer la classification.
    await chargerDecomposition();

    const historique = classification.historique || [];
    const serie = classification.mesure_par_passage || [];

    // Deux graphiques côte à côte ne se comparent que s'ils partagent
    // leurs abscisses. L'API renvoie les deux séries sur la même grille
    // de jours ; si l'une des deux manque, on complète avec des jours
    // vides pour que les colonnes restent alignées.
    const jours = classification.jours || [];
    const historiqueAligne = _completerSurJours(historique, jours);
    const serieAligne = _completerSurJours(serie, jours);

    rendreHistorique(
      historiqueAligne, $('graphique-historique'), $('legende-historique'), $('dates-historique')
    );

    const nonMesures = rendrePassages(
      serieAligne, $('graphique-passages'), $('legende-passages'), $('dates-passages')
    );

    // Le passage mesure exactement, mais seulement depuis
    // l'instrumentation. Les jours qui précèdent ne sont pas « à zéro » :
    // ils sont inconnus, et le dire vaut mieux que le laisser vide.
    const mention = $('mesure-mention');
    const depuis = classification.instrumentation_depuis;
    if (nonMesures) {
      mention.textContent = depuis
        ? `${nonMesures} jour(s) sans mesure — mesurée depuis le ${jourLisible(depuis)}`
        : `${nonMesures} jour(s) sans mesure — la mesure exacte n’a pas encore commencé`;
    } else if (depuis) {
      mention.textContent = `Mesurée depuis le ${jourLisible(depuis)}`;
    } else {
      mention.textContent = 'Aucun passage n’a encore mesuré la classification';
    }

    // L'avertissement n'est pas un détail : les deux graphiques n'ont pas
    // la même portée, et les lire comme s'ils en avaient une revient à
    // confondre une reconstitution avec une mesure.
    const avertissement = $('mesure-avertissement');
    if (avertissement) {
      const portee = depuis
        ? `L’historique est reconstitué et couvre ${historique.length} jour(s). La mesure par passage est exacte, mais ne commence que le ${jourLisible(depuis)} : avant cette date, elle n’est pas « à zéro », elle est inconnue.`
        : `L’historique est reconstitué et couvre ${historique.length} jour(s). La mesure par passage n’a pas encore produit de donnée : elle est non instrumentée, pas nulle.`;
      avertissement.innerHTML = `<span aria-hidden="true">⚠</span><span>${echapper(portee)}</span>`;
      avertissement.hidden = false;
    }
  }

  // ── Blocs indisponibles (indexation, audience) ───────────────────────────

  /* Un état d'indisponibilité qui dit ce qui manque et comment le régler.
     Les trois cas — credential absent, accès refusé, erreur — sont
     distingués par le libellé : « pas encore configuré » et « configuré
     mais refusé » ne se réparent pas de la même façon. */
  function rendreIndisponible(zone, d, complement) {
    const etat = d.etat || 'absent';
    const surtitre = {
      absent: 'Pas encore configuré',
      refuse: 'Accès refusé',
      erreur: 'Erreur',
    }[etat] || 'Non disponible';
    const titre = {
      absent: 'Cette mesure n’a jamais été tentée',
      refuse: 'Google refuse l’accès',
      erreur: 'Google n’a pas répondu',
    }[etat] || 'Cette mesure n’est pas branchée';

    zone.innerHTML = `
      <div class="panneau">
        <div class="absent" data-etat="${echapper(etat)}">
          <p class="surtitre">${echapper(surtitre)}</p>
          <p class="absent__titre">${echapper(titre)}</p>
          <p class="absent__texte">${echapper(d.reason || '')}</p>
          ${d.a_faire && d.a_faire.length ? `<ol class="a-faire">${d.a_faire.map((x) => `<li>${echapper(x)}</li>`).join('')}</ol>` : ''}
        </div>
      </div>
      ${complement || ''}`;
  }

  /* Un petit tableau de faits. Les paires clé/valeur, pas des cartes :
     on lit une liste, on ne les compare pas. */
  function rendreFaits(faits) {
    if (!faits || !faits.length) return '';
    return `<dl class="faits">
      ${faits.map((f) => `<dt>${echapper(f[0])}</dt><dd>${f[2] ? f[1] : echapper(f[1])}</dd>`).join('')}
    </dl>`;
  }

  /* Une barre horizontale de proportion : couverture du sitemap, taux de
     clic. La valeur est écrite à côté — une barre seule se lit mal. */
  function barreProportion(part, libelle, etat) {
    if (part === null || part === undefined) return '';
    const p = Math.max(0, Math.min(100, part));
    return `<div class="proportion" data-etat="${echapper(etat || 'ok')}">
      <div class="proportion__jauge"><span style="width:${p}%"></span></div>
      <span class="proportion__valeur">${echapper(libelle)}</span>
    </div>`;
  }

  /* Un graphique en colonnes, comme ceux de la classification. Deux
     séries superposées : ici les clics dans les impressions, et les
     sessions dans les vues. L'échelle porte l'unité. */
  function rendreColonnes(zone, zoneDates, serie, config) {
    if (!serie || !serie.length) {
      zone.innerHTML = '<p class="vide">Aucune mesure sur la période.</p>';
      if (zoneDates) zoneDates.innerHTML = '';
      return;
    }
    const max = Math.max(...serie.map((j) => config.hauteur(j)), 1);
    zone.innerHTML = `<span class="mesure__echelle" aria-hidden="true">max ${nombre.format(max)}</span>`
      + serie.map((j) => {
        const base = config.hauteur(j);
        const hTotal = Math.max(4, Math.round((base / max) * 88));
        const detail = config.detail(j);
        return `<div class="mesure__colonne" title="${echapper(detail)}">
          <span class="mesure__part" data-etat="${config.etat}" style="height:${hTotal}px"></span>
        </div>`;
      }).join('');
    if (zoneDates) {
      const jours = serie.map((j) => j.jour);
      zoneDates.innerHTML = '';
      rendreDates(jours, zoneDates);
    }
  }

  async function chargerIndexation() {
    const d = await appeler('/indexation');
    const mesure = d.ce_qui_est_mesure || {};
    const sitemap = mesure.sitemap || {};
    const croisement = mesure.croisement || {};

    // La couche sitemap ne dépend d'aucune autorisation Google : elle
    // reste affichable même quand Google refuse l'accès. C'est elle qui
    // donne quelque chose de vrai à lire.
    const faitsSitemap = [];
    if (sitemap.disponible) {
      faitsSitemap.push(['URLs au sitemap', nombre.format(sitemap.urls || 0)]);
      faitsSitemap.push(['Fiches dans le sitemap', nombre.format(sitemap.fiches || 0)]);
      faitsSitemap.push(['Pages statiques', nombre.format(sitemap.pages_statiques || 0)]);
      faitsSitemap.push(['Dernière modification', sitemap.derniere_modification || '—']);
      faitsSitemap.push(['Réponse', `<span class="pastille" data-etat="ok">${sitemap.code}</span>`, true]);
    } else {
      faitsSitemap.push(['Sitemap', `<span class="pastille" data-etat="critique">injoignable</span>`, true]);
    }

    const couverture = croisement.couverture;
    const blocSitemap = `
      <div class="panneau">
        <header class="panneau__tete">
          <h3 class="panneau__titre">Le sitemap, et ce qu’il couvre</h3>
          <span class="panneau__note">Mesuré sur le site, sans Google</span>
        </header>
        ${rendreFaits(faitsSitemap)}
        ${couverture !== null && couverture !== undefined ? `
          <div class="sous-bloc">
            <p class="sous-bloc__titre">Fiches publiées présentes dans le sitemap</p>
            ${barreProportion(couverture, `${nombre.format(croisement.dans_le_sitemap || 0)} sur ${nombre.format(croisement.publications || 0)} — ${couverture} %`, couverture === 100 ? 'ok' : 'attention')}
            ${croisement.hors_sitemap ? `<p class="sous-bloc__alerte">${nombre.format(croisement.hors_sitemap)} fiche(s) publiée(s) absente(s) du sitemap : elles ne sont pas exposées à l'exploration.</p>` : ''}
            ${croisement.orphelines ? `<p class="sous-bloc__alerte">${nombre.format(croisement.orphelines)} URL(s) orpheline(s) : dans le sitemap, sans publication correspondante.</p>` : ''}
          </div>` : ''}
      </div>`;

    // La performance de recherche : les vraies mesures de Google.
    const perf = d.performance;
    const blocPerformance = perf ? `
      <div class="panneau">
        <header class="panneau__tete">
          <h3 class="panneau__titre">Performance de recherche</h3>
          <span class="panneau__note">Search Console</span>
        </header>
        <div class="grille-chiffres">
          <div class="mini-chiffre"><p class="mini-chiffre__etiquette">Impressions</p><p class="mini-chiffre__valeur">${nombre.format(perf.totaux.impressions || 0)}</p></div>
          <div class="mini-chiffre"><p class="mini-chiffre__etiquette">Clics</p><p class="mini-chiffre__valeur">${nombre.format(perf.totaux.clics || 0)}</p></div>
          <div class="mini-chiffre"><p class="mini-chiffre__etiquette">Taux de clic</p><p class="mini-chiffre__valeur">${(perf.totaux.ctr * 100).toFixed(1)} %</p></div>
          <div class="mini-chiffre"><p class="mini-chiffre__etiquette">Position moyenne</p><p class="mini-chiffre__valeur">${(perf.totaux.position || 0).toFixed(1)}</p></div>
        </div>
        <figure class="mesure">
          <figcaption class="mesure__legende"><span>Impressions par jour</span></figcaption>
          <div class="mesure__colonnes" id="graphique-impressions"></div>
          <div class="mesure__dates" id="dates-impressions"></div>
        </figure>
        ${(perf.requetes || []).length ? `
          <div class="sous-bloc">
            <p class="sous-bloc__titre">Requêtes les plus fréquentes</p>
            <dl class="faits">
              ${perf.requetes.slice(0, 8).map((r) => `<dt>${echapper(r.cle)}</dt><dd>${nombre.format(r.clics)} clic(s) · ${nombre.format(r.impressions)} impression(s)</dd>`).join('')}
            </dl>
          </div>` : ''}
      </div>` : '';

    const complement = blocSitemap + blocPerformance;

    if (d.status === 'available') {
      $('bloc-indexation').innerHTML = complement;
      // Le graphique des impressions, après injection du HTML.
      if (perf) {
        rendreColonnes($('graphique-impressions'), $('dates-impressions'),
          (perf.serie || []).map((j) => ({ jour: j.jour, impressions: j.impressions, clics: j.clics })),
          {
            hauteur: (j) => j.impressions,
            etat: 'classe',
            detail: (j) => `${j.jour} : ${nombre.format(j.impressions)} impression(s), ${nombre.format(j.clics)} clic(s)`,
          });
      }
      return;
    }
    rendreIndisponible($('bloc-indexation'), d, complement);
  }

  async function chargerAudience() {
    const d = await appeler('/analytics');
    const mesure = d.ce_qui_est_mesure || {};
    const metriques = d.metriques;

    const complement = `
      <div class="panneau">
        <header class="panneau__tete">
          <h3 class="panneau__titre">Ce que le site envoie déjà</h3>
          <span class="panneau__note">Sans mesure de trafic</span>
        </header>
        ${rendreFaits([
          ['Propriété GA4', mesure.propriete || '—'],
          ['Compte de service', mesure.compte_service || '— (aucun)'],
          ['Événements envoyés', (mesure.evenements || []).join(', ') || '—'],
        ])}
        <p class="sous-bloc__alerte">Le site envoie déjà <code>view_item</code> (consultation d’une fiche) et <code>job_apply_click</code> (clic vers l’annonce). Seule la lecture de GA4 manque pour les afficher ici.</p>
      </div>`;

    if (d.status === 'available' && metriques) {
      $('bloc-audience').innerHTML = `
        <div class="panneau">
          <header class="panneau__tete">
            <h3 class="panneau__titre">Trafic</h3>
            <span class="panneau__note">GA4 — ${echapper(mesure.propriete || '')}</span>
          </header>
          <div class="grille-chiffres">
            <div class="mini-chiffre"><p class="mini-chiffre__etiquette">Vues</p><p class="mini-chiffre__valeur">${nombre.format(metriques.totaux.vues || 0)}</p></div>
            <div class="mini-chiffre"><p class="mini-chiffre__etiquette">Sessions</p><p class="mini-chiffre__valeur">${nombre.format(metriques.totaux.sessions || 0)}</p></div>
            <div class="mini-chiffre"><p class="mini-chiffre__etiquette">Utilisateurs</p><p class="mini-chiffre__valeur">${nombre.format(metriques.totaux.utilisateurs || 0)}</p></div>
            <div class="mini-chiffre"><p class="mini-chiffre__etiquette">Durée moyenne</p><p class="mini-chiffre__valeur">${(metriques.totaux.duree_moyenne || 0).toFixed(0)} s</p></div>
          </div>
          <figure class="mesure">
            <figcaption class="mesure__legende"><span>Vues par jour</span></figcaption>
            <div class="mesure__colonnes" id="graphique-vues"></div>
            <div class="mesure__dates" id="dates-vues"></div>
          </figure>
        </div>
        ${(metriques.pages || []).length ? `
        <div class="panneau">
          <header class="panneau__tete"><h3 class="panneau__titre">Pages les plus consultées</h3></header>
          <dl class="faits">
            ${metriques.pages.slice(0, 10).map((p) => `<dt>${echapper(p.page)}</dt><dd>${nombre.format(p.vues)} vue(s)</dd>`).join('')}
          </dl>
        </div>` : ''}
        ${(metriques.sources || []).length ? `
        <div class="panneau">
          <header class="panneau__tete"><h3 class="panneau__titre">D’où viennent les visiteurs</h3></header>
          <dl class="faits">
            ${metriques.sources.map((s) => `<dt>${echapper(s.source)}</dt><dd>${nombre.format(s.sessions)} session(s)</dd>`).join('')}
          </dl>
        </div>` : ''}`;
      rendreColonnes($('graphique-vues'), $('dates-vues'),
        (metriques.serie || []).map((j) => ({ jour: j.jour, vues: j.vues, sessions: j.sessions })),
        {
          hauteur: (j) => j.vues,
          etat: 'classe',
          detail: (j) => `${j.jour} : ${nombre.format(j.vues)} vue(s), ${nombre.format(j.sessions)} session(s)`,
        });
      return;
    }
    rendreIndisponible($('bloc-audience'), d, complement);
  }

  // ── Lot D — Décomposition par source ────────────────────────────────────

  /* La table « Curation en attente — par source ».
     Une ligne par source, avec la raison pour laquelle les offres
     attendent. Une cellule absente est « — », jamais « 0 » : un zéro
     dirait « mesuré, rien », alors que la donnée n'a pas été mesurée. */
  function rendreDecompCuration(donnees) {
    const corps = $('corps-decomp-curation');
    if (!corps) return;
    if (!donnees || donnees.status === 'unavailable') {
      corps.innerHTML = `<tr><td colspan="5" class="vide">Non disponible — ${echapper((donnees && donnees.reason) || 'la décomposition n’est pas exposée par l’API.')}</td></tr>`;
      return;
    }
    const lignes = donnees.par_source || [];
    if (!lignes.length) {
      corps.innerHTML = '<tr><td colspan="5" class="vide">Aucune offre en attente de curation.</td></tr>';
      return;
    }
    corps.innerHTML = lignes.map((l) => `<tr>
      <td><strong>${echapper(l.source)}</strong></td>
      <td class="num">${valeur(l.total)}</td>
      <td class="num">${valeur(l.sans_description)}</td>
      <td class="num">${valeur(l.avec_description)}</td>
      <td class="explication">${echapper(l.explication || '—')}</td>
    </tr>`).join('');
  }

  /* La table « Cas limites — par source ».
     Probabilité moyenne en pourcentage : `part()` sait dire « — » quand
     elle n'est pas calculable. Les raisons fréquentes sont des motifs de
     revue (`jev_review_reasons`), pas des verdicts. */
  function rendreDecompLimites(donnees) {
    const corps = $('corps-decomp-limites');
    if (!corps) return;
    if (!donnees || donnees.status === 'unavailable') {
      corps.innerHTML = `<tr><td colspan="5" class="vide">Non disponible — ${echapper((donnees && donnees.reason) || 'la décomposition n’est pas exposée par l’API.')}</td></tr>`;
      return;
    }
    const lignes = donnees.par_source || [];
    if (!lignes.length) {
      corps.innerHTML = '<tr><td colspan="5" class="vide">Aucun cas limite enregistré.</td></tr>';
      return;
    }
    corps.innerHTML = lignes.map((l) => `<tr>
      <td><strong>${echapper(l.source)}</strong></td>
      <td class="num">${valeur(l.total)}</td>
      <td class="num">${part(l.probabilite_moyenne)}</td>
      <td>${Object.keys(l.raisons || {}).map((r) => `<code>${echapper(r)}</code>`).join(' ') || '—'}</td>
      <td class="explication">${echapper(l.explication || '—')}</td>
    </tr>`).join('');
  }

  /* Le sous-bloc « Cas limites à arbitrer » (Lot E).
     Chaque offre porte sa description, ses motifs de revue, et deux
     décisions possibles. Un arbitrage déjà pris est marqué, daté, et ses
     boutons sont désactivés : on ne redécide pas sans le vouloir. */
  const DESCRIPTION_MAX = 500;

  function descriptionTronquee(texte) {
    if (!texte) return '<span class="absent--plat">Description absente</span>';
    const t = String(texte);
    if (t.length <= DESCRIPTION_MAX) return echapper(t);
    const debut = echapper(t.slice(0, DESCRIPTION_MAX));
    return `<span class="description-courte">${debut}…</span><span class="description-complete" hidden>${echapper(t)}</span>
      <button type="button" class="lien description-basculer" data-basculer-description="1" aria-expanded="false">Voir plus</button>`;
  }

  function rendreCasLimites() {
    const corps = $('corps-cas-limites');
    if (!corps) return;
    const total = etat.casLimitesTotal;
    const compte = $('compte-cas-limites');
    if (compte) {
      // Le compte dit « — » tant que la liste n'est pas chargée : un 0 ici
      // se lirait comme « aucun cas limite », alors que l'on ne sait pas.
      compte.textContent = typeof total === 'number' ? `${nombre.format(total)} au total` : '—';
    }
    if (!etat.casLimites.length) {
      corps.innerHTML = '<tr><td colspan="6" class="vide">Aucun cas limite à arbitrer.</td></tr>';
      const pag = $('pagination-cas-limites');
      if (pag) pag.innerHTML = '';
      return;
    }
    const debut = (etat.casLimitesPage - 1) * etat.casLimitesParPage;
    const page = etat.casLimites.slice(debut, debut + etat.casLimitesParPage);
    corps.innerHTML = page.map((c) => {
      const decide = c.decision
        ? `<p class="arbitrage__decision" role="status">Décidé le ${echapper(heure(c.decision.date))} par ${echapper(c.decision.par || '—')} — ${c.decision.choix === 'keep' ? 'gardé en cœur' : 'exclu'}${c.decision.commentaire ? ` · « ${echapper(c.decision.commentaire)} »` : ''}</p>`
        : '';
      const motifs = (c.jev_review_reasons || []).map((r) => `<code>${echapper(r)}</code>`).join(' ') || '—';
      return `<tr data-cas-limite="${echapper(c.job_id)}">
        <td><strong>${echapper(c.titre || '—')}</strong></td>
        <td>${echapper(c.source || '—')}</td>
        <td class="num">${part(c.probabilite)}</td>
        <td>${motifs}</td>
        <td class="description">${descriptionTronquee(c.description)}</td>
        <td class="arbitrage">
          ${decide || `
            <div class="arbitrage__boutons" role="group" aria-label="Arbitrage de l’offre ${echapper(c.titre || c.job_id)}">
              <button type="button" class="bouton-arbitrage bouton-arbitrage--garder" data-decision="keep" data-job="${echapper(c.job_id)}">Garder en cœur</button>
              <button type="button" class="bouton-arbitrage bouton-arbitrage--exclure" data-decision="exclude" data-job="${echapper(c.job_id)}">Exclure</button>
            </div>
            <label class="arbitrage__commentaire">
              <span class="visuellement-cache">Commentaire pour ${echapper(c.titre || c.job_id)}</span>
              <textarea rows="2" data-commentaire="${echapper(c.job_id)}" placeholder="Commentaire (facultatif)"></textarea>
            </label>
            <p class="arbitrage__erreur" role="alert" hidden></p>`}
        </td>
      </tr>`;
    }).join('');
    rendrePaginationCasLimites();
  }

  function rendrePaginationCasLimites() {
    const zone = $('pagination-cas-limites');
    if (!zone) return;
    const pages = Math.max(1, Math.ceil(etat.casLimites.length / etat.casLimitesParPage));
    if (pages <= 1) { zone.innerHTML = ''; return; }
    zone.innerHTML = `
      <button type="button" class="lien" data-cas-page="${etat.casLimitesPage - 1}" ${etat.casLimitesPage <= 1 ? 'disabled' : ''}>← Précédent</button>
      <span class="mentions">Page ${etat.casLimitesPage} sur ${pages}</span>
      <button type="button" class="lien" data-cas-page="${etat.casLimitesPage + 1}" ${etat.casLimitesPage >= pages ? 'disabled' : ''}>Suivant →</button>`;
  }

  /* L'arbitrage : un POST vers l'API, et l'état local suit.
     Pendant l'appel, les deux boutons sont désactivés. En cas d'échec,
     l'erreur est dite dans la ligne — pas un bandeau lointain — et les
     boutons reviennent : la décision n'a pas été prise. */
  async function arbitrerCasLimite(jobId, choix, bouton) {
    const ligne = bouton.closest('tr');
    const erreur = ligne && ligne.querySelector('.arbitrage__erreur');
    const boutons = ligne ? [...ligne.querySelectorAll('.bouton-arbitrage')] : [bouton];
    const champ = ligne && ligne.querySelector(`[data-commentaire="${CSS.escape(jobId)}"]`);
    boutons.forEach((b) => { b.disabled = true; });
    if (bouton.dataset.attente !== '1') {
      bouton.dataset.attente = '1';
      bouton.dataset.libelle = bouton.textContent;
      bouton.textContent = '…';
    }
    try {
      await appeler(`/limit-cases/${encodeURIComponent(jobId)}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision: choix, comment: (champ && champ.value) || '' })
      });
      // La réponse de l'API fait foi pour la date et l'auteur.
      const c = etat.casLimites.find((x) => x.job_id === jobId);
      if (c) {
        c.decision = {
          choix,
          date: new Date().toISOString(),
          par: 'session courante',
          commentaire: (champ && champ.value) || ''
        };
      }
      rendreCasLimites();
    } catch (e) {
      boutons.forEach((b) => { b.disabled = false; });
      if (bouton.dataset.libelle) bouton.textContent = bouton.dataset.libelle;
      delete bouton.dataset.attente;
      if (erreur) {
        erreur.hidden = false;
        erreur.textContent = `Arbitrage non enregistré — ${e.message}. La décision n’a pas été prise.`;
      } else {
        bandeau(`Arbitrage non enregistré — ${e.message}`, 'attention');
      }
    }
  }

  async function chargerDecomposition() {
    // Deux appels indépendants : si l'un échoue, l'autre reste affiché.
    // Une réponse absente est dite absente, jamais remplacée par un zéro.
    const resultat = await Promise.allSettled([
      appeler('/classification/decomposition'),
      appeler('/limit-cases')
    ]);
    const [decomp, limites] = resultat;

    if (decomp.status === 'fulfilled') {
      rendreDecompCuration(decomp.value.curation_attente);
      rendreDecompLimites(decomp.value.cas_limites);
    } else {
      const raison = `Non disponible — ${decomp.reason.message}`;
      rendreDecompCuration({ status: 'unavailable', reason: raison });
      rendreDecompLimites({ status: 'unavailable', reason: raison });
    }

    if (limites.status === 'fulfilled') {
      const d = limites.value;
      etat.casLimites = Array.isArray(d.cas_limites) ? d.cas_limites : [];
      etat.casLimitesTotal = typeof d.total === 'number' ? d.total : etat.casLimites.length;
      // Une nouvelle liste repart de la première page : la page 3 d'une
      // liste de deux pages n'a pas de sens.
      etat.casLimitesPage = 1;
      rendreCasLimites();
    } else {
      etat.casLimites = [];
      etat.casLimitesTotal = null;
      rendreCasLimites();
      const corps = $('corps-cas-limites');
      if (corps) {
        corps.innerHTML = `<tr><td colspan="6" class="vide">Non disponible — ${echapper(limites.reason.message)}</td></tr>`;
      }
    }
  }

  // ── Exploitation ─────────────────────────────────────────────────────────

  function rendreExploitation(d) {
    $('corps-sondes').innerHTML = d.probes.map((p) => `<tr>
      <td>${echapper(p.nom)}</td>
      <td><span class="pastille" data-etat="${p.disponible ? 'ok' : 'critique'}">${p.disponible ? 'disponible' : 'injoignable'}</span></td>
      <td class="num">${p.code == null ? '—' : p.code}</td>
      <td class="num">${p.latence_ms == null ? '—' : `${p.latence_ms} ms`}</td>
      <td>${depuis(p.verifie_le)}</td>
    </tr>`).join('');

    const manques = [];
    if (d.sauvegarde.status === 'unavailable') manques.push(`<strong>Sauvegarde</strong> — ${echapper(d.sauvegarde.reason)}.`);
    if (d.couts.status === 'unavailable') manques.push(`<strong>Coûts</strong> — ${echapper(d.couts.reason)}.`);
    $('operations-vide').innerHTML = manques.length
      ? `${manques.join('<br>')}<br><span style="opacity:.75">Ces blocs s’activeront quand la preuve sera exposée par l’API.</span>`
      : 'Sauvegarde et coûts disponibles.';
  }

  async function chargerExploitation() {
    rendreExploitation(await appeler('/operations'));
  }

  // ── Acquittement ─────────────────────────────────────────────────────────

  async function acquitter(cle, bouton) {
    bouton.disabled = true;
    bouton.textContent = '…';
    try {
      await appeler(`/alerts/${encodeURIComponent(cle)}/ack`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({})
      });
      const item = bouton.closest('.alerte');
      if (item) item.dataset.acquittee = 'true';
      bouton.textContent = 'Pris en charge';
    } catch (e) {
      bouton.disabled = false;
      bouton.textContent = 'Réessayer';
      bandeau(`Acquittement non enregistré — ${e.message}`, 'attention');
    }
  }

  // ── Orchestration ────────────────────────────────────────────────────────

  // ── Rapprochements — revue humaine ─────────────────────────────────────

  function rendreAnnonceCote(c, cote) {
    // cote = 'a' | 'b'. Une fiche d'annonce pour la comparaison.
    if (!c || c.introuvable) {
      return '<div class="revue-fiche revue-fiche--absente">Annonce introuvable</div>';
    }
    return `<div class="revue-fiche">
      <h4 class="revue-fiche__titre">${echapper(c.titre || '(sans titre)')}</h4>
      <dl class="revue-fiche__meta">
        <div><dt>Entreprise</dt><dd>${echapper(c.entreprise || '—')}</dd></div>
        <div><dt>Source</dt><dd>${echapper(c.source || '—')} · <code>${echapper(c.source_id || '—')}</code></dd></div>
        <div><dt>Contrat</dt><dd>${echapper(c.contrat || '—')}</dd></div>
        <div><dt>Ville</dt><dd>${echapper(c.ville || '—')}</dd></div>
        <div><dt>Date source</dt><dd>${echapper(c.date_source ? c.date_source.slice(0, 10) : '—')}</dd></div>
        <div><dt>Statut</dt><dd>${echapper(c.statut || '—')} · ${echapper(c.classification || '—')}</dd></div>
      </dl>
      <p class="revue-fiche__desc">${echapper((c.description || '').slice(0, 280))}${c.description_longueur > 280 ? '…' : ''}</p>
      ${c.source_url ? `<a class="lien" href="${echapper(c.source_url)}" target="_blank" rel="noopener">Voir l’annonce source ↗</a>` : ''}
    </div>`;
  }

  function rendrePaire(p) {
    const motifs = Object.keys(p.motifs || {}).map((m) => `<span class="etiquette">${echapper(m)}</span>`).join(' ');
    const decide = (p.statut === 'confirmed' || p.statut === 'rejected');
    const b = decide
      ? `<div class="revue-decision revue-decision--${p.statut === 'confirmed' ? 'ok' : 'ko'}">
           <strong>${p.statut === 'confirmed' ? 'Confirmée' : 'Rejetée'}</strong>
           <span>${echapper(p.decided_by || '')} — ${echapper(p.motif_decision || '')}</span>
         </div>`
      : `<div class="revue-actions">
           <button type="button" class="bouton-principal" data-decider="confirmed" data-id="${p.id}">C’est le même poste</button>
           <button type="button" class="bouton-secondaire" data-decider="rejected" data-id="${p.id}">Annonces distinctes</button>
         </div>`;

    return `<article class="revue-carte" data-carte="${p.id}">
      <header class="revue-carte__tete">
        <span class="revue-score" title="Score de similarité">${(p.score ?? 0).toFixed(2)}</span>
        <div class="revue-motifs">${motifs || '<span class="etiquette">aucun motif</span>'}</div>
        <span class="revue-gen" title="Génération de fraîcheur des preuves">gen ${p.preuves_generation ?? '—'}</span>
      </header>
      <div class="revue-cote">
        ${rendreAnnonceCote(p.a, 'a')}
        <div class="revue-vs" aria-hidden="true">⟷</div>
        ${rendreAnnonceCote(p.b, 'b')}
      </div>
      <footer class="revue-carte__pied">
        ${b}
        <details class="revue-technique">
          <summary>Détail technique</summary>
          <p>révision <code>${p.revision}</code> · preuves <code>${(p.preuves_hash || '').slice(0, 12)}…</code></p>
          <p>ingéré par <code>${echapper(p.auteur || '')}</code> — ${echapper(p.motif || '')}</p>
        </details>
      </footer>
    </article>`;
  }

  async function chargerRapprochements() {
    const liste = $('rapprochements-liste');
    const statut = etat.rapproStatut || 'open';
    let d;
    try {
      d = await appeler(`/rapprochements?statut=${encodeURIComponent(statut)}`);
    } catch (err) {
      if (err.message === 'Session requise') return;
      // Ne jamais laisser le panneau en « Chargement… » : dire ce qui échoue.
      liste.innerHTML = `<div class="absent absent--plat">Impossible de charger les rapprochements — ${echapper(err.message)}</div>`;
      return;
    }
    const comptes = d.comptes || {};
    const resume = $('rapprochements-resume');
    resume.innerHTML = [
      `À examiner : <strong>${comptes.open ?? 0}</strong>`,
      `Confirmés : <strong>${comptes.confirmed ?? 0}</strong>`,
      `Rejetés : <strong>${comptes.rejected ?? 0}</strong>`,
      `À revoir : <strong>${comptes.needs_review ?? 0}</strong>`,
    ].join(' · ');

    if (!d.paires || d.paires.length === 0) {
      liste.innerHTML = '<div class="absent absent--plat">Aucune paire dans cet état.</div>';
      return;
    }
    liste.innerHTML = d.paires.map(rendrePaire).join('');

    // Boutons de décision : appel de la RPC via l'API monitoring.
    liste.querySelectorAll('[data-decider]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const decision = btn.dataset.decider;
        const motif = prompt(
          decision === 'confirmed'
            ? 'Motif de confirmation (ex : même poste, republication) :'
            : 'Motif du rejet (ex : deux postes distincts) :'
        );
        if (motif === null) return;
        if (!motif.trim()) { alert('Un motif est requis.'); return; }
        btn.disabled = true;
        try {
          await appeler(`/rapprochements/${id}/decision`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ decision, auteur: 'revue-dashboard', motif: motif.trim() }),
          });
          await chargerRapprochements();
        } catch (err) {
          if (err.message === 'Session requise') return;
          alert(`Décision non enregistrée — ${err.message}`);
          btn.disabled = false;
        }
      });
    });
  }

  const CHARGEURS = {
    apercu: chargerApercu,
    rapprochements: chargerRapprochements,
    cron: chargerCron,
    agent: chargerAgent,
    collecte: chargerCollecte,
    offres: chargerOffres,
    indexation: chargerIndexation,
    audience: chargerAudience,
    exploitation: chargerExploitation
  };

  /* Un changement d'onglet ne charge que l'onglet demandé.
     L'aperçu garde ses valeurs en mémoire : les refaire calculer à chaque
     clic doublait la latence perçue pour une information déjà affichée.
     Il est rafraîchi par le bouton « Actualiser », par un retour de
     visibilité, ou quand la période change — jamais en doublon. */
  async function chargerTout(options) {
    const forcerApercu = options && options.apercu;
    const numero = ++etat.chargement;
    bandeau('');
    const bouton = $('rafraichir');
    bouton.disabled = true;
    try {
      const onglet = CHARGEURS[etat.onglet] || chargerApercu;
      if (etat.onglet === 'apercu') {
        // L'aperçu EST l'onglet demandé : pas de second appel.
        await onglet();
      } else {
        const promesses = [onglet()];
        if (forcerApercu || !etat.apercuCharge || etat.apercuPeriode !== etat.periode) {
          promesses.push(rafraichirApercu().catch(() => {}));
        }
        await Promise.all(promesses);
        if (numero === etat.chargement) {
          etat.apercuCharge = true;
          etat.apercuPeriode = etat.periode;
        }
      }
    } catch (err) {
      if (err.message === 'Session requise') return;
      if (numero === etat.chargement) {
        bandeau(`Chargement incomplet — ${err.message}. Les valeurs affichées peuvent être anciennes.`, 'attention');
      }
    } finally { bouton.disabled = false; }
  }

  function choisirOnglet(nom) {
    etat.onglet = nom;
    document.querySelectorAll('[role="tab"]').forEach((b) => {
      const actif = b.id === `onglet-${nom}`;
      b.setAttribute('aria-selected', String(actif));
      b.tabIndex = actif ? 0 : -1;
    });
    document.querySelectorAll('[role="tabpanel"]').forEach((p) => { p.hidden = p.id !== `panneau-${nom}`; });
    chargerTout();
  }

  function brancher() {
    document.querySelectorAll('[role="tab"]').forEach((bouton) => {
      bouton.addEventListener('click', () => choisirOnglet(bouton.id.replace('onglet-', '')));
      bouton.addEventListener('keydown', (e) => {
        const onglets = [...document.querySelectorAll('[role="tab"]')];
        const i = onglets.indexOf(bouton);
        let cible = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') cible = onglets[(i + 1) % onglets.length];
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') cible = onglets[(i - 1 + onglets.length) % onglets.length];
        if (cible) { e.preventDefault(); cible.focus(); cible.click(); }
      });
    });

    document.querySelectorAll('#filtre-rapprochements [data-statut]').forEach((b) => {
      b.addEventListener('click', () => {
        etat.rapproStatut = b.dataset.statut;
        document.querySelectorAll('#filtre-rapprochements [data-statut]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        chargerRapprochements();
      });
    });

    document.querySelectorAll('[data-periode]').forEach((b) => {
      b.addEventListener('click', () => {
        etat.periode = Number(b.dataset.periode) || 7;
        document.querySelectorAll('[data-periode]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        // La période change : les valeurs en mémoire ne sont plus les bonnes.
        etat.apercuCharge = false;
        chargerTout({ apercu: true });
      });
    });

    // Le bouton « Actualiser » est le rafraîchissement explicite : il
    // recharge l'onglet courant ET l'aperçu, comme un rechargement de page.
    $('rafraichir').addEventListener('click', () => chargerTout({ apercu: true }));
    $('deconnexion').addEventListener('click', fermerSession);

    // Délégation : les boutons et les liens sont recréés à chaque rendu.
    document.addEventListener('click', (e) => {
      const ack = e.target.closest('[data-ack]');
      if (ack) { acquitter(ack.dataset.ack, ack); return; }
      // Lot E : arbitrage d'un cas limite.
      const arbitrage = e.target.closest('[data-decision]');
      if (arbitrage) {
        arbitrerCasLimite(arbitrage.dataset.job, arbitrage.dataset.decision, arbitrage);
        return;
      }
      // Lot E : « Voir plus » sur une description tronquée.
      const bascule = e.target.closest('[data-basculer-description]');
      if (bascule) {
        const cellule = bascule.closest('td');
        const courte = cellule && cellule.querySelector('.description-courte');
        const complete = cellule && cellule.querySelector('.description-complete');
        if (courte && complete) {
          const ouvert = bascule.getAttribute('aria-expanded') === 'true';
          courte.hidden = !ouvert ? true : false;
          complete.hidden = ouvert;
          bascule.setAttribute('aria-expanded', String(!ouvert));
          bascule.textContent = ouvert ? 'Voir plus' : 'Voir moins';
        }
        return;
      }
      // Lot E : pagination des cas limites. Un choix de lecture, pas une
      // mesure : il ne recharge rien, il découpe la liste en mémoire.
      const page = e.target.closest('[data-cas-page]');
      if (page && !page.disabled) {
        etat.casLimitesPage = Number(page.dataset.casPage) || 1;
        rendreCasLimites();
        return;
      }
      const onglet = e.target.closest('[data-onglet]');
      if (onglet) choisirOnglet(onglet.dataset.onglet);
    });

    const formulaire = $('connexion');
    if (formulaire) formulaire.addEventListener('submit', soumettreConnexion);

    // Revenir à l'onglet après une absence : les valeurs ont pu changer.
    // L'aperçu est repris avec, c'est un retour réel — pas un changement
    // d'onglet.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && etat.sessionValide) chargerTout({ apercu: true });
    });
  }

  async function demarrer() {
    brancher();
    try {
      const s = await appeler('/session');
      basculerConnexion(Boolean(s.authenticated));
      if (s.authenticated) chargerTout({ apercu: true });
    } catch (err) {
      if (err.message !== 'Session requise') {
        bandeau('Le service de monitoring ne répond pas. Réessayez dans un instant.', 'critique');
      }
      basculerConnexion(false);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})();
