// Lancer : node --test
const test = require('node:test'), a = require('node:assert'), E = require('../engine.js'), seed = require('../data.js');
const L = { id: 'X', effectifInitial: 1010, effectifDebut: 1000, mortsAvant: 10, ageSem: 30, arrivee: -90 };
const r = o => ({ id: 'X' + (o.d ?? 0), lot: 'X', d: 0, morts: 0, retires: 0, oeufs: 900, casses: 0, declasses: 0, aliment: 113, eau: 'Normale', symptomes: [], saisiJour: o.d ?? 0, saisiA: '17:00', ...o });
const R = []; for (let d = -8; d < 0; d++) R.push(r({ d }));
const al = o => E.alertesDuJour(L, [...R, r(o)], 0, {}).map(x => x.type + ':' + x.niveau);
test('mortalité : niveaux et minimum de trois morts', () => {
  a.deepEqual(al({}), []); a.deepEqual(al({ morts: 1 }), ['mortalite:information']); a.deepEqual(al({ morts: 3 }), ['mortalite:urgent']);
  const avecBase = [...R.slice(0, -1), r({ d: -1, morts: 1 }), r({ morts: 4 })];
  a.equal(E.alertesDuJour(L, avecBase, 0, {})[0].niveau, 'critique');
});
test('ponte : vigilance, puis urgent le deuxième jour', () => {
  a.deepEqual(al({ oeufs: 845 }), ['ponte:vigilance']); a.deepEqual(al({ oeufs: 847 }), []);
  a.equal(E.alertesDuJour(L, [...R.slice(0, -1), r({ d: -1, oeufs: 800 }), r({ oeufs: 800 })], 0, {})[0].niveau, 'urgent');
});
test('symptômes, température, déclassés', () => {
  a.deepEqual(al({ symptomes: ['Toux'], gravite: 'Grave' }), ['sante:urgent']); a.deepEqual(al({ temp: 36 }), ['ambiance:vigilance']); a.deepEqual(al({ temp: null }), []);
  a.equal(E.alertesDuJour(L, [...R.map(x => ({ ...x, casses: 9 })), r({ casses: 40 })], 0, {})[0].type, 'declasses');
});
test('une donnée absente ne devient jamais zéro', () => {
  const rs = [...R, r({ oeufs: null, aliment: null })];
  a.equal(E.ponte(L, rs, 0), null); a.equal(E.alimentParPoule(L, rs, 0), null); a.equal(E.ecartes(rs.at(-1)), null); a.deepEqual(al({ oeufs: null }), []);
  a.equal(E.fiabilite([{ ...L, arrivee: 0 }], [], 30).ponctualite, null);
});
test('mortalité cumulée sans les autres sorties', () => { a.equal(E.mortaliteCumulee(L, [r({ morts: 1, retires: 50 })], 0).toFixed(4), (100 * 11 / 1010).toFixed(4)); a.equal(E.effectif(L, [r({ morts: 1, retires: 50 })], 0), 949); });
test('cohérence avant envoi', () => {
  const c = o => E.coherence(L, R, r(o)).map(x => x.type);
  a.deepEqual(c({}), []); a.deepEqual(c({ morts: null }), ['bloquant']); a.ok(c({ oeufs: 1001 }).includes('bloquant')); a.ok(c({ casses: 500, declasses: 401 }).includes('bloquant')); a.deepEqual(c({ oeufs: null }), ['verifier']);
});
test('délai d’attente et œufs vendables', () => {
  const c = [{ lot: 'X', type: 'Traitement', debut: 0, duree: 5, attente: 7, produit: 'P' }];
  a.equal(E.attente(c, 'X', 0).reste, 12); a.equal(E.attente(c, 'X', 11).reste, 1); a.equal(E.attente(c, 'X', 12), null);
  a.equal(E.vendables(L, [r({}), r({ d: -1, oeufs: 300, casses: 5, declasses: 5 })], [{ lot: 'X', plateaux: 2 }], c), 230);
});
test('complétude et ponctualité', () => { const f = E.fiabilite([L], [...R.slice(1), r({ d: -8, oeufs: null })], 10); a.equal(f.attendus, 10); a.equal(f.recus, 8); a.equal(f.complets, 7); a.equal(f.ponctualite, 70); });
test('marge sur aliment', () => { const g = E.finance([{ d: 0, aliment: 10 }], [{ d: 0, plateaux: 3, prix: 2000 }], [{ d: -9, kg: 100, prix: 300 }, { d: -8, kg: 100, prix: 200 }], 7); a.equal(g.marge, 3500); a.equal(g.impayes, 6000); });
test('exemple et ancienne sauvegarde', () => {
  const s = seed(); a.equal(s.v, 2); const al2 = E.alertesDuJour(s.lots[1], s.reports, -1, s.seuilsLot.B).map(x => x.type + ':' + x.niveau);
  a.ok(al2.includes('mortalite:critique')); a.ok(al2.includes('ponte:urgent')); a.ok(al2.includes('sante:urgent'));
  s.lots.forEach(l => a.ok(E.vendables(l, s.reports, s.ventes, s.consignes) >= 0));
  a.equal(seed.completer(JSON.parse(JSON.stringify(s))).v, 2);
});
