// ===== Générateur de CV : logique principale =====
// Principe : toutes les infos du CV sont dans l'objet `state`.
// Le formulaire modifie `state`, puis update() redessine l'aperçu,
// les miniatures des modèles et l'analyse ATS.
// Rien n'est envoyé ni sauvegardé.


/* =========================================================
   1. LES DONNÉES
   ========================================================= */

const EMPTY_STATE = {
  template: 'moderne',
  color: '#2563eb',
  font: "'Inter', sans-serif",
  showPhoto: true,
  fitOnePage: true, // réduire légèrement le CV pour qu'il tienne sur une page
  photoShape: 'round',
  photo: null, // image en "data URL" (reste dans le navigateur)
  personal: { firstName: '', lastName: '', jobTitle: '', email: '', phone: '', address: '', website: '', license: '' },
  summary: '',
  experiences: [],
  education: [],
  skills: [],
  languages: [],
  interests: [],
  customSections: [], // rubriques ajoutées : soft skills, logiciels, projets…
};

const EXAMPLE_STATE = {
  ...EMPTY_STATE,
  personal: {
    firstName: 'Camille', lastName: 'Martin', jobTitle: 'Développeuse web front-end',
    email: 'camille.martin@email.com', phone: '06 12 34 56 78',
    address: 'Lyon, France', website: 'camillemartin.dev',
  },
  summary: "Développeuse passionnée par les interfaces claires et accessibles. J'aime transformer des maquettes en sites rapides et agréables à utiliser.",
  experiences: [
    { title: 'Développeuse front-end', company: 'Agence Pixel', location: 'Lyon', start: '2023', end: "Aujourd'hui",
      description: "Intégration de sites vitrines et d'applications web en HTML, CSS et JavaScript.\nAmélioration des performances et de l'accessibilité." },
    { title: 'Stagiaire développeuse web', company: 'StartUp Verte', location: 'Grenoble', start: '2022', end: '2023',
      description: 'Création de composants réutilisables et participation à la refonte du site.' },
  ],
  education: [
    { degree: "BUT Métiers du Multimédia et de l'Internet", school: 'IUT de Lyon', location: 'Lyon', start: '2020', end: '2023', description: '' },
  ],
  skills: [
    { name: 'HTML / CSS', level: 5 }, { name: 'JavaScript', level: 4 },
    { name: 'Firebase', level: 3 }, { name: 'Figma', level: 3 },
  ],
  languages: [
    { name: 'Français', level: 'Langue maternelle' },
    { name: 'Anglais', level: 'Courant' },
    { name: 'Espagnol', level: 'Intermédiaire' },
  ],
  interests: [{ name: 'Photographie' }, { name: 'Randonnée' }, { name: 'Jeux vidéo' }],
  customSections: [
    { title: 'Soft skills', type: 'list',
      items: [{ name: 'Capacité d’apprentissage' }, { name: 'Esprit d’équipe' }, { name: 'Écoute' }] },
    { title: 'Logiciels & langages', type: 'categories',
      items: [{ name: 'Développement web', values: 'HTML, CSS, JavaScript, React' },
              { name: 'Outils', values: 'Git, Figma, VS Code' }] },
  ],
};

// Les 3 formats de rubrique supplémentaire
const SECTION_TYPES = {
  list: { label: 'Liste simple', fields: [
    { key: 'name', label: 'Élément', full: true },
  ] },
  categories: { label: 'Liste par catégories', fields: [
    { key: 'name', label: 'Catégorie', placeholder: 'Ex. : Data Science & BDD', full: true },
    { key: 'values', label: 'Éléments (une virgule = un tiret)', placeholder: 'Python (Pandas, Numpy), R, SQL…', full: true },
  ] },
  entries: { label: 'Entrées détaillées (dates, description)', fields: [
    { key: 'title', label: 'Intitulé' },
    { key: 'org', label: 'Organisme / lieu' },
    { key: 'start', label: 'Début' },
    { key: 'end', label: 'Fin' },
    { key: 'description', label: 'Description', type: 'textarea', full: true },
  ] },
};

// Rubriques prêtes à l'emploi
const PRESETS = {
  soft: { title: 'Soft skills', type: 'list' },
  tools: { title: 'Logiciels & langages', type: 'categories' },
  certifs: { title: 'Certifications', type: 'entries' },
  projects: { title: 'Projets', type: 'entries' },
  volunteer: { title: 'Bénévolat & associatif', type: 'entries' },
  custom: { title: 'Nouvelle rubrique', type: 'list' },
};

const emptyItem = type => Object.fromEntries(SECTION_TYPES[type].fields.map(f => [f.key, '']));

let state = structuredClone(EXAMPLE_STATE);

// Réglages ATS (ne font pas partie du CV)
const atsSettings = { job: '', offer: '' };

// Couleurs proposées (l'utilisateur peut aussi choisir la sienne)
const PALETTE = ['#2563eb', '#4f46e5', '#7c3aed', '#db2777', '#dc2626', '#ea580c',
                 '#b45309', '#16a34a', '#059669', '#0d9488', '#0369a1', '#334155', '#111827'];

// Description des champs de chaque liste : sert à générer le formulaire.
const LISTS = {
  experiences: [
    { key: 'title', label: 'Poste' },
    { key: 'company', label: 'Entreprise' },
    { key: 'start', label: 'Début', placeholder: '2022' },
    { key: 'end', label: 'Fin', placeholder: "Aujourd'hui" },
    { key: 'location', label: 'Lieu', full: true },
    { key: 'description', label: 'Description', type: 'textarea', full: true },
  ],
  education: [
    { key: 'degree', label: 'Diplôme' },
    { key: 'school', label: 'École' },
    { key: 'start', label: 'Début', placeholder: '2019' },
    { key: 'end', label: 'Fin', placeholder: '2021' },
    { key: 'location', label: 'Lieu', full: true },
    { key: 'description', label: 'Description (facultatif)', type: 'textarea', full: true },
  ],
  skills: [
    { key: 'name', label: 'Compétence' },
    { key: 'level', label: 'Niveau (1 à 5)', type: 'range' },
  ],
  languages: [
    { key: 'name', label: 'Langue' },
    { key: 'level', label: 'Niveau', placeholder: 'Courant, B2…' },
  ],
  interests: [
    { key: 'name', label: "Centre d'intérêt", full: true },
  ],
};


/* =========================================================
   2. PETITS OUTILS POUR FABRIQUER LE HTML DU CV
   ========================================================= */

// Sécurité : on échappe le texte saisi pour qu'il ne soit jamais interprété comme du HTML.
const esc = (str = '') => String(str).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const multiline = str => esc(str).replace(/\n/g, '<br>');
const fullName = s => esc(`${s.personal.firstName} ${s.personal.lastName}`.trim());
const dates = item => esc([item.start, item.end].filter(Boolean).join(' – '));
const summaryHTML = s => s.summary.trim() && `<p>${multiline(s.summary)}</p>`;

// Une section n'est affichée que si elle a du contenu.
const section = (title, content) =>
  content ? `<section class="cv-section"><h3>${title}</h3>${content}</section>` : '';

