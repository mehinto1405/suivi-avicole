{
const E = window.Engine, fr = E.fr, $ = s => document.querySelector(s), CLE = 'suivi-avicole-v1';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ROLES = ['Animalier', 'Gérant', 'Vétérinaire', 'Promoteur', 'Institution'];
const ONGLETS = {
  Animalier: ['Accueil', 'Incident', 'Consignes', 'Historique'],
  Gérant: ['Rapports', 'Alertes', 'Incidents', 'Tâches', 'Lots', 'Stocks', 'Ventes et achats'],
  Vétérinaire: ['Cas à traiter', 'Alertes', 'Rapports', 'Courbes', 'Prophylaxie', 'Visites', 'Seuils'],
  Promoteur: ['Tableau de bord', 'Alertes', 'Rapports', 'Santé', 'Finances', 'Partage', 'Utilisateurs', 'Journal'],
  Institution: ['Synthèse', 'Rapports périodiques']
};
// Le gérant a deux supports : l'application sur le terrain, le site web au bureau.
const TERRAIN = ['Rapports', 'Alertes', 'Incidents', 'Tâches'];
const SUPPORT = { Animalier: 'Application', Gérant: 'Application et site', Vétérinaire: 'Site web', Promoteur: 'Site web', Institution: 'Site web' };
const CODE = '1234', APPAREIL = { Animalier: 'p1', Gérant: 'p2' };
const ferme = () => ({ etape: 'bureau', compte: '', saisie: '' });
const dlg = $('#dlg'), bulle = $('#toast');
let S, telechargement = null;
const ui = { role: 'Animalier', tab: {}, lot: 'B', jours: 30, incident: null, support: 'web', essais: {}, tel: { Animalier: ferme(), Gérant: ferme() } };
try { S = JSON.parse(localStorage.getItem(CLE)); } catch { S = null; }
if (!S || !(S.v <= 2)) S = seed();
if (!S.ventes) seedFinance(S);
completer(S);
const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(S)); } catch { dire('Mémoire du navigateur pleine : les dernières photos ne seront pas gardées.'); } };

