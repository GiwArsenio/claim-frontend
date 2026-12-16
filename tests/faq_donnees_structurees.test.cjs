/* ─────────────────────────────────────────────────────────────────────────────
   ACCUEIL — DONNÉES STRUCTURÉES DE LA FAQ (CLAIM-131, 16/12/2026)

   Le bloc JSON-LD « FAQPage » de index.html doit reprendre exactement les
   questions et réponses visibles de la section « Questions fréquentes » :
   même nombre, même ordre, même texte (Google refuse un balisage qui ne
   correspond pas au contenu affiché). Sans navigateur : lecture du fichier.
   ───────────────────────────────────────────────────────────────────────────── */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

const ENTITES = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&rsquo;': '’' };
const texte = (h) => h.replace(/<[^>]+>/g, '')
  .replace(/&[a-z#0-9]+;/gi, (e) => (e in ENTITES ? ENTITES[e] : e))
  .replace(/[\s  ]+/g, ' ').trim();

function faqVisible() {
  return [...html.matchAll(/<details class="faq-question"[^>]*>([\s\S]*?)<\/details>/g)].map((m) => {
    const q = m[1].match(/<summary[^>]*>([\s\S]*?)<\/summary>/)[1];
    const r = m[1].split('</summary>')[1];
    return { q: texte(q), r: texte(r) };
  });
}

function faqStructuree() {
  const blocs = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((m) => JSON.parse(m[1])).filter((d) => d['@type'] === 'FAQPage');
  assert.equal(blocs.length, 1, 'un seul bloc FAQPage');
  return blocs[0].mainEntity.map((e) => {
    assert.equal(e['@type'], 'Question');
    assert.equal(e.acceptedAnswer['@type'], 'Answer');
    return { q: texte(e.name), r: texte(e.acceptedAnswer.text) };
  });
}

test('FAQ — le JSON-LD reprend les questions et réponses visibles, dans l\'ordre', () => {
  const visible = faqVisible();
  assert.equal(visible.length, 10, '10 questions visibles attendues');
  assert.deepEqual(faqStructuree(), visible);
});

test('FAQ — le bloc JSON-LD est dans <head>', () => {
  const tete = html.split('</head>')[0];
  assert.ok(/"@type":\s*"FAQPage"/.test(tete));
});