const ICONS = {
  email: '<svg viewBox="0 0 24 24"><path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm0 2v.5l8 5 8-5V6H4zm16 2.8-8 5-8-5V18h16V8.8z"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.12.37 2.32.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>',
  address: '<svg viewBox="0 0 24 24"><path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>',
  license: '<svg viewBox="0 0 24 24"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/></svg>',
  website: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 6h-2.95a15.7 15.7 0 0 0-1.38-3.56A8 8 0 0 1 18.9 8zM12 4.04c.83 1.2 1.48 2.53 1.91 3.96h-3.82c.43-1.43 1.08-2.76 1.91-3.96zM4.26 14a8.2 8.2 0 0 1 0-4h3.38a16.5 16.5 0 0 0 0 4H4.26zm.82 2h2.95c.32 1.25.78 2.45 1.38 3.56A8 8 0 0 1 5.08 16zm2.95-8H5.08a8 8 0 0 1 4.33-3.56A15.7 15.7 0 0 0 8.03 8zM12 19.96A14.1 14.1 0 0 1 10.09 16h3.82A14.1 14.1 0 0 1 12 19.96zM14.34 14H9.66a14.7 14.7 0 0 1 0-4h4.68a14.7 14.7 0 0 1 0 4zm.25 5.56c.6-1.11 1.06-2.31 1.38-3.56h2.95a8 8 0 0 1-4.33 3.56zM16.36 14a16.5 16.5 0 0 0 0-4h3.38a8.2 8.2 0 0 1 0 4h-3.38z"/></svg>',
  avatar: '<svg viewBox="0 0 24 24"><path d="M12 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0 2c-5.33 0-10 2.67-10 6v4h20v-4c0-3.33-4.67-6-10-6z"/></svg>',
};

// Photo : rien si l'option est décochée ; un emplacement gris si aucune photo
// n'a été importée (visible à l'écran mais pas dans le PDF).
function photoHTML(s) {
  if (!s.showPhoto) return '';
  if (!s.photo) return `<div class="cv-photo placeholder ${s.photoShape}">${ICONS.avatar}</div>`;
  return `<img class="cv-photo ${s.photoShape}" src="${esc(s.photo)}" alt="Photo">`;
}

// Coordonnées affichées en haut du CV, dans cet ordre
const CONTACT_FIELDS = ['email', 'phone', 'address', 'website', 'license'];

