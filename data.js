// Données d'exemple, toutes fictives. Deux lots, 60 jours d'historique, toujours identiques.
(function (root) {
  // Ventes et achats fictifs, déduits des rapports. Sert aussi à compléter une sauvegarde plus ancienne.
  function seedFinance(s) {
    const E = typeof module !== 'undefined' ? require('./engine.js') : root.Engine;
    s.ventes = []; s.achats = [];
    for (let d = -58; d < -3; d += 3) for (const l of s.lots) {
      const n = Math.floor(E.vendables(l, s.reports.filter(r => r.d <= d), s.ventes, s.consignes) / 30);
      if (n > 0) s.ventes.push({ id: 'v' + l.id + d, d, lot: l.id, plateaux: n, prix: 2000, client: d % 2 ? 'Grossiste' : 'Boutique du quartier', paye: d < -6 });
    }
    for (let d = -60; d < 0; d += 12) s.achats.push({ id: 'a' + d, d, kg: 2500, prix: d < -30 ? 295 : 305 });
    s.partage.donnees.finance ??= false; // donnée nouvelle : jamais partagée sans accord
    return s;
  }
  // Complète une sauvegarde ou l'exemple avec les champs du cahier des charges consolidé.
  // Un seul chemin pour les deux : les essais déjà faits dans un navigateur restent lisibles.
  function completer(s) {
    if (s.v >= 2) return s;
    s.exploitation = { code: 'EXP-001', nom: 'Exploitation pilote' };
    s.batiments = {};
    s.lots.forEach((l, i) => {
      l.mortsAvant ??= i > 1 ? 0 : Math.round((l.effectifInitial - l.effectifDebut) * .7);
      l.arrivee ??= Math.round(-(l.ageSem - 17) * 7); l.fournisseur ??= 'À renseigner'; l.statut ??= 'actif';
      s.batiments[l.bat] ??= { capacite: Math.ceil(l.effectifInitial * 1.2 / 100) * 100, type: 'Au sol, litière', ventilation: 'Naturelle', eau: 'Forage' };
    });
    s.reports.forEach(r => {
      r.declasses ??= Math.round(r.oeufs * .006); r.sorties ??= { vendues: 0, reformees: r.retires, transferees: 0 }; r.version ??= 1; r.temp ??= null; r.hygro ??= null; r.eauL ??= null; r.litiere ??= 'Sèche';
      r.gravite ??= r.symptomes.length > 1 ? 'Grave' : r.symptomes.length ? 'Légère' : ''; r.recuJour ??= null;
      r.corrections = r.corrections.map(c => c.champs ? c : { qui: c.qui, d: r.d, heure: '', motif: c.motif, champs: [['Valeurs', c.avant, 'corrigées']] });
    });
    const niv = { 'Très urgent': 'Critique', 'Pas pressé': 'Vigilance' };
    s.incidents.forEach(i => { i.urgence = niv[i.urgence] || i.urgence; i.responsable ??= 'Gérant'; });
    s.consignes.forEach(c => { c.lu ??= c.fait || null; c.dose ??= ''; c.voie ??= ''; });
    s.stocks.forEach(k => { k.mouvements ??= []; k.peremption ??= { s1: 45, s2: 21, s3: 300 }[k.id] ?? null; });
    if (!s.stocks.some(k => k.nom === 'Vitamines')) s.stocks.push({ id: 's4', nom: 'Vitamines', unite: 'sachets', qte: 12, seuil: 5, mouvements: [], peremption: 120 });
    s.operations.forEach(o => { o.resp ??= o.type === 'Visite' ? 'Vétérinaire' : 'Animalier'; o.preuve ??= ''; });
    s.seuilsLot ??= Object.fromEntries(s.lots.map(l => [l.id, { ...s.seuils }]));
    s.histoSeuils ??= []; s.suivi ??= {};
    s.partage.finalite ??= 'Suivi du prêt en cours'; s.partage.fin ??= 90;
    s.appareils ??= [{ id: 'p1', nom: 'Téléphone de l’animalier', role: 'Animalier', actif: true }, { id: 'p2', nom: 'Téléphone du gérant', role: 'Gérant', actif: true }];
    s.v = 2;
    return s;
  }
  function seed() {
    let x = 20261; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
    const E = typeof module !== 'undefined' ? require('./engine.js') : root.Engine;
    const lots = [
      { id: 'A', nom: 'Lot A', bat: 'Bâtiment 1', souche: 'Hy-Line Brown', effectifInitial: 1200, effectifDebut: 1194, ageSem: 34 },
      { id: 'B', nom: 'Lot B', bat: 'Bâtiment 2', souche: 'Hy-Line Brown', effectifInitial: 800, effectifDebut: 781, ageSem: 58 }
    ];
    const reports = [];
    for (const l of lots) for (let d = -60; d < 0; d++) {
      if ((l.id === 'B' && (d === -17 || d === -33)) || (l.id === 'A' && d === -33)) continue;
      const n = E.effectif(l, reports, d - 1), no = E.norme(E.age(l, d));
      let taux = no.bas - 2.2 + (rnd() - .5) * 2.4, morts = rnd() < (l.id === 'A' ? .1 : .16) ? 1 : 0, eau = 'Normale', sympt = [], g = 113 + (rnd() - .5) * 4;
      if (l.id === 'B' && d === -2) { taux -= 6.5; morts = 1; g = 105; }
      if (l.id === 'B' && d === -1) { taux -= 10.5; morts = 4; eau = 'En baisse'; sympt = ['Toux', 'Baisse d’activité']; g = 98; }
      const retires = rnd() < .03 ? 1 : 0, oeufs = Math.round((n - morts - retires) * taux / 100);
      const retard = rnd() < .06, min = 5 + Math.floor(rnd() * 50);
      reports.push({ id: l.id + d, lot: l.id, d, morts, cause: morts > 1 ? 'Maladie' : morts ? 'Inconnue' : '', retires, oeufs, casses: Math.round(oeufs * (.008 + rnd() * .012)), aliment: Math.round(n * g / 1000 * 2) / 2, eau, symptomes: sympt, ambiance: 'Normale', interventions: d % 7 === 0 ? ['Nettoyage'] : [], note: l.id === 'B' && d === -1 ? 'Les poules du fond sont regroupées et mangent peu.' : '', photos: [], saisiJour: retard ? d + 1 : d, saisiA: retard ? '07:' + String(min).padStart(2, '0') : '17:' + String(min).padStart(2, '0'), recuJour: retard ? d + 1 : d, recuA: retard ? '07:' + String(min).padStart(2, '0') : '17:' + String(Math.min(59, min + 3)).padStart(2, '0'), auteur: 'Animalier', statut: d === -1 ? 'recu' : 'valide', commentaire: '', corrections: [], duree: 0 });
    }
    return completer(seedFinance({
      v: 1, net: true, lots, reports, attenteEnvoi: [], brouillon: null, sms: [],
      incidents: [{ id: 'i1', lot: 'B', d: -1, heure: '17:20', type: 'Maladie', urgence: 'Urgent', texte: 'Toux chez une dizaine de poules au fond du bâtiment. Elles boivent moins.', photos: [], statut: 'ouvert', via: 'Application', fil: [] }],
      consignes: [
        { id: 'c1', lot: 'A', type: 'Recommandation', texte: 'Vérifier les abreuvoirs matin et soir pendant la chaleur.', d: -4, debut: -4, duree: 0, attente: 0, produit: '', fait: { d: -4, heure: '18:02' } }
      ],
      stocks: [
        { id: 's1', nom: 'Aliment pondeuse', unite: 'kg', qte: 1850, seuil: 1500 },
        { id: 's2', nom: 'Vaccin Newcastle', unite: 'doses', qte: 2000, seuil: 2000 },
        { id: 's3', nom: 'Désinfectant', unite: 'litres', qte: 6, seuil: 10 }
      ],
      operations: [
        { id: 'o1', d: 2, lot: 'A', type: 'Vaccination', texte: 'Rappel Newcastle', fait: false },
        { id: 'o2', d: 5, lot: 'B', type: 'Désinfection', texte: 'Pédiluves et abords', fait: false },
        { id: 'o3', d: 12, lot: 'B', type: 'Déparasitage', texte: 'Contrôle et vermifuge si besoin', fait: false },
        { id: 'o4', d: -6, lot: 'A', type: 'Désinfection', texte: 'Pédiluves et abords', fait: true }
      ],
      visites: [],
      seuils: { ...E.SEUILS },
      utilisateurs: [
        { id: 'u1', nom: 'Compte promoteur', role: 'Promoteur', actif: true }, { id: 'u2', nom: 'Compte gérant', role: 'Gérant', actif: true },
        { id: 'u3', nom: 'Compte animalier', role: 'Animalier', actif: true }, { id: 'u4', nom: 'Compte vétérinaire', role: 'Vétérinaire', actif: true },
        { id: 'u5', nom: 'Compte institution', role: 'Institution', actif: true }
      ],
      partage: { actif: true, jours: 30, donnees: { effectif: true, ponte: true, mortalite: true, regularite: true, evenements: true } },
      audit: [{ d: -20, heure: '09:12', qui: 'Promoteur', quoi: 'Partage activé avec l’institution : 30 jours visibles' }]
    }));
  }
  if (typeof module !== 'undefined') module.exports = Object.assign(seed, { seedFinance, completer }); else Object.assign(root, { seed, seedFinance, completer });
})(this);
