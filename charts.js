// Deux graphiques SVG : courbe de ponte avec la norme de la souche, barres de mortalité.
(function (root) {
  const E = root.Engine;
  function dessine(box, lot, reports, jours, dateDe) {
    const type = box.dataset.c, W = box.clientWidth, H = box.clientHeight; if (!W) return;
    const g = 40, dr = 8, h = 12, b = 26, pw = W - g - dr, ph = H - h - b, ds = []; for (let d = -jours; d <= 0; d++) ds.push(d);
    const X = d => g + (d + jours) / jours * pw, pts = ds.map(d => ({ d, r: E.trouve(reports, lot.id, d) })).map(o => ({ ...o, v: !o.r ? null : type === 'ponte' ? E.ponte(lot, reports, o.d) : o.r.morts }));
    let lo = 0, hi, s = '';
    if (type === 'ponte') { const vs = pts.filter(p => p.v != null).map(p => p.v); lo = Math.min(60, Math.floor(Math.min(...vs, 100) / 10) * 10); hi = 100; } else hi = Math.max(4, ...pts.map(p => p.v || 0));
    const Y = v => h + ph - (v - lo) / (hi - lo) * ph, pas = type === 'ponte' ? 10 : Math.ceil(hi / 4);
    for (let v = lo; v <= hi; v += pas) s += `<line x1="${g}" x2="${W - dr}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--trait)"/><text x="${g - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="13" fill="var(--doux)">${v}</text>`;
    const nT = W < 420 ? 3 : 5; for (let i = 0; i < nT; i++) { const d = Math.round(-jours + i * jours / (nT - 1)); s += `<text x="${X(d)}" y="${H - 6}" font-size="13" fill="var(--doux)" text-anchor="${i === 0 ? 'start' : i === nT - 1 ? 'end' : 'middle'}">${dateDe(d)}</text>`; }
    if (type === 'ponte') {
      const n = ds.map(d => ({ d, ...E.norme(E.age(lot, d)) }));
      s += `<path d="M${n.map(o => X(o.d) + ' ' + Y(o.haut)).join('L')}L${n.slice().reverse().map(o => X(o.d) + ' ' + Y(o.bas)).join('L')}Z" fill="var(--bande)"/>`;
      let p = '', on = false; for (const o of pts) { if (o.v == null) { on = false; continue; } p += (on ? 'L' : 'M') + X(o.d) + ' ' + Y(o.v); on = true; }
      s += `<path d="${p}" fill="none" stroke="var(--serie)" stroke-width="2.5" stroke-linejoin="round"/>`;
    } else { const w = Math.max(3, Math.min(20, pw / jours - 2)); s += pts.filter(o => o.v).map(o => `<rect x="${X(o.d) - w / 2}" y="${Y(o.v)}" width="${w}" height="${Y(0) - Y(o.v)}" rx="2" fill="var(${o.v >= 3 ? '--rouge' : '--serie'})"/>`).join(''); }
    s += '<line class="cur" y1="' + h + '" y2="' + (h + ph) + '" stroke="var(--ink)" stroke-dasharray="3 3" visibility="hidden"/>';
    box.innerHTML = `<svg role="img" aria-label="${type === 'ponte' ? 'Taux de ponte' : 'Mortalité'} du ${lot.nom} sur ${jours} jours">${s}</svg><div class="tip" hidden></div>`;
    const cur = box.querySelector('.cur'), tip = box.querySelector('.tip');
    box.onpointermove = e => {
      const x = e.clientX - box.getBoundingClientRect().left, d = Math.max(-jours, Math.min(0, Math.round((x - g) / pw * jours) - jours)), o = pts[d + jours], n = E.norme(E.age(lot, d));
      cur.setAttribute('x1', X(d)); cur.setAttribute('x2', X(d)); cur.setAttribute('visibility', 'visible'); tip.hidden = false;
      tip.textContent = dateDe(d) + ' : ' + (o.v == null ? 'pas de rapport' : type === 'ponte' ? E.fr(o.v, 1) + ' % (souche ' + E.fr(n.bas, 0) + ' à ' + E.fr(n.haut, 0) + ' %)' : o.v + (o.v > 1 ? ' morts' : ' mort'));
      tip.style.top = '0'; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, X(d) - tip.offsetWidth / 2)) + 'px';
    };
    box.onpointerleave = () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); };
  }
  root.dessine = dessine;
})(this);