// Lien cliquable pour une coordonnée (conservé dans le PDF « Enregistrer au format PDF »)
function contactLink(key, value) {
  const v = value.trim();
  if (key === 'email' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return `mailto:${v}`;
  if (key === 'phone') { const digits = v.replace(/[^\d+]/g, ''); return digits.length >= 6 ? `tel:${digits}` : ''; }
  if (key === 'website' && !/\s/.test(v)) {
    if (/^https?:\/\//i.test(v)) return v;
    if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return ''; // autre protocole (javascript:, data:…) : pas de lien
    return `https://${v}`;
  }
  return '';
}

// Coordonnées avec icônes. singleLine : adresse sur une ligne (« rue, code postal ville »)
function contactHTML(s, { singleLine = false } = {}) {
  const items = CONTACT_FIELDS.filter(k => (s.personal[k] || '').trim());
  if (!items.length) return '';
  return `<ul class="cv-contact">${items.map(k => {
    const raw = s.personal[k].trim();
    const text = singleLine ? esc(raw.replace(/\s*\n\s*/g, ', ')) : multiline(raw);
    const href = contactLink(k, raw);
    const content = href ? `<a href="${esc(href)}" class="cv-link cv-link-${k}" target="_blank" rel="noopener">${text}</a>` : text;
    return `<li class="cv-contact-${k}">${ICONS[k]}<span>${content}</span></li>`;
  }).join('')}</ul>`;
}

// Expériences et formations (même structure, champs différents)
function entriesHTML(items, titleKey, orgKey) {
  return items.filter(it => it[titleKey] || it[orgKey]).map(it => `
    <div class="cv-entry">
      <div class="cv-entry-head">
        <div>
          <h4>${esc(it[titleKey])}</h4>
          <p class="cv-org">${esc([it[orgKey], it.location].filter(Boolean).join(' · '))}</p>
        </div>
        <span class="cv-dates">${dates(it)}</span>
      </div>
      ${it.description ? `<p class="cv-desc">${multiline(it.description)}</p>` : ''}
    </div>`).join('');
}
const expHTML = s => entriesHTML(s.experiences, 'title', 'company');
const eduHTML = s => entriesHTML(s.education, 'degree', 'school');

function skillsBarsHTML(items) {
  return items.filter(it => it.name).map(it => `
    <div class="cv-skill">${esc(it.name)}
      <div class="cv-bar"><span style="width:${(Number(it.level) || 0) * 20}%"></span></div>
    </div>`).join('');
}

function skillsDotsHTML(items) {
  return items.filter(it => it.name).map(it => `
    <div class="cv-skill-dots"><span>${esc(it.name)}</span>
      <span class="dots">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= it.level ? 'on' : ''}"></i>`).join('')}</span>
    </div>`).join('');
}

function languagesHTML(items) {
  return items.filter(it => it.name).map(it =>
    `<div class="cv-lang"><span>${esc(it.name)}</span><em>${esc(it.level)}</em></div>`).join('');
}

function tagsHTML(items) {
  const html = items.filter(it => it.name).map(it => `<span>${esc(it.name)}</span>`).join('');
  return html ? `<div class="cv-tags">${html}</div>` : '';
}

function bulletsHTML(items) {
  const html = items.filter(it => it.name).map(it => `<li>${esc(it.name)}</li>`).join('');
  return html ? `<ul class="cv-list">${html}</ul>` : '';
}

// « Python (Numpy, Pandas), R, SQL. » → ['Python (Numpy, Pandas)', 'R', 'SQL']
// (les virgules entre parenthèses ne coupent pas)
const splitValues = values => String(values || '')
  .split(/[,;](?![^(]*\))/)
  .map(v => v.trim().replace(/\.$/, '').trim())
  .filter(Boolean);

// Contenu d'une rubrique supplémentaire selon son format
function customBody(sec, plain = false) {
  if (sec.type === 'entries') return entriesHTML(sec.items, 'title', 'org');
  if (sec.type === 'categories') {
    const cats = sec.items.filter(it => it.name || it.values);
    if (!cats.length) return '';
    // Affichage en ligne : « Catégorie : a, b, c » (toujours en ligne dans le modèle Simple)
    if (sec.display === 'inline' || plain) {
      return `<ul class="cv-cats">${cats.map(it =>
        `<li>${it.name ? `<strong>${esc(it.name)} :</strong> ` : ''}${esc(it.values)}</li>`).join('')}</ul>`;
    }
    // Affichage par défaut : la catégorie en gras, puis un tiret par logiciel / langage
    return `<div class="cv-cats-list">${cats.map(it => {
      const items = splitValues(it.values);
      return `<div class="cv-cat">${it.name ? `<strong>${esc(it.name)}</strong>` : ''}${items.length
        ? `<ul class="cv-dash">${items.map(v => `<li>${esc(v)}</li>`).join('')}</ul>` : ''}</div>`;
    }).join('')}</div>`;
  }
  if (plain) { const txt = plainList(sec.items); return txt && `<p>${txt}</p>`; }
  return bulletsHTML(sec.items);
}

// Rubriques supplémentaires à placer dans une zone du modèle :
//   'side' = listes (colonne latérale), 'main' = entrées détaillées (colonne principale), 'all' = tout
function extraSections(s, zone, wrap = section, plain = false) {
  return (s.customSections || [])
    .filter(sec => zone === 'all' || (zone === 'main') === (sec.type === 'entries'))
    .map(sec => wrap(esc(sec.title || 'Rubrique'), customBody(sec, plain)))
    .join('');
}

// Texte simple séparé par des points (idéal pour les ATS)
const plainList = (items, withLevel = false) => items.filter(it => it.name)
  .map(it => esc(it.name) + (withLevel && it.level ? ` (${esc(it.level)})` : '')).join(' · ');


/* =========================================================
   3. LES MODÈLES DE CV
   Chaque modèle : un nom, un indicateur "ats" (mise en page à
   une colonne, facile à lire pour un logiciel) et une fonction
   render qui transforme les données en HTML.
   Pour en ajouter un : une entrée ici + son style dans templates.css.
   ========================================================= */

const TEMPLATES = {

  moderne: { name: 'Moderne', ats: false, render: s => `
    <aside class="side">
      ${photoHTML(s)}
      ${section('Contact', contactHTML(s))}
      ${section('Compétences', skillsBarsHTML(s.skills))}
      ${extraSections(s, 'side')}
      ${section('Langues', languagesHTML(s.languages))}
      ${section("Centres d'intérêt", tagsHTML(s.interests))}
    </aside>
    <div class="main">
      <h1 class="cv-name">${fullName(s)}</h1>
      <p class="cv-job">${esc(s.personal.jobTitle)}</p>
      ${section('Profil', summaryHTML(s))}
      ${section('Expérience professionnelle', expHTML(s))}
      ${section('Formation', eduHTML(s))}
      ${extraSections(s, 'main')}
    </div>` },

  ats: { name: 'Simple', ats: true, render: s => {
    const p = s.personal;
    const skills = plainList(s.skills);
    const langs = plainList(s.languages, true);
    const interests = plainList(s.interests);
    return `
      <header class="head">
        ${photoHTML(s)}
        <div>
          <h1 class="cv-name">${fullName(s)}</h1>
          <p class="cv-job">${esc(p.jobTitle)}</p>
          ${contactHTML(s, { singleLine: true })}
        </div>
      </header>
      ${section('Profil', summaryHTML(s))}
      ${section('Expérience professionnelle', expHTML(s))}
      ${section('Formation', eduHTML(s))}
      ${section('Compétences', skills && `<p>${skills}</p>`)}
      ${extraSections(s, 'all', section, true)}
      ${section('Langues', langs && `<p>${langs}</p>`)}
      ${section("Centres d'intérêt", interests && `<p>${interests}</p>`)}`;
  } },

  classique: { name: 'Classique', ats: true, render: s => `
    <header class="head">
      ${photoHTML(s)}
      <div>
        <h1 class="cv-name">${fullName(s)}</h1>
        <p class="cv-job">${esc(s.personal.jobTitle)}</p>
        ${contactHTML(s)}
      </div>
    </header>
    ${section('Profil', summaryHTML(s))}
    ${section('Expérience professionnelle', expHTML(s))}
    ${section('Formation', eduHTML(s))}
    ${extraSections(s, 'main')}
    <div class="cols">
      ${section('Compétences', skillsBarsHTML(s.skills))}
      ${extraSections(s, 'side')}
      ${section('Langues', languagesHTML(s.languages))}
      ${section("Centres d'intérêt", bulletsHTML(s.interests))}
    </div>` },

  elegant: { name: 'Élégant', ats: true, render: s => `
    <header class="head">
      ${photoHTML(s)}
      <h1 class="cv-name">${fullName(s)}</h1>
      <p class="cv-job">${esc(s.personal.jobTitle)}</p>
      ${contactHTML(s)}
    </header>
    ${section('Profil', s.summary.trim() && `<p class="center">${multiline(s.summary)}</p>`)}
    ${section('Expérience', expHTML(s))}
    ${section('Formation', eduHTML(s))}
    ${extraSections(s, 'main')}
    <div class="cols">
      ${section('Compétences', bulletsHTML(s.skills))}
      ${extraSections(s, 'side')}
      ${section('Langues', languagesHTML(s.languages))}
      ${section('Intérêts', bulletsHTML(s.interests))}
    </div>` },

  minimaliste: { name: 'Minimaliste', ats: true, render: s => {
    const row = (title, content) =>
      content ? `<section class="row"><h3>${title}</h3><div>${content}</div></section>` : '';
    return `
      <header class="head">
        <div>
          <h1 class="cv-name">${esc(s.personal.firstName)} <strong>${esc(s.personal.lastName)}</strong></h1>
          <p class="cv-job">${esc(s.personal.jobTitle)}</p>
          ${contactHTML(s)}
        </div>
        ${photoHTML(s)}
      </header>
      ${row('Profil', summaryHTML(s))}
      ${row('Expérience', expHTML(s))}
      ${row('Formation', eduHTML(s))}
      ${row('Compétences', tagsHTML(s.skills))}
      ${extraSections(s, 'all', row)}
      ${row('Langues', languagesHTML(s.languages))}
      ${row("Centres d'intérêt", tagsHTML(s.interests))}`;
  } },

  chronologie: { name: 'Chronologie', ats: true, render: s => {
    const timeline = html => html && `<div class="timeline">${html}</div>`;
    return `
      <header class="head">
        ${photoHTML(s)}
        <div>
          <h1 class="cv-name">${fullName(s)}</h1>
          <p class="cv-job">${esc(s.personal.jobTitle)}</p>
          ${contactHTML(s)}
        </div>
      </header>
      ${section('Profil', summaryHTML(s))}
      ${section('Parcours professionnel', timeline(expHTML(s)))}
      ${section('Formation', timeline(eduHTML(s)))}
      ${extraSections(s, 'main')}
      <div class="cols">
        ${section('Compétences', skillsBarsHTML(s.skills))}
      ${extraSections(s, 'side')}
        ${section('Langues', languagesHTML(s.languages))}
        ${section("Centres d'intérêt", tagsHTML(s.interests))}
      </div>`;
  } },

  sombre: { name: 'Sombre', ats: false, render: s => `
    <aside class="side">
      ${photoHTML(s)}
      ${section('Contact', contactHTML(s))}
      ${section('Compétences', skillsBarsHTML(s.skills))}
      ${extraSections(s, 'side')}
      ${section('Langues', languagesHTML(s.languages))}
      ${section('Loisirs', tagsHTML(s.interests))}
    </aside>
    <div class="main">
      <h1 class="cv-name">${fullName(s)}</h1>
      ${s.personal.jobTitle ? `<p class="cv-job">${esc(s.personal.jobTitle)}</p>` : ''}
      ${section('Profil', summaryHTML(s))}
      ${section('Expériences', expHTML(s))}
      ${section('Formation', eduHTML(s))}
        ${extraSections(s, 'main')}
    </div>` },

  bandeau: { name: 'Bandeau', ats: false, render: s => `
    <header class="top">
      ${photoHTML(s)}
      <div class="top-text">
        <h1 class="cv-name">${fullName(s)}</h1>
        <p class="cv-job">${esc(s.personal.jobTitle)}</p>
        ${contactHTML(s)}
      </div>
    </header>
    <div class="body">
      <div>
        ${section('Profil', summaryHTML(s))}
        ${section('Expérience professionnelle', expHTML(s))}
        ${section('Formation', eduHTML(s))}
        ${extraSections(s, 'main')}
      </div>
      <aside class="aside">
        ${section('Compétences', skillsDotsHTML(s.skills))}
      ${extraSections(s, 'side')}
        ${section('Langues', languagesHTML(s.languages))}
        ${section("Centres d'intérêt", bulletsHTML(s.interests))}
      </aside>
    </div>` },

  colonne: { name: 'Colonne droite', ats: false, render: s => `
    <div class="main">
      <h1 class="cv-name">${fullName(s)}</h1>
      <p class="cv-job">${esc(s.personal.jobTitle)}</p>
      ${section('Profil', summaryHTML(s))}
      ${section('Expériences', expHTML(s))}
      ${section('Formation', eduHTML(s))}
        ${extraSections(s, 'main')}
    </div>
    <aside class="side">
      ${photoHTML(s)}
      ${section('Contact', contactHTML(s))}
      ${section('Compétences', skillsDotsHTML(s.skills))}
      ${extraSections(s, 'side')}
      ${section('Langues', languagesHTML(s.languages))}
      ${section('Intérêts', tagsHTML(s.interests))}
    </aside>` },

  creatif: { name: 'Créatif', ats: false, render: s => `
    <header class="banner ${s.showPhoto ? 'has-photo' : ''}">
      <h1 class="cv-name">${fullName(s)}</h1>
      <p class="cv-job">${esc(s.personal.jobTitle)}</p>
      ${contactHTML(s)}
      ${photoHTML(s)}
    </header>
    <div class="body">
      <div>
        ${section('À propos', summaryHTML(s))}
        ${section('Expériences', expHTML(s))}
        ${section('Formation', eduHTML(s))}
        ${extraSections(s, 'main')}
      </div>
      <aside class="aside">
        ${section('Compétences', skillsDotsHTML(s.skills))}
      ${extraSections(s, 'side')}
        ${section('Langues', languagesHTML(s.languages))}
        ${section('Passions', tagsHTML(s.interests))}
      </aside>
    </div>` },
};


/* =========================================================
   4. AFFICHAGE
   ========================================================= */

const cv = document.getElementById('cv');
const A4_WIDTH_PX = 793.7; // 210 mm en pixels

function renderCV() {
  cv.className = `cv tpl-${state.template}`;
  cv.style.setProperty('--accent', state.color);
  cv.style.setProperty('--font', state.font);
  cv.innerHTML = TEMPLATES[state.template].render(state);
  scheduleFit();
}

/* --- Tenir sur une page ---
   1. D'abord on resserre les espacements verticaux (jusqu'à 55 %, pour que les rubriques restent séparées) ;
   2. seulement si ça ne suffit pas, on réduit le texte (jamais sous 90 %, pour rester lisible).
   Pour mesurer, on calcule la mise en page à la largeur 210mm / zoom sans réduction,
   puis on multiplie la hauteur par le zoom (même résultat que la réduction, mais mesurable partout). */
const A4_HEIGHT_PX = 297 * 96 / 25.4;
const MIN_SPACE = 0.55;
const MIN_ZOOM = 0.9;

function contentHeightAt(zoom, space = 1) {
  cv.style.setProperty('--zoom', 1);
  cv.style.setProperty('--space', space);
  cv.style.width = `calc(210mm / ${zoom})`;
  cv.classList.add('measuring');
  const h = cv.getBoundingClientRect().height * zoom; // mesure précise (offsetHeight arrondit au pixel)
  cv.classList.remove('measuring');
  cv.style.width = '';
  return h;
}

// Plus grande valeur entre min et 1 pour laquelle fits(valeur) est vrai (recherche par dichotomie)
function largestFitting(fits, min) {
  let lo = min, hi = 1;
  for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
  return Math.floor(lo * 200) / 200;
}

function fitToPage() {
  let zoom = 1, space = 1;
  // Marge de sécurité de 2 px : un dépassement de moins d'un pixel suffit à envoyer un bloc en page 2
  const fits = (z, sp) => contentHeightAt(z, sp) <= A4_HEIGHT_PX - 2;
  if (state.fitOnePage && !fits(1, 1)) {
    if (fits(1, MIN_SPACE)) {
      space = largestFitting(sp => fits(1, sp), MIN_SPACE);                 // les espaces suffisent
    } else {
      space = MIN_SPACE;
      zoom = fits(MIN_ZOOM, MIN_SPACE) ? largestFitting(z => fits(z, MIN_SPACE), MIN_ZOOM) : MIN_ZOOM;
    }
  }
  const height = contentHeightAt(zoom, space);
  cv.style.setProperty('--zoom', zoom);
  cv.style.setProperty('--space', space);
  const pages = Math.max(1, Math.ceil((height - 0.5) / A4_HEIGHT_PX));
  cv.classList.toggle('fits-page', pages === 1); // à l'impression : calé exactement sur une page A4

  // Indicateur au-dessus de l'aperçu
  const status = document.getElementById('fit-status');
  const percent = Math.round(zoom * 100);
  if (pages > 1) {
    status.className = 'fit-status over';
    status.textContent = state.fitOnePage
      ? `⚠️ ${pages} pages même en resserrant au maximum : raccourcis un peu le contenu, ou choisis un modèle à deux colonnes`
      : `📄 ${pages} pages : coche « Tenir sur une page » pour tout faire tenir sur une page`;
  } else if (zoom < 1) {
    status.className = 'fit-status shrunk';
    status.textContent = `📏 Tient sur 1 page : espaces resserrés et texte à ${percent} %`;
  } else if (space < 1) {
    status.className = 'fit-status shrunk';
    status.textContent = '📏 Tient sur 1 page : espaces resserrés, texte en taille normale';
  } else {
    status.className = 'fit-status';
    status.textContent = '✅ Tient sur 1 page';
  }

  // Repères des sauts de page (seulement à l'écran)
  document.getElementById('page-marks').innerHTML = Array.from({ length: pages - 1 }, (_, i) =>
    `<div class="page-mark" style="top:${(i + 1) * A4_HEIGHT_PX}px"><span>Page ${i + 2}</span></div>`).join('');
  document.getElementById('page-marks').style.top = `${cv.offsetTop}px`;
}

let fitTimer;
function scheduleFit() {
  clearTimeout(fitTimer);
  fitTimer = setTimeout(fitToPage, 120);
}
// Les polices web changent la hauteur du texte une fois chargées
document.fonts?.ready.then(() => fitToPage());

// Miniatures : chaque modèle est rendu avec les vraies données, puis réduit.
function renderTemplatePicker() {
  const picker = document.getElementById('template-picker');
  picker.innerHTML = Object.entries(TEMPLATES).map(([id, t]) => `
    <button class="tpl-card ${id === state.template ? 'active' : ''}" data-template="${id}" title="${t.name}">
      ${t.ats ? '<span class="badge">ATS</span>' : ''}
      <div class="tpl-thumb">
        <div class="cv tpl-${id}" style="--accent:${state.color};--font:${state.font}">${t.render(state)}</div>
      </div>
      <span>${t.name}</span>
    </button>`).join('');
  scaleThumbs();
}

function scaleThumbs() {
  document.querySelectorAll('.tpl-thumb').forEach(thumb => {
    thumb.firstElementChild.style.transform = `scale(${thumb.clientWidth / A4_WIDTH_PX})`;
  });
}

// Les miniatures sont redessinées un peu après la frappe (évite de ralentir la saisie)
let thumbTimer;
function scheduleThumbs() {
  clearTimeout(thumbTimer);
  thumbTimer = setTimeout(renderTemplatePicker, 250);
}

function renderSwatches() {
  document.getElementById('swatches').innerHTML = PALETTE.map(c => `
    <button class="swatch ${c === state.color.toLowerCase() ? 'active' : ''}" data-color="${c}"
            style="background:${c}" title="${c}"></button>`).join('');
}

// --- Panneau ATS ---
function renderATS() {
  const box = document.getElementById('ats-result');
  const result = ATS.analyze(state, atsSettings.job, atsSettings.offer, TEMPLATES[state.template].ats);

  const checks = `
    <h4 class="sub">Bonnes pratiques</h4>
    <ul class="checks">${result.checks.map(c => `
      <li class="${c.ok ? 'ok' : 'ko'}"><span>${c.ok ? '✅' : '⚠️'}</span>
        <span>${c.label}${!c.ok && c.warn ? `<small class="warn-text">${c.warn}</small>` : ''}</span></li>`).join('')}
    </ul>`;

  if (!result.keywords.length) {
    box.innerHTML = `<p class="hint">Choisis un métier ou colle une offre pour voir les mots-clés attendus.</p>${checks}`;
    return;
  }

  const color = result.score >= 70 ? '#16a34a' : result.score >= 40 ? '#ea580c' : '#dc2626';
  const byWeight = (x, y) => y.weight - x.weight;
  const missing = result.keywords.filter(k => !k.found).sort(byWeight);
  const found = result.keywords.filter(k => k.found).sort(byWeight);

  // Importance : 3 = exigé dans l'offre, 1 = simple atout
  const level = k => k.weight >= 3 ? 'req' : k.weight <= 1 && k.source === 'offre' ? 'bonus' : '';
  const prefix = k => k.weight >= 3 ? '★ ' : '';
  const title = k => k.source === 'offre'
    ? (k.weight >= 3 ? 'Exigé dans l’offre' : k.weight <= 1 ? 'Atout mentionné dans l’offre' : 'Mentionné dans l’offre')
    : 'Mot-clé courant du métier';

  box.innerHTML = `
    <div class="ats-score">
      <strong style="color:${color}">${result.score}%</strong>
      <div class="ats-bar"><span style="width:${result.score}%;background:${color}"></span></div>
    </div>
    ${result.hasOffer ? '<p class="legend">Poids dans le score : <span class="chip req">★ exigé</span> ×3 · normal ×2 · <span class="chip bonus">atout</span> ×1</p>' : ''}
    ${missing.length ? `
      <h4 class="sub">Mots-clés manquants (${missing.length})</h4>
      <p class="hint">Clique pour l'ajouter à une rubrique (compétences, logiciels, soft skills…). Encore mieux : utilise-le aussi dans tes descriptions d'expériences, mais seulement si c'est vrai.</p>
      <div class="chips">${missing.map(k =>
        `<button class="chip missing ${level(k)}" data-kw="${esc(k.kw)}" title="${title(k)}">+ ${prefix(k)}${esc(k.kw)}</button>`).join('')}</div>` : ''}
    ${found.length ? `
      <h4 class="sub">Déjà présents (${found.length})</h4>
      <div class="chips">${found.map(k => `<span class="chip found" title="${title(k)}">✓ ${prefix(k)}${esc(k.kw)}</span>`).join('')}</div>` : ''}
    ${checks}`;
}

// Met à jour tout ce qui dépend des données
function update() {
  renderCV();
  renderATS();
  scheduleThumbs();
}

// Génère un champ du formulaire pour un élément de liste
function fieldHTML(field, item, index) {
  const value = esc(item[field.key] ?? '');
  const attrs = `data-index="${index}" data-key="${field.key}"`;
  const ph = field.placeholder ? `placeholder="${esc(field.placeholder)}"` : '';
  let input;
  if (field.type === 'textarea') input = `<textarea ${attrs} ${ph}>${value}</textarea>`;
  else if (field.type === 'range') input = `<input type="range" min="1" max="5" step="1" ${attrs} value="${value || 3}">`;
  else input = `<input type="text" ${attrs} ${ph} value="${value}">`;
  return `<label class="${field.full ? 'full' : ''}">${field.label}${input}</label>`;
}

// Redessine le formulaire d'une liste (expériences, formations…)
function renderList(name) {
  const container = document.querySelector(`[data-list="${name}"]`);
  const items = state[name];
  if (!items.length) {
    container.innerHTML = '<p class="empty">Aucun élément pour l’instant.</p>';
    return;
  }
  container.innerHTML = items.map((item, i) => `
    <div class="item">
      <div class="item-actions">
        <button class="btn icon" data-action="up" data-index="${i}" ${i === 0 ? 'disabled' : ''} title="Monter">↑</button>
        <button class="btn icon" data-action="down" data-index="${i}" ${i === items.length - 1 ? 'disabled' : ''} title="Descendre">↓</button>
        <button class="btn icon danger" data-action="remove" data-index="${i}" title="Supprimer">✕</button>
      </div>
      <div class="grid2">${LISTS[name].map(f => fieldHTML(f, item, i)).join('')}</div>
    </div>`).join('');
}

// --- Rubriques supplémentaires : formulaire ---
const customContainer = document.getElementById('custom-sections');

function renderCustomSections() {
  const secs = state.customSections;
  customContainer.innerHTML = secs.map((sec, si) => `
    <section class="panel custom-panel" data-sec="${si}">
      <div class="panel-head">
        <input class="sec-title" data-sec-title value="${esc(sec.title)}" placeholder="Titre de la rubrique" aria-label="Titre de la rubrique">
        <div class="item-actions">
          <button class="btn icon" data-sec-action="up" ${si === 0 ? 'disabled' : ''} title="Monter la rubrique">↑</button>
          <button class="btn icon" data-sec-action="down" ${si === secs.length - 1 ? 'disabled' : ''} title="Descendre la rubrique">↓</button>
          <button class="btn icon danger" data-sec-action="remove" title="Supprimer la rubrique">✕</button>
        </div>
      </div>
      <label class="type-row">Format
        <select data-sec-type>${Object.entries(SECTION_TYPES).map(([id, t]) =>
          `<option value="${id}" ${id === sec.type ? 'selected' : ''}>${t.label}</option>`).join('')}</select>
      </label>
      ${sec.type === 'categories' ? `
      <label class="type-row">Affichage
        <select data-sec-display>
          <option value="list" ${sec.display !== 'inline' ? 'selected' : ''}>Liste à tirets (un élément par ligne)</option>
          <option value="inline" ${sec.display === 'inline' ? 'selected' : ''}>En ligne (« Catégorie : a, b, c »)</option>
        </select>
      </label>` : ''}
      <div class="list">${sec.items.length ? sec.items.map((item, i) => `
        <div class="item">
          <div class="item-actions">
            <button class="btn icon" data-action="up" data-index="${i}" ${i === 0 ? 'disabled' : ''} title="Monter">↑</button>
            <button class="btn icon" data-action="down" data-index="${i}" ${i === sec.items.length - 1 ? 'disabled' : ''} title="Descendre">↓</button>
            <button class="btn icon danger" data-action="remove" data-index="${i}" title="Supprimer">✕</button>
          </div>
          <div class="grid2">${SECTION_TYPES[sec.type].fields.map(f => fieldHTML(f, item, i)).join('')}</div>
        </div>`).join('') : '<p class="empty">Aucun élément pour l’instant.</p>'}
      </div>
      <button class="btn small add-item" data-add-item>+ Ajouter ${sec.type === 'categories' ? 'une catégorie' : 'un élément'}</button>
    </section>`).join('');
}

function updatePhotoThumb() {
  const thumb = document.getElementById('photo-thumb');
  thumb.style.backgroundImage = state.photo ? `url("${state.photo}")` : '';
  thumb.textContent = state.photo ? '' : '👤';
  document.getElementById('photo-remove').hidden = !state.photo;
}

// Remplit tout le formulaire à partir de `state`
function syncEditor() {
  document.querySelectorAll('[data-personal]').forEach(el => { el.value = state.personal[el.dataset.personal]; });
  document.getElementById('summary').value = state.summary;
  document.getElementById('color').value = state.color;
  document.getElementById('font').value = state.font;
  document.getElementById('show-photo').checked = state.showPhoto;
  document.getElementById('fit-one-page').checked = state.fitOnePage !== false;
  document.getElementById('photo-shape').value = state.photoShape;
  document.getElementById('photo-shape').disabled = !state.showPhoto;
  renderSwatches();
  updatePhotoThumb();
  Object.keys(LISTS).forEach(renderList);
  renderCustomSections();
}


/* =========================================================
   5. ÉVÉNEMENTS (quand l'utilisateur tape, clique…)
   ========================================================= */

// Infos personnelles et profil
document.querySelectorAll('[data-personal]').forEach(el =>
  el.addEventListener('input', () => { state.personal[el.dataset.personal] = el.value; update(); }));

document.getElementById('summary').addEventListener('input', e => { state.summary = e.target.value; update(); });

// Choix du modèle
document.getElementById('template-picker').addEventListener('click', e => {
  const card = e.target.closest('.tpl-card');
  if (!card) return;
  state.template = card.dataset.template;
  document.querySelectorAll('.tpl-card').forEach(c => c.classList.toggle('active', c === card));
  renderCV();
  renderATS();
});

// Couleurs
document.getElementById('swatches').addEventListener('click', e => {
  const sw = e.target.closest('.swatch');
  if (!sw) return;
  state.color = sw.dataset.color;
  document.getElementById('color').value = state.color;
  renderSwatches();
  update();
});
document.getElementById('color').addEventListener('input', e => {
  state.color = e.target.value;
  renderSwatches();
  update();
});

document.getElementById('font').addEventListener('change', e => { state.font = e.target.value; update(); });

document.getElementById('fit-one-page').addEventListener('change', e => { state.fitOnePage = e.target.checked; fitToPage(); });

// Photo : affichée ou non, forme
document.getElementById('show-photo').addEventListener('change', e => {
  state.showPhoto = e.target.checked;
  document.getElementById('photo-shape').disabled = !state.showPhoto;
  update();
});
document.getElementById('photo-shape').addEventListener('change', e => { state.photoShape = e.target.value; update(); });

// Import de la photo : lue localement avec FileReader, jamais envoyée
const photoInput = document.getElementById('photo-input');
photoInput.addEventListener('change', () => {
  const file = photoInput.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) { alert('Merci de choisir une image.'); return; }
  if (file.size > 5 * 1024 * 1024) { alert('Image trop lourde (5 Mo maximum).'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    state.photo = reader.result;
    state.showPhoto = true;
    document.getElementById('show-photo').checked = true;
    document.getElementById('photo-shape').disabled = false;
    updatePhotoThumb();
    update();
  };
  reader.readAsDataURL(file);
  photoInput.value = ''; // permet de re-choisir la même image
});
document.getElementById('photo-remove').addEventListener('click', () => {
  state.photo = null; updatePhotoThumb(); update();
});

// Listes : un seul écouteur par liste ("délégation d'événements")
Object.keys(LISTS).forEach(name => {
  const container = document.querySelector(`[data-list="${name}"]`);

  container.addEventListener('input', e => {
    const { index, key } = e.target.dataset;
    if (index === undefined) return;
    state[name][index][key] = e.target.type === 'range' ? Number(e.target.value) : e.target.value;
    update();
  });

  container.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const i = Number(btn.dataset.index);
    const list = state[name];
    if (btn.dataset.action === 'remove') list.splice(i, 1);
    if (btn.dataset.action === 'up' && i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]];
    if (btn.dataset.action === 'down' && i < list.length - 1) [list[i + 1], list[i]] = [list[i], list[i + 1]];
    renderList(name);
    update();
  });
});

// Boutons "+ Ajouter"
document.querySelectorAll('[data-add]').forEach(btn => btn.addEventListener('click', () => {
  const name = btn.dataset.add;
  const item = {};
  LISTS[name].forEach(f => { item[f.key] = f.type === 'range' ? 3 : ''; });
  state[name].push(item);
  renderList(name);
  update();
  const items = document.querySelectorAll(`[data-list="${name}"] .item`);
  items[items.length - 1].querySelector('input, textarea')?.focus();
}));

// --- Rubriques supplémentaires : événements ---
document.getElementById('preset-bar').addEventListener('click', e => {
  const btn = e.target.closest('[data-preset]');
  if (!btn) return;
  const preset = PRESETS[btn.dataset.preset];
  state.customSections.push({ title: preset.title, type: preset.type, items: [emptyItem(preset.type)] });
  renderCustomSections();
  update();
  const panel = customContainer.lastElementChild;
  panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
  (btn.dataset.preset === 'custom' ? panel.querySelector('.sec-title') : panel.querySelector('.item input, .item textarea'))?.focus();
});

const secOf = el => state.customSections[Number(el.closest('[data-sec]').dataset.sec)];

customContainer.addEventListener('input', e => {
  const t = e.target;
  if (!t.closest('[data-sec]')) return;
  const sec = secOf(t);
  if (t.hasAttribute('data-sec-title')) sec.title = t.value;
  else if (t.dataset.index !== undefined) sec.items[t.dataset.index][t.dataset.key] = t.value;
  else return;
  update();
});

customContainer.addEventListener('change', e => {
  if (e.target.hasAttribute('data-sec-display')) {
    secOf(e.target).display = e.target.value;
    update();
    return;
  }
  if (!e.target.hasAttribute('data-sec-type')) return;
  const sec = secOf(e.target);
  sec.type = e.target.value;
  // Les éléments gardent leurs champs : on ajoute ceux du nouveau format
  sec.items = sec.items.map(item => ({ ...emptyItem(sec.type), ...item }));
  renderCustomSections();
  update();
});

customContainer.addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn || !btn.closest('[data-sec]')) return;
  const si = Number(btn.closest('[data-sec]').dataset.sec);
  const secs = state.customSections;
  const sec = secs[si];
  const swap = (list, a, b) => { [list[a], list[b]] = [list[b], list[a]]; };

  if (btn.dataset.secAction === 'remove') {
    if (!confirm(`Supprimer la rubrique « ${sec.title || 'sans titre'} » ?`)) return;
    secs.splice(si, 1);
  } else if (btn.dataset.secAction === 'up' && si > 0) swap(secs, si, si - 1);
  else if (btn.dataset.secAction === 'down' && si < secs.length - 1) swap(secs, si, si + 1);
  else if (btn.hasAttribute('data-add-item')) sec.items.push(emptyItem(sec.type));
  else if (btn.dataset.action) {
    const i = Number(btn.dataset.index);
    if (btn.dataset.action === 'remove') sec.items.splice(i, 1);
    if (btn.dataset.action === 'up' && i > 0) swap(sec.items, i, i - 1);
    if (btn.dataset.action === 'down' && i < sec.items.length - 1) swap(sec.items, i, i + 1);
  } else return;

  renderCustomSections();
  update();
  if (btn.hasAttribute('data-add-item')) {
    const items = customContainer.querySelectorAll(`[data-sec="${si}"] .item`);
    items[items.length - 1]?.querySelector('input, textarea')?.focus();
  }
});

// --- ATS ---
const jobSelect = document.getElementById('ats-job');
const jobSearch = document.getElementById('ats-job-search');
const normalizeText = str => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Construit la liste déroulante, regroupée par domaine, filtrée par la recherche
function renderJobOptions(filter = '') {
  const f = normalizeText(filter.trim());
  let count = 0;
  let firstMatch = '';
  const groups = Object.entries(JOB_DOMAINS).map(([domain, jobs]) => {
    const domainMatches = normalizeText(domain).includes(f);
    const names = Object.keys(jobs)
      .filter(j => !f || domainMatches || normalizeText(j).includes(f) ||
        jobs[j].some(k => normalizeText(k).includes(f))) // cherche aussi dans les mots-clés
      .sort((a, b) => a.localeCompare(b, 'fr'));
    if (!names.length) return '';
    count += names.length;
    firstMatch ||= names[0];
    return `<optgroup label="${esc(domain)}">${names.map(j =>
      `<option value="${esc(j)}">${esc(j)}</option>`).join('')}</optgroup>`;
  }).join('');

  jobSelect.innerHTML = `<option value="">— ${count ? 'Choisir un métier' : 'Aucun métier trouvé'} —</option>${groups}`;
  document.getElementById('ats-job-count').textContent = `(${count} métiers)`;

  // Sélection automatique s'il ne reste qu'un métier ou si le nom exact est tapé ;
  // sinon on garde le métier choisi s'il est toujours dans la liste.
  const values = [...jobSelect.options].map(o => o.value).filter(Boolean);
  const exact = values.find(v => normalizeText(v) === f);
  let next = atsSettings.job && values.includes(atsSettings.job) ? atsSettings.job : '';
  if (f && (count === 1 || exact)) next = exact || firstMatch;
  jobSelect.value = next;
  if (next !== atsSettings.job) { atsSettings.job = next; renderATS(); }
}

jobSelect.addEventListener('change', () => { atsSettings.job = jobSelect.value; renderATS(); });
jobSearch.addEventListener('input', () => renderJobOptions(jobSearch.value));
renderJobOptions();

let offerTimer;
document.getElementById('ats-offer').addEventListener('input', e => {
  clearTimeout(offerTimer);
  offerTimer = setTimeout(() => { atsSettings.offer = e.target.value; renderATS(); }, 300);
});

// --- Import d'une offre ---
const offerInput = document.getElementById('ats-offer');

function setOffer(text, fromImport = false) {
  offerInput.value = text;
  atsSettings.offer = text;
  renderATS();
  if (fromImport) {
    const flash = document.getElementById('import-flash');
    flash.hidden = false;
    setTimeout(() => { flash.hidden = true; }, 5000);
    document.querySelector('.ats-panel').scrollIntoView({ behavior: 'smooth' });
  }
}

// Bouton « Coller » : lit le presse-papiers (le navigateur demande l'autorisation)
document.getElementById('btn-paste-offer').addEventListener('click', async () => {
  try {
    const text = await navigator.clipboard.readText();
    if (text.trim()) setOffer(text);
  } catch {
    offerInput.focus();
    alert('Ton navigateur bloque la lecture du presse-papiers : colle le texte avec Ctrl+V (⌘+V sur Mac).');
  }
});

// Bookmarklet : on transforme la fonction importOfferBookmarklet en lien « javascript: »
// Si l'appli est en ligne (http/https), l'offre arrive directement ici ;
// en fichier local, le navigateur interdit de l'ouvrir depuis un site : l'offre est alors copiée.
window.name = 'generateur-cv'; // permet au favori de réutiliser cet onglet
const appUrl = location.protocol.startsWith('http') ? location.href.split('#')[0] : '';
const bookmarklet = document.getElementById('bookmarklet');
bookmarklet.href = 'javascript:' + encodeURIComponent(`(${importOfferBookmarklet.toString()})(${JSON.stringify(appUrl)})`);
bookmarklet.addEventListener('click', e => {
  e.preventDefault();
  alert("Ne clique pas ici : glisse ce bouton dans ta barre de favoris, puis utilise-le sur la page d'une annonce.");
});
document.getElementById('bookmarklet-mode').textContent = appUrl
  ? "L'offre s'ouvrira directement dans ce générateur."
  : "L'appli est ouverte en fichier local : le favori copiera l'offre, et il te suffira de la coller ici avec Ctrl+V. Une fois l'appli mise en ligne (Firebase Hosting, GitHub Pages…), l'offre arrivera directement.";

// Réception d'une offre envoyée par le favori (#offre=… dans l'adresse)
function readOfferFromUrl() {
  if (!location.hash.startsWith('#offre=')) return;
  try {
    setOffer(decodeURIComponent(location.hash.slice('#offre='.length)), true);
  } catch { /* adresse abîmée : on ignore */ }
  history.replaceState(null, '', location.pathname + location.search); // nettoie l'adresse
}
window.addEventListener('hashchange', readOfferFromUrl);

// Clic sur un mot-clé manquant : il est ajouté aux compétences
// Rubriques où l'on peut ranger un mot-clé : Compétences, listes simples, catégories
function keywordDestinations() {
  const dests = [{ label: 'Compétences', add: kw => state.skills.push({ name: kw, level: 3 }) }];
  for (const sec of state.customSections) {
    const title = sec.title || 'Rubrique';
    if (sec.type === 'list') dests.push({ label: title, add: kw => sec.items.push({ name: kw }) });
    if (sec.type === 'categories') {
      for (const cat of sec.items) {
        dests.push({ label: `${title} › ${cat.name || 'catégorie sans nom'}`,
          add: kw => { cat.values = (cat.values || '').trim() ? `${cat.values.trim()}, ${kw}` : kw; } });
      }
    }
  }
  return dests;
}

function addKeyword(dest, kw) {
  dest.add(kw);
  renderList('skills');
  renderCustomSections();
  update();
}

let destMenu = null;
const closeDestMenu = () => { destMenu?.remove(); destMenu = null; };

function openDestMenu(chip) {
  const kw = chip.dataset.kw;
  const dests = keywordDestinations();
  if (dests.length === 1) { addKeyword(dests[0], kw); return; } // pas de rubrique : direct dans Compétences
  closeDestMenu();
  destMenu = document.createElement('div');
  destMenu.className = 'dest-menu';
  destMenu.innerHTML = `<p>Ajouter « ${esc(kw)} » dans :</p>` +
    dests.map((d, i) => `<button data-dest="${i}">${esc(d.label)}</button>`).join('');
  document.body.appendChild(destMenu);
  const r = chip.getBoundingClientRect();
  const top = r.bottom + destMenu.offsetHeight + 8 > window.innerHeight ? r.top - destMenu.offsetHeight - 4 : r.bottom + 4;
  destMenu.style.top = `${Math.max(8, top)}px`;
  destMenu.style.left = `${Math.min(r.left, window.innerWidth - destMenu.offsetWidth - 8)}px`;
  destMenu.addEventListener('click', e => {
    const b = e.target.closest('[data-dest]');
    if (!b) return;
    addKeyword(dests[Number(b.dataset.dest)], kw);
    closeDestMenu();
  });
}

document.getElementById('ats-result').addEventListener('click', e => {
  const chip = e.target.closest('[data-kw]');
  if (chip) openDestMenu(chip);
});
document.addEventListener('click', e => {
  if (destMenu && !destMenu.contains(e.target) && !e.target.closest('[data-kw]')) closeDestMenu();
});
document.querySelector('.editor').addEventListener('scroll', closeDestMenu);
window.addEventListener('resize', closeDestMenu);

// --- Barre du haut ---
document.getElementById('btn-print').addEventListener('click', () => {
  // Le titre de la page devient le nom proposé pour le fichier PDF
  const previousTitle = document.title;
  const name = `${state.personal.firstName} ${state.personal.lastName}`.trim();
  document.title = name ? `CV ${name}` : 'CV';
  clearTimeout(fitTimer);
  fitToPage();
  window.print();
  document.title = previousTitle;
});

document.getElementById('btn-reset').addEventListener('click', () => {
  if (!confirm('Effacer toutes les informations du CV ?')) return;
  const { template, color, font, photoShape, showPhoto, fitOnePage } = state; // on garde l'apparence choisie
  state = { ...structuredClone(EMPTY_STATE), template, color, font, photoShape, showPhoto, fitOnePage };
  syncEditor();
  update();
});

document.getElementById('btn-example').addEventListener('click', () => {
  const { template, color, font, photoShape, showPhoto, photo, fitOnePage } = state;
  state = { ...structuredClone(EXAMPLE_STATE), template, color, font, photoShape, showPhoto, photo, fitOnePage };
  syncEditor();
  update();
});

// --- Sauvegarde et import de CV ---

// Sauvegarde : tout le CV (photo comprise) dans un fichier .json, sur l'ordinateur de l'utilisateur
document.getElementById('btn-save-json').addEventListener('click', () => {
  const name = `${state.personal.firstName} ${state.personal.lastName}`.trim().replace(/[^\p{L}\p{N} _-]/gu, '') || 'mon CV';
  const blob = new Blob([JSON.stringify({ app: 'generateur-cv', version: 1, cv: state }, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `CV ${name}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

const importModal = document.getElementById('import-modal');
const importBody = document.getElementById('import-modal-body');
const importInput = document.getElementById('import-cv-input');
let pendingImport = null;

const showModal = html => { importBody.innerHTML = html; importModal.hidden = false; };
const closeModal = () => { importModal.hidden = true; pendingImport = null; };

document.getElementById('btn-import-cv').addEventListener('click', () => importInput.click());
importModal.addEventListener('click', e => {
  if (e.target === importModal || e.target.closest('[data-modal-close]')) closeModal();
  if (e.target.closest('[data-modal-apply]') && pendingImport) { applyImport(pendingImport); closeModal(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !importModal.hidden) closeModal(); });

// Une rubrique « Permis » (anciennes sauvegardes, imports) devient le champ Permis des coordonnées
function movePermisToContact() {
  const idx = state.customSections.findIndex(sec => /^permis/i.test((sec.title || '').trim()) && sec.type === 'list');
  if (idx === -1) return;
  const names = state.customSections[idx].items.map(it => (it.name || '').trim()).filter(Boolean);
  if (!state.personal.license) state.personal.license = names.join(', ');
  state.customSections.splice(idx, 1);
}

// Remplace le CV actuel par les données importées (l'apparence choisie est gardée)
function applyImport(data, keepAppearance = true) {
  const { template, color, font, photoShape, showPhoto, photo, fitOnePage } = state;
  const appearance = keepAppearance ? { template, color, font, photoShape, showPhoto, photo, fitOnePage } : {};
  const base = structuredClone(EMPTY_STATE);
  state = { ...base, ...appearance, ...data, personal: { ...base.personal, ...(data.personal || {}) } };
  for (const key of ['experiences', 'education', 'skills', 'languages', 'interests', 'customSections']) {
    if (!Array.isArray(state[key])) state[key] = [];
  }
  if (!TEMPLATES[state.template]) state.template = 'moderne';
  if (state.fitOnePage === undefined) state.fitOnePage = true;
  movePermisToContact();
  syncEditor();
  update();
}

importInput.addEventListener('change', async () => {
  const file = importInput.files[0];
  importInput.value = '';
  if (!file) return;

  // Sauvegarde .json : restauration à l'identique
  if (file.name.toLowerCase().endsWith('.json')) {
    try {
      const json = JSON.parse(await file.text());
      const cvData = json.cv || json;
      if (!cvData.personal) throw new Error();
      if (!confirm('Remplacer le CV actuel par cette sauvegarde ?')) return;
      applyImport(cvData, false);
    } catch {
      alert("Ce fichier .json n'est pas une sauvegarde de CV valide.");
    }
    return;
  }

  showModal(`<h2 id="import-modal-title">Lecture de ton CV…</h2><div class="spinner"></div>
    <p style="text-align:center">« ${esc(file.name)} »</p>`);
  try {
    const { data } = await CvImport.readFile(file);
    pendingImport = data;
    const p = data.personal;
    const n = (count, one, many) => `${count} ${count > 1 ? many : one}`;
    const row = (ok, label) => `<li class="${ok ? '' : 'missing'}">${ok ? '✅' : '➖'} ${label}</li>`;
    const softItems = data.customSections.map(sec => `${esc(sec.title)} (${sec.items.length})`).join(', ');
    showModal(`
      <h2 id="import-modal-title">Voici ce que j'ai trouvé</h2>
      <ul>
        ${row(p.firstName || p.lastName, `Nom : <strong>${esc(`${p.firstName} ${p.lastName}`.trim()) || 'non trouvé'}</strong>`)}
        ${row(p.jobTitle, `Titre : ${esc(p.jobTitle) || 'non trouvé'}`)}
        ${row(p.email || p.phone, `Contact : ${esc([p.email, p.phone, p.website].filter(Boolean).join(' · ')) || 'non trouvé'}`)}
        ${row(data.summary, `Profil : ${data.summary ? esc(data.summary.slice(0, 70)) + '…' : 'non trouvé'}`)}
        ${row(data.experiences.length, n(data.experiences.length, 'expérience', 'expériences'))}
        ${row(data.education.length, n(data.education.length, 'formation', 'formations'))}
        ${row(data.skills.length, n(data.skills.length, 'compétence', 'compétences'))}
        ${row(data.languages.length, n(data.languages.length, 'langue', 'langues'))}
        ${row(data.interests.length, n(data.interests.length, "centre d'intérêt", "centres d'intérêt"))}
        ${softItems ? row(true, `Rubriques : ${softItems}`) : ''}
      </ul>
      <p class="warn">⚠️ La lecture automatique peut se tromper, surtout avec les mises en page en colonnes. Vérifie chaque rubrique après l'import. La photo n'est pas reprise : ajoute-la à nouveau.</p>
      <div class="modal-actions">
        <button class="btn" data-modal-close>Annuler</button>
        <button class="btn primary" data-modal-apply>Remplacer mon CV par ces informations</button>
      </div>`);
  } catch (err) {
    showModal(`<h2 id="import-modal-title">Import impossible</h2><p>${esc(err.message || 'Le fichier n’a pas pu être lu.')}</p>
      <div class="modal-actions"><button class="btn" data-modal-close>Fermer</button></div>`);
  }
});

window.addEventListener('resize', scaleThumbs);


/* =========================================================
   6. DÉMARRAGE
   ========================================================= */
syncEditor();
renderCV();
renderATS();
renderTemplatePicker();
readOfferFromUrl();
