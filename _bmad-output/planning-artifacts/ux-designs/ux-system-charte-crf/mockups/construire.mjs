// Assemble maquette.html (autonome) : node construire.mjs <chemin de derogator>
import { readFileSync as r, writeFileSync as w } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ici = dirname(fileURLToPath(import.meta.url));
const racine = join(ici, '../../../../..');
const derogator = process.argv[2];
if (!derogator) throw new Error('Indiquer le chemin de derogator');
const b64 = (f, t) => `data:${t};base64,${r(f).toString('base64')}`;

// Icônes dessinées pour Martine : grille de 24, trait de 2, comme Lucide. Aucune croix (emblème protégé).
export const DESSINEES = {
  'm-vpsp': ['VPSP', '<path d="M5 17H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h11v10H9"/><path d="M14 10h4l4 4v3h-3"/><path d="M15 17h0"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M7 4h4"/><path d="M5 11h5"/>'],
  'm-pcm': ['PCM', '<path d="M5 18H3a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h12v8H9"/><path d="M15 12h4l3 3v3h-3"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/><path d="M8 10V6"/><path d="M5 6a4 4 0 0 1 0-4"/><path d="M11 2a4 4 0 0 1 0 4"/>'],
  'm-remorque': ['Remorque', '<path d="M5 16H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v9h-5"/><circle cx="8" cy="17" r="3"/><path d="M16 14h6"/><path d="M20 14v4"/>'],
  'm-quad': ['Quad', '<circle cx="6" cy="16" r="4"/><circle cx="18" cy="16" r="4"/><path d="M10 16h4"/><path d="M4 9h7l2 3h3l-2-6h3"/>'],
  'm-dsa': ['DSA', '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/><path d="m13 8-3 4h4l-3 4"/>'],
  'm-desinfection': ['Désinfection', '<path d="M7 11h6a2 2 0 0 1 2 2v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a2 2 0 0 1 2-2"/><path d="M8 11V7h4v4"/><path d="M6 3h8v4H8"/><path d="M5 16h10"/><path d="M18 3h.01"/><path d="M18 7h.01"/><path d="M21 5h.01"/>'],
  'm-boite-manuelle': ['Boîte manuelle', '<path d="M5 6v12"/><path d="M12 6v12"/><path d="M19 6v6H5"/><circle cx="5" cy="4" r="1"/><circle cx="12" cy="4" r="1"/><circle cx="19" cy="4" r="1"/><circle cx="5" cy="20" r="1"/><circle cx="12" cy="20" r="1"/>'],
  'm-boite-auto': ['Boîte automatique', '<circle cx="12" cy="12" r="10"/><path d="m8.5 16 3.5-8 3.5 8"/><path d="M9.8 13h4.4"/>'],
};
const CORRESPONDANCES = [
  ['⚠️','triangle-alert','Alerte'],['✕ ✗','x','Fermer, retirer'],['✅','circle-check','Fait, disponible'],['❌','circle-x','Refusé, erreur'],['🚗','car','Véhicule léger'],['🚨','siren','Incident'],['⏳','hourglass','En attente'],['✏️ 📝','pencil','Modifier'],['📋','clipboard-list','Historique, liste'],['🧴 🧼','m-desinfection','Désinfection'],['📸 📷','camera','Photo'],['🔧 🛠️','wrench','Maintenance'],['🗑️','trash-2','Supprimer'],['➕','plus','Ajouter'],['📅','calendar-days','Date, calendrier'],['⛽','fuel','Carburant'],['⚡','zap','Électrique'],['🔋','battery-medium','Batterie'],['⚙️','settings','Réglages'],['🫀','m-dsa','DSA'],['📦','package','Stock'],['💶','euro','Frais'],['🏢 🏛️','landmark','UL, DT'],['🌐','globe','Vue globale'],['📍','map-pin','Lieu'],['🅿️','circle-parking','Stationnement'],['🧑‍✈️','user-round','Chauffeur'],['🔑','key-round','Prise du véhicule'],['🔁 🔄','refresh-cw','Actualiser'],['🔒','lock','Verrouillé'],['📞','phone','Téléphone'],['📲','smartphone','Application mobile'],['📢','megaphone','Annonce'],['🛡️','shield-check','Validation'],['📊','chart-column','Statistiques'],['🔍','search','Rechercher'],['🔔','bell','Notifications'],['📄','file-text','Document'],['🧾','receipt','Justificatif'],['🪪','id-card','Papiers'],['👕','shirt','Uniformes'],['🔳','qr-code','QR code'],['🆘','life-buoy','Aide'],
];
const lucide = (n) => {
  const s = r(join(racine, `node_modules/lucide-react/dist/esm/icons/${n}.js`), 'utf8');
  if (!s.includes('__iconNode = ')) return lucide(s.match(/from '\.\/(.+?)\.js'/)[1]);
  const noeuds = new Function(`return ${s.match(/__iconNode = (\[[\s\S]*?\]);\s*\nconst /)[1]}`)();
  return noeuds.map(([t, a]) => `<${t} ${Object.entries(a).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
};
let h = r(join(ici, 'maquette.template.html'), 'utf8');
const noms = new Set([...CORRESPONDANCES.map((c) => c[1]), ...Object.keys(DESSINEES), 'gauge', 'route', 'sun', 'bus', 'truck', 'user-round']);
h = h.replace(/\{\{([\w-]+)\}\}/g, (_, n) => (noms.add(n), `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`));
const svg = (n) => `<svg class="i" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const poser = (cle, v) => { h = h.split(cle).join(v); };
poser('/*SYMBOLES*/', [...noms].map((n) => `<symbol id="i-${n}" viewBox="0 0 24 24">${DESSINEES[n]?.[1] ?? lucide(n)}</symbol>`).join(''));
poser('/*DESSINEES*/', Object.entries(DESSINEES).map(([n, [l]]) => `<li>${svg(n)}${l}</li>`).join(''));
poser('/*CORRESPONDANCES*/', CORRESPONDANCES.map(([e, n, l]) => `<li><span class="av" aria-hidden="true">${e.split(' ')[0]}</span>${svg(n)}<span>${l}</span></li>`).join(''));
poser('/*LOGO*/', b64(join(derogator, 'public/logo-croix-rouge-francaise.png'), 'image/png'));
h = h.replace(/\/\*IMG:(.+?)\*\//g, (_, f) => b64(join(racine, 'public/seasons', f), 'image/svg+xml'));
poser('/*FONTS*/', [['Poppins', 400], ['Poppins', 500], ['Poppins', 600], ['Anton', 400], ['Ultra', 400]]
  .map(([f, g]) => `@font-face{font-family:${f};font-weight:${g};src:url(${b64(join(derogator, `src/app/fonts/${f}-${g}.woff2`), 'font/woff2')}) format("woff2")}`).join(''));
w(join(ici, 'maquette.html'), h);
console.log(`${Math.round(h.length / 1024)} Ko, ${noms.size} icônes`);
