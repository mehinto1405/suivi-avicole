{
const E = window.Engine, fr = E.fr, $ = s => document.querySelector(s), CLE = 'suivi-avicole-v1';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ROLES = ['Animalier', 'Gérant', 'Vétérinaire', 'Promoteur', 'Institution'];
const ONGLETS = {
  Animalier: ['Accueil', 'Incident', 'Consignes', 'Historique'],
  Gérant: ['Rapports', 'Incidents', 'Lots', 'Stocks', 'Ventes et achats', 'Calendrier'],
  Vétérinaire: ['Cas à traiter', 'Courbes', 'Prophylaxie', 'Visites', 'Seuils'],
  Promoteur: ['Tableau de bord', 'Rapports', 'Santé', 'Finances', 'Partage', 'Utilisateurs', 'Journal'],
  Institution: ['Synthèse', 'Rapports périodiques']
};
const dlg = $('#dlg'), bulle = $('#toast');
let S, telechargement = null;
const ui = { role: 'Animalier', tab: {}, lot: 'B', jours: 30, incident: null };
try { S = JSON.parse(localStorage.getItem(CLE)); } catch { S = null; }
if (!S || S.v !== 1) S = seed();
if (!S.ventes) seedFinance(S);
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
const alertes = (rs, depuis = -1) => S.lots.flatMap(l => { const o = []; for (let d = depuis; d <= 0; d++) o.push(...E.alertesDuJour(l, rs, d, S.seuils)); return o; }).sort((a, b) => b.d - a.d || E.NIVEAU[a.niveau] - E.NIVEAU[b.niveau]);
const manquants = () => S.lots.filter(l => !E.trouve(vus(), l.id, 0));
const etq = (t, c = '') => `<span class="et ${c}">${esc(t)}</span>`;
const coulN = { critique: 'r', alerte: 'j', info: '' }, nomN = { critique: 'Critique', alerte: 'Alerte', info: 'Information' };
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
const enAttente = () => S.reports.filter(r => r.recuJour == null).length + S.incidents.filter(i => i.local || i.photosEnAttente).length + S.consignes.filter(c => c.faitLocal).length;
function synchroniser() {
  const n = enAttente();
  S.reports.filter(r => r.recuJour == null).forEach(r => { r.recuJour = 0; r.recuA = heure(); });
  S.incidents.forEach(i => { delete i.local; delete i.photosEnAttente; });
  S.consignes.forEach(c => { delete c.faitLocal; delete c.pasRecue; });
  if (n) { audit('Système', pluriel(n, 'élément') + ' reçu' + (n > 1 ? 's' : '') + ' après une coupure'); }
  dire(n ? pluriel(n, 'élément') + ' envoyé' + (n > 1 ? 's' : '') + '. Rien n’a été perdu.' : 'Connexion rétablie.');
}

// --- animalier
const POULE = `<svg class="poule" viewBox="0 0 360 150" aria-hidden="true"><path fill="#f7b916" d="M0 0h360v150H0z"/><circle cx="292" cy="44" r="26" fill="#ffe08a"/><path d="M0 112q90-26 190-8t170-10v56H0z" fill="#1f7a45"/><path d="M0 128q110-18 210-4t150-6v32H0z" fill="#17452b"/><path d="M112 124c-40-2-60-34-52-70 14 12 26 16 44 14 22-3 30-20 38-34 6-11 26-12 32 2 5 12 0 22 1 36 3 32-20 54-63 52z" fill="#a4482a"/><path d="M96 78c22-2 44 6 48 22-18 14-46 12-58-4z" fill="#7d331c"/><path d="M146 26c-2-10 8-12 10-6 2-8 12-6 11 2 8-2 9 8 4 11z" fill="#c62a22"/><path d="M174 42l16 5-15 6z" fill="#f2d27a"/><path d="M168 52c8 2 8 14 1 15-6-2-6-10-1-15z" fill="#c62a22"/><circle cx="162" cy="40" r="3.4" fill="#1d1208"/><path d="M106 122v14m-7 0h14M128 120v14m-7 0h14" stroke="#f2d27a" stroke-width="4" fill="none"/><ellipse cx="226" cy="130" rx="13" ry="10" fill="#f3dcc0"/><ellipse cx="250" cy="133" rx="13" ry="10" fill="#e6c49e"/></svg>`;
const IC = { Accueil: 'M4 11l8-7 8 7v9H4z', Incident: 'M12 4l9 16H3zM12 10v4m0 3v0.5', Consignes: 'M6 4h12v16H6zM9 9h6M9 13h6', Historique: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2' };
const LIRE = {
  0: 'Combien de poules sont mortes aujourd’hui ? Appuyez sur plus ou sur moins.', 1: 'Combien de plateaux d’œufs avez-vous ramassés ? Comptez aussi les œufs cassés.',
  2: 'Combien de sacs d’aliment avez-vous donnés ? Est-ce que les poules boivent comme d’habitude ?', 3: 'Avez-vous vu des poules malades ? Appuyez sur ce que vous avez vu.', 4: 'Relisez, puis appuyez sur Envoyer.'
};
const cpt = (k, v, lab, pas = 1) => `<label for="c-${k}">${lab}</label><div class="cpt"><button data-act="moins" data-a="${k}|${pas}" aria-label="Moins : ${lab}">−</button><input id="c-${k}" data-num="${k}" inputmode="decimal" value="${v}"><button data-act="plus" data-a="${k}|${pas}" aria-label="Plus : ${lab}">+</button></div>`;
const puces = (k, xs, v) => `<div class="choix">${xs.map(x => `<button data-act="puce" data-a="${k}|${x}" aria-pressed="${Array.isArray(v) ? v.includes(x) : v === x}">${x}</button>`).join('')}</div>`;
const depuisBrouillon = w => ({ lot: w.lot, d: 0, morts: w.morts, retires: w.retires, oeufs: w.plateaux * 30 + w.unites, casses: w.casses, aliment: w.sacs * 50 + w.kg, eau: w.eau, symptomes: w.symptomes });
const NOUV = (l, auteur) => ({ lot: l, auteur, etape: 0, debut: Date.now(), morts: 0, cause: '', retires: 0, plateaux: 0, unites: 0, casses: 0, sacs: 0, kg: 0, eau: 'Normale', ambiance: 'Normale', symptomes: [], interventions: [], note: '', photos: [] });
function assistant() {
  const w = S.brouillon, l = lot(w.lot), r = depuisBrouillon(w), ctr = E.coherence(l, S.reports, r), bloc = ctr.some(c => c.type === 'bloquant');
  const n = E.effectif(l, S.reports, -1);
  const pages = [
    () => `<h3>Mortalité, ${l.nom}</h3><p class="p">${n} poules hier soir.</p>${cpt('morts', w.morts, 'Poules mortes')}${w.morts ? '<label>Cause possible</label>' + puces('cause', ['Maladie', 'Chaleur', 'Prédateur', 'Accident', 'Inconnue'], w.cause) : ''}${cpt('retires', w.retires, 'Poules retirées ou vendues')}<p><b>Il reste ${n - w.morts - w.retires} poules.</b> <span class="p">Calcul automatique.</span></p>`,
    () => `<h3>Œufs ramassés</h3>${cpt('plateaux', w.plateaux, 'Plateaux de 30')}${cpt('unites', w.unites, 'Œufs en plus')}<p><b>Total : ${r.oeufs} œufs</b></p>${cpt('casses', w.casses, 'Dont cassés ou déclassés')}`,
    () => `<h3>Aliment et eau</h3>${cpt('sacs', w.sacs, 'Sacs de 50 kg')}${cpt('kg', w.kg, 'Kilos en plus', 5)}<p><b>Total : ${fr(r.aliment)} kg</b></p><label>Les poules boivent</label>${puces('eau', ['Normale', 'En baisse', 'En hausse'], w.eau)}<label>Température et air du bâtiment</label>${puces('ambiance', ['Normale', 'Trop chaud', 'Trop froid', 'Mal ventilé'], w.ambiance)}`,
    () => `<h3>Santé et travaux</h3><label>Ce que vous avez vu</label>${puces('symptomes', ['Toux', 'Diarrhée', 'Plumage abîmé', 'Boiterie', 'Baisse d’activité'], w.symptomes)}<p class="p">Rien de spécial ? Continuez.</p><label>Travaux faits</label>${puces('interventions', ['Vaccin', 'Traitement', 'Nettoyage', 'Désinfection'], w.interventions)}${imgs(w.photos)}<div class="fichier">Ajouter une photo<input id="ph-r" type="file" accept="image/*" data-photo="rapport" aria-label="Ajouter une photo"></div>`,
    () => `<h3>Vérifier et envoyer</h3>${ctr.map(c => `<div class="avis ${c.type === 'bloquant' ? 'r' : ''}">${esc(c.texte)}</div>`).join('')}<table><tbody>${[['Poules mortes', w.morts + (w.cause ? ', ' + w.cause.toLowerCase() : '')], ['Retirées', w.retires], ['Œufs', r.oeufs + ', dont ' + w.casses + ' cassés'], ['Aliment', fr(r.aliment) + ' kg'], ['Eau', w.eau], ['Signes de maladie', w.symptomes.join(', ') || 'Aucun']].map(x => `<tr><td>${x[0]}</td><td class="n"><b>${esc(x[1])}</b></td></tr>`).join('')}</tbody></table><label style="margin-top:14px" for="note">Note, si besoin<textarea id="note" rows="2" data-txt="note">${esc(w.note)}</textarea></label>`
  ];
  return `<div class="act" style="justify-content:space-between;margin-bottom:10px">${b('fermer', '', 'Fermer')}${b('lire', w.etape, 'Écouter')}</div><div class="prog" aria-label="Étape ${w.etape + 1} sur 5">${pages.map((_, i) => `<i class="${i <= w.etape ? 'ok' : ''}"></i>`).join('')}</div>${pages[w.etape]()}<div class="pied">${w.etape ? b('etape', -1, 'Retour') : '<span></span>'}${w.etape < 4 ? b('etape', 1, 'Continuer', 'jaune') : `<button class="plein" data-act="envoyer" ${bloc ? 'disabled' : ''}>${ctr.length && !bloc ? 'Oui, envoyer' : 'Envoyer'}</button>`}</div>`;
}
const attentes = d => S.lots.map(l => ({ l, a: E.attente(S.consignes.filter(c => !c.pasRecue || ui.role !== 'Animalier'), l.id, d) })).filter(x => x.a);
const avisAttente = () => attentes(0).map(({ l, a }) => `<div class="avis r"><p><b>${l.nom} : œufs à écarter de la vente</b></p><p>Traitement ${esc(a.produit)}. Encore ${pluriel(a.reste, 'jour')}, reprise ${dLong(a.fin)}.</p></div>`).join('');
const ANIM = {
  Accueil() {
    if (S.brouillon && S.brouillon.ouvert && S.brouillon.auteur === 'Animalier') return assistant();
    if (ui.envoye) { const e = ui.envoye; return `<p class="recu">${S.net ? 'Rapport envoyé.' : 'Rapport gardé dans le téléphone. Il partira tout seul au retour du réseau.'}</p><p>Rempli en ${e.duree < 60 ? pluriel(e.duree, 'seconde') : Math.floor(e.duree / 60) + ' min ' + e.duree % 60 + ' s'}.</p>${e.al.filter(a => a.niveau !== 'info').map(a => `<div class="avis ${coulN[a.niveau]}">${esc(a.texte)}</div>`).join('')}${e.al.some(a => a.niveau !== 'info') ? `<div class="avis"><b>En attendant le vétérinaire</b><p>Isolez les poules malades. Lavez-vous les mains et les bottes. Ne laissez entrer personne.</p></div>${S.net ? '' : b('sms', 'r', 'Prévenir par SMS', 'jaune gros')}` : ''}${b('retour', '', 'Retour à l’accueil', 'plein gros')}`; }
    const cs = S.consignes.filter(c => !c.fait && !c.pasRecue);
    return POULE + avisAttente() + S.lots.map(l => { const r = E.trouve(S.reports, l.id, 0), br = S.brouillon && S.brouillon.auteur === 'Animalier' && S.brouillon.lot === l.id; return `<div class="lotc"><h4>${l.nom}, ${l.bat}</h4><span class="p">${E.effectif(l, S.reports, 0)} poules</span>${r ? `<p style="margin:8px 0 0">${r.recuJour == null ? etq('En attente de réseau', 'j') : etq('Reçu à ' + r.recuA, 'v')}</p>` : b('rapport', l.id, br ? 'Reprendre le rapport' : 'Remplir le rapport', 'jaune')}</div>`; }).join('') + (cs.length ? `<div class="avis v"><b>${pluriel(cs.length, 'consigne')} à faire</b></div>${b('tab', 'Consignes', 'Voir les consignes', 'gros')}` : '') + b('tab', 'Incident', 'Signaler un problème', 'gros');
  },
  Incident() {
    const i = ui.inc ??= { lot: 'B', type: 'Maladie', urgence: 'Urgent', texte: '', photos: [] };
    return `<h3>Signaler un problème</h3><label>Lot</label>${puces('inc.lot', S.lots.map(l => l.id), i.lot)}<label>Problème</label>${puces('inc.type', ['Maladie', 'Mortalité', 'Eau ou aliment', 'Bâtiment', 'Prédateur ou vol'], i.type)}<label>C'est</label>${puces('inc.urgence', ['Très urgent', 'Urgent', 'Pas pressé'], i.urgence)}<label for="inc-t">Que se passe-t-il ?<textarea id="inc-t" rows="3" data-inc="texte">${esc(i.texte)}</textarea></label>${imgs(i.photos)}<div class="fichier" style="margin-bottom:12px">Ajouter une photo<input id="ph-i" type="file" accept="image/*" data-photo="incident" aria-label="Ajouter une photo"></div>${b('incident', '', 'Envoyer', 'plein gros')}${S.net ? '' : '<p class="p">Sans réseau : un SMS prérempli sera proposé si c’est urgent.</p>'}`;
  },
  Consignes() {
    const cs = S.consignes.filter(c => !c.pasRecue).sort((a, c) => !!a.fait - !!c.fait || c.d - a.d);
    return `<h3>Consignes du vétérinaire</h3>${cs.map(c => `<div class="lotc"><h4>${lot(c.lot).nom} : ${c.type.toLowerCase()}</h4><p>${esc(c.texte)}</p>${c.type === 'Traitement' ? `<p><b>${esc(c.produit)}</b>, ${pluriel(c.duree, 'jour')}. Œufs à écarter jusqu’au ${dCourt(c.debut + c.duree + c.attente - 1)} inclus.</p>` : ''}<div class="act">${b('dire', c.id, 'Écouter')}${c.fait ? etq('Fait ' + dLong(c.fait.d) + ' à ' + c.fait.heure, 'v') : b('fait', c.id, 'C’est fait', 'plein').replace('class="plein"', 'class="plein" style="width:auto;margin:0"')}</div></div>`).join('') || vide('Aucune consigne pour le moment.')}`;
  },
  Historique() {
    const rs = S.reports.filter(r => r.d > -15).sort((a, c) => c.d - a.d || a.lot.localeCompare(c.lot));
    return `<h3>Mes rapports</h3>${rs.map(r => `<div class="lig"><div><b>${lot(r.lot).nom}, ${dLong(r.d)}</b><p class="p">${r.oeufs} œufs, ${pluriel(r.morts, 'mort')}</p></div>${r.recuJour == null ? etq('En attente', 'j') : r.statut === 'valide' ? etq('Validé', 'v') : etq('Reçu')}</div>`).join('')}`;
  }
};
function vueAnimalier() {
  const t = onglet(), att = enAttente();
  const recus = alertes(vus(), 0), vet = S.consignes.filter(c => c.pasRecue).length;
  return `<div class="terrain"><div class="tel"><div class="ecran"><div class="etat"><span id="horloge">${heure()}</span><span>${S.net ? '4G' : 'Pas de réseau'}</span></div><div class="sync ${S.net && !att ? '' : 'off'}">${att ? pluriel(att, 'élément') + ' en attente d’envoi' : S.net ? 'Tout est envoyé' : 'Hors ligne : vous pouvez continuer'}</div><div class="corps" id="corps">${ANIM[t]()}</div><nav class="bar" aria-label="Application">${ONGLETS.Animalier.map(o => `<button data-act="tab" data-a="${o}" ${o === t ? 'aria-current="page"' : ''}><svg width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${IC[o]}"/></svg>${o}</button>`).join('')}</nav></div></div>
  <section><h2>${S.net ? 'Ce que les autres reçoivent' : 'Les autres ne voient encore rien'}</h2><p>${S.net ? 'Remplissez un rapport dans le téléphone. Coupez le réseau en haut de page pour essayer la saisie hors ligne.' : 'Le téléphone garde tout. Rétablissez le réseau : l’envoi se fait seul, avec l’heure de saisie d’origine.'}</p>
  <div class="pan"><h3>Rapports du jour</h3>${S.lots.map(l => { const r = E.trouve(vus(), l.id, 0); return `<div class="lig"><div><b>${l.nom}</b><p class="p">${r ? `Saisi à ${r.saisiA}, reçu à ${r.recuA}` : 'Le serveur ne sait pas s’il est rempli : il affiche « non reçu ».'}</p></div>${r ? etq('Reçu', 'v') : etq('Non reçu', 'j')}</div>`; }).join('')}</div>
  <div class="pan"><h3>Alertes parties aujourd'hui</h3>${recus.map(a => `<div class="lig"><div>${lot(a.lot).nom} : ${esc(a.texte)}</div>${etq(nomN[a.niveau], coulN[a.niveau])}</div>`).join('') || vide('Aucune alerte tirée des rapports du jour.')}${S.sms.map(m => `<div class="lig"><div><b>SMS ${dLong(m.d)} à ${m.heure}</b><p class="p">${esc(m.texte)}</p></div>${etq('Sans internet', 'j')}</div>`).join('')}${vet ? `<p class="p">${pluriel(vet, 'consigne')} du vétérinaire en attente du réseau.</p>` : ''}</div></section></div>`;
}

// --- vues web
const kpi = (v, t, mal) => `<div><b class="${mal ? 'mal' : ''}">${v}</b><span>${t}</span></div>`;
function indicateurs(l, rs, o = {}) {
  const d = jourRef(l, rs); if (d == null) return vide('Aucun rapport reçu cette semaine.');
  const r = E.trouve(rs, l.id, d), n = E.effectif(l, rs, d), p = E.ponte(l, rs, d), no = E.norme(E.age(l, d)), cum = 100 * (l.effectifInitial - n) / l.effectifInitial;
  return `<div class="kpis">${o.effectif === false ? '' : kpi(fr(n), 'poules, sur ' + fr(l.effectifInitial) + ' au départ')}${o.ponte === false ? '' : kpi(fr(p, 1) + ' %', 'de ponte ' + dLong(d) + ', souche : ' + fr(no.bas) + ' à ' + fr(no.haut) + ' %', p < no.bas - 6)}${o.mortalite === false ? '' : kpi(fr(r.morts), (r.morts > 1 ? 'morts ' : 'mort ') + dLong(d) + ', pertes cumulées ' + fr(cum, 1) + ' %', r.morts >= 3)}${o.sobre ? '' : kpi(fr(1000 * r.aliment / n) + ' g', 'd’aliment par poule') + kpi(fr(100 * r.casses / (r.oeufs || 1), 1) + ' %', 'd’œufs cassés')}</div>`;
}
const courbes = (l, j, o = {}) => `${o.ponte === false ? '' : `<div class="pan"><h3>Taux de ponte, en %</h3><p class="p">Ligne : ${l.nom}. Bande claire : norme de la souche à cet âge. Coupure : rapport absent.</p>${chart('ponte', l.id, j)}</div>`}${o.mortalite === false ? '' : `<div class="pan"><h3>Poules mortes par jour</h3>${chart('mort', l.id, j, 1)}</div>`}`;
const listeAlertes = (rs, dep = -1) => alertes(rs, dep).filter(a => a.niveau !== 'info').map(a => `<div class="lig"><div><b>${lot(a.lot).nom}, ${dLong(a.d)}</b><p>${esc(a.texte)}</p></div>${etq(nomN[a.niveau], coulN[a.niveau])}</div>`).join('') || vide('Aucune alerte.');
const TYPES_INC = { ouvert: ['À traiter', 'r'], repondu: ['Réponse donnée', 'j'], clos: ['Clos', 'v'] };
const filInc = i => `<p>${esc(i.texte) || 'Sans description.'}</p>${imgs(i.photosEnAttente ? [] : i.photos)}${i.photosEnAttente && i.photos.length ? '<p class="p">Photo en attente du réseau.</p>' : ''}${i.fil.map(f => `<div class="avis v"><b>${esc(f.qui)}, ${dLong(f.d)} à ${f.heure} : ${esc(f.type.toLowerCase())}</b><p>${esc(f.texte)}</p></div>`).join('')}`;
const carteInc = (i, act = '') => `<div class="pan"><div class="lig"><div><h3 style="margin:0">${lot(i.lot).nom} : ${esc(i.type.toLowerCase())}</h3><p class="p">${dLong(i.d)} à ${i.heure}, par ${i.via}</p></div>${etq(i.urgence, i.urgence === 'Pas pressé' ? '' : 'r')}${etq(...TYPES_INC[i.statut])}</div>${filInc(i)}<div class="act">${act}</div></div>`;
const ORDRE = { ouvert: 0, repondu: 1, clos: 2 };
const triInc = () => incVus().sort((a, c) => ORDRE[a.statut] - ORDRE[c.statut] || c.d - a.d || c.heure.localeCompare(a.heure));
function tableRapports(rs, avecAction) {
  return `<div class="scroll"><table><thead><tr><th>Jour</th><th>Lot</th><th class="n">Morts</th><th class="n">Œufs</th><th class="n">Ponte</th><th class="n">Aliment</th><th>Saisi / reçu</th><th>État</th>${avecAction ? '<th></th>' : ''}</tr></thead><tbody>${rs.map(r => `<tr><td>${dCourt(r.d)}</td><td>${r.lot}</td><td class="n">${r.morts}</td><td class="n">${r.oeufs}</td><td class="n">${fr(E.ponte(lot(r.lot), vus(), r.d), 1)} %</td><td class="n">${fr(r.aliment)} kg</td><td>${r.saisiA} / ${r.recuJour > r.d ? dCourt(r.recuJour) + ' ' : ''}${r.recuA}${r.saisiJour > r.d ? '<br>' + etq('En retard', 'j') : ''}</td><td>${r.statut === 'valide' ? etq('Validé', 'v') : etq('À valider', 'j')}${r.corrections.length ? '<br><small>Corrigé</small>' : ''}</td>${avecAction ? `<td>${b('voir', r.id, 'Ouvrir')}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}
const recents = n => vus().filter(r => r.d > -n).sort((a, c) => c.d - a.d || a.lot.localeCompare(c.lot));
const calendrier = (peut) => `<div class="pan">${S.operations.slice().sort((a, c) => a.fait - c.fait || a.d - c.d).map(o => `<div class="lig"><div><b>${esc(o.type)}, ${lot(o.lot).nom}</b><p>${esc(o.texte)}, ${dLong(o.d)}</p></div>${o.fait ? etq('Fait', 'v') : o.d < 0 ? etq('En retard', 'r') : o.d <= 3 ? etq('Dans ' + pluriel(o.d, 'jour'), 'j') : etq('Prévu')}${!o.fait && peut ? b('opfait', o.id, 'Marquer fait') : ''}</div>`).join('')}</div>`;
const fcfa = n => n == null ? '–' : fr(n) + ' FCFA';
const kpiFin = (f, inst) => `<div class="kpis">${kpi(fcfa(f.ca), 'de ventes, ' + pluriel(f.plateaux, 'plateau').replace(/us$/, 'ux'))}${kpi(fcfa(f.coutAliment), 'd’aliment consommé')}${kpi(fcfa(f.marge), 'de marge sur aliment', f.marge < 0)}${inst ? '' : kpi(fcfa(f.impayes), 'encore à encaisser, toutes dates')}</div><p class="p">Marge avant salaires, soins, bâtiments et remboursement. Aliment compté à ${fr(f.prixKg)} FCFA le kilo, prix d’achat moyen.</p>`;
const vueFinances = peut => {
  const f = E.finance(vus(), S.ventes, S.achats, ui.jours), ops = [...S.ventes.map(v => ({ ...v, v: 1 })), ...S.achats].filter(o => o.d > -ui.jours).sort((a, c) => c.d - a.d);
  return titre('Ventes et achats', 'Tous les lots, sur ' + ui.jours + ' jours.', choixJours() + (peut ? b('achat', '', 'Noter un achat') + b('vente', '', 'Noter une vente', 'plein') : '')) + avisAttente() + kpiFin(f) + `<div class="pan">${S.lots.map(l => `<div class="lig"><div><b>${esc(l.nom)}</b></div><span>${pluriel(Math.max(0, Math.floor(E.vendables(l, vus(), S.ventes, S.consignes) / 30)), 'plateau').replace(/us$/, 'ux')} à vendre</span></div>`).join('')}</div><div class="pan">${ops.map(o => o.v ? `<div class="lig"><div><b>Vente, ${lot(o.lot).nom}, ${dLong(o.d)}</b><p>${o.plateaux} plateaux à ${fcfa(o.prix)}, ${esc(o.client)}</p></div><b>${fcfa(o.plateaux * o.prix)}</b>${o.paye ? etq('Payé', 'v') : etq('À encaisser', 'j')}${!o.paye && peut ? b('paye', o.id, 'Marquer payé') : ''}</div>` : `<div class="lig"><div><b>Achat d’aliment, ${dLong(o.d)}</b><p>${fr(o.kg)} kg à ${fcfa(o.prix)} le kilo</p></div><b>−${fcfa(o.kg * o.prix)}</b></div>`).join('') || vide('Aucune opération sur la période.')}</div>`;
};
const VUES = {
  'Gérant/Ventes et achats': () => vueFinances(true),
  'Promoteur/Finances': () => vueFinances(false),
  'Gérant/Rapports'() {
    if (S.brouillon && S.brouillon.ouvert && S.brouillon.auteur === 'Gérant') return `<div style="max-width:520px">${assistant()}</div>`;
    const av = vus().filter(r => r.statut !== 'valide'), m = manquants();
    return titre(av.length ? pluriel(av.length, 'rapport') + ' à valider' : 'Tous les rapports sont validés', 'Un rapport validé est verrouillé. Toute correction demande un motif.', b('csv', '', 'Exporter en CSV')) + m.map(l => `<div class="avis"><div class="lig" style="padding:0"><div><b>${l.nom} : rapport du jour non reçu</b><p>Oubli ou absence de réseau, le serveur ne peut pas le savoir. Limite : ${S.seuils.heureLimite}.</p></div>${b('relance', l.id, 'Relancer')}${b('remplacer', l.id, 'Saisir à sa place')}</div></div>`).join('') + tableRapports(recents(14), true);
  },
  'Gérant/Incidents': () => titre('Incidents', 'Suivi jusqu’à la clôture.') + (triInc().map(i => carteInc(i, i.statut === 'clos' ? '' : b('clore', i.id, 'Clore l’incident'))).join('') || vide('Aucun incident.')),
  'Gérant/Lots': () => titre('Lots', 'L’effectif présent se calcule à partir des rapports.', b('nlot', '', 'Ajouter un lot', 'plein')) + `<div class="duo">${S.lots.map(l => `<div class="pan"><h3>${esc(l.nom)}</h3><table><tbody>${[['Bâtiment', l.bat], ['Souche', l.souche], ['Âge', fr(Math.floor(l.ageSem)) + ' semaines'], ['Effectif de départ', fr(l.effectifInitial)], ['Présentes', fr(E.effectif(l, vus(), 0))]].map(x => `<tr><td>${x[0]}</td><td class="n"><b>${esc(x[1])}</b></td></tr>`).join('')}</tbody></table></div>`).join('')}</div>`,
  'Gérant/Stocks'() {
    const conso = S.lots.reduce((t, l) => t + (E.semainePassee(l, vus(), 0, r => r.aliment) || 0), 0);
    return titre('Stocks', 'L’aliment baisse seul à chaque rapport reçu.') + `<div class="pan">${S.stocks.map(s => `<div class="lig"><div><b>${esc(s.nom)}</b><p>${fr(s.qte)} ${s.unite}${s.id === 's1' && conso ? ', environ ' + pluriel(Math.floor(s.qte / conso), 'jour') + ' au rythme actuel' : ''}</p></div>${s.qte < s.seuil ? etq('Stock bas, seuil ' + fr(s.seuil), 'r') : etq('Suffisant', 'v')}${b('stock', s.id, 'Ajouter une entrée')}</div>`).join('')}</div>`;
  },
  'Gérant/Calendrier': () => titre('Calendrier des opérations', 'Vaccinations, désinfections, contrôles.', b('nop', '', 'Ajouter', 'plein')) + calendrier(true),
  'Vétérinaire/Cas à traiter'() {
    const n = incVus().filter(i => i.statut === 'ouvert').length;
    return titre(n ? pluriel(n, 'cas') .replace(/s+$/, 's') + ' à traiter' : 'Aucun cas en attente', 'Les rapports et signalements reçus, le plus urgent d’abord.') + `<div class="duo large"><div>${triInc().map(i => carteInc(i, i.statut === 'clos' ? '' : b('repondre', i.id, 'Répondre à distance', 'plein') + b('visite', i.lot, 'Fiche de visite'))).join('') || vide('Aucun incident.')}</div><div><div class="pan"><h3>Alertes des derniers jours</h3>${listeAlertes(vus(), -2)}</div><div class="pan"><h3>Consignes données</h3>${S.consignes.map(c => `<div class="lig"><div><b>${lot(c.lot).nom}, ${dLong(c.d)}</b><p>${esc(c.texte)}</p></div>${c.fait && !c.faitLocal ? etq('Appliquée', 'v') : etq('Pas encore confirmée', 'j')}</div>`).join('')}</div></div></div>`;
  },
  'Vétérinaire/Courbes': () => { const l = lot(ui.lot); return titre('Historique du ' + l.nom, l.bat + ', ' + fr(Math.floor(l.ageSem)) + ' semaines', choixLot() + choixJours()) + indicateurs(l, vus()) + courbes(l, ui.jours) + `<div class="pan"><h3>Observations</h3>${vus().filter(r => r.lot === l.id && (r.symptomes.length || r.note) && r.d >= -ui.jours).sort((a, c) => c.d - a.d).map(r => `<div class="lig"><div><b>${dLong(r.d)}</b><p>${esc([...r.symptomes, r.note].filter(Boolean).join('. '))}</p>${imgs(r.photos)}</div></div>`).join('') || vide('Aucun symptôme signalé sur la période.')}</div>`; },
  'Vétérinaire/Prophylaxie': () => titre('Plan de prophylaxie', 'Le gérant et l’animalier reçoivent un rappel avant chaque date.', b('nop', '', 'Ajouter une date', 'plein')) + calendrier(false),
  'Vétérinaire/Visites': () => titre('Fiches de visite', 'Constats et actions après déplacement.', b('visite', ui.lot, 'Nouvelle fiche', 'plein')) + (S.visites.map(v => `<div class="pan"><h3>${lot(v.lot).nom}, ${dLong(v.d)}</h3><p><b>Constat.</b> ${esc(v.constat)}</p><p><b>Actions.</b> ${esc(v.actions)}</p></div>`).join('') || vide('Aucune visite enregistrée.')),
  'Vétérinaire/Seuils': () => titre('Seuils d’alerte', 'Valeurs de départ tirées d’une étude néerlandaise sur 61 lots de pondeuses. À adapter à ce site.') + `<form class="pan" data-form="seuils" style="max-width:640px"><label>Mortalité du jour, en % du lot<input id="s-1" name="mortPct" type="number" step="0.01" min="0.01" max="5" value="${S.seuils.mortPct}" required></label><label>Mortalité du jour, en multiple de la semaine passée<input id="s-2" name="mortRatio" type="number" step="0.1" min="1.1" max="20" value="${S.seuils.mortRatio}" required></label><label>Nombre minimal de morts pour alerter<input id="s-3" name="mortMin" type="number" step="1" min="1" max="50" value="${S.seuils.mortMin}" required></label><label>Ponte : alerter sous cette part de la semaine passée<input id="s-4" name="ponteRatio" type="number" step="0.01" min="0.5" max="0.99" value="${S.seuils.ponteRatio}" required></label><button class="plein">Enregistrer</button><p class="p" style="margin-top:12px">Avec ces seuils, les 30 derniers jours auraient donné ${pluriel(alertes(vus(), -30).filter(a => a.niveau !== 'info').length, 'alerte')}.</p></form>`,
  'Promoteur/Tableau de bord'() {
    const l = lot(ui.lot), al = alertes(vus()).filter(a => a.niveau === 'critique'), inc = incVus().filter(i => i.statut !== 'clos').length, noms = [...new Set(al.map(a => lot(a.lot).nom))];
    return titre(noms.length ? noms.join(' et ') + ' demande' + (noms.length > 1 ? 'nt' : '') + ' votre attention' : 'L’exploitation est stable', `${pluriel(inc, 'incident')} en cours. ${manquants().length ? pluriel(manquants().length, 'rapport') + ' du jour non reçu' + (manquants().length > 1 ? 's' : '') + '.' : 'Tous les rapports du jour sont reçus.'}`, choixLot() + choixJours() + b('pdf', '', 'Rapport PDF', 'plein')) + avisAttente() + indicateurs(l, vus()) + `<div class="duo large"><div>${courbes(l, ui.jours)}</div><div class="pan"><h3>Alertes, tous les lots</h3>${listeAlertes(vus(), -2)}</div></div>`;
  },
  'Promoteur/Rapports': () => titre('Rapports journaliers', 'Les 14 derniers jours.', b('csv', '', 'Exporter en CSV') + b('pdf', '', 'Rapport PDF', 'plein')) + tableRapports(recents(14), true),
  'Promoteur/Santé': () => titre('Incidents et consignes', 'Ce qui a été signalé, et ce que le vétérinaire a répondu.') + (triInc().map(i => carteInc(i)).join('') || vide('Aucun incident.')),
  'Promoteur/Partage'() {
    const p = S.partage, c = [['effectif', 'Effectif'], ['ponte', 'Production et taux de ponte'], ['mortalite', 'Mortalité'], ['regularite', 'Régularité des rapports'], ['evenements', 'Événements majeurs'], ['finance', 'Ventes, aliment et marge']];
    return titre(p.actif ? 'L’institution voit une synthèse' : 'Le partage est arrêté', 'Vous choisissez les données et la période. Les photos et échanges médicaux ne sont jamais partagés.') + `<div class="pan" style="max-width:640px">${c.map(([k, t]) => `<label class="coche"><input id="p-${k}" type="checkbox" data-part="${k}" ${p.donnees[k] ? 'checked' : ''} ${p.actif ? '' : 'disabled'}>${t}</label>`).join('')}<label style="margin-top:12px">Période visible<select id="p-j" data-ch="partage">${opts([['30', '30 derniers jours'], ['60', '60 derniers jours']], String(p.jours))}</select></label>${b('partage', '', p.actif ? 'Arrêter le partage' : 'Autoriser le partage', p.actif ? '' : 'plein')}<p class="p" style="margin-top:12px">L’institution est informée de la date d’arrêt. Vérifiez d’abord ce que prévoit votre contrat de prêt.</p></div>`;
  },
  'Promoteur/Utilisateurs': () => titre('Utilisateurs', 'Un compte par personne : chaque saisie garde son auteur.', b('nuser', '', 'Ajouter', 'plein')) + `<div class="pan">${S.utilisateurs.map(u => `<div class="lig"><div><b>${esc(u.nom)}</b><p class="p">${u.role}</p></div>${u.actif ? etq('Actif', 'v') : etq('Suspendu')}${u.role === 'Promoteur' ? '' : b('user', u.id, u.actif ? 'Suspendre' : 'Réactiver')}</div>`).join('')}</div>`,
  'Promoteur/Journal': () => titre('Journal d’audit', 'Qui a fait quoi, et quand. Non modifiable.') + `<div class="pan">${S.audit.slice(0, 60).map(a => `<div class="lig"><div><b>${esc(a.qui)}</b><p>${esc(a.quoi)}</p></div><small>${dCourt(a.d)}, ${a.heure}</small></div>`).join('')}</div>`,
  'Institution/Synthèse'() {
    const p = S.partage; if (!p.actif) return titre('Le promoteur a arrêté le partage', 'Aucune donnée n’est visible depuis le ' + dCourt(p.arret ?? 0) + '. Contactez le promoteur pour le rétablir.');
    const l = lot(ui.lot), f = E.fiabilite(S.lots, vus(), 30), o = p.donnees, ev = alertes(vus(), -p.jours + 1).filter(a => a.niveau === 'critique' && (a.type === 'mortalite' ? o.mortalite : o.ponte));
    return titre('Suivi de l’exploitation', 'Lecture seule, selon l’accord du promoteur.', choixLot() + choixJours(p.jours)) + indicateurs(l, vus(), { ...o, sobre: true }) + (o.finance ? `<h3>Ventes et aliment, tous les lots, ${Math.min(ui.jours, p.jours)} jours</h3>` + kpiFin(E.finance(vus(), S.ventes, S.achats, Math.min(ui.jours, p.jours)), true) : '') + `<div class="duo large"><div>${courbes(l, Math.min(ui.jours, p.jours), o)}</div><div>${o.regularite ? `<div class="pan"><h3>Peut-on se fier aux données ?</h3>${[['Rapports reçus', f.completude, f.recus + ' sur ' + f.attendus], ['Saisis le jour même, avant ' + E.SEUILS.heureLimite, f.ponctualite, fr(f.ponctualite) + ' %'], ['Sans valeur inhabituelle', f.sansEcart, fr(f.sansEcart) + ' %']].map(x => `<p style="margin:12px 0 4px;display:flex;justify-content:space-between"><span>${x[0]}</span><b>${x[2]}</b></p><div style="height:10px;border-radius:5px;background:var(--bande)"><div style="height:100%;border-radius:5px;background:var(--serie);width:${x[1]}%"></div></div>`).join('')}<p class="p" style="margin-top:14px">${f.corriges ? pluriel(f.corriges, 'rapport') + ' corrigé' + (f.corriges > 1 ? 's' : '') + ' après validation' : 'Aucune correction après validation'}, sur 30 jours et tous les lots.</p></div>` : ''}${o.evenements ? `<div class="pan"><h3>Événements majeurs</h3>${ev.map(a => `<div class="lig"><div><b>${lot(a.lot).nom}, ${dLong(a.d)}</b><p>${esc(a.texte)}</p></div></div>`).join('') || vide('Aucun sur la période.')}</div>` : ''}<p class="p">Ces indicateurs décrivent la production. Ils ne garantissent pas le remboursement.</p></div></div>`;
  },
  'Institution/Rapports périodiques': () => S.partage.actif ? titre('Rapports périodiques', 'Limités aux données autorisées, sur ' + S.partage.jours + ' jours.') + `<div class="pan" style="max-width:640px"><h3>Synthèse de l’exploitation</h3><p>Effectif, ponte, mortalité et régularité, par lot.</p>${b('pdf', 'inst', 'Télécharger le PDF', 'plein')}</div>` : VUES['Institution/Synthèse']()
};

// --- rendu
const onglet = () => ui.tab[ui.role] || ONGLETS[ui.role][0];
let cleVue = '';
function rendre() {
  const act = document.activeElement, foc = act && (act.id ? '#' + act.id : act.dataset?.act ? `[data-act="${act.dataset.act}"][data-a="${CSS.escape(act.dataset.a || '')}"]` : ''), haut = $('#corps')?.scrollTop || 0;
  const cle = ui.role + onglet() + (S.brouillon?.ouvert ? S.brouillon.etape : '') + !!ui.envoye, meme = cle === cleVue; cleVue = cle;
  $('#reseau').setAttribute('aria-checked', S.net); $('#reseau').textContent = S.net ? 'Réseau du site : actif' : 'Réseau du site : coupé';
  $('#roles').innerHTML = ROLES.map(r => `<button data-act="role" data-a="${r}" ${r === ui.role ? 'aria-current="page"' : ''}>${r}</button>`).join('');
  $('#app').innerHTML = ui.role === 'Animalier' ? vueAnimalier() : `<nav class="tabs" aria-label="${ui.role}">${ONGLETS[ui.role].map(o => `<button data-act="tab" data-a="${o}" ${o === onglet() ? 'aria-current="page"' : ''}>${o}</button>`).join('')}</nav>` + VUES[ui.role + '/' + onglet()]();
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
  reseau() { S.net = !S.net; if (S.net) synchroniser(); maj(); },
  jour() {
    const m = o => ['d', 'saisiJour', 'recuJour', 'debut', 'arret'].forEach(k => { if (typeof o[k] === 'number') o[k]--; });
    for (const k of ['reports', 'incidents', 'consignes', 'operations', 'audit', 'visites', 'sms', 'ventes', 'achats']) S[k].forEach(m);
    S.consignes.forEach(c => c.fait && m(c.fait)); S.incidents.forEach(i => i.fil.forEach(m)); m(S.partage); S.lots.forEach(l => l.ageSem += 1 / 7); S.brouillon = null; ui.envoye = null;
    dire('Un jour a passé. Les rapports du jour sont à remplir.'); maj();
  },
  reset() { ouvrir(`<form data-form="reset"><h3>Revenir à l’exemple de départ ?</h3><p>Vos saisies dans ce prototype seront effacées.</p>${boutons('Tout effacer')}</form>`); },
  'ferme-dlg'() { document.body.append(bulle); dlg.close(); }, retour() { ui.envoye = null; rendre(); },
  rapport(a) { if (!S.brouillon || S.brouillon.lot !== a || S.brouillon.auteur !== 'Animalier') S.brouillon = NOUV(a, 'Animalier'); S.brouillon.ouvert = true; maj(); },
  remplacer(a) { S.brouillon = NOUV(a, 'Gérant'); S.brouillon.ouvert = true; maj(); },
  fermer() { S.brouillon.ouvert = false; dire('Brouillon gardé.'); maj(); },
  etape(a) { S.brouillon.etape += +a; maj(); },
  plus(a) { const [k, p] = a.split('|'); S.brouillon[k] = borne(S.brouillon[k] + +p); maj(); }, moins(a) { const [k, p] = a.split('|'); S.brouillon[k] = borne(S.brouillon[k] - p); maj(); },
  puce(a) { const [k, v] = a.split('|'), [o, c] = cible(k); if (Array.isArray(o[c])) o[c] = o[c].includes(v) ? o[c].filter(x => x !== v) : [...o[c], v]; else o[c] = v; maj(); },
  lire(a) { parler(LIRE[a]); }, dire(a) { const c = S.consignes.find(x => x.id === a); parler(c.texte + (c.type === 'Traitement' ? `. Donner ${c.produit} pendant ${c.duree} jours. Ne vendez pas les œufs.` : '')); },
  envoyer() {
    const w = S.brouillon, l = lot(w.lot), r = { ...depuisBrouillon(w), id: w.lot + uid(), cause: w.morts ? w.cause || 'Inconnue' : '', ambiance: w.ambiance, interventions: w.interventions, note: w.note.trim(), photos: w.photos, saisiJour: 0, saisiA: heure(), auteur: w.auteur, statut: 'recu', commentaire: '', corrections: [], duree: Math.round((Date.now() - w.debut) / 1000) };
    const ctr = E.coherence(l, S.reports, r); if (ctr.some(c => c.type === 'bloquant') || E.trouve(S.reports, l.id, 0)) return;
    r.ecarts = ctr.length;
    if (w.auteur === 'Gérant') { r.recuJour = 0; r.recuA = heure(); } else envoyer(r);
    S.reports.push(r); S.stocks[0].qte = Math.max(0, S.stocks[0].qte - r.aliment); S.brouillon = null; audit(w.auteur, `Rapport du ${l.nom} saisi${w.auteur === 'Gérant' ? ' en remplacement' : S.net ? '' : ' hors ligne'}`);
    if (w.auteur === 'Animalier') ui.envoye = { duree: r.duree, lot: l.id, al: E.alertesDuJour(l, S.reports, 0, S.seuils) }; else dire('Rapport enregistré.');
    maj();
  },
  sms() { const e = ui.envoye, l = lot(e.lot); dialogueSms(`URGENT ${l.nom}. ` + e.al.filter(a => a.niveau !== 'info').map(a => a.texte).join('. ') + '. Pas d’internet sur site.', null); },
  incident() {
    const i = ui.inc; if (!i.texte.trim() && !i.photos.length) return dire('Dites en quelques mots ce qui se passe, ou ajoutez une photo.');
    const n = { ...i, texte: i.texte.trim(), id: uid(), d: 0, heure: heure(), statut: 'ouvert', via: 'application', fil: [] }; if (!S.net) n.local = true;
    S.incidents.push(n); audit('Animalier', `Incident signalé, ${lot(n.lot).nom} : ${n.type.toLowerCase()}`); ui.inc = null; ui.tab.Animalier = 'Accueil'; maj();
    if (!S.net && n.urgence !== 'Pas pressé') dialogueSms(`${n.urgence.toUpperCase()} ${lot(n.lot).nom}, ${n.type.toLowerCase()}. ${n.texte}`.slice(0, 155), n.id); else dire(S.net ? 'Signalement envoyé au vétérinaire et au gérant.' : 'Signalement gardé, il partira avec le réseau.');
  },
  fait(a) { const c = S.consignes.find(x => x.id === a); c.fait = { d: 0, heure: heure() }; if (!S.net) c.faitLocal = true; audit('Animalier', 'Consigne appliquée : ' + c.texte.slice(0, 60)); maj(); },
  voir(a) {
    const r = S.reports.find(x => x.id === a), ferme = r.statut === 'valide';
    ouvrir(`<h3>${lot(r.lot).nom}, ${dLong(r.d)}</h3><p class="p">Par ${r.auteur.toLowerCase()}. Saisi ${dCourt(r.saisiJour)} à ${r.saisiA}, reçu ${dCourt(r.recuJour)} à ${r.recuA}.</p>${E.alertesDuJour(lot(r.lot), vus(), r.d, S.seuils).map(x => `<div class="avis ${coulN[x.niveau]}">${esc(x.texte)}</div>`).join('')}<table><tbody>${[['Morts', r.morts + (r.cause ? ', ' + r.cause.toLowerCase() : '')], ['Retirées', r.retires], ['Œufs', plateaux(r.oeufs) + ' (' + r.oeufs + ')'], ['Cassés', r.casses], ['Aliment', fr(r.aliment, 1) + ' kg'], ['Eau', r.eau], ['Bâtiment', r.ambiance], ['Travaux', r.interventions.join(', ') || 'Aucun'], ['Note', r.note || 'Aucune']].map(x => `<tr><td>${x[0]}</td><td><b>${esc(x[1])}</b></td></tr>`).join('')}</tbody></table>${imgs(r.photos)}${r.corrections.map(c => `<p class="avis">Corrigé par ${esc(c.qui)} : ${esc(c.avant)}. Motif : ${esc(c.motif)}</p>`).join('')}${r.commentaire ? `<p class="avis v">${esc(r.commentaire)}</p>` : ''}<form data-form="valider" data-a="${esc(r.id)}" style="margin-top:14px">${ferme ? `<details><summary>Corriger ce rapport verrouillé</summary><br>${champ('morts', 'Poules mortes', `type="number" min="0" value="${r.morts}"`)}${champ('oeufs', 'Œufs ramassés', `type="number" min="0" value="${r.oeufs}"`)}${champ('motif', 'Motif de la correction')}<button class="plein">Corriger</button></details><button type="button" data-act="ferme-dlg" style="margin-top:12px">Fermer</button>` : `<label>Commentaire pour l’animalier<input id="d-com" name="com"></label>${boutons('Valider et verrouiller')}`}</form>`);
  },
  relance(a) { audit('Gérant', `Relance envoyée pour le ${lot(a).nom}`); dire(S.net ? 'Rappel envoyé à l’animalier.' : 'Site sans internet : le rappel part par SMS.'); garder(); },
  clore(a) { ouvrir(`<form data-form="clore" data-a="${a}"><h3>Clore l’incident</h3>${champ('texte', 'Comment cela s’est terminé')}${boutons('Clore')}</form>`); },
  repondre(a) { ouvrir(`<form data-form="repondre" data-a="${a}"><h3>Répondre à distance</h3><label>Type de réponse<select id="d-type" name="type" data-ch="type">${opts(['Recommandation', 'Traitement', 'Demande d’information', 'Visite sur site'])}</select></label><label>Message<textarea id="d-texte" name="texte" rows="3" required></textarea></label><div id="trait" hidden>${champ('produit', 'Produit et dose', 'disabled')}${champ('duree', 'Durée du traitement, en jours', 'type="number" min="1" max="30" disabled')}${champ('attente', 'Délai d’attente pour les œufs, en jours', 'type="number" min="0" max="60" disabled')}<p class="p">Reprenez le délai indiqué sur la notice du produit. Les œufs seront marqués à écarter jusqu’à la fin.</p></div>${boutons('Envoyer')}</form>`); },
  visite(a) { ouvrir(`<form data-form="visite"><h3>Fiche de visite</h3>${lotsSel(a)}<label>Constat<textarea id="d-c" name="constat" rows="3" required></textarea></label><label>Actions<textarea id="d-a" name="actions" rows="3" required></textarea></label>${boutons('Enregistrer')}</form>`); },
  opfait(a) { S.operations.find(o => o.id === a).fait = true; maj(); },
  nop() { ouvrir(`<form data-form="nop"><h3>Nouvelle opération</h3><label>Type<select id="d-t" name="type">${opts(['Vaccination', 'Déparasitage', 'Désinfection', 'Visite'])}</select></label>${lotsSel(ui.lot)}${champ('texte', 'Détail')}${champ('dans', 'Dans combien de jours', 'type="number" min="0" max="365"')}${boutons('Ajouter')}</form>`); },
  nlot() { ouvrir(`<form data-form="nlot"><h3>Nouveau lot</h3>${champ('bat', 'Bâtiment')}${champ('souche', 'Souche')}${champ('effectif', 'Effectif à l’arrivée', 'type="number" min="1" max="100000"')}${champ('age', 'Âge en semaines', 'type="number" min="16" max="100"')}${boutons('Créer le lot')}</form>`); },
  stock(a) { const s = S.stocks.find(x => x.id === a); ouvrir(`<form data-form="stock" data-a="${a}"><h3>${esc(s.nom)}</h3>${champ('q', 'Quantité reçue, en ' + s.unite, 'type="number" min="1"')}${boutons('Ajouter au stock')}</form>`); },
  vente() { ouvrir(`<form data-form="vente"><h3>Noter une vente</h3>${lotsSel(ui.lot)}${champ('plateaux', 'Plateaux de 30', 'type="number" min="1"')}${champ('prix', 'Prix du plateau, en FCFA', 'type="number" min="1" value="' + (S.ventes.at(-1)?.prix || '') + '"')}${champ('client', 'Client')}<label class="coche"><input id="d-paye" type="checkbox" name="paye" checked>Déjà payé</label>${boutons('Enregistrer la vente')}</form>`); },
  achat() { ouvrir(`<form data-form="achat"><h3>Noter un achat d’aliment</h3>${champ('kg', 'Quantité, en kg', 'type="number" min="1"')}${champ('prix', 'Prix du kilo, en FCFA', 'type="number" min="1"')}<p class="p">La quantité s’ajoute au stock d’aliment.</p>${boutons('Enregistrer l’achat')}</form>`); },
  paye(a) { S.ventes.find(v => v.id === a).paye = true; audit('Gérant', 'Vente encaissée'); maj(); },
  nuser() { ouvrir(`<form data-form="nuser"><h3>Nouvel utilisateur</h3>${champ('nom', 'Nom')}<label>Rôle<select id="d-r" name="role">${opts(ROLES.filter(r => r !== 'Promoteur'))}</select></label>${boutons('Ajouter')}</form>`); },
  user(a) { const u = S.utilisateurs.find(x => x.id === a); u.actif = !u.actif; audit('Promoteur', `${u.nom} ${u.actif ? 'réactivé' : 'suspendu'}`); maj(); },
  partage() { const p = S.partage; p.actif = !p.actif; if (!p.actif) p.arret = 0; audit('Promoteur', p.actif ? 'Partage autorisé avec l’institution' : 'Partage arrêté avec l’institution'); maj(); },
  csv() { sauver('rapports.csv', '\ufeff' + [['date', 'lot', 'morts', 'retires', 'oeufs', 'casses', 'aliment_kg', 'saisi_a', 'recu_a', 'etat'], ...vus().sort((a, c) => a.d - c.d).map(r => [iso(r.d), r.lot, r.morts, r.retires, r.oeufs, r.casses, r.aliment, iso(r.saisiJour) + ' ' + r.saisiA, iso(r.recuJour) + ' ' + r.recuA, r.statut])].map(l => l.join(';')).join('\r\n'), 'text/csv'); },
  pdf(a) { pdf(a === 'inst'); }
};
const iso = d => { const t = jour(d); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); };
function dialogueSms(texte, inc) { ui.sms = { texte, inc }; ouvrir(`<form data-form="sms"><h3>Prévenir par SMS ?</h3><p>Pas d’internet, mais un SMS peut passer. Il ira au vétérinaire et au gérant.</p><div class="avis">${esc(texte)}</div><p class="p">Prototype : aucun SMS n’est réellement envoyé.</p>${boutons('Envoyer le SMS')}</form>`); }
async function sauver(nom, data, type) {
  if (!telechargement) return dire('Téléchargement indisponible ici.');
  try { await telechargement.save({ filename: nom, data: data instanceof Blob ? data : new Blob([data], { type }) }); dire(nom + ' est prêt.'); } catch { dire('Téléchargement annulé.'); }
}
const charger = () => window.jspdf ? Promise.resolve() : new Promise((ok, non) => { const s = document.createElement('script'); s.src = 'jspdf.umd.min.js'; s.onload = ok; s.onerror = non; document.head.append(s); });
function pdfDoc(inst) {
  const doc = new jspdf.jsPDF(), j = inst ? S.partage.jours : ui.jours, o = inst ? S.partage.donnees : {}, net = t => String(t).replace(/[\u202f\u00a0]/g, ' ').replace(/’/g, "'").replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/–/g, '-');
  let y = 22; const ec = (t, x = 16, g = false, n = 11) => { doc.setFont('helvetica', g ? 'bold' : 'normal'); doc.setFontSize(n); for (const l of doc.splitTextToSize(net(t), 178)) { if (y > 280) { doc.addPage(); y = 20; } doc.text(l, x, y); y += n * .5; } };
  ec(inst ? "Synthèse pour l'institution de financement" : "Rapport de l'exploitation", 16, true, 18); y += 2; ec(`Du ${dCourt(-j)} au ${dCourt(0)} ${jour(0).getFullYear()}. Données d'exemple du prototype.`); y += 6;
  for (const l of S.lots) {
    const rs = vus().filter(r => r.lot === l.id && r.d > -j), som = k => rs.reduce((t, r) => t + r[k], 0), n = E.effectif(l, vus(), 0), pm = E.moyenne(rs.map(r => E.ponte(l, vus(), r.d)));
    ec(`${l.nom}, ${l.bat}`, 16, true, 14); y += 1;
    if (o.effectif !== false) ec(`Poules présentes : ${fr(n)} sur ${fr(l.effectifInitial)} au départ`);
    if (o.ponte !== false) ec(`Oeufs ramassés : ${fr(som('oeufs'))}. Taux de ponte moyen : ${fr(pm, 1)} %`);
    if (o.mortalite !== false) ec(`Mortalité sur la période : ${som('morts')}`);
    if (!inst) ec(`Aliment distribué : ${fr(som('aliment'))} kg. Oeufs cassés : ${fr(100 * som('casses') / (som('oeufs') || 1), 1)} %`); y += 5;
  }
  const f = E.fiabilite(S.lots, vus(), 30);
  if (o.regularite !== false) { ec('Régularité des rapports, 30 derniers jours', 16, true, 14); y += 1; ec(`${f.recus} rapports reçus sur ${f.attendus}. ${fr(f.ponctualite)} % saisis dans les temps. ${f.corriges} corrigé(s) après validation.`); y += 5; }
  if (!inst || o.finance) { const m = E.finance(vus(), S.ventes, S.achats, j); ec('Ventes et aliment, tous les lots', 16, true, 14); y += 1; ec(`Ventes : ${fcfa(m.ca)}. Aliment consommé : ${fcfa(m.coutAliment)}. Marge sur aliment : ${fcfa(m.marge)}`); ec('Avant salaires, soins, bâtiments et remboursement.', 16, false, 9); y += 5; }
  if (o.evenements !== false) { ec(inst ? 'Événements majeurs' : 'Alertes', 16, true, 14); y += 1; const al = alertes(vus(), -j + 1).filter(a => inst ? a.niveau === 'critique' && (a.type === 'mortalite' ? o.mortalite : o.ponte) : a.niveau !== 'info'); al.forEach(a => ec(`${dCourt(a.d)}, ${lot(a.lot).nom} : ${a.texte}`)); if (!al.length) ec('Aucun sur la période.'); }
  if (inst) { y += 5; ec("Ces indicateurs décrivent la production. Ils ne garantissent pas le remboursement.", 16, false, 9); }
  return doc;
}
async function pdf(inst) { if (inst && !S.partage.actif) return; if (!telechargement) return sauver(); try { await charger(); } catch { return dire('Le module PDF n’a pas pu se charger.'); } sauver(inst ? 'synthese-institution.pdf' : 'rapport-exploitation.pdf', pdfDoc(inst).output('blob')); }
window.pdfDoc = pdfDoc;
const F = {
  reset() { S = seed(); ui.inc = ui.envoye = null; dire('Exemple de départ rétabli.'); },
  valider(f, a) {
    const r = S.reports.find(x => x.id === a);
    if (r.statut !== 'valide') { r.statut = 'valide'; r.commentaire = f.com.trim(); audit(ui.role, `Rapport validé : ${lot(r.lot).nom}, ${dCourt(r.d)}`); return dire('Rapport validé et verrouillé.'); }
    const m = +f.morts, o = +f.oeufs, avant = E.effectif(lot(r.lot), S.reports, r.d - 1); if (m + r.retires > avant || o > avant) { dire('Correction refusée : plus que le nombre de poules.'); return false; }
    r.corrections.push({ qui: ui.role, avant: `${pluriel(r.morts, 'mort')} et ${r.oeufs} œufs avant`, motif: f.motif }); audit(ui.role, `Correction ${lot(r.lot).nom}, ${dCourt(r.d)} : morts ${r.morts} → ${m}, œufs ${r.oeufs} → ${o}. Motif : ${f.motif}`); r.morts = m; r.oeufs = o; r.casses = Math.min(r.casses, o); dire('Correction enregistrée dans le journal.');
  },
  sms() { const m = ui.sms; S.sms.unshift({ d: 0, heure: heure(), texte: m.texte }); if (m.inc) { const i = S.incidents.find(x => x.id === m.inc); delete i.local; i.via = 'SMS'; i.photosEnAttente = true; } audit('Animalier', 'SMS de secours envoyé'); dire('SMS envoyé (simulation).'); },
  clore(f, a) { const i = S.incidents.find(x => x.id === a); i.statut = 'clos'; i.fil.push({ qui: 'Gérant', d: 0, heure: heure(), type: 'Clôture', texte: f.texte }); audit('Gérant', 'Incident clos, ' + lot(i.lot).nom); },
  repondre(f, a) {
    const i = S.incidents.find(x => x.id === a), t = f.type === 'Traitement'; i.statut = 'repondu'; i.fil.push({ qui: 'Vétérinaire', d: 0, heure: heure(), type: f.type, texte: f.texte + (t ? ` (${f.produit}, ${pluriel(+f.duree, 'jour')}, délai d’attente ${pluriel(+f.attente, 'jour')})` : '') });
    const c = { id: uid(), lot: i.lot, type: f.type, texte: f.texte, d: 0, debut: 0, duree: t ? +f.duree : 0, attente: t ? +f.attente : 0, produit: t ? f.produit : '', fait: null }; if (!S.net) c.pasRecue = true; S.consignes.unshift(c);
    if (f.type === 'Visite sur site') S.operations.push({ id: uid(), d: 1, lot: i.lot, type: 'Visite', texte: 'Visite du vétérinaire', fait: false }); audit('Vétérinaire', `${f.type}, ${lot(i.lot).nom}`); dire(S.net ? 'Consigne envoyée à l’animalier.' : 'Consigne enregistrée. L’animalier la recevra au retour du réseau.');
  },
  visite(f) { S.visites.unshift({ ...f, d: 0 }); audit('Vétérinaire', 'Fiche de visite, ' + lot(f.lot).nom); ui.tab.Vétérinaire = 'Visites'; },
  nop(f) { S.operations.push({ id: uid(), d: +f.dans, lot: f.lot, type: f.type, texte: f.texte, fait: false }); },
  nlot(f) { const id = String.fromCharCode(65 + S.lots.length); S.lots.push({ id, nom: 'Lot ' + id, bat: f.bat, souche: f.souche, effectifInitial: +f.effectif, effectifDebut: +f.effectif, ageSem: +f.age }); audit('Gérant', 'Lot ' + id + ' créé'); },
  stock(f, a) { S.stocks.find(x => x.id === a).qte += +f.q; audit('Gérant', 'Entrée de stock : ' + f.q); },
  vente(f) {
    const l = lot(f.lot), dispo = Math.max(0, Math.floor(E.vendables(l, vus(), S.ventes, S.consignes) / 30)), n = +f.plateaux;
    if (n > dispo) { dire(`Vente refusée : ${dispo} plateaux vendables dans le ${l.nom}. Les œufs sous délai d’attente ne comptent pas.`); return false; }
    S.ventes.push({ id: uid(), d: 0, lot: f.lot, plateaux: n, prix: +f.prix, client: f.client, paye: !!f.paye }); audit('Gérant', `Vente ${l.nom} : ${n} plateaux à ${f.prix} FCFA`);
  },
  achat(f) { S.achats.push({ id: uid(), d: 0, kg: +f.kg, prix: +f.prix }); S.stocks[0].qte += +f.kg; audit('Gérant', `Achat d’aliment : ${f.kg} kg à ${f.prix} FCFA`); },
  nuser(f) { S.utilisateurs.push({ id: uid(), nom: f.nom, role: f.role, actif: true }); audit('Promoteur', `Compte créé : ${f.nom}, ${f.role}`); },
  seuils(f) { for (const k in f) S.seuils[k] = +f[k]; audit('Vétérinaire', 'Seuils d’alerte modifiés'); dire('Seuils enregistrés.'); }
};
document.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (t && !t.disabled) A[t.dataset.act]?.(t.dataset.a || ''); });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target; if (F[f.dataset.form](Object.fromEntries(new FormData(f)), f.dataset.a) === false) return; if (dlg.open) dlg.close(); document.body.append(bulle); maj(); });
document.addEventListener('input', e => { const t = e.target.dataset; if (t.txt) S.brouillon[t.txt] = e.target.value; else if (t.inc) ui.inc[t.inc] = e.target.value; else return; garder(); });
document.addEventListener('change', async e => {
  const t = e.target, k = t.dataset;
  if (k.num) { S.brouillon[k.num] = borne(parseFloat(t.value.replace(',', '.'))); return maj(); }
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