// --- dates et petits outils
const jour = d => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + d); return t; };
const dCourt = d => jour(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const dLong = d => d === 0 ? "aujourd'hui" : d === -1 ? 'hier' : d === 1 ? 'demain' : jour(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const heure = () => new Date().toTimeString().slice(0, 5);
const uid = () => Date.now().toString(36) + Math.floor(Math.random() * 1e4);
const lot = id => S.lots.find(l => l.id === id);
const vus = () => S.reports.filter(r => r.recuJour != null);            // ce que le serveur connaît
const incVus = () => S.incidents.filter(i => !i.local);
const audit = (qui, quoi) => S.audit.unshift({ d: 0, heure: heure(), qui, quoi });
let tToast; const dire = t => { const e = bulle; (dlg.open ? dlg : document.body).append(e); e.textContent = t; e.classList.add('on'); clearTimeout(tToast); tToast = setTimeout(() => e.classList.remove('on'), 3800); };
const pluriel = (n, m) => n + ' ' + m + (n > 1 ? 's' : '');
const plateaux = n => `${Math.floor(n / 30)} plateaux et ${n % 30} œufs`;
const jourRef = (l, rs) => { for (let d = 0; d > -8; d--) if (E.trouve(rs, l.id, d)) return d; return null; };
const actifs = () => S.lots.filter(l => l.statut === 'actif');
const alertesLot = (l, rs, d) => E.alertesDuJour(l, rs, d, S.seuilsLot[l.id]);
const alertes = (rs, depuis = -1) => actifs().flatMap(l => { const o = []; for (let d = depuis; d <= 0; d++) o.push(...alertesLot(l, rs, d)); return o; }).sort((a, b) => b.d - a.d || E.NIVEAU[a.niveau] - E.NIVEAU[b.niveau]);
const majeure = a => E.NIVEAU[a.niveau] <= 1, utile = a => a.niveau !== 'information';
const manquants = () => actifs().filter(l => !E.trouve(vus(), l.id, 0));
const etq = (t, c = '') => `<span class="et ${c}">${esc(t)}</span>`;
const coulN = { critique: 'r', urgent: 'r', vigilance: 'j', information: '' }, nomN = { critique: 'Critique', urgent: 'Urgent', vigilance: 'Vigilance', information: 'Information' };
const nr = (v, f = x => x) => v == null ? 'Non renseigné' : f(v);
const qte = k => k.mouvements.reduce((n, m) => n + m.q, k.qte);
// Un mouvement de stock s'ajoute, il n'écrase jamais une valeur.
const mouvement = (k, type, q, motif, qui) => k.mouvements.unshift({ d: 0, heure: heure(), type, q, motif, qui });
const partageOuvert = () => S.partage.actif && S.partage.fin >= 0;
const imgs = p => p.length ? `<div class="photos">${p.map(u => /^data:image\/jpeg;base64,[\w+/=]+$/.test(u) ? `<img src="${u}" alt="Photo jointe">` : '').join('')}</div>` : '';
const opts = (xs, v) => xs.map(x => { const [k, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`; }).join('');
const b = (act, a, txt, c = '') => `<button data-act="${act}" data-a="${esc(a)}" class="${c}">${txt}</button>`;
const choixLot = () => `<select id="f-lot" data-ch="lot" aria-label="Lot">${opts(S.lots.map(l => [l.id, l.nom + ', ' + l.bat]), ui.lot)}</select>`;
const choixJours = (m = 60) => `<select id="f-jours" data-ch="jours" aria-label="Période">${opts([['7', '7 jours'], ['30', '30 jours'], ['60', '60 jours']].filter(x => +x[0] <= m), String(Math.min(ui.jours, m)))}</select>`;
const chart = (c, l, j, bas) => `<div class="chart ${bas ? 'bas' : ''}" data-c="${c}" data-lot="${l}" data-j="${j}"></div>`;
const titre = (h, p, act = '') => `<div class="titre"><div><h2>${h}</h2><p class="p">${p}</p></div><div class="act">${act}</div></div>`;
const vide = t => `<p class="p">${t}</p>`;

// --- synchronisation
function envoyer(x) { if (S.net) { x.recuJour = 0; x.recuA = heure(); } else x.recuJour = null; }
const file = () => [
  ...S.reports.filter(r => r.recuJour == null || r.attente).map(r => `Rapport ${lot(r.lot).nom}, ${dLong(r.d)}${r.attente ? ' (corrigé)' : ''}`),
  ...S.incidents.filter(i => i.local || i.photosEnAttente).map(i => i.local ? `Incident ${lot(i.lot).nom}` : `Photos de l’incident ${lot(i.lot).nom}`),
  ...S.consignes.filter(c => c.faitLocal).map(c => `Suivi de consigne ${lot(c.lot).nom}`)];
const enAttente = () => file().length;
function synchroniser() {
  const n = enAttente();
  S.reports.filter(r => r.recuJour == null).forEach(r => { r.recuJour = 0; r.recuA = heure(); });
  S.reports.filter(r => r.attente).forEach(r => { const v = r.attente; delete r.attente; reviser(r, v.vals, v.qui, v.motif); r.recuJour = 0; r.recuA = heure(); r.statut = 'recu'; r.retour = ''; });
  S.incidents.forEach(i => { delete i.local; delete i.photosEnAttente; });
  S.consignes.forEach(c => { delete c.faitLocal; delete c.pasRecue; });
  S.reports.forEach(r => delete r.retourPasRecu);
  if (n) { audit('Système', pluriel(n, 'élément') + ' reçu' + (n > 1 ? 's' : '') + ' après une coupure'); }
  dire(n ? pluriel(n, 'élément') + ' envoyé' + (n > 1 ? 's' : '') + '. Rien n’a été perdu.' : 'Connexion rétablie.');
}

// Toute correction crée une version : ancienne valeur, nouvelle valeur, motif, auteur, heure.
const NOMS = { morts: 'Morts', retires: 'Sorties', oeufs: 'Œufs', casses: 'Cassés', declasses: 'Déclassés', aliment: 'Aliment, kg', eau: 'Eau', gravite: 'Gravité' };
function reviser(r, vals, qui, motif) {
  const champs = Object.keys(NOMS).filter(k => k in vals && vals[k] !== r[k]).map(k => [NOMS[k], nr(r[k]), nr(vals[k])]);
  if ('aliment' in vals && vals.aliment !== r.aliment) mouvement(S.stocks[0], 'Ajustement', (r.aliment || 0) - (vals.aliment || 0), 'Rapport corrigé', qui);
  Object.assign(r, vals); r.version++; r.corrections.push({ qui, d: 0, heure: heure(), motif, champs });
  audit(qui, `Correction ${lot(r.lot).nom}, ${dCourt(r.d)}, version ${r.version} : ${champs.map(c => c[0].toLowerCase() + ' ' + c[1] + ' → ' + c[2]).join(', ') || 'sans changement de valeur'}. Motif : ${motif}`);
}

// --- animalier
const POULE = `<svg class="poule" viewBox="0 0 360 150" aria-hidden="true"><path fill="#f7b916" d="M0 0h360v150H0z"/><circle cx="292" cy="44" r="26" fill="#ffe08a"/><path d="M0 112q90-26 190-8t170-10v56H0z" fill="#1f7a45"/><path d="M0 128q110-18 210-4t150-6v32H0z" fill="#17452b"/><path d="M112 124c-40-2-60-34-52-70 14 12 26 16 44 14 22-3 30-20 38-34 6-11 26-12 32 2 5 12 0 22 1 36 3 32-20 54-63 52z" fill="#a4482a"/><path d="M96 78c22-2 44 6 48 22-18 14-46 12-58-4z" fill="#7d331c"/><path d="M146 26c-2-10 8-12 10-6 2-8 12-6 11 2 8-2 9 8 4 11z" fill="#c62a22"/><path d="M174 42l16 5-15 6z" fill="#f2d27a"/><path d="M168 52c8 2 8 14 1 15-6-2-6-10-1-15z" fill="#c62a22"/><circle cx="162" cy="40" r="3.4" fill="#1d1208"/><path d="M106 122v14m-7 0h14M128 120v14m-7 0h14" stroke="#f2d27a" stroke-width="4" fill="none"/><ellipse cx="226" cy="130" rx="13" ry="10" fill="#f3dcc0"/><ellipse cx="250" cy="133" rx="13" ry="10" fill="#e6c49e"/></svg>`;
const IC = { Accueil: 'M4 11l8-7 8 7v9H4z', Incident: 'M12 4l9 16H3zM12 10v4m0 3v0.5', Consignes: 'M6 4h12v16H6zM9 9h6M9 13h6', Historique: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2', Rapports: 'M6 4h12v16H6zM9 9h6M9 13h6', Alertes: 'M6 17v-6a6 6 0 0112 0v6l2 1H4zM10 21h4', Incidents: 'M12 4l9 16H3zM12 10v4m0 3v0.5', Tâches: 'M4 12l5 5L20 6' };
const LIRE = {
  0: 'Combien de poules sont mortes aujourd’hui ? Appuyez sur plus ou sur moins.', 1: 'Combien de plateaux d’œufs avez-vous ramassés ? Comptez aussi les œufs cassés.',
  2: 'Combien de sacs d’aliment avez-vous donnés ? Est-ce que les poules boivent comme d’habitude ?', 3: 'Avez-vous vu des poules malades ? Appuyez sur ce que vous avez vu.', 4: 'Relisez, puis appuyez sur Envoyer.'
};
const cpt = (k, v, lab, pas = 1) => `<label for="c-${k}">${lab}</label><div class="cpt"><button data-act="moins" data-a="${k}|${pas}" aria-label="Moins : ${lab}">−</button><input id="c-${k}" data-num="${k}" inputmode="decimal" placeholder="?" value="${v ?? ''}"><button data-act="plus" data-a="${k}|${pas}" aria-label="Plus : ${lab}">+</button></div>`;
const puces = (k, xs, v) => `<div class="choix">${xs.map(x => `<button data-act="puce" data-a="${k}|${x}" aria-pressed="${Array.isArray(v) ? v.includes(x) : v === x}">${x}</button>`).join('')}</div>`;
const total = (a, b, k) => a == null && b == null ? null : (a || 0) * k + (b || 0);
const depuisBrouillon = w => ({ lot: w.lot, d: w.d, morts: w.morts, sorties: { vendues: w.vendues, reformees: w.reformees, transferees: w.transferees }, retires: w.vendues + w.reformees + w.transferees, oeufs: total(w.plateaux, w.unites, 30), casses: w.casses, declasses: w.declasses, aliment: total(w.sacs, w.kg, 50), eau: w.eau, eauL: w.eauL, temp: w.temp, hygro: w.hygro, ambiance: w.ambiance, litiere: w.litiere, symptomes: w.symptomes, gravite: w.symptomes.length ? w.gravite : '', cause: w.morts ? w.cause || 'Inconnue' : '', interventions: w.interventions, note: w.note.trim(), photos: w.photos });
const NOUV = (l, auteur, d = 0) => ({ lot: l, auteur, d, etape: 0, debut: Date.now(), morts: null, cause: '', vendues: 0, reformees: 0, transferees: 0, plateaux: null, unites: null, casses: 0, declasses: 0, sacs: null, kg: null, eau: 'Normale', eauL: null, temp: null, hygro: null, ambiance: 'Normale', litiere: 'Sèche', symptomes: [], gravite: 'Légère', interventions: [], note: '', photos: [] });
const NULS = ['morts', 'plateaux', 'unites', 'sacs', 'kg', 'eauL', 'temp', 'hygro'];
const REPRISE = r => ({ ...NOUV(r.lot, 'Animalier', r.d), corrige: r.id, morts: r.morts, cause: r.cause, ...r.sorties, plateaux: r.oeufs == null ? null : Math.floor(r.oeufs / 30), unites: r.oeufs == null ? null : r.oeufs % 30, casses: r.casses, declasses: r.declasses, sacs: r.aliment == null ? null : Math.floor(r.aliment / 50), kg: r.aliment == null ? null : r.aliment % 50, eau: r.eau, eauL: r.eauL, temp: r.temp, hygro: r.hygro, ambiance: r.ambiance, litiere: r.litiere, symptomes: [...r.symptomes], gravite: r.gravite || 'Légère', interventions: [...r.interventions], note: r.note, photos: [...r.photos] });
const mesure = (k, v, t) => `<label for="c-${k}">${t}<input id="c-${k}" data-num="${k}" inputmode="decimal" placeholder="Si vous avez l’appareil" value="${v ?? ''}"></label>`;
function assistant() {
  const w = S.brouillon, l = lot(w.lot), r = depuisBrouillon(w), ctr = E.coherence(l, S.reports.filter(x => x.id !== w.corrige), r), bloc = ctr.some(c => c.type === 'bloquant');
  const n = E.effectif(l, S.reports, w.d - 1), jourJ = w.d ? ' (' + dLong(w.d) + ')' : '';
  const pages = [
    () => `<h3>Mortalité, ${l.nom}${jourJ}</h3><p class="p">${n} poules le matin.</p>${w.morts == null ? b('zero', 'morts', 'Aucune mort', 'gros') : ''}${cpt('morts', w.morts, 'Poules mortes')}${w.morts ? '<label>Cause possible, selon vous</label>' + puces('cause', ['Maladie', 'Chaleur', 'Prédateur', 'Accident', 'Inconnue'], w.cause) : ''}<details ${r.retires ? 'open' : ''}><summary>Poules sorties du lot</summary><br>${cpt('vendues', w.vendues, 'Vendues')}${cpt('reformees', w.reformees, 'Réformées')}${cpt('transferees', w.transferees, 'Transférées')}</details><p><b>Il reste ${n - (w.morts || 0) - r.retires} poules.</b> <span class="p">Calcul automatique.</span></p>`,
    () => `<h3>Œufs ramassés</h3>${cpt('plateaux', w.plateaux, 'Plateaux de 30')}${cpt('unites', w.unites, 'Œufs en plus')}<p><b>Total : ${nr(r.oeufs, x => x + ' œufs')}</b></p>${cpt('casses', w.casses, 'Dont cassés ou fissurés')}${cpt('declasses', w.declasses, 'Dont sales ou déformés')}<p class="p">Comptez chaque œuf une seule fois.</p>`,
    () => `<h3>Aliment, eau, bâtiment</h3>${cpt('sacs', w.sacs, 'Sacs de 50 kg')}${cpt('kg', w.kg, 'Kilos en plus', 5)}<p><b>Total : ${nr(r.aliment, x => fr(x) + ' kg')}</b></p><label>Les poules boivent</label>${puces('eau', ['Normale', 'En baisse', 'En hausse'], w.eau)}<label>Air du bâtiment</label>${puces('ambiance', ['Normale', 'Trop chaud', 'Trop froid', 'Mal ventilé'], w.ambiance)}<label>Litière</label>${puces('litiere', ['Sèche', 'Humide', 'Sale'], w.litiere)}<details ${w.temp ?? w.hygro ?? w.eauL ? 'open' : ''}><summary>Ajouter des mesures</summary><br>${mesure('temp', w.temp, 'Température, en °C')}${mesure('hygro', w.hygro, 'Humidité de l’air, en %')}${mesure('eauL', w.eauL, 'Eau bue, en litres')}</details>`,
    () => `<h3>Santé et travaux</h3><label>Ce que vous avez vu</label>${puces('symptomes', ['Toux', 'Diarrhée', 'Plumage abîmé', 'Boiterie', 'Abattement', 'Mange peu'], w.symptomes)}${w.symptomes.length ? '<label>C’est</label>' + puces('gravite', ['Légère', 'Grave'], w.gravite).replace('>Légère<', '>Léger<') : '<p class="p">Rien de spécial ? Continuez.</p>'}<label>Travaux faits</label>${puces('interventions', ['Vaccin', 'Traitement', 'Nettoyage', 'Désinfection'], w.interventions)}${imgs(w.photos)}<div class="fichier">Ajouter une photo<input id="ph-r" type="file" accept="image/*" data-photo="rapport" aria-label="Ajouter une photo"></div>`,
    () => `<h3>Vérifier et envoyer</h3>${ctr.map(c => `<div class="avis ${c.type === 'bloquant' ? 'r' : ''}">${esc(c.texte)}</div>`).join('')}<table><tbody>${[['Poules mortes', nr(w.morts) + (w.morts ? ', ' + r.cause.toLowerCase() : '')], ['Sorties', r.retires], ['Œufs', nr(r.oeufs, x => x + ', dont ' + (w.casses + w.declasses) + ' écartés')], ['Aliment', nr(r.aliment, x => fr(x) + ' kg')], ['Eau', w.eau + (w.eauL == null ? '' : ', ' + fr(w.eauL) + ' L')], ['Signes de maladie', w.symptomes.join(', ') || 'Aucun']].map(x => `<tr><td>${x[0]}</td><td class="n"><b>${esc(x[1])}</b></td></tr>`).join('')}</tbody></table><label style="margin-top:14px" for="note">Note, si besoin<textarea id="note" rows="2" data-txt="note">${esc(w.note)}</textarea></label>`
  ];
  return `<div class="act" style="justify-content:space-between;margin-bottom:10px">${b('fermer', '', 'Fermer')}${b('lire', w.etape, 'Écouter')}</div><div class="prog" aria-label="Étape ${w.etape + 1} sur 5">${pages.map((_, i) => `<i class="${i <= w.etape ? 'ok' : ''}"></i>`).join('')}</div>${pages[w.etape]()}<div class="pied">${w.etape ? b('etape', -1, 'Retour') : '<span></span>'}${w.etape < 4 ? b('etape', 1, 'Continuer', 'jaune') : `<button class="plein" data-act="envoyer" ${bloc ? 'disabled' : ''}>${ctr.length && !bloc ? 'Oui, envoyer' : 'Envoyer'}</button>`}</div>`;
}
const attentes = d => S.lots.map(l => ({ l, a: E.attente(S.consignes.filter(c => !c.pasRecue || ui.role !== 'Animalier'), l.id, d) })).filter(x => x.a);
const avisAttente = () => attentes(0).map(({ l, a }) => `<div class="avis r"><p><b>${l.nom} : œufs à écarter de la vente</b></p><p>Traitement ${esc(a.produit)}. Encore ${pluriel(a.reste, 'jour')}, reprise ${dLong(a.fin)}.</p></div>`).join('');
const ANIM = {
  Accueil() {
    if (S.brouillon && S.brouillon.ouvert && S.brouillon.auteur === 'Animalier') return assistant();
    if (ui.envoye) { const e = ui.envoye; return `<p class="recu">${S.net ? 'Rapport envoyé.' : 'Rapport gardé dans le téléphone. Il partira tout seul au retour du réseau.'}</p><p>Rempli en ${e.duree < 60 ? pluriel(e.duree, 'seconde') : Math.floor(e.duree / 60) + ' min ' + e.duree % 60 + ' s'}.</p>${e.al.filter(utile).map(a => `<div class="avis ${coulN[a.niveau]}">${esc(a.texte)}</div>`).join('')}${e.al.some(a => a.niveau === 'critique') ? '<div class="avis r"><b>Appelez directement le vétérinaire.</b><p>N’attendez pas une réponse dans l’application. Numéro à renseigner par l’exploitation.</p></div>' : ''}${e.al.some(majeure) ? `<div class="avis"><b>En attendant le vétérinaire</b><p>Isolez les poules malades. Lavez-vous les mains et les bottes. Ne laissez entrer personne.</p></div>${S.net ? '' : b('sms', 'r', 'Prévenir par SMS', 'jaune gros')}` : ''}${b('retour', '', 'Retour à l’accueil', 'plein gros')}`; }
    const cs = S.consignes.filter(c => !c.fait && !c.pasRecue);
    return POULE + avisAttente() + S.reports.filter(r => r.statut === 'a_corriger' && !r.attente && !r.retourPasRecu).map(r => `<div class="avis r"><b>${lot(r.lot).nom}, ${dLong(r.d)} : à corriger</b><p>${esc(r.retour)}</p>${b('corriger', r.id, 'Corriger', 'plein')}</div>`).join('') + actifs().map(l => { const r = E.trouve(S.reports, l.id, 0), br = S.brouillon && S.brouillon.auteur === 'Animalier' && S.brouillon.lot === l.id; return `<div class="lotc"><h4>${l.nom}, ${l.bat}</h4><span class="p">${E.effectif(l, S.reports, 0)} poules</span>${r ? `<p style="margin:8px 0 0">${r.recuJour == null ? etq('En attente de réseau', 'j') : etq('Reçu à ' + r.recuA, 'v')}</p>` : b('rapport', l.id, br ? 'Reprendre le rapport' : 'Remplir le rapport', 'jaune')}${!E.trouve(S.reports, l.id, -1) && l.arrivee < 0 ? b('rattrape', l.id, 'Rattraper hier', '') : ''}</div>`; }).join('') + (cs.length ? `<div class="avis v"><b>${pluriel(cs.length, 'consigne')} à faire</b></div>${b('tab', 'Consignes', 'Voir les consignes', 'gros')}` : '') + b('tab', 'Incident', 'Signaler un problème', 'gros');
  },
  Incident() {
    const i = ui.inc ??= { lot: 'B', type: 'Maladie', urgence: 'Urgent', texte: '', photos: [] };
    return `<h3>Signaler un problème</h3><label>Lot</label>${puces('inc.lot', actifs().map(l => l.id), i.lot)}<label>Problème</label>${puces('inc.type', ['Maladie', 'Mortalité', 'Coupure d’eau', 'Coupure électrique', 'Panne', 'Prédateur', 'Vol', 'Autre'], i.type)}<label>C'est</label>${puces('inc.urgence', ['Critique', 'Urgent', 'Vigilance'], i.urgence).replace('>Critique<', '>Danger immédiat<').replace('>Vigilance<', '>À vérifier<')}${i.urgence === 'Critique' ? '<div class="avis r">Appelez aussi le vétérinaire ou le gérant. Ne comptez pas seulement sur l’application.</div>' : ''}<label for="inc-t">Que se passe-t-il ?<textarea id="inc-t" rows="3" data-inc="texte">${esc(i.texte)}</textarea></label>${imgs(i.photos)}<div class="fichier" style="margin-bottom:12px">Ajouter une photo<input id="ph-i" type="file" accept="image/*" data-photo="incident" aria-label="Ajouter une photo"></div>${b('incident', '', 'Envoyer', 'plein gros')}${S.net ? '' : '<p class="p">Sans réseau : un SMS prérempli sera proposé si c’est urgent.</p>'}`;
  },
  Consignes() {
    const cs = S.consignes.filter(c => !c.pasRecue).sort((a, c) => !!a.fait - !!c.fait || c.d - a.d);
    return `<h3>Consignes du vétérinaire</h3>${cs.map(c => `<div class="lotc"><h4>${lot(c.lot).nom} : ${c.type.toLowerCase()}</h4><p>${esc(c.texte)}</p>${c.type === 'Traitement' ? `<p><b>${esc([c.produit, c.dose, c.voie].filter(Boolean).join(', '))}</b>, ${pluriel(c.duree, 'jour')}. Œufs à écarter jusqu’au ${dCourt(c.debut + c.duree + c.attente - 1)} inclus.</p>` : ''}${c.difficulte ? `<p class="avis">Difficulté signalée : ${esc(c.difficulte)}</p>` : ''}<div class="act">${b('dire', c.id, 'Écouter')}${c.fait ? etq('Fait ' + dLong(c.fait.d) + ' à ' + c.fait.heure, 'v') : (c.lu ? '' : b('lu', c.id, 'J’ai lu')) + b('fait', c.id, 'C’est fait') + (c.difficulte ? '' : b('souci', c.id, 'Je n’y arrive pas'))}</div></div>`).join('') || vide('Aucune consigne pour le moment.')}`;
  },
  Historique() {
    const rs = S.reports.filter(r => r.d > -15).sort((a, c) => c.d - a.d || a.lot.localeCompare(c.lot));
    const q = file();
    return `<h3>État des envois</h3>${q.map(x => `<div class="lig"><div>${esc(x)}</div>${etq(S.syncEchec && !S.net ? 'Échec, nouvel essai prévu' : 'En attente', 'j')}</div>`).join('') || '<p>Tout est synchronisé.</p>'}${q.length ? b('sync', '', 'Synchroniser maintenant', 'gros') : ''}<h3 style="margin-top:18px">Mes rapports</h3>${rs.map(r => `<div class="lig"><div><b>${lot(r.lot).nom}, ${dLong(r.d)}</b><p class="p">${nr(r.oeufs, x => x + ' œufs')}, ${pluriel(r.morts, 'mort')}</p></div>${r.statut === 'a_corriger' && !r.attente && !r.retourPasRecu ? etq('À corriger', 'r') : r.recuJour == null || r.attente ? etq('En attente', 'j') : r.statut === 'valide' ? etq('Validé', 'v') : etq('Reçu')}</div>`).join('')}`;
  }
};
// --- ouverture de l'application : écran du téléphone, chargement, profil, code
const tel = () => ui.tel[ui.role], bloque = () => !S.appareils.find(p => p.id === APPAREIL[ui.role]).actif;
const surTel = () => ui.role === 'Animalier' || (ui.role === 'Gérant' && ui.support === 'tel');
const dessin = (d, t = 24) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${d}"/></svg>`;
const LOGO = POULE.replace('class="poule" viewBox="0 0 360 150"', 'class="logo" viewBox="66 2 146 146"');
const OUVERTURE = {
  bureau: () => `<div class="bureau"><div><b class="grand">${heure()}</b><span>${new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</span></div><button class="appli" data-act="lancer" data-a="">${LOGO}Suivi avicole</button></div>`,
  charge: () => `<div class="charge">${LOGO}<b>Suivi avicole</b><span role="status">Ouverture…</span></div>`,
  profil: () => `<div class="corps" id="corps"><h3 class="recu">Qui êtes-vous ?</h3><p>Choisissez votre profil sur ce téléphone.</p>${S.utilisateurs.filter(u => APPAREIL[u.role]).map(u => `<button class="profil" data-act="profil" data-a="${esc(u.id)}" ${u.actif ? '' : 'disabled'}><i aria-hidden="true">${u.role[0]}</i><span><b>${esc(u.nom)}</b><small>${u.actif ? u.role : 'Compte suspendu'}</small></span></button>`).join('')}<p class="p">Vétérinaire, promoteur et institution passent par le site web.</p></div>`,
  code() {
    const t = tel(), u = S.utilisateurs.find(x => x.id === t.compte), essais = ui.essais[t.compte] || 0, fin = essais >= 5;
    return `<div class="corps code" id="corps"><div>${b('profils', '', 'Changer de profil')}</div><h3 class="recu">${esc(u.nom)}</h3><p>${fin ? 'Code bloqué après 5 erreurs.' : 'Entrez votre code à 4 chiffres.'}</p><div class="points" role="status" aria-label="${pluriel(t.saisie.length, 'chiffre')} sur 4">${[0, 1, 2, 3].map(i => `<i class="${i < t.saisie.length ? 'ok' : ''}"></i>`).join('')}</div>${fin ? `<p class="avis r">Le gérant doit confirmer que c’est bien vous.</p>${b('debloque', '', 'Simuler l’accord du gérant', 'plein')}` : `${essais ? `<p class="erreur" role="alert">Code incorrect. ${pluriel(5 - essais, 'essai')} avant blocage.</p>` : ''}<p class="p">Code de démonstration : ${CODE}</p><div class="pave">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => b('chiffre', n, n)).join('')}<span></span>${b('chiffre', 0, 0)}<button data-act="efface" data-a="" aria-label="Effacer">${dessin('M9 5h12v14H9l-6-7zM12 9l5 6M17 9l-5 6')}</button></div>`}</div>`;
  }
};
const REVOQUE = `<div class="corps"><p class="recu">Cet appareil a été révoqué</p><p>Le promoteur a bloqué ce téléphone. Les données déjà reçues restent sur le serveur. Connectez-vous depuis un autre appareil autorisé.</p></div>`;
const cadre = (reseau, contenu, c = '') => `<div class="tel"><div class="ecran ${c}"><div class="etat"><span id="horloge">${heure()}</span><span>${reseau}</span></div>${contenu}</div></div>`;
const barre = onglets => `<nav class="bar" aria-label="Application">${onglets.map(o => `<button data-act="tab" data-a="${o}" ${o === onglet() ? 'aria-current="page"' : ''}>${dessin(IC[o])}${o}</button>`).join('')}</nav>`;
const PARCOURS = [['bureau', 'Ouvrir l’application', 'L’icône est sur l’écran du téléphone.'], ['profil', 'Choisir son profil', 'Chacun a son compte : chaque saisie garde le nom de son auteur.'], ['code', 'Entrer son code', 'Le code marche aussi sans réseau. Cinq erreurs bloquent l’accès.'], ['ouvert', 'Arriver à l’accueil', 'L’application ouvre les écrans prévus pour ce profil.']];
function vueOuverture() {
  const t = tel(), e = t.etape === 'charge' ? 'bureau' : t.etape, rang = PARCOURS.findIndex(x => x[0] === e), ko = bloque() && t.etape !== 'bureau' && t.etape !== 'charge';
  return `<div class="terrain">${cadre(ui.role === 'Gérant' || S.net ? '4G' : 'Pas de réseau', ko ? REVOQUE : OUVERTURE[t.etape](), !ko && /bureau|charge/.test(t.etape) ? 'fond' : '')}<section><h2>L’ouverture de l’application</h2><p>Une seule application Android, pour l’animalier et le gérant. Touchez l’icône dans le téléphone pour commencer.</p><ol class="parcours">${PARCOURS.map(([k, h, p], i) => `<li class="${i < rang ? 'fait' : ''}" ${i === rang ? 'aria-current="step"' : ''}><b>${h}</b><p>${p}</p></li>`).join('')}</ol>${ko ? '' : b('passer', '', 'Passer l’ouverture')}<p class="p" style="margin-top:12px">Démonstration : aucun vrai compte, n’entrez pas de code personnel.</p></section></div>`;
}
const vueGerantTel = () => `<div class="terrain">${cadre('4G', `<div class="sync"><span>Gérant, connecté</span>${b('quitter', '', 'Quitter')}</div><div class="corps" id="corps">${onglet() === 'Rapports' ? rapportsTel() : VUES['Gérant/' + onglet()]()}</div>${barre(TERRAIN)}`)}<section><h2>Le gérant sur le terrain</h2><p>Dans l’application, il traite ce qui presse près des bâtiments. Le reste se fait mieux sur un grand écran.</p><div class="pan"><table><thead><tr><th>Application</th><th>Site web</th></tr></thead><tbody><tr><td>Valider ou retourner un rapport</td><td>Tout ce que fait l’application</td></tr><tr><td>Traiter une alerte</td><td>Lots et bâtiments</td></tr><tr><td>Suivre un incident</td><td>Stocks</td></tr><tr><td>Clore une tâche</td><td>Ventes, achats et exports</td></tr></tbody></table></div>${b('support', 'web', 'Voir le site web du gérant')}</section></div>`;
function rapportsTel() {
  if (S.brouillon && S.brouillon.ouvert && S.brouillon.auteur === 'Gérant') return assistant();
  const av = vus().filter(r => r.statut === 'recu').length;
  return `<h3 class="recu">${av ? pluriel(av, 'rapport') + ' à valider' : 'Tout est validé'}</h3>${manquants().map(l => `<div class="avis"><b>${l.nom} : rapport du jour non reçu</b><div class="act" style="margin-top:8px">${b('relance', l.id, 'Relancer')}${b('remplacer', l.id, 'Saisir à sa place')}</div></div>`).join('')}${recents(7).map(r => `<button class="ligne" data-act="voir" data-a="${esc(r.id)}"><span><b>${lot(r.lot).nom}, ${dLong(r.d)}</b><small>${nr(r.oeufs, x => x + ' œufs')}, ${pluriel(r.morts, 'mort')}</small></span>${r.statut === 'valide' ? etq('Validé', 'v') : r.statut === 'a_corriger' ? etq('Retourné', 'r') : etq('À valider', 'j')}</button>`).join('')}`;
}
const bandeau = () => ui.role === 'Animalier' ? '' : ui.role === 'Gérant' ? `<div class="support"><div class="choix" role="group" aria-label="Support du gérant">${[['web', 'Au bureau : site web'], ['tel', 'Sur le terrain : application']].map(([k, t]) => `<button data-act="support" data-a="${k}" aria-pressed="${ui.support === k}">${t}</button>`).join('')}</div></div>` : `<p class="support p">${ui.role === 'Institution' ? 'Site web uniquement, en lecture seule.' : 'Site web, sur téléphone ou ordinateur. Les alertes critiques arriveront aussi par SMS.'}</p>`;
function vueAnimalier() {
  const att = enAttente(), recus = alertes(vus(), 0), vet = S.consignes.filter(c => c.pasRecue).length;
  return `<div class="terrain">${cadre(S.net ? '4G' : 'Pas de réseau', `<div class="sync ${S.net && !att ? '' : 'off'}"><span>${att ? pluriel(att, 'élément') + ' en attente d’envoi' : S.net ? 'Tout est envoyé' : 'Hors ligne : vous pouvez continuer'}</span>${b('quitter', '', 'Quitter')}</div><div class="corps" id="corps">${ANIM[onglet()]()}</div>${barre(ONGLETS.Animalier)}`)}
  <section><h2>${S.net ? 'Ce que les autres reçoivent' : 'Les autres ne voient encore rien'}</h2><p>${S.net ? 'Remplissez un rapport dans le téléphone. Coupez le réseau en haut de page pour essayer la saisie hors ligne.' : 'Le téléphone garde tout. Rétablissez le réseau : l’envoi se fait seul, avec l’heure de saisie d’origine.'}</p>
  <div class="pan"><h3>Rapports du jour</h3>${actifs().map(l => { const r = E.trouve(vus(), l.id, 0); return `<div class="lig"><div><b>${l.nom}</b><p class="p">${r ? `Saisi à ${r.saisiA}, reçu à ${r.recuA}` : 'Le serveur ne sait pas s’il est rempli : il affiche « non reçu ».'}</p></div>${r ? etq('Reçu', 'v') : etq('Non reçu', 'j')}</div>`; }).join('')}</div>
  <div class="pan"><h3>Alertes parties aujourd'hui</h3>${recus.map(a => `<div class="lig"><div>${lot(a.lot).nom} : ${esc(a.texte)}</div>${etq(nomN[a.niveau], coulN[a.niveau])}</div>`).join('') || vide('Aucune alerte tirée des rapports du jour.')}${S.sms.map(m => `<div class="lig"><div><b>SMS ${dLong(m.d)} à ${m.heure}</b><p class="p">${esc(m.texte)}</p></div>${etq('Sans internet', 'j')}</div>`).join('')}${vet ? `<p class="p">${pluriel(vet, 'consigne')} du vétérinaire en attente du réseau.</p>` : ''}</div></section></div>`;
}

// --- vues web
const kpi = (v, t, mal) => `<div><b class="${mal ? 'mal' : ''}${v === 'Non renseigné' ? ' nr' : ''}">${v}</b><span>${t}</span></div>`;
const FORMULES = `<details class="formules"><summary>Comment ces chiffres sont calculés</summary><div class="scroll"><table><tbody>${[['Taux de ponte', 'Œufs ramassés ÷ effectif moyen de la journée × 100'], ['Mortalité du jour', 'Morts du jour ÷ poules présentes le matin × 100. À confirmer avec le vétérinaire.'], ['Mortalité cumulée', 'Morts du lot ÷ effectif à l’arrivée × 100. Ventes, réformes et transferts exclus.'], ['Aliment par poule', 'Aliment distribué ÷ effectif moyen de la journée'], ['Œufs écartés', '(Cassés ou fissurés + sales ou déformés) ÷ œufs ramassés × 100'], ['Donnée absente', 'Affichée « Non renseigné », jamais comptée comme zéro']].map(x => `<tr><td><b>${x[0]}</b></td><td>${x[1]}</td></tr>`).join('')}</tbody></table></div></details>`;
function indicateurs(l, rs, o = {}) {
  const d = jourRef(l, rs); if (d == null) return vide('Aucun rapport reçu cette semaine : indicateurs non calculables.');
  const r = E.trouve(rs, l.id, d), n = E.effectif(l, rs, d), p = E.ponte(l, rs, d), no = E.norme(E.age(l, d)), pc = x => fr(x, 1) + ' %';
  return `<div class="kpis">${o.effectif === false ? '' : kpi(fr(n), 'poules, sur ' + fr(l.effectifInitial) + ' au départ')}${o.ponte === false ? '' : kpi(nr(p, pc), 'de ponte ' + dLong(d) + ', souche : ' + fr(no.bas) + ' à ' + fr(no.haut) + ' %', p != null && p < no.bas - 6)}${o.mortalite === false ? '' : kpi(fr(r.morts), (r.morts > 1 ? 'morts ' : 'mort ') + dLong(d) + ', mortalité cumulée ' + pc(E.mortaliteCumulee(l, rs, d)), r.morts >= 3)}${o.sobre ? '' : kpi(nr(E.alimentParPoule(l, rs, d), x => fr(x) + ' g'), 'd’aliment par poule') + kpi(nr(E.ecartes(r), pc), 'd’œufs écartés')}</div>${FORMULES}`;
}
const courbes = (l, j, o = {}) => `${o.ponte === false ? '' : `<div class="pan"><h3>Taux de ponte, en %</h3><p class="p">Ligne : ${l.nom}. Bande claire : norme de la souche à cet âge. Coupure : rapport absent.</p>${chart('ponte', l.id, j)}</div>`}${o.mortalite === false ? '' : `<div class="pan"><h3>Poules mortes par jour</h3>${chart('mort', l.id, j, 1)}</div>`}`;
const DEST = { critique: 'vétérinaire, gérant, promoteur', urgent: 'vétérinaire, gérant', vigilance: 'gérant, promoteur', information: 'application' };
const suivi = a => S.suivi[a.cle] || { accuses: [] };
function sansReponse(a) {
  const u = suivi(a); if (!majeure(a) || u.accuses.length || u.clos) return false;
  if (a.d < 0) return true;
  const r = S.reports.find(x => x.id === a.cle.split('|')[0]), min = t => +t.slice(0, 2) * 60 + +t.slice(3);
  return min(heure()) - min(r.recuA) > S.seuilsLot[a.lot].delaiAccuse * 60;
}
const etatAlerte = a => { const u = suivi(a), t = u.tache && S.operations.find(o => o.id === u.tache); return u.clos ? `Close par ${u.clos.qui.toLowerCase()}, ${dLong(u.clos.d)} : ${esc(u.clos.preuve)}` : t ? `Action confiée : ${esc(t.resp.toLowerCase())}, pour ${dLong(t.d)}` : u.accuses.length ? 'Reçue par ' + u.accuses.map(x => x.qui.toLowerCase() + ' à ' + x.heure).join(', ') : sansReponse(a) ? '<b>Sans réponse : transmise au promoteur</b>' : 'En attente d’accusé de réception'; };
const ligneAlerte = (a, agir) => { const u = suivi(a); return `<div class="lig"><div><b>${lot(a.lot).nom}, ${dLong(a.d)}</b><p>${esc(a.texte)}</p>${agir == null ? '' : `<p class="p">Pour : ${DEST[a.niveau]}. ${etatAlerte(a)}</p>`}</div>${etq(nomN[a.niveau], coulN[a.niveau])}${agir && !u.clos ? `<div class="act">${u.accuses.some(x => x.qui === ui.role) ? '' : b('accuse', a.cle, 'J’ai vu')}${u.tache || ui.role === 'Promoteur' ? '' : b('action', a.cle, 'Confier une action', 'plein')}${ui.role === 'Promoteur' ? '' : b('clorealerte', a.cle, 'Clore')}</div>` : ''}</div>`; };
const listeAlertes = (rs, dep = -1) => alertes(rs, dep).filter(utile).map(a => ligneAlerte(a)).join('') || vide('Aucune alerte.');
const vueAlertes = () => { const al = alertes(vus(), -7).filter(utile), ou = al.filter(a => !suivi(a).clos), fe = al.filter(a => suivi(a).clos), sr = ou.filter(sansReponse).length; return titre(ou.length ? pluriel(ou.length, 'alerte').replace('alertes', 'alertes ouvertes').replace(/alerte$/, 'alerte ouverte') : 'Aucune alerte ouverte', sr ? `${pluriel(sr, 'alerte')} grave${sr > 1 ? 's' : ''} sans réponse, transmise${sr > 1 ? 's' : ''} au promoteur.` : 'Sept derniers jours.') + `<div class="pan">${ou.map(a => ligneAlerte(a, true)).join('') || vide('Tout est traité.')}</div>` + (fe.length ? `<h3>Alertes closes</h3><div class="pan">${fe.map(a => ligneAlerte(a, true)).join('')}</div>` : ''); };
const TYPES_INC = { ouvert: ['À traiter', 'r'], repondu: ['Réponse donnée', 'j'], clos: ['Clos', 'v'] };
const filInc = i => `<p>${esc(i.texte) || 'Sans description.'}</p>${imgs(i.photosEnAttente ? [] : i.photos)}${i.photosEnAttente && i.photos.length ? '<p class="p">Photo en attente du réseau.</p>' : ''}${i.fil.map(f => `<div class="avis v"><b>${esc(f.qui)}, ${dLong(f.d)} à ${f.heure} : ${esc(f.type.toLowerCase())}</b><p>${esc(f.texte)}</p></div>`).join('')}`;
const carteInc = (i, act = '') => `<div class="pan"><div class="lig"><div><h3 style="margin:0">${lot(i.lot).nom} : ${esc(i.type.toLowerCase())}</h3><p class="p">${dLong(i.d)} à ${i.heure}, par ${i.via}. Responsable : ${i.responsable.toLowerCase()}.</p></div>${etq(i.urgence, i.urgence === 'Vigilance' ? 'j' : 'r')}${etq(...TYPES_INC[i.statut])}</div>${filInc(i)}<div class="act">${act}</div></div>`;
const ORDRE = { ouvert: 0, repondu: 1, clos: 2 };
const triInc = () => incVus().sort((a, c) => ORDRE[a.statut] - ORDRE[c.statut] || c.d - a.d || c.heure.localeCompare(a.heure));
function tableRapports(rs, avecAction) {
  return `<div class="scroll"><table><thead><tr><th>Jour</th><th>Lot</th><th class="n">Morts</th><th class="n">Œufs</th><th class="n">Ponte</th><th class="n">Aliment</th><th>Saisi / reçu</th><th>État</th>${avecAction ? '<th></th>' : ''}</tr></thead><tbody>${rs.map(r => `<tr><td>${dCourt(r.d)}</td><td>${r.lot}</td><td class="n">${r.morts}</td><td class="n">${r.oeufs ?? '–'}</td><td class="n">${E.ponte(lot(r.lot), vus(), r.d) == null ? '–' : fr(E.ponte(lot(r.lot), vus(), r.d), 1) + ' %'}</td><td class="n">${r.aliment == null ? '–' : fr(r.aliment) + ' kg'}</td><td>${r.saisiA} / ${r.recuJour > r.d ? dCourt(r.recuJour) + ' ' : ''}${r.recuA}${r.saisiJour > r.d ? '<br>' + etq('En retard', 'j') : ''}</td><td>${r.statut === 'valide' ? etq('Validé', 'v') : r.statut === 'a_corriger' ? etq('Retourné', 'r') : etq('À valider', 'j')}${E.complet(r) ? '' : '<br><small>Incomplet</small>'}${r.version > 1 ? `<br><small>Version ${r.version}</small>` : ''}</td>${avecAction ? `<td>${b('voir', r.id, 'Ouvrir')}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}
const recents = n => vus().filter(r => r.d > -n).sort((a, c) => c.d - a.d || a.lot.localeCompare(c.lot));
const taches = peut => `<div class="pan">${S.operations.slice().sort((a, c) => a.fait - c.fait || a.d - c.d).map(o => `<div class="lig"><div><b>${esc(o.type)}, ${lot(o.lot).nom}</b><p>${esc(o.texte)}</p><p class="p">${esc(o.resp)}, ${dLong(o.d)}${o.preuve ? '. Fait : ' + esc(o.preuve) : ''}</p></div>${o.fait ? etq('Fait', 'v') : o.d < 0 ? etq('En retard', 'r') : o.d === 0 ? etq('Aujourd’hui', 'j') : o.d <= 3 ? etq('Dans ' + pluriel(o.d, 'jour'), 'j') : etq('Prévu')}${!o.fait && peut ? b('opfait', o.id, 'Marquer fait') : ''}</div>`).join('')}</div>`;
const fcfa = n => n == null ? '–' : fr(n) + ' FCFA';
const kpiFin = (f, inst) => `<div class="kpis">${kpi(fcfa(f.ca), 'de ventes, ' + pluriel(f.plateaux, 'plateau').replace(/us$/, 'ux'))}${kpi(fcfa(f.coutAliment), 'd’aliment consommé')}${kpi(fcfa(f.marge), 'de marge sur aliment', f.marge < 0)}${inst ? '' : kpi(fcfa(f.impayes), 'encore à encaisser, toutes dates')}</div><p class="p">${inst ? '' : 'Ajout décidé pour la v1, à confirmer par écrit : le cahier des charges consolidé le prévoit en V2. '}Marge avant salaires, soins, bâtiments et remboursement. Aliment compté à ${fr(f.prixKg)} FCFA le kilo, prix d’achat moyen.</p>`;
const vueFinances = peut => {
  const f = E.finance(vus(), S.ventes, S.achats, ui.jours), ops = [...S.ventes.map(v => ({ ...v, v: 1 })), ...S.achats].filter(o => o.d > -ui.jours).sort((a, c) => c.d - a.d);
  return titre('Ventes et achats', 'Tous les lots, sur ' + ui.jours + ' jours.', choixJours() + (peut ? b('achat', '', 'Noter un achat') + b('vente', '', 'Noter une vente', 'plein') : '')) + avisAttente() + kpiFin(f) + `<div class="pan">${S.lots.map(l => `<div class="lig"><div><b>${esc(l.nom)}</b></div><span>${pluriel(Math.max(0, Math.floor(E.vendables(l, vus(), S.ventes, S.consignes) / 30)), 'plateau').replace(/us$/, 'ux')} à vendre</span></div>`).join('')}</div><div class="pan">${ops.map(o => o.v ? `<div class="lig"><div><b>Vente, ${lot(o.lot).nom}, ${dLong(o.d)}</b><p>${o.plateaux} plateaux à ${fcfa(o.prix)}, ${esc(o.client)}</p></div><b>${fcfa(o.plateaux * o.prix)}</b>${o.paye ? etq('Payé', 'v') : etq('À encaisser', 'j')}${!o.paye && peut ? b('paye', o.id, 'Marquer payé') : ''}</div>` : `<div class="lig"><div><b>Achat d’aliment, ${dLong(o.d)}</b><p>${fr(o.kg)} kg à ${fcfa(o.prix)} le kilo</p></div><b>−${fcfa(o.kg * o.prix)}</b></div>`).join('') || vide('Aucune opération sur la période.')}</div>`;
};
// Seuls les événements de ponte et de mortalité autorisés vont au bailleur, jamais les symptômes.
const evenements = dep => { const o = S.partage.donnees; return alertes(vus(), dep).filter(a => majeure(a) && ((a.type === 'mortalite' && o.mortalite) || (a.type === 'ponte' && o.ponte))); };
const VUES = {
  'Gérant/Ventes et achats': () => vueFinances(true),
  'Promoteur/Finances': () => vueFinances(false),
  'Gérant/Alertes': vueAlertes, 'Vétérinaire/Alertes': vueAlertes, 'Promoteur/Alertes': vueAlertes,
  'Vétérinaire/Rapports': () => titre('Rapports reçus', 'Ouvrez un rapport pour donner un avis sanitaire.', b('pdfsan', '', 'Rapport sanitaire PDF', 'plein')) + tableRapports(recents(14), true),
  'Gérant/Rapports'() {
    if (S.brouillon && S.brouillon.ouvert && S.brouillon.auteur === 'Gérant') return `<div style="max-width:520px">${assistant()}</div>`;
    const av = vus().filter(r => r.statut === 'recu'), m = manquants();
    return titre(av.length ? pluriel(av.length, 'rapport') + ' à valider' : 'Tous les rapports sont validés', 'Validez, ou retournez à l’animalier avec un motif. Un rapport validé est verrouillé.', b('csv', '', 'Exporter en CSV')) + m.map(l => `<div class="avis"><div class="lig" style="padding:0"><div><b>${l.nom} : rapport du jour non reçu</b><p>Oubli ou absence de réseau, le serveur ne peut pas le savoir. Limite : ${E.SEUILS.heureLimite}.</p></div>${b('relance', l.id, 'Relancer')}${b('remplacer', l.id, 'Saisir à sa place')}</div></div>`).join('') + tableRapports(recents(14), true);
  },
  'Gérant/Incidents': () => titre('Incidents', 'Suivi jusqu’à la clôture.') + (triInc().map(i => carteInc(i, i.statut === 'clos' ? '' : b('clore', i.id, 'Clore l’incident'))).join('') || vide('Aucun incident.')),
  'Gérant/Lots': () => titre(`${esc(S.exploitation.nom)}, ${esc(S.exploitation.code)}`, 'L’effectif présent se calcule à partir des rapports et des sorties.', b('nlot', '', 'Ajouter un lot', 'plein')) + `<div class="duo">${S.lots.map(l => { const t = S.batiments[l.bat] || {}; return `<div class="pan"><h3>${esc(l.nom)} ${l.statut === 'actif' ? '' : etq('Clos, archivé')}</h3><table><tbody>${[['Bâtiment', l.bat], ['Logement', [t.type, t.ventilation && 'ventilation ' + t.ventilation.toLowerCase()].filter(Boolean).join(', ') || 'À renseigner'], ['Capacité', t.capacite ? fr(t.capacite) : 'À renseigner'], ['Eau', t.eau || 'À renseigner'], ['Souche', l.souche], ['Fournisseur', l.fournisseur], ['Arrivée', jour(l.arrivee).toLocaleDateString('fr-FR')], ['Âge', fr(Math.floor(l.ageSem)) + ' semaines'], ['Effectif de départ', fr(l.effectifInitial)], ['Présentes', fr(E.effectif(l, vus(), 0))], ['Mortalité cumulée', fr(E.mortaliteCumulee(l, vus(), 0), 1) + ' %']].map(x => `<tr><td>${x[0]}</td><td class="n"><b>${esc(x[1])}</b></td></tr>`).join('')}</tbody></table>${l.statut === 'actif' ? '<br>' + b('clorelot', l.id, 'Clore le lot') : ''}</div>`; }).join('')}</div>`,
  'Gérant/Stocks'() {
    const conso = actifs().reduce((t, l) => t + (E.semainePassee(l, vus(), 0, r => r.aliment) || 0), 0);
    return titre('Stocks', 'Chaque entrée ou sortie s’ajoute à l’historique. L’aliment baisse seul à chaque rapport.') + `<div class="pan">${S.stocks.map(k => { const q = qte(k); return `<div class="lig"><div><b>${esc(k.nom)}</b><p>${fr(q)} ${k.unite}${k.id === 's1' && conso ? ', environ ' + pluriel(Math.floor(q / conso), 'jour') + ' au rythme actuel' : ''}</p>${k.peremption == null ? '' : `<p class="p">Péremption : ${jour(k.peremption).toLocaleDateString('fr-FR')}</p>`}${k.mouvements.slice(0, 3).map(m => `<p class="p">${dCourt(m.d)} : ${esc(m.type.toLowerCase())}, ${m.q > 0 ? '+' : ''}${fr(m.q, Number.isInteger(m.q) ? 0 : 1)} ${k.unite}. ${esc(m.motif)}</p>`).join('')}</div>${k.peremption != null && k.peremption <= 30 ? etq(k.peremption < 0 ? 'Périmé' : 'Péremption proche', k.peremption < 0 ? 'r' : 'j') : ''}${q < k.seuil ? etq('Stock bas, seuil ' + fr(k.seuil), 'r') : etq('Suffisant', 'v')}${b('stock', k.id, 'Mouvement')}</div>`; }).join('')}</div>`;
  },
  'Gérant/Tâches': () => titre('Tâches et calendrier', 'Chaque tâche a un responsable, une échéance et une preuve.', b('nop', '', 'Ajouter', 'plein')) + taches(true),
  'Vétérinaire/Cas à traiter'() {
    const n = incVus().filter(i => i.statut === 'ouvert').length;
    return titre(n ? pluriel(n, 'cas') .replace(/s+$/, 's') + ' à traiter' : 'Aucun cas en attente', 'Les rapports et signalements reçus, le plus urgent d’abord.') + `<div class="duo large"><div>${triInc().map(i => carteInc(i, i.statut === 'clos' ? '' : b('repondre', i.id, 'Répondre à distance', 'plein') + b('visite', i.lot, 'Fiche de visite'))).join('') || vide('Aucun incident.')}</div><div><div class="pan"><h3>Alertes des derniers jours</h3>${listeAlertes(vus(), -2)}</div><div class="pan"><h3>Consignes données</h3>${S.consignes.map(c => `<div class="lig"><div><b>${lot(c.lot).nom}, ${dLong(c.d)}</b><p>${esc(c.texte)}</p></div>${c.faitLocal || !(c.fait || c.lu || c.difficulte) ? etq('Pas encore lue', 'j') : c.fait ? etq('Appliquée', 'v') : c.difficulte ? etq('Difficulté : ' + c.difficulte, 'r') : etq('Lue', 'j')}</div>`).join('')}</div></div></div>`;
  },
  'Vétérinaire/Courbes': () => { const l = lot(ui.lot); return titre('Historique du ' + l.nom, l.bat + ', ' + fr(Math.floor(l.ageSem)) + ' semaines', choixLot() + choixJours()) + indicateurs(l, vus()) + courbes(l, ui.jours) + `<div class="pan"><h3>Observations</h3>${vus().filter(r => r.lot === l.id && (r.symptomes.length || r.note) && r.d >= -ui.jours).sort((a, c) => c.d - a.d).map(r => `<div class="lig"><div><b>${dLong(r.d)}</b><p>${esc([...r.symptomes, r.note].filter(Boolean).join('. '))}</p>${imgs(r.photos)}</div></div>`).join('') || vide('Aucun symptôme signalé sur la période.')}</div>`; },
  'Vétérinaire/Prophylaxie': () => titre('Plan de prophylaxie', 'Le gérant et l’animalier reçoivent un rappel avant chaque date.', b('nop', '', 'Ajouter une date', 'plein')) + taches(false),
  'Vétérinaire/Visites': () => titre('Fiches de visite', 'Constats et actions après déplacement.', b('visite', ui.lot, 'Nouvelle fiche', 'plein')) + (S.visites.map(v => `<div class="pan"><h3>${lot(v.lot).nom}, ${dLong(v.d)}</h3><p><b>Constat.</b> ${esc(v.constat)}</p><p><b>Actions.</b> ${esc(v.actions)}</p></div>`).join('') || vide('Aucune visite enregistrée.')),
  'Vétérinaire/Seuils'() {
    const x = S.seuilsLot[ui.lot], ch = (id, n, t, a) => `<label>${t}<input id="s-${id}" name="${n}" type="number" ${a} value="${x[n]}" required></label>`;
    return titre('Seuils du ' + lot(ui.lot).nom, 'Valeurs de départ à valider par le vétérinaire. Celles de mortalité et de ponte viennent d’une étude néerlandaise sur 61 lots.', choixLot()) + `<div class="duo"><form class="pan" data-form="seuils">${ch(1, 'mortPct', 'Mortalité du jour, en % du lot', 'step="0.01" min="0.01" max="5"')}${ch(2, 'mortRatio', 'Mortalité du jour, en multiple de la semaine passée', 'step="0.1" min="1.1" max="20"')}${ch(3, 'mortMin', 'Nombre minimal de morts pour alerter', 'step="1" min="1" max="50"')}${ch(4, 'ponteRatio', 'Ponte : alerter sous cette part de la semaine passée', 'step="0.01" min="0.5" max="0.99"')}${ch(5, 'tempMin', 'Température minimale, en °C', 'step="1" min="0" max="30"')}${ch(6, 'tempMax', 'Température maximale, en °C', 'step="1" min="20" max="50"')}${ch(7, 'delaiAccuse', 'Délai de réponse avant transmission au promoteur, en heures', 'step="1" min="1" max="24"')}<label>Justification<input id="s-8" name="motif" required></label><button class="plein">Enregistrer</button></form><div class="pan"><h3>Modifications</h3>${S.histoSeuils.filter(h => h.lot === ui.lot).map(h => `<div class="lig"><div><b>${esc(h.quoi)}</b><p>${esc(h.motif)}</p><p class="p">${esc(h.qui)}, ${dCourt(h.d)} à ${h.heure}</p></div></div>`).join('') || vide('Aucune modification.')}<p class="p">Avec ces seuils, les 30 derniers jours donnent ${pluriel(alertes(vus(), -30).filter(a => utile(a) && a.lot === ui.lot).length, 'alerte')} pour ce lot.</p></div></div>`;
  },
  'Promoteur/Tableau de bord'() {
    const l = lot(ui.lot), al = alertes(vus()).filter(a => majeure(a) && !suivi(a).clos), inc = incVus().filter(i => i.statut !== 'clos').length, noms = [...new Set(al.map(a => lot(a.lot).nom))];
    return titre(noms.length ? noms.join(' et ') + ' demande' + (noms.length > 1 ? 'nt' : '') + ' votre attention' : 'L’exploitation est stable', `${pluriel(inc, 'incident')} en cours. ${manquants().length ? pluriel(manquants().length, 'rapport') + ' du jour non reçu' + (manquants().length > 1 ? 's' : '') + '.' : 'Tous les rapports du jour sont reçus.'}`, choixLot() + choixJours() + b('pdf', '', ui.jours === 7 ? 'PDF hebdomadaire' : 'Rapport PDF', 'plein')) + avisAttente() + indicateurs(l, vus()) + `<div class="duo large"><div>${courbes(l, ui.jours)}</div><div class="pan"><h3>Alertes, tous les lots</h3>${listeAlertes(vus(), -2)}</div></div>`;
  },
  'Promoteur/Rapports': () => titre('Rapports journaliers', 'Les 14 derniers jours.', b('csv', '', 'Exporter en CSV') + b('pdf', '', 'Rapport PDF', 'plein')) + tableRapports(recents(14), true),
  'Promoteur/Santé': () => titre('Incidents et consignes', 'Ce qui a été signalé, et ce que le vétérinaire a répondu.') + (triInc().map(i => carteInc(i)).join('') || vide('Aucun incident.')),
  'Promoteur/Partage'() {
    const p = S.partage, c = [['effectif', 'Effectif'], ['ponte', 'Production et taux de ponte'], ['mortalite', 'Mortalité'], ['regularite', 'Régularité des rapports'], ['evenements', 'Événements majeurs'], ['finance', 'Ventes, aliment et marge']];
    return titre(partageOuvert() ? 'L’institution voit une synthèse' : p.actif ? 'Le partage a expiré' : 'Le partage est arrêté', 'Vous choisissez les données, la raison et la durée. Les photos et échanges médicaux ne sont jamais partagés.') + `<div class="pan" style="max-width:640px">${c.map(([k, t]) => `<label class="coche"><input id="p-${k}" type="checkbox" data-part="${k}" ${p.donnees[k] ? 'checked' : ''} ${p.actif ? '' : 'disabled'}>${t}</label>`).join('')}<label style="margin-top:12px">Raison du partage<input id="p-f" data-part2="finalite" value="${esc(p.finalite)}"></label><label>Historique visible<select id="p-j" data-ch="partage">${opts([['30', '30 derniers jours'], ['60', '60 derniers jours']], String(p.jours))}</select></label><label>Fin de l’autorisation<select id="p-d" data-ch="duree">${opts([['', partageOuvert() ? 'Le ' + jour(p.fin).toLocaleDateString('fr-FR') : 'Expirée'], ['30', 'Dans 30 jours'], ['90', 'Dans 90 jours'], ['180', 'Dans 180 jours']], '')}</select></label>${b('partage', '', p.actif ? 'Arrêter le partage' : 'Autoriser le partage', p.actif ? '' : 'plein')}<p class="p" style="margin-top:12px">L’institution est informée de la date d’arrêt. Vérifiez d’abord ce que prévoit votre contrat de prêt.</p></div>`;
  },
  'Promoteur/Utilisateurs': () => titre('Utilisateurs', 'Un compte par personne : chaque saisie garde son auteur.', b('nuser', '', 'Ajouter', 'plein')) + `<div class="pan">${S.utilisateurs.map(u => `<div class="lig"><div><b>${esc(u.nom)}</b><p class="p">${u.role}</p></div>${u.actif ? etq('Actif', 'v') : etq('Suspendu')}${u.role === 'Promoteur' ? '' : b('user', u.id, u.actif ? 'Suspendre' : 'Réactiver')}</div>`).join('')}</div><h3>Appareils autorisés</h3><div class="pan">${S.appareils.map(p => `<div class="lig"><div><b>${esc(p.nom)}</b><p class="p">${p.role}</p></div>${p.actif ? etq('Autorisé', 'v') : etq('Révoqué', 'r')}${b('appareil', p.id, p.actif ? 'Téléphone perdu : bloquer' : 'Autoriser à nouveau')}</div>`).join('')}</div>`,
  'Promoteur/Journal': () => titre('Journal d’audit', 'Qui a fait quoi, et quand. Non modifiable.') + `<div class="pan">${S.audit.slice(0, 60).map(a => `<div class="lig"><div><b>${esc(a.qui)}</b><p>${esc(a.quoi)}</p></div><small>${dCourt(a.d)}, ${a.heure}</small></div>`).join('')}</div>`,
  'Institution/Synthèse'() {
    const p = S.partage; if (!partageOuvert()) return titre(p.actif ? 'L’autorisation a expiré' : 'Le promoteur a arrêté le partage', 'Aucune donnée n’est visible depuis le ' + dCourt(p.actif ? p.fin + 1 : p.arret ?? 0) + '. Contactez le promoteur pour le rétablir.');
    const l = lot(ui.lot), f = E.fiabilite(actifs(), vus(), 30), o = p.donnees, ev = evenements(-p.jours + 1);
    return titre('Suivi de l’exploitation', `Lecture seule. Raison : ${esc(p.finalite)}. Autorisé jusqu’au ${jour(p.fin).toLocaleDateString('fr-FR')}.`, choixLot() + choixJours(p.jours)) + indicateurs(l, vus(), { ...o, sobre: true }) + (o.finance ? `<h3>Ventes et aliment, tous les lots, ${Math.min(ui.jours, p.jours)} jours</h3>` + kpiFin(E.finance(vus(), S.ventes, S.achats, Math.min(ui.jours, p.jours)), true) : '') + `<div class="duo large"><div>${courbes(l, Math.min(ui.jours, p.jours), o)}</div><div>${o.regularite ? `<div class="pan"><h3>Peut-on se fier aux données ?</h3>${[['Rapports complets', f.completude, f.complets + ' sur ' + f.attendus], ['Saisis le jour même, avant ' + E.SEUILS.heureLimite, f.ponctualite, fr(f.ponctualite) + ' %'], ['Sans valeur inhabituelle', f.sansEcart, fr(f.sansEcart) + ' %']].map(x => `<p style="margin:12px 0 4px;display:flex;justify-content:space-between"><span>${x[0]}</span><b>${x[2]}</b></p><div style="height:10px;border-radius:5px;background:var(--bande)"><div style="height:100%;border-radius:5px;background:var(--serie);width:${x[1]}%"></div></div>`).join('')}<p class="p" style="margin-top:14px">${f.corriges ? pluriel(f.corriges, 'rapport') + ' corrigé' + (f.corriges > 1 ? 's' : '') + ' après validation' : 'Aucune correction après validation'}, sur 30 jours et tous les lots.</p></div>` : ''}${o.evenements ? `<div class="pan"><h3>Événements majeurs</h3>${ev.map(a => `<div class="lig"><div><b>${lot(a.lot).nom}, ${dLong(a.d)}</b><p>${esc(a.texte)}</p></div></div>`).join('') || vide('Aucun sur la période.')}</div>` : ''}<p class="p">Ces indicateurs décrivent la production. Ils ne sont ni une note de crédit, ni une garantie de remboursement.</p></div></div>`;
  },
  'Institution/Rapports périodiques': () => partageOuvert() ? titre('Rapports périodiques', 'Limités aux données autorisées, sur ' + S.partage.jours + ' jours.') + `<div class="pan" style="max-width:640px"><h3>Synthèse de l’exploitation</h3><p>Effectif, ponte, mortalité et régularité, par lot.</p>${b('pdf', 'inst', 'Télécharger le PDF', 'plein')}</div>` : VUES['Institution/Synthèse']()
};

// --- rendu
const onglet = () => { const o = ui.role === 'Gérant' && surTel() ? TERRAIN : ONGLETS[ui.role]; return o.includes(ui.tab[ui.role]) ? ui.tab[ui.role] : o[0]; };
let cleVue = '';
function rendre() {
  const act = document.activeElement, foc = act && (act.id ? '#' + act.id : act.dataset?.act ? `[data-act="${act.dataset.act}"][data-a="${CSS.escape(act.dataset.a || '')}"]` : ''), haut = $('#corps')?.scrollTop || 0;
  const cle = ui.role + ui.support + tel()?.etape + onglet() + (S.brouillon?.ouvert ? S.brouillon.etape : '') + !!ui.envoye, meme = cle === cleVue; cleVue = cle;
  $('#reseau').setAttribute('aria-checked', S.net); $('#reseau').textContent = S.net ? 'Réseau du site : actif' : 'Réseau du site : coupé';
  $('#roles').innerHTML = ROLES.map(r => `<button data-act="role" data-a="${r}" ${r === ui.role ? 'aria-current="page"' : ''}>${r}<small>${SUPPORT[r]}</small></button>`).join('');
  $('#app').innerHTML = surTel() ? bandeau() + (tel().etape !== 'ouvert' || bloque() ? vueOuverture() : ui.role === 'Animalier' ? vueAnimalier() : vueGerantTel()) : bandeau() + `<nav class="tabs" aria-label="${ui.role}">${ONGLETS[ui.role].map(o => `<button data-act="tab" data-a="${o}" ${o === onglet() ? 'aria-current="page"' : ''}>${o}</button>`).join('')}</nav>` + VUES[ui.role + '/' + onglet()]();
  if (meme && $('#corps')) $('#corps').scrollTop = haut;
  if (foc && document.activeElement === document.body) { try { $(foc)?.focus({ preventScroll: true }); } catch { /* sélecteur sans cible */ } }
  tracer();
}
const tracer = () => document.querySelectorAll('.chart').forEach(c => dessine(c, lot(c.dataset.lot), vus(), +c.dataset.j, dCourt));
let largeur = 0; const obs = new ResizeObserver(() => { if (innerWidth !== largeur) { largeur = innerWidth; tracer(); } }); obs.observe(document.body);
const maj = () => { garder(); rendre(); };
const ouvrir = h => { dlg.innerHTML = h; dlg.showModal(); };
const boutons = t => `<div class="act"><button class="plein">${t}</button><button type="button" data-act="ferme-dlg">Annuler</button></div>`;
const champ = (n, t, x = '') => `<label>${t}<input id="d-${n}" name="${n}" required ${x}></label>`;
const lotsSel = v => `<label>Lot<select id="d-lot" name="lot">${opts(S.lots.map(l => [l.id, l.nom]), v)}</select></label>`;
function parler(t) { if (!('speechSynthesis' in window)) return dire('Lecture vocale indisponible sur cet appareil.'); speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'fr-FR'; u.rate = .9; speechSynthesis.speak(u); }

// --- actions
const cible = k => k.startsWith('inc.') ? [ui.inc, k.slice(4)] : [S.brouillon, k];
const borne = v => Math.max(0, Math.min(99999, Math.round(v) || 0));
const A = {
  role(a) { ui.role = a; ui.envoye = null; rendre(); scrollTo(0, 0); }, tab(a) { ui.tab[ui.role] = a; ui.envoye = null; if (S.brouillon) S.brouillon.ouvert = false; rendre(); },
  lancer() { const t = tel(); t.etape = 'charge'; rendre(); setTimeout(() => { if (t.etape === 'charge') { t.etape = 'profil'; rendre(); } }, 1100); },
  profil(a) { Object.assign(tel(), { etape: 'code', compte: a, saisie: '' }); rendre(); },
  profils() { tel().etape = 'profil'; rendre(); },
  efface() { const t = tel(); t.saisie = t.saisie.slice(0, -1); rendre(); },
  chiffre(a) {
    const t = tel(); if (ui.essais[t.compte] >= 5 || t.saisie.length >= 4) return;
    t.saisie += a; if (t.saisie.length < 4) return rendre();
    const u = S.utilisateurs.find(x => x.id === t.compte), bon = t.saisie === CODE; t.saisie = '';
    if (!bon) { if ((ui.essais[t.compte] = (ui.essais[t.compte] || 0) + 1) === 5) { audit(u.role, `Accès bloqué après 5 codes incorrects : ${u.nom}`); garder(); } return rendre(); }
    delete ui.essais[u.id]; ui.tel[ui.role] = ferme(); ui.role = u.role; if (u.role === 'Gérant') ui.support = 'tel';
    tel().etape = 'ouvert'; audit(u.role, `Connexion sur le téléphone${u.role === 'Gérant' || S.net ? '' : ', sans réseau'} : ${u.nom}`); maj();
  },
  debloque() { delete ui.essais[tel().compte]; rendre(); },
  passer() { tel().etape = 'ouvert'; rendre(); },
  quitter() { if (S.brouillon) S.brouillon.ouvert = false; ui.envoye = null; ui.tel[ui.role] = ferme(); maj(); },
  support(a) { ui.support = a; rendre(); },
  reseau() { S.net = !S.net; if (S.net) synchroniser(); maj(); },
  jour() {
    S.brouillon = null; ui.envoye = null;
    const DATES = ['d', 'saisiJour', 'recuJour', 'debut', 'arret', 'fin', 'arrivee', 'peremption'];
    const recule = o => { if (Array.isArray(o)) o.forEach(recule); else if (o && typeof o === 'object') for (const k in o) { if (DATES.includes(k) && typeof o[k] === 'number') o[k]--; else recule(o[k]); } };
    recule(S); S.lots.forEach(l => l.ageSem += 1 / 7);
    dire('Un jour a passé. Les rapports du jour sont à remplir.'); maj();
  },
  reset() { ouvrir(`<form data-form="reset"><h3>Revenir à l’exemple de départ ?</h3><p>Vos saisies dans ce prototype seront effacées.</p>${boutons('Tout effacer')}</form>`); },
  'ferme-dlg'() { document.body.append(bulle); dlg.close(); }, retour() { ui.envoye = null; rendre(); },
  rapport(a) { if (!S.brouillon || S.brouillon.lot !== a || S.brouillon.auteur !== 'Animalier') S.brouillon = NOUV(a, 'Animalier'); S.brouillon.ouvert = true; maj(); },
  remplacer(a) { S.brouillon = NOUV(a, 'Gérant'); S.brouillon.ouvert = true; maj(); },
  rattrape(a) { S.brouillon = NOUV(a, 'Animalier', -1); S.brouillon.ouvert = true; maj(); },
  corriger(a) { S.brouillon = REPRISE(S.reports.find(r => r.id === a)); S.brouillon.ouvert = true; ui.tab.Animalier = 'Accueil'; maj(); },
  zero(a) { S.brouillon[a] = 0; maj(); },
  sync() { if (S.net) { synchroniser(); return maj(); } S.syncEchec = true; dire('Échec : pas de réseau. Tout est gardé, un nouvel essai partira seul.'); maj(); },
  lu(a) { const c = S.consignes.find(x => x.id === a); c.lu = { d: 0, heure: heure() }; if (!S.net) c.faitLocal = true; maj(); },
  souci(a) { ouvrir(`<form data-form="souci" data-a="${a}"><h3>Qu’est-ce qui bloque ?</h3>${champ('texte', 'Expliquez en quelques mots')}${boutons('Prévenir le vétérinaire')}</form>`); },
  accuse(a) { (S.suivi[a] ??= { accuses: [] }).accuses.push({ qui: ui.role, d: 0, heure: heure() }); audit(ui.role, 'Alerte reçue'); maj(); },
  action(a) { ouvrir(`<form data-form="action" data-a="${esc(a)}"><h3>Confier une action</h3><label>Responsable<select id="d-resp" name="resp">${opts(['Animalier', 'Gérant', 'Vétérinaire'])}</select></label>${champ('texte', 'Consigne')}${champ('dans', 'Échéance, dans combien de jours', 'type="number" min="0" max="30" value="0"')}${boutons('Confier')}</form>`); },
  clorealerte(a) { ouvrir(`<form data-form="clorealerte" data-a="${esc(a)}"><h3>Clore l’alerte</h3>${champ('preuve', 'Ce qui a été fait, ou pourquoi c’est une fausse alerte')}${boutons('Clore')}</form>`); },
  clorelot(a) { ouvrir(`<form data-form="clorelot" data-a="${a}"><h3>Clore le ${lot(a).nom} ?</h3><p>Il n’y aura plus de rapport à remplir. Tout l’historique reste consultable.</p>${champ('motif', 'Motif')}${boutons('Clore le lot')}</form>`); },
  appareil(a) { const p = S.appareils.find(x => x.id === a); p.actif = !p.actif; audit('Promoteur', `${p.nom} : ${p.actif ? 'autorisé' : 'révoqué'}`); maj(); },
  pdfsan() { exporter('rapport-sanitaire.pdf', pdfSanitaire); }, pdfjour(a) { exporter('rapport-quotidien.pdf', () => pdfJour(S.reports.find(r => r.id === a))); },
  fermer() { S.brouillon.ouvert = false; dire('Brouillon gardé.'); maj(); },
  etape(a) { S.brouillon.etape += +a; maj(); },
  plus(a) { const [k, p] = a.split('|'); S.brouillon[k] = borne((S.brouillon[k] ?? 0) + +p); maj(); }, moins(a) { const [k, p] = a.split('|'); S.brouillon[k] = borne((S.brouillon[k] ?? 0) - p); maj(); },
  puce(a) { const [k, v] = a.split('|'), [o, c] = cible(k); if (Array.isArray(o[c])) o[c] = o[c].includes(v) ? o[c].filter(x => x !== v) : [...o[c], v]; else o[c] = v; maj(); },
  lire(a) { parler(LIRE[a]); }, dire(a) { const c = S.consignes.find(x => x.id === a); parler(c.texte + (c.type === 'Traitement' ? `. Donner ${c.produit} pendant ${c.duree} jours. Ne vendez pas les œufs.` : '')); },
  envoyer() {
    const w = S.brouillon, l = lot(w.lot), vals = depuisBrouillon(w), autres = S.reports.filter(x => x.id !== w.corrige), ctr = E.coherence(l, autres, vals), duree = Math.round((Date.now() - w.debut) / 1000);
    if (ctr.some(c => c.type === 'bloquant') || E.trouve(autres, l.id, w.d)) return;
    let r, vue = S.reports;
    if (w.corrige) {
      r = S.reports.find(x => x.id === w.corrige); const v = { vals: { ...vals, ecarts: ctr.length }, qui: 'Animalier', motif: 'Retour du gérant : ' + r.retour };
      if (S.net) { reviser(r, v.vals, v.qui, v.motif); r.statut = 'recu'; r.retour = ''; r.recuJour = 0; r.recuA = heure(); } else { r.attente = v; vue = [...autres, { ...r, ...v.vals }]; }
    } else {
      r = { ...vals, id: w.lot + uid(), saisiJour: 0, saisiA: heure(), auteur: w.auteur, statut: 'recu', commentaire: '', retour: '', version: 1, corrections: [], ecarts: ctr.length, duree };
      if (w.auteur === 'Gérant') { r.recuJour = 0; r.recuA = heure(); } else envoyer(r);
      S.reports.push(r); if (r.aliment) mouvement(S.stocks[0], 'Sortie', -r.aliment, 'Rapport du ' + l.nom, w.auteur);
      audit(w.auteur, `Rapport du ${l.nom} saisi${w.auteur === 'Gérant' ? ' en remplacement' : S.net ? '' : ' hors ligne'}`);
    }
    S.brouillon = null;
    if (w.auteur === 'Animalier') ui.envoye = { duree, lot: l.id, al: E.alertesDuJour(l, vue, w.d, S.seuilsLot[l.id]) }; else dire('Rapport enregistré.');
    maj();
  },
  sms() { const e = ui.envoye, l = lot(e.lot); dialogueSms(`URGENT ${l.nom}. ` + e.al.filter(utile).map(a => a.texte).join('. ') + '. Pas d’internet sur site.', null); },
  incident() {
    const i = ui.inc; if (!i.texte.trim() && !i.photos.length) return dire('Dites en quelques mots ce qui se passe, ou ajoutez une photo.');
    const n = { ...i, texte: i.texte.trim(), id: uid(), d: 0, heure: heure(), statut: 'ouvert', via: 'application', responsable: 'Gérant', fil: [] }; if (!S.net) n.local = true;
    S.incidents.push(n); audit('Animalier', `Incident signalé, ${lot(n.lot).nom} : ${n.type.toLowerCase()}`); ui.inc = null; ui.tab.Animalier = 'Accueil'; maj();
    if (!S.net && n.urgence !== 'Vigilance') dialogueSms(`${n.urgence.toUpperCase()} ${lot(n.lot).nom}, ${n.type.toLowerCase()}. ${n.texte}`.slice(0, 155), n.id); else dire(S.net ? 'Signalement envoyé au vétérinaire et au gérant.' : 'Signalement gardé, il partira avec le réseau.');
  },
  fait(a) { const c = S.consignes.find(x => x.id === a); c.fait = { d: 0, heure: heure() }; c.lu ??= c.fait; if (!S.net) c.faitLocal = true; audit('Animalier', 'Consigne appliquée : ' + c.texte.slice(0, 60)); maj(); },
  voir(a) {
    const r = S.reports.find(x => x.id === a), ferme = r.statut === 'valide';
    ouvrir(`<h3>${lot(r.lot).nom}, ${dLong(r.d)}</h3><p class="p">Par ${r.auteur.toLowerCase()}. Saisi ${dCourt(r.saisiJour)} à ${r.saisiA}, reçu ${dCourt(r.recuJour)} à ${r.recuA}.</p>${alertesLot(lot(r.lot), vus(), r.d).map(x => `<div class="avis ${coulN[x.niveau]}">${esc(x.texte)}</div>`).join('')}<table><tbody>${[['Effectif', E.effectif(lot(r.lot), vus(), r.d - 1) + ' le matin, ' + E.effectif(lot(r.lot), vus(), r.d) + ' le soir'], ['Morts', r.morts + (r.cause ? ', cause présumée : ' + r.cause.toLowerCase() : '')], ['Sorties', r.retires ? `${r.sorties.vendues} vendues, ${r.sorties.reformees} réformées, ${r.sorties.transferees} transférées` : 'Aucune'], ['Œufs', nr(r.oeufs, x => plateaux(x) + ' (' + x + ')')], ['Cassés, fissurés', r.casses], ['Sales, déformés', r.declasses], ['Aliment', nr(r.aliment, x => fr(x, 1) + ' kg')], ['Eau', r.eau + (r.eauL == null ? '' : ', ' + fr(r.eauL) + ' L')], ['Bâtiment', [r.ambiance, 'litière ' + r.litiere.toLowerCase(), r.temp == null ? '' : fr(r.temp) + ' °C', r.hygro == null ? '' : fr(r.hygro) + ' % d’humidité'].filter(Boolean).join(', ')], ['Symptômes', r.symptomes.length ? r.symptomes.join(', ') + (r.gravite ? ' (' + r.gravite.toLowerCase() + ')' : '') : 'Aucun'], ['Travaux', r.interventions.join(', ') || 'Aucun'], ['Note', r.note || 'Aucune']].map(x => `<tr><td>${x[0]}</td><td><b>${esc(x[1])}</b></td></tr>`).join('')}</tbody></table>${imgs(r.photos)}${r.corrections.map(c => `<div class="avis"><b>Correction, ${esc(c.qui.toLowerCase())}, ${dCourt(c.d)} ${c.heure}</b><p>${c.champs.map(x => `${esc(x[0])} : ${esc(x[1])} → ${esc(x[2])}`).join('<br>')}</p><p>Motif : ${esc(c.motif)}</p></div>`).join('')}${r.commentaire ? `<p class="avis v">${esc(r.commentaire)}</p>` : ''}${r.avis ? `<p class="avis v"><b>Avis du vétérinaire :</b> ${esc(r.avis)}</p>` : ''}<p style="margin-top:14px">${b('pdfjour', r.id, 'PDF du jour')}</p>${ui.role === 'Vétérinaire' ? `<form data-form="avis" data-a="${esc(r.id)}">${champ('avis', 'Avis sanitaire')}${boutons('Enregistrer l’avis')}` : `<form data-form="valider" data-a="${esc(r.id)}">${ferme ? `<details><summary>Corriger ce rapport verrouillé</summary><br>${champ('morts', 'Poules mortes', `type="number" min="0" value="${r.morts}"`)}${champ('oeufs', 'Œufs ramassés', `type="number" min="0" value="${r.oeufs ?? ''}"`)}${champ('motif', 'Motif de la correction')}<button class="plein">Créer un rectificatif</button></details><button type="button" data-act="ferme-dlg" style="margin-top:12px">Fermer</button>` : r.statut === 'a_corriger' ? `<p class="avis r">Retourné à l’animalier : ${esc(r.retour)}</p><button type="button" data-act="ferme-dlg">Fermer</button>` : `<label>Commentaire, ou motif du retour<input id="d-com" name="com"></label><div class="act"><button class="plein" name="choix" value="valider">Valider et verrouiller</button><button name="choix" value="retour">Retourner à corriger</button><button type="button" data-act="ferme-dlg">Annuler</button></div>`}`}</form>`);
  },
  relance(a) { audit('Gérant', `Relance envoyée pour le ${lot(a).nom}`); dire(S.net ? 'Rappel envoyé à l’animalier.' : 'Site sans internet : le rappel part par SMS.'); garder(); },
  clore(a) { ouvrir(`<form data-form="clore" data-a="${a}"><h3>Clore l’incident</h3>${champ('texte', 'Comment cela s’est terminé')}${boutons('Clore')}</form>`); },
  repondre(a) { ouvrir(`<form data-form="repondre" data-a="${a}"><h3>Répondre à distance</h3><label>Type de réponse<select id="d-type" name="type" data-ch="type">${opts(['Mesure immédiate', 'Isolement', 'Demande d’information', 'Prélèvement', 'Traitement', 'Visite sur site'])}</select></label><label>Message<textarea id="d-texte" name="texte" rows="3" required></textarea></label><div id="trait" hidden>${champ('produit', 'Produit', 'disabled')}${champ('dose', 'Dose', 'disabled')}${champ('voie', 'Voie : eau de boisson, aliment, injection…', 'disabled')}${champ('duree', 'Durée du traitement, en jours', 'type="number" min="1" max="30" disabled')}${champ('attente', 'Délai d’attente pour les œufs, en jours', 'type="number" min="0" max="60" disabled')}<p class="p">Reprenez le délai indiqué sur la notice du produit. Les œufs seront marqués à écarter jusqu’à la fin.</p></div>${boutons('Envoyer')}</form>`); },
  visite(a) { ouvrir(`<form data-form="visite"><h3>Fiche de visite</h3>${lotsSel(a)}<label>Constat<textarea id="d-c" name="constat" rows="3" required></textarea></label><label>Actions<textarea id="d-a" name="actions" rows="3" required></textarea></label>${boutons('Enregistrer')}</form>`); },
  opfait(a) { ouvrir(`<form data-form="opfait" data-a="${a}"><h3>Tâche faite</h3>${champ('preuve', 'Preuve ou résultat')}${boutons('Clore la tâche')}</form>`); },
  nop() { ouvrir(`<form data-form="nop"><h3>Nouvelle opération</h3><label>Type<select id="d-t" name="type">${opts(['Vaccination', 'Déparasitage', 'Désinfection', 'Visite'])}</select></label>${lotsSel(ui.lot)}<label>Responsable<select id="d-resp" name="resp">${opts(['Animalier', 'Gérant', 'Vétérinaire'])}</select></label>${champ('texte', 'Détail')}${champ('dans', 'Dans combien de jours', 'type="number" min="0" max="365"')}${boutons('Ajouter')}</form>`); },
  nlot() { ouvrir(`<form data-form="nlot"><h3>Nouveau lot</h3>${champ('bat', 'Bâtiment')}${champ('souche', 'Souche')}${champ('fournisseur', 'Fournisseur')}${champ('effectif', 'Effectif à l’arrivée', 'type="number" min="1" max="100000"')}${champ('age', 'Âge en semaines', 'type="number" min="16" max="100"')}${boutons('Créer le lot')}</form>`); },
  stock(a) { const k = S.stocks.find(x => x.id === a); ouvrir(`<form data-form="stock" data-a="${a}"><h3>${esc(k.nom)}</h3><p class="p">Stock calculé : ${fr(qte(k))} ${k.unite}</p><label>Type<select id="d-type" name="type">${opts(['Entrée', 'Sortie', 'Perte', 'Transfert', 'Inventaire'])}</select></label>${champ('q', 'Quantité, en ' + k.unite, 'type="number" min="0" step="0.5"')}${champ('motif', 'Motif')}<p class="p">Pour un inventaire, indiquez la quantité comptée : l’écart est noté.</p>${boutons('Enregistrer')}</form>`); },
  vente() { ouvrir(`<form data-form="vente"><h3>Noter une vente</h3>${lotsSel(ui.lot)}${champ('plateaux', 'Plateaux de 30', 'type="number" min="1"')}${champ('prix', 'Prix du plateau, en FCFA', 'type="number" min="1" value="' + (S.ventes.at(-1)?.prix || '') + '"')}${champ('client', 'Client')}<label class="coche"><input id="d-paye" type="checkbox" name="paye" checked>Déjà payé</label>${boutons('Enregistrer la vente')}</form>`); },
  achat() { ouvrir(`<form data-form="achat"><h3>Noter un achat d’aliment</h3>${champ('kg', 'Quantité, en kg', 'type="number" min="1"')}${champ('prix', 'Prix du kilo, en FCFA', 'type="number" min="1"')}<p class="p">La quantité s’ajoute au stock d’aliment.</p>${boutons('Enregistrer l’achat')}</form>`); },
  paye(a) { S.ventes.find(v => v.id === a).paye = true; audit('Gérant', 'Vente encaissée'); maj(); },
  nuser() { ouvrir(`<form data-form="nuser"><h3>Nouvel utilisateur</h3>${champ('nom', 'Nom')}<label>Rôle<select id="d-r" name="role">${opts(ROLES.filter(r => r !== 'Promoteur'))}</select></label>${boutons('Ajouter')}</form>`); },
  user(a) { const u = S.utilisateurs.find(x => x.id === a); u.actif = !u.actif; audit('Promoteur', `${u.nom} ${u.actif ? 'réactivé' : 'suspendu'}`); maj(); },
  partage() { const p = S.partage; p.actif = !p.actif; if (!p.actif) p.arret = 0; else if (p.fin < 0) p.fin = 90; audit('Promoteur', p.actif ? 'Partage autorisé avec l’institution' : 'Partage arrêté avec l’institution'); maj(); },
  csv() { audit(ui.role, 'Export CSV des rapports'); garder(); sauver('rapports.csv', '\ufeff' + [['date', 'lot', 'morts', 'retires', 'oeufs', 'casses', 'declasses', 'aliment_kg', 'temperature', 'version', 'saisi_a', 'recu_a', 'etat'], ...vus().sort((a, c) => a.d - c.d).map(r => [iso(r.d), r.lot, r.morts, r.retires, r.oeufs ?? '', r.casses, r.declasses, r.aliment ?? '', r.temp ?? '', r.version, iso(r.saisiJour) + ' ' + r.saisiA, iso(r.recuJour) + ' ' + r.recuA, r.statut])].map(l => l.join(';')).join('\r\n'), 'text/csv'); },
  pdf(a) { pdf(a === 'inst'); }
};
const iso = d => { const t = jour(d); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
function dialogueSms(texte, inc) { ui.sms = { texte, inc }; ouvrir(`<form data-form="sms"><h3>Prévenir par SMS ?</h3><p>Pas d’internet, mais un SMS peut passer. Il ira au vétérinaire et au gérant.</p><div class="avis">${esc(texte)}</div><p class="p">Prototype : aucun SMS n’est réellement envoyé.</p>${boutons('Envoyer le SMS')}</form>`); }
async function sauver(nom, data, type) {
  if (!telechargement) return dire('Téléchargement indisponible ici.');
  try { await telechargement.save({ filename: nom, data: data instanceof Blob ? data : new Blob([data], { type }) }); dire(nom + ' est prêt.'); } catch { dire('Téléchargement annulé.'); }
}
const charger = () => window.jspdf ? Promise.resolve() : new Promise((ok, non) => { const s = document.createElement('script'); s.src = 'jspdf.umd.min.js'; s.onload = ok; s.onerror = non; document.head.append(s); });
function page(titrePdf, sous) {
  const doc = new jspdf.jsPDF(), net = t => String(t).replace(/[\u202f\u00a0]/g, ' ').replace(/’/g, "'").replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/–/g, '-').replace(/→/g, '->');
  let y = 22; const ec = (t, g = false, n = 11) => { doc.setFont('helvetica', g ? 'bold' : 'normal'); doc.setFontSize(n); for (const l of doc.splitTextToSize(net(t), 178)) { if (y > 280) { doc.addPage(); y = 20; } doc.text(l, 16, y); y += n * .5; } };
  ec(titrePdf, true, 18); y += 2; ec(sous); ec(`${S.exploitation.nom}, ${S.exploitation.code}. Généré le ${new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}. Données d'exemple.`, false, 9); y += 5;
  return { doc, ec, t: x => { y += 2; ec(x, true, 14); y += 1; }, saut: () => { y += 4; } };
}
const dEn = d => jour(d).toLocaleDateString('fr-FR');
const manque = j => actifs().flatMap(l => { const o = []; for (let d = Math.max(-j, l.arrivee); d < 0; d++) { const r = E.trouve(vus(), l.id, d); if (!r) o.push(`${l.nom}, ${dEn(d)} : rapport absent`); else if (!E.complet(r)) o.push(`${l.nom}, ${dEn(d)} : ${[r.oeufs == null ? 'oeufs' : '', r.aliment == null ? 'aliment' : ''].filter(Boolean).join(' et ')} non renseigné`); } return o; });
function pdfDoc(inst) {
  const j = inst ? S.partage.jours : ui.jours, o = inst ? S.partage.donnees : {}, { doc, ec, t, saut } = page(inst ? "Synthèse pour l'institution de financement" : j === 7 ? 'Rapport hebdomadaire' : j === 30 ? 'Rapport mensuel' : 'Rapport sur 60 jours', `Du ${dEn(-j)} au ${dEn(0)}. Lots : ${actifs().map(l => l.nom).join(', ')}.${inst ? ' Raison du partage : ' + S.partage.finalite + '.' : ''}`);
  for (const l of actifs()) {
    const rs = vus().filter(r => r.lot === l.id && r.d >= -j), som = k => rs.reduce((n, r) => n + (r[k] || 0), 0), pm = E.moyenne(rs.map(r => E.ponte(l, vus(), r.d)).filter(x => x != null));
    t(`${l.nom}, ${l.bat}`);
    if (o.effectif !== false) ec(`Poules présentes : ${fr(E.effectif(l, vus(), 0))} sur ${fr(l.effectifInitial)} au départ`);
    if (o.ponte !== false) ec(`Oeufs ramassés : ${fr(som('oeufs'))}. Taux de ponte moyen : ${pm == null ? 'non calculable' : fr(pm, 1) + ' %'}`);
    if (o.mortalite !== false) ec(`Morts sur la période : ${som('morts')}. Mortalité cumulée du lot : ${fr(E.mortaliteCumulee(l, vus(), 0), 1)} %`);
    if (!inst) ec(`Aliment distribué : ${fr(som('aliment'))} kg. Oeufs écartés : ${som('oeufs') ? fr(100 * (som('casses') + som('declasses')) / som('oeufs'), 1) + ' %' : 'non calculable'}`);
  }
  const f = E.fiabilite(actifs(), vus(), 30);
  if (o.regularite !== false) { t('Régularité des rapports, 30 derniers jours'); ec(`${f.complets} rapports complets sur ${f.attendus} attendus. Ponctualité : ${f.ponctualite == null ? 'non calculable' : fr(f.ponctualite) + ' %'}. ${f.corriges} corrigé(s).`); }
  if (!inst || o.finance) { const m = E.finance(vus(), S.ventes, S.achats, j); t('Ventes et aliment, tous les lots'); ec(`Ventes : ${fcfa(m.ca)}. Aliment consommé : ${fcfa(m.coutAliment)}. Marge sur aliment : ${fcfa(m.marge)}`); ec('Avant salaires, soins, bâtiments et remboursement.', false, 9); }
  if (o.evenements !== false) { t(inst ? 'Événements majeurs' : 'Alertes'); const al = inst ? evenements(-j) : alertes(vus(), -j).filter(utile); al.forEach(a => ec(`${dEn(a.d)}, ${lot(a.lot).nom}, ${nomN[a.niveau].toLowerCase()} : ${a.texte}`)); if (!al.length) ec('Aucun sur la période.'); }
  if (!inst) { t('Tâches en retard et stocks bas'); const l = [...S.operations.filter(x => !x.fait && x.d < 0).map(x => `${x.texte}, ${x.resp}, prévu le ${dEn(x.d)}`), ...S.stocks.filter(k => qte(k) < k.seuil).map(k => `${k.nom} : ${fr(qte(k))} ${k.unite}, seuil ${fr(k.seuil)}`)]; l.forEach(x => ec(x)); if (!l.length) ec('Aucun.'); }
  if (!inst || o.regularite) { t('Données manquantes'); const m = manque(j); m.forEach(x => ec(x)); if (!m.length) ec('Aucune.'); }
  if (inst) { saut(); ec('Ces indicateurs décrivent la production. Ils ne sont ni une note de crédit, ni une garantie de remboursement.', false, 9); }
  return doc;
}
function pdfSanitaire() {
  const j = ui.jours, { doc, ec, t } = page('Rapport sanitaire vétérinaire', `Du ${dEn(-j)} au ${dEn(0)}. Lots : ${actifs().map(l => l.nom).join(', ')}. Réservé aux personnes habilitées.`), liste = (nom, xs) => { t(nom); xs.forEach(x => ec(x)); if (!xs.length) ec('Aucun sur la période.'); };
  liste('Symptômes observés', vus().filter(r => r.d >= -j && r.symptomes.length).map(r => `${dEn(r.d)}, ${lot(r.lot).nom} : ${r.symptomes.join(', ').toLowerCase()}${r.gravite ? ' (' + r.gravite.toLowerCase() + ')' : ''}. ${r.note}`));
  liste('Vaccins et traitements notés', vus().filter(r => r.d >= -j && r.interventions.some(i => i === 'Vaccin' || i === 'Traitement')).map(r => `${dEn(r.d)}, ${lot(r.lot).nom} : ${r.interventions.join(', ')}`));
  liste('Consignes et prescriptions', S.consignes.filter(c => c.d >= -j).map(c => `${dEn(c.d)}, ${lot(c.lot).nom}, ${c.type.toLowerCase()} : ${c.texte.replace(/\.$/, '')}.${c.type === 'Traitement' ? ` ${c.produit}, ${c.dose}, ${c.voie}, ${c.duree} jour(s), délai d'attente ${c.attente} jour(s).` : ''} ${c.fait ? 'Appliquée' : 'Non confirmée'}.`));
  liste('Visites', S.visites.filter(v => v.d >= -j).map(v => `${dEn(v.d)}, ${lot(v.lot).nom}. Constat : ${v.constat}. Actions : ${v.actions}`)); return doc;
}
function pdfJour(r) {
  const l = lot(r.lot), { doc, ec, t } = page('Rapport quotidien', `${l.nom}, ${l.bat}, ${dEn(r.d)}. Version ${r.version}.`), p = E.ponte(l, vus(), r.d);
  ec(`Effectif le soir : ${E.effectif(l, vus(), r.d)}. Morts : ${r.morts}. Sorties : ${r.retires}.`); ec(`Oeufs : ${nr(r.oeufs)}. Taux de ponte : ${p == null ? 'non calculable' : fr(p, 1) + ' %'}. Écartés : ${r.casses + r.declasses}.`); ec(`Aliment : ${nr(r.aliment, x => fr(x, 1) + ' kg')}. Eau : ${r.eau.toLowerCase()}.`);
  t('Alertes et incidents'); const xs = [...alertesLot(l, vus(), r.d).map(a => a.texte), ...incVus().filter(i => i.lot === l.id && i.d === r.d).map(i => `Incident : ${i.type.toLowerCase()}. ${i.texte}`)]; xs.forEach(x => ec(x)); if (!xs.length) ec('Aucun.');
  t('Synchronisation'); ec(`Saisi le ${dEn(r.saisiJour)} à ${r.saisiA}, reçu le ${dEn(r.recuJour)} à ${r.recuA}.`); return doc;
}
async function exporter(nom, fabrique) { if (!telechargement) return sauver(); try { await charger(); } catch { return dire('Le module PDF n’a pas pu se charger.'); } audit(ui.role, 'Export ' + nom); garder(); sauver(nom, fabrique().output('blob')); }
const pdf = inst => { if (!inst || partageOuvert()) return exporter(inst ? 'synthese-institution.pdf' : 'rapport-exploitation.pdf', () => pdfDoc(inst)); };
Object.assign(window, { pdfDoc, pdfSanitaire, pdfJour: () => pdfJour(S.reports.at(-1)) });
const F = {
  reset() { S = seed(); ui.essais = {}; ui.tel = { Animalier: ferme(), Gérant: ferme() }; ui.inc = ui.envoye = null; dire('Exemple de départ rétabli.'); },
  valider(f, a) {
    const r = S.reports.find(x => x.id === a);
    if (r.statut !== 'valide') {
      if (f.choix === 'retour') {
        if (!f.com.trim()) { dire('Indiquez le motif du retour.'); return false; }
        r.statut = 'a_corriger'; r.retour = f.com.trim(); if (!S.net) r.retourPasRecu = true; audit(ui.role, `Rapport retourné : ${lot(r.lot).nom}, ${dCourt(r.d)}. ${r.retour}`); return dire(S.net ? 'Retourné à l’animalier.' : 'Retour enregistré, l’animalier le verra au retour du réseau.');
      }
      r.statut = 'valide'; r.commentaire = f.com.trim(); audit(ui.role, `Rapport validé : ${lot(r.lot).nom}, ${dCourt(r.d)}`); return dire('Rapport validé et verrouillé.');
    }
    const m = +f.morts, o = +f.oeufs, avant = E.effectif(lot(r.lot), S.reports, r.d - 1); if (m + r.retires > avant || o > avant || r.casses + r.declasses > o) { dire('Correction refusée : valeurs impossibles pour ce lot.'); return false; }
    reviser(r, { morts: m, oeufs: o }, ui.role, f.motif); dire('Rectificatif enregistré. L’ancienne valeur est conservée.');
  },
  sms() { const m = ui.sms; S.sms.unshift({ d: 0, heure: heure(), texte: m.texte }); if (m.inc) { const i = S.incidents.find(x => x.id === m.inc); delete i.local; i.via = 'SMS'; i.photosEnAttente = true; } audit('Animalier', 'SMS de secours envoyé'); dire('SMS envoyé (simulation).'); },
  clore(f, a) { const i = S.incidents.find(x => x.id === a); i.statut = 'clos'; i.fil.push({ qui: 'Gérant', d: 0, heure: heure(), type: 'Clôture', texte: f.texte }); audit('Gérant', 'Incident clos, ' + lot(i.lot).nom); },
  repondre(f, a) {
    const i = S.incidents.find(x => x.id === a), t = f.type === 'Traitement'; i.statut = 'repondu'; i.fil.push({ qui: 'Vétérinaire', d: 0, heure: heure(), type: f.type, texte: f.texte + (t ? ` (${f.produit}, ${f.dose}, ${f.voie}, ${pluriel(+f.duree, 'jour')}, délai d’attente ${pluriel(+f.attente, 'jour')})` : '') });
    const c = { id: uid(), lot: i.lot, type: f.type, texte: f.texte, d: 0, debut: 0, duree: t ? +f.duree : 0, attente: t ? +f.attente : 0, produit: t ? f.produit : '', dose: t ? f.dose : '', voie: t ? f.voie : '', prescripteur: 'Vétérinaire', lu: null, fait: null }; if (!S.net) c.pasRecue = true; S.consignes.unshift(c);
    if (f.type === 'Visite sur site') S.operations.push({ id: uid(), d: 1, lot: i.lot, type: 'Visite', texte: 'Visite du vétérinaire', resp: 'Vétérinaire', preuve: '', fait: false }); audit('Vétérinaire', `${f.type}, ${lot(i.lot).nom}`); dire(S.net ? 'Consigne envoyée à l’animalier.' : 'Consigne enregistrée. L’animalier la recevra au retour du réseau.');
  },
  visite(f) { S.visites.unshift({ ...f, d: 0 }); audit('Vétérinaire', 'Fiche de visite, ' + lot(f.lot).nom); ui.tab.Vétérinaire = 'Visites'; },
  nop(f) { S.operations.push({ id: uid(), d: +f.dans, lot: f.lot, type: f.type, texte: f.texte, resp: f.resp, preuve: '', fait: false }); },
  nlot(f) { const id = String.fromCharCode(65 + S.lots.length); S.lots.push({ id, nom: 'Lot ' + id, bat: f.bat, souche: f.souche, effectifInitial: +f.effectif, effectifDebut: +f.effectif, ageSem: +f.age, mortsAvant: 0, arrivee: 0, fournisseur: f.fournisseur, statut: 'actif' }); S.seuilsLot[id] = { ...E.SEUILS }; audit('Gérant', 'Lot ' + id + ' créé'); },
  stock(f, a) {
    const k = S.stocks.find(x => x.id === a), q = +f.q, delta = f.type === 'Entrée' ? q : f.type === 'Inventaire' ? q - qte(k) : -q;
    if (qte(k) + delta < 0) { dire('Refusé : il n’y a pas assez de stock.'); return false; }
    mouvement(k, f.type, delta, f.motif, 'Gérant'); audit('Gérant', `Stock ${k.nom} : ${f.type.toLowerCase()} de ${f.q} ${k.unite}`);
  },
  souci(f, a) { const c = S.consignes.find(x => x.id === a); c.difficulte = f.texte; if (!S.net) c.faitLocal = true; audit('Animalier', 'Difficulté sur une consigne : ' + f.texte); dire(S.net ? 'Le vétérinaire est prévenu.' : 'Gardé, partira avec le réseau.'); },
  action(f, a) { const u = (S.suivi[a] ??= { accuses: [] }), l = S.reports.find(r => r.id === a.split('|')[0]).lot; u.tache = uid(); S.operations.push({ id: u.tache, d: +f.dans, lot: l, type: 'Suite d’alerte', texte: f.texte, resp: f.resp, preuve: '', fait: false, alerte: a }); if (!u.accuses.some(x => x.qui === ui.role)) u.accuses.push({ qui: ui.role, d: 0, heure: heure() }); audit(ui.role, `Action confiée : ${f.resp}, ${f.texte}`); },
  clorealerte(f, a) { (S.suivi[a] ??= { accuses: [] }).clos = { qui: ui.role, d: 0, heure: heure(), preuve: f.preuve }; audit(ui.role, 'Alerte close : ' + f.preuve); },
  opfait(f, a) { const o = S.operations.find(x => x.id === a); o.fait = true; o.preuve = f.preuve; if (o.alerte && S.suivi[o.alerte]) S.suivi[o.alerte].clos = { qui: ui.role, d: 0, heure: heure(), preuve: f.preuve }; audit(ui.role, `Tâche close : ${o.texte}. ${f.preuve}`); },
  clorelot(f, a) { lot(a).statut = 'cloture'; audit('Gérant', `${lot(a).nom} clos. Motif : ${f.motif}`); if (S.brouillon?.lot === a) S.brouillon = null; },
  avis(f, a) { S.reports.find(r => r.id === a).avis = f.avis; audit('Vétérinaire', 'Avis sanitaire donné'); },
  vente(f) {
    const l = lot(f.lot), dispo = Math.max(0, Math.floor(E.vendables(l, vus(), S.ventes, S.consignes) / 30)), n = +f.plateaux;
    if (n > dispo) { dire(`Vente refusée : ${dispo} plateaux vendables dans le ${l.nom}. Les œufs sous délai d’attente ne comptent pas.`); return false; }
    S.ventes.push({ id: uid(), d: 0, lot: f.lot, plateaux: n, prix: +f.prix, client: f.client, paye: !!f.paye }); audit('Gérant', `Vente ${l.nom} : ${n} plateaux à ${f.prix} FCFA`);
  },
  achat(f) { S.achats.push({ id: uid(), d: 0, kg: +f.kg, prix: +f.prix }); mouvement(S.stocks[0], 'Entrée', +f.kg, 'Achat d’aliment', 'Gérant'); audit('Gérant', `Achat d’aliment : ${f.kg} kg à ${f.prix} FCFA`); },
  nuser(f) { S.utilisateurs.push({ id: uid(), nom: f.nom, role: f.role, actif: true }); audit('Promoteur', `Compte créé : ${f.nom}, ${f.role}`); },
  seuils(f) {
    const x = S.seuilsLot[ui.lot], noms = { mortPct: 'Mortalité %', mortRatio: 'Mortalité relative', mortMin: 'Minimum de morts', ponteRatio: 'Ponte', tempMin: 'Température min.', tempMax: 'Température max.', delaiAccuse: 'Délai de réponse' };
    if (+f.tempMin >= +f.tempMax) { dire('La température minimale doit être sous la maximale.'); return false; }
    const ch = Object.keys(noms).filter(k => +f[k] !== x[k]); if (!ch.length) { dire('Aucune valeur changée.'); return false; }
    const quoi = ch.map(k => `${noms[k]} : ${x[k]} → ${+f[k]}`).join(', '); ch.forEach(k => x[k] = +f[k]);
    S.histoSeuils.unshift({ lot: ui.lot, d: 0, heure: heure(), qui: ui.role, quoi, motif: f.motif }); audit(ui.role, `Seuils ${lot(ui.lot).nom}. ${quoi}. Motif : ${f.motif}`); dire('Seuils enregistrés.');
  }
};
document.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (t && !t.disabled) A[t.dataset.act]?.(t.dataset.a || ''); });
document.addEventListener('keydown', e => { if (!surTel() || tel().etape !== 'code' || dlg.open || e.ctrlKey || e.metaKey || e.altKey) return; if (/^\d$/.test(e.key)) A.chiffre(e.key); else if (e.key === 'Backspace') A.efface(); });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target; if (F[f.dataset.form](Object.fromEntries(new FormData(f, e.submitter)), f.dataset.a) === false) return; if (dlg.open) dlg.close(); document.body.append(bulle); maj(); });
document.addEventListener('input', e => { const t = e.target.dataset; if (t.txt) S.brouillon[t.txt] = e.target.value; else if (t.inc) ui.inc[t.inc] = e.target.value; else return; garder(); });
document.addEventListener('change', async e => {
  const t = e.target, k = t.dataset;
  if (k.num) { const v = parseFloat(t.value.replace(',', '.')); S.brouillon[k.num] = Number.isNaN(v) ? (NULS.includes(k.num) ? null : 0) : k.num === 'temp' ? Math.min(60, Math.max(0, v)) : k.num === 'hygro' ? Math.min(100, borne(v)) : borne(v); return maj(); }
  if (k.part2) { S.partage[k.part2] = t.value.trim() || 'Non précisée'; audit('Promoteur', 'Raison du partage : ' + S.partage[k.part2]); return maj(); }
  if (k.ch === 'duree') { if (t.value) { S.partage.fin = +t.value; audit('Promoteur', 'Partage autorisé jusqu’au ' + dCourt(S.partage.fin)); } return maj(); }
  if (k.part) { S.partage.donnees[k.part] = t.checked; audit('Promoteur', `Partage « ${k.part} » ${t.checked ? 'autorisé' : 'retiré'}`); return maj(); }
  if (k.ch === 'lot') { ui.lot = t.value; return rendre(); } if (k.ch === 'jours') { ui.jours = +t.value; return rendre(); }
  if (k.ch === 'partage') { S.partage.jours = +t.value; return maj(); }
  if (k.ch === 'type') { const on = t.value === 'Traitement', z = $('#trait'); z.hidden = !on; z.querySelectorAll('input').forEach(i => i.disabled = !on); return; }
  if (k.photo && t.files[0]) {
    const f = t.files[0];
    try { const im = await createImageBitmap(f), q = Math.min(1, 480 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * q; c.height = im.height * q; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const u = c.toDataURL('image/jpeg', .6); (k.photo === 'rapport' ? S.brouillon : ui.inc).photos.push(u); dire(`Photo réduite de ${fr(f.size / 1024)} à ${fr(u.length * .75 / 1024)} Ko.`); maj(); } catch { dire('Cette photo ne peut pas être lue.'); }
  }
});
rendre();
telechargement = { save: async ({ filename, data }) => { const l = document.createElement('a'); l.href = URL.createObjectURL(data); l.download = filename; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 5000); } };
}
