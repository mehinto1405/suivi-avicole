// Règles métier du suivi avicole : indicateurs, alertes, cohérence, délai d'attente.
// Aucun accès à la page : ce fichier est testable seul et réutilisable côté serveur.
// Les jours sont des entiers relatifs : 0 = aujourd'hui, -1 = hier.
(function (root) {
  // Hy-Line Brown, décembre 2025 : semaine, ponte basse %, ponte haute %, mortalité cumulée %
  const NORME = [[18,6.7,7,.24],[20,52.5,55,.32],[22,87,91.2,.4],[24,92.4,97,.49],[26,93.6,98.5,.58],[28,93.5,98.4,.67],[30,93.3,98.2,.77],[35,92.7,97.8,1.03],[40,91.9,97.2,1.32],[50,90,95.6,1.99],[60,87.4,93.2,2.83],[70,83.6,89.8,3.86],[80,79.7,86.1,5.13]];
  const SEUILS = { mortPct: 0.08, mortRatio: 2.9, mortMin: 3, ponteRatio: 0.94, tempMin: 15, tempMax: 32, delaiAccuse: 2, heureLimite: '18:00' };
  const NIVEAU = { critique: 0, urgent: 1, vigilance: 2, information: 3 };

  function norme(semaine) {
    const s = Math.max(18, Math.min(80, semaine));
    const i = Math.max(1, NORME.findIndex(r => r[0] >= s));
    const a = NORME[i - 1], b = NORME[i], t = (s - a[0]) / (b[0] - a[0]);
    const mix = k => a[k] + (b[k] - a[k]) * t;
    return { bas: mix(1), haut: mix(2), mortalite: mix(3) };
  }
  const age = (lot, d) => lot.ageSem + d / 7;
  const duLot = (reports, id) => reports.filter(r => r.lot === id);
  const trouve = (reports, id, d) => reports.find(r => r.lot === id && r.d === d);
  // Effectif en fin de journée : jamais ressaisi, toujours déduit.
  const effectif = (lot, reports, d) => duLot(reports, lot.id).filter(r => r.d <= d).reduce((n, r) => n - r.morts - r.retires, lot.effectifDebut);
  // Convention unique : effectif moyen de la journée, entre le matin et le soir.
  const effectifMoyen = (lot, reports, d) => (effectif(lot, reports, d - 1) + effectif(lot, reports, d)) / 2;
  const ponte = (lot, reports, d) => {
    const r = trouve(reports, lot.id, d), n = effectifMoyen(lot, reports, d);
    return r && r.oeufs != null && n > 0 ? 100 * r.oeufs / n : null;
  };
  const alimentParPoule = (lot, reports, d) => {
    const r = trouve(reports, lot.id, d), n = effectifMoyen(lot, reports, d);
    return r && r.aliment != null && n > 0 ? 1000 * r.aliment / n : null;
  };
  // Cassés et déclassés sont deux catégories séparées : un œuf n'est compté qu'une fois.
  const ecartes = r => r && r.oeufs ? 100 * (r.casses + (r.declasses || 0)) / r.oeufs : null;
  // Mortalité seule : les ventes, réformes et transferts n'y entrent pas.
  const mortaliteCumulee = (lot, reports, d) => 100 * duLot(reports, lot.id).filter(r => r.d <= d).reduce((n, r) => n + r.morts, lot.mortsAvant || 0) / lot.effectifInitial;
  const complet = r => r.morts != null && r.oeufs != null && r.aliment != null;
  const moyenne = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  // Moyenne des 7 jours précédents ; null si moins de 4 rapports, trop peu pour comparer.
  function semainePassee(lot, reports, d, f) {
    const xs = [];
    for (let i = d - 7; i < d; i++) { const r = trouve(reports, lot.id, i); if (r) { const v = f(r, i); if (v != null) xs.push(v); } }
    return xs.length >= 4 ? moyenne(xs) : null;
  }
  const enChute = (lot, reports, d, s) => {
    const p = ponte(lot, reports, d), m = semainePassee(lot, reports, d, (r, i) => ponte(lot, reports, i));
    return p != null && m ? { chute: p / m < s.ponteRatio, p, m } : { chute: false, p, m };
  };

  function alertesDuJour(lot, reports, d, seuils) {
    const s = { ...SEUILS, ...seuils }, r = trouve(reports, lot.id, d), out = [];
    if (!r) return out;
    const add = (niveau, type, texte) => out.push({ niveau, type, texte, lot: lot.id, d, cle: r.id + '|' + type });
    const avant = effectif(lot, reports, d - 1), pct = 100 * r.morts / avant;
    const moy = semainePassee(lot, reports, d, x => x.morts);
    const parSeuil = pct > s.mortPct, parRatio = moy > 0 && r.morts / moy > s.mortRatio;
    if (parSeuil || parRatio) {
      const t = `${r.morts} mort${r.morts > 1 ? 's' : ''}, soit ${fr(pct, 2)} % du lot` + (moy != null ? ` (moyenne ${fr(moy, 1)} par jour)` : '');
      if (r.morts < s.mortMin) add('information', 'mortalite', t);
      else add(parSeuil && parRatio ? 'critique' : 'urgent', 'mortalite', t);
    }
    const c = enChute(lot, reports, d, s);
    if (c.chute) {
      const deuxieme = enChute(lot, reports, d - 1, s).chute;
      add(deuxieme ? 'urgent' : 'vigilance', 'ponte', `Ponte à ${fr(c.p, 1)} %, contre ${fr(c.m, 1)} % la semaine passée` + (deuxieme ? ', depuis au moins deux jours' : ''));
    }
    if (r.eau === 'En baisse') add('vigilance', 'eau', "Consommation d'eau en baisse");
    if (r.symptomes.length) add(r.gravite === 'Grave' ? 'urgent' : 'vigilance', 'sante', 'Symptômes : ' + r.symptomes.join(', ').toLowerCase());
    if (r.temp != null && (r.temp < s.tempMin || r.temp > s.tempMax)) add('vigilance', 'ambiance', `Température de ${fr(r.temp)} °C, hors de la plage ${s.tempMin} à ${s.tempMax} °C`);
    const e = ecartes(r), em = semainePassee(lot, reports, d, ecartes);
    if (e > 3 && em && e > 2 * em) add('vigilance', 'declasses', `Œufs cassés ou déclassés : ${fr(e, 1)} %, contre ${fr(em, 1)} % la semaine passée`);
    return out.sort((a, b) => NIVEAU[a.niveau] - NIVEAU[b.niveau]);
  }

  // Contrôles avant envoi : « bloquant » empêche, « verifier » demande un second regard.
  function coherence(lot, reports, r) {
    const out = [], n = effectif(lot, reports, r.d - 1), reste = n - (r.morts || 0) - r.retires;
    const bloque = t => out.push({ type: 'bloquant', texte: t }), verif = t => out.push({ type: 'verifier', texte: t });
    if (r.morts == null) bloque('Indiquez le nombre de poules mortes, même si c’est zéro.');
    if (reste < 0) bloque(`Il n'y a que ${n} poules dans ce lot.`);
    if (r.oeufs > n) bloque(`${r.oeufs} œufs pour ${n} poules : c'est trop. Recomptez les plateaux.`);
    if (r.oeufs == null) verif('Œufs non renseignés : le rapport sera incomplet.');
    else if (r.casses + (r.declasses || 0) > r.oeufs) bloque('Les œufs cassés et déclassés dépassent les œufs ramassés.');
    if (reste > 0 && r.aliment > 0) {
      const g = 1000 * r.aliment / reste;
      if (g < 80 || g > 150) verif(`${Math.round(g)} g d'aliment par poule. D'habitude, c'est entre 80 et 150 g.`);
    }
    if (r.aliment == null) verif('Aliment non renseigné : le rapport sera incomplet.');
    else if (!r.aliment) verif("Aucun aliment donné aujourd'hui ?");
    const hier = trouve(reports, lot.id, r.d - 1);
    if (hier && hier.oeufs && r.oeufs != null && r.oeufs <= n && Math.abs(r.oeufs - hier.oeufs) / hier.oeufs > .15) verif(`Hier, vous avez ramassé ${hier.oeufs} œufs. Aujourd'hui ${r.oeufs}.`);
    if (r.morts >= 5 && r.morts <= n) verif(`Vous confirmez ${r.morts} poules mortes ?`);
    return out;
  }

  // Œufs à écarter de la vente : du premier jour de traitement à la fin du délai d'attente.
  function attente(consignes, lotId, d) {
    const actifs = consignes.filter(c => c.lot === lotId && c.type === 'Traitement' && d >= c.debut && d < c.debut + c.duree + c.attente);
    if (!actifs.length) return null;
    const c = actifs.reduce((a, b) => a.debut + a.duree + a.attente > b.debut + b.duree + b.attente ? a : b);
    return { produit: c.produit, reste: c.debut + c.duree + c.attente - d, fin: c.debut + c.duree + c.attente };
  }

  // Trois mesures séparées : une note unique cacherait laquelle pose problème.
  function fiabilite(lots, reports, jours) {
    let attendus = 0, recus = 0, complets = 0, aLheure = 0, corriges = 0, signales = 0;
    for (const l of lots) for (let d = -jours; d < 0; d++) {
      if (l.arrivee != null && d < l.arrivee) continue; // lot pas encore arrivé
      attendus++;
      const r = trouve(reports, l.id, d);
      if (!r) continue;
      recus++; if (complet(r)) complets++;
      if (complet(r) && r.saisiJour === d && r.saisiA <= SEUILS.heureLimite) aLheure++;
      if (r.corrections && r.corrections.length) corriges++;
      if (r.ecarts) signales++;
    }
    // Aujourd'hui n'est pas encore attendu, mais une correction faite aujourd'hui se voit déjà.
    for (const r of reports) if (r.d === 0) { if (r.corrections && r.corrections.length) corriges++; }
    const p = (a, b) => b ? 100 * a / b : null;
    return { attendus, recus, complets, completude: p(complets, attendus), ponctualite: p(aLheure, attendus), corriges, signales, sansEcart: p(recus - signales, recus) };
  }
  // Œufs vendables encore en stock : ramassés, non cassés, hors délai d'attente, moins les ventes.
  const vendables = (lot, reports, ventes, consignes) => duLot(reports, lot.id).filter(r => !attente(consignes, lot.id, r.d)).reduce((n, r) => n + (r.oeufs || 0) - r.casses - (r.declasses || 0), 0) - ventes.filter(v => v.lot === lot.id).reduce((n, v) => n + v.plateaux * 30, 0);
  // Marge sur aliment : ventes moins aliment consommé, valorisé au prix d'achat moyen.
  // Elle ignore salaires, soins et bâtiments : ce n'est pas un bénéfice.
  function finance(reports, ventes, achats, jours) {
    const dans = x => x.d > -jours && x.d <= 0, som = (xs, f) => xs.reduce((n, x) => n + f(x), 0);
    const kg = som(achats, a => a.kg), prixKg = kg ? som(achats, a => a.kg * a.prix) / kg : null;
    const v = ventes.filter(dans), ca = som(v, x => x.plateaux * x.prix), conso = som(reports.filter(dans), r => r.aliment);
    return { ca, plateaux: som(v, x => x.plateaux), prixKg, conso, coutAliment: prixKg == null ? null : conso * prixKg, marge: prixKg == null ? null : ca - conso * prixKg, impayes: som(ventes.filter(x => !x.paye), x => x.plateaux * x.prix) };
  }
  const fr = (x, n = 0) => x == null ? '–' : x.toLocaleString('fr-FR', { minimumFractionDigits: n, maximumFractionDigits: n });
  const api = { NORME, SEUILS, NIVEAU, norme, age, trouve, effectif, effectifMoyen, ponte, alimentParPoule, ecartes, mortaliteCumulee, complet, moyenne, semainePassee, alertesDuJour, coherence, attente, fiabilite, vendables, finance, fr };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);
