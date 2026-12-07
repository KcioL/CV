// ===== Import d'un CV existant (PDF, Word .docx) =====
// Tout se passe dans le navigateur : le fichier n'est envoyé nulle part.
// Les bibliothèques de lecture (pdf.js, mammoth) ne sont chargées qu'au premier import.
//
// Étapes :
//   1. Extraire le texte (avec la position de chaque mot pour les PDF)
//   2. Retrouver l'ordre de lecture (colonnes, sous-colonnes) : découpage « XY-cut »
//   3. Repérer les rubriques (Profil, Expériences, Formation, Compétences…)
//   4. Analyser chaque rubrique : dates, postes, entreprises, listes…

const CvImport = (() => {

  const PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const PDFJS_WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const MAMMOTH_URL = 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js';

  const loadedScripts = {};
  function loadScript(url) {
    loadedScripts[url] ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.onload = resolve;
      script.onerror = () => { delete loadedScripts[url]; reject(new Error('Chargement impossible : vérifie ta connexion Internet.')); };
      document.head.appendChild(script);
    });
    return loadedScripts[url];
  }

  // Nettoyage d'une ligne : ligatures, espaces, titres en lettres espacées (« F O R M A T I O N »)
  function cleanText(text) {
    let t = String(text)
      .replace(/ /g, ' ').replace(/ﬁ/g, 'fi').replace(/ﬂ/g, 'fl').replace(/[​﻿]/g, '')
      .replace(/[ʼ‘`´]/g, '’')                       // apostrophes « bizarres » des polices
      .replace(/(\S)\s+[-]\s+(\S)/g, '$1 – $2')          // tiret mal codé par la police (« 2023  2024 »)
      .replace(/[-]/g, '');
    const tokens = t.trim().split(/\s+/);
    if (tokens.length >= 4 && tokens.filter(x => x.length === 1).length >= tokens.length * 0.8) {
      t = t.trim().split(/\s{2,}/).map(w => w.replace(/\s/g, '')).join(' ');
    }
    return t.replace(/\s+/g, ' ').trim();
  }


  /* =========================================================
     1. LECTURE DES FICHIERS
     ========================================================= */

  async function pdfToLines(file) {
    await loadScript(PDFJS_URL);
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
    const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const lines = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = content.items
        .filter(it => it.str && it.str.trim())
        .map(it => {
          const size = Math.hypot(it.transform[2], it.transform[3]) || it.height || 10;
          const x = it.transform[4];
          const top = viewport.height - it.transform[5] - size;
          return { str: it.str, x0: x, x1: x + (it.width || it.str.length * size * 0.5), top, bottom: top + size, size };
        });
      const segments = buildSegments(items);
      for (const seg of xyCut(segments)) lines.push({ text: cleanText(seg.text), size: seg.size, page: p });
    }
    return lines.filter(l => l.text);
  }

  async function docxToLines(file) {
    await loadScript(MAMMOTH_URL);
    const { value } = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return value.split(/\n/).map(t => ({ text: cleanText(t), size: 0, page: 1 })).filter(l => l.text);
  }

  // Regroupe les morceaux de texte d'une même ligne en « segments »
  // (deux blocs éloignés sur la même ligne restent séparés : colonne gauche / droite)
  function buildSegments(items) {
    items.sort((a, b) => a.top - b.top || a.x0 - b.x0);
    const rows = [];
    for (const it of items) {
      const row = rows.find(r => Math.abs(r.top - it.top) < Math.min(r.size, it.size) * 0.5);
      if (row) { row.items.push(it); row.size = Math.max(row.size, it.size); }
      else rows.push({ top: it.top, size: it.size, items: [it] });
    }
    const segments = [];
    for (const row of rows) {
      row.items.sort((a, b) => a.x0 - b.x0);
      let seg = null;
      for (const it of row.items) {
        const gap = seg ? it.x0 - seg.x1 : Infinity;
        const loneBullet = seg && /^[•●○◦▪■►▸➢➤✓✔·*–-]$/.test(seg.text.trim()) && gap < it.size * 4;
        if (loneBullet) { seg.text = seg.text.trim() + ' '; }
        if (seg && (loneBullet || gap < Math.max(seg.size, it.size) * 1.2)) {
          const needsSpace = gap > it.size * 0.15 && !seg.text.endsWith(' ') && !it.str.startsWith(' ');
          seg.text += (needsSpace ? (gap > it.size * 0.6 ? '  ' : ' ') : '') + it.str;
          seg.x1 = Math.max(seg.x1, it.x1);
          seg.top = Math.min(seg.top, it.top);
          seg.bottom = Math.max(seg.bottom, it.bottom);
          seg.size = Math.max(seg.size, it.size);
        } else {
          seg = { text: it.str, x0: it.x0, x1: it.x1, top: it.top, bottom: it.bottom, size: it.size };
          segments.push(seg);
        }
      }
    }
    return segments;
  }

  // Espaces vides dans une projection (intervalles [début, fin])
  function projectionGaps(intervals) {
    const sorted = intervals.slice().sort((a, b) => a[0] - b[0]);
    const gaps = [];
    let end = sorted[0][1];
    for (const [s, e] of sorted.slice(1)) {
      if (s > end) gaps.push({ at: (s + end) / 2, size: s - end });
      end = Math.max(end, e);
    }
    return gaps;
  }

  const extent = segs => segs.length ? Math.max(...segs.map(s => s.x1)) - Math.min(...segs.map(s => s.x0)) : 0;

  // « Français …… Langue maternelle » : deux côtés alignés ligne à ligne et courts = un tableau, pas deux colonnes
  function isTable(left, right) {
    const sameRow = (a, b) => Math.abs(a.top - b.top) < Math.min(a.size, b.size) * 0.5;
    const aligned = right.filter(r => left.some(l => sameRow(l, r))).length / right.length;
    const avgWords = segs => segs.reduce((n, x) => n + words(x.text).length, 0) / segs.length;
    return aligned >= 0.7 && avgWords(left) <= 3 && avgWords(right) <= 3;
  }

  function readingOrder(segs) {
    return segs.slice().sort((a, b) =>
      Math.abs(a.top - b.top) < Math.min(a.size, b.size) * 0.5 ? a.x0 - b.x0 : a.top - b.top);
  }

  // Découpage récursif de la page :
  //  - d'abord en colonnes (s'il existe un couloir vide vertical et que les deux côtés sont assez larges),
  //  - sinon en bandes horizontales (aux grands espaces entre blocs),
  //  - sinon lecture ligne par ligne.
  // Une colonne étroite (dates à gauche d'une expérience) n'est pas séparée : elle reste sur la même ligne que le poste.
  // Couloir vertical valable (deux colonnes assez larges, pas un simple tableau aligné) ?
  function findColumnCut(segs) {
    if (segs.length < 2) return null;
    const width = extent(segs);
    const vGaps = projectionGaps(segs.map(s => [s.x0, s.x1])).filter(g => g.size >= 8).sort((a, b) => b.size - a.size);
    for (const g of vGaps) {
      const left = segs.filter(s => s.x1 <= g.at);
      const right = segs.filter(s => s.x0 >= g.at);
      if (left.length && right.length && extent(left) >= width * 0.22 && extent(right) >= width * 0.22 && !isTable(left, right)) {
        return { at: g.at, left, right };
      }
    }
    return null;
  }

  function xyCut(segs, depth = 0) {
    if (segs.length <= 1 || depth > 25) return readingOrder(segs);

    const cut = findColumnCut(segs);
    if (cut) return [...xyCut(cut.left, depth + 1), ...xyCut(cut.right, depth + 1)];

    const heights = segs.map(s => s.bottom - s.top).sort((a, b) => a - b);
    const lineHeight = heights[Math.floor(heights.length / 2)];
    const hGaps = projectionGaps(segs.map(s => [s.top, s.bottom])).filter(g => g.size >= Math.max(lineHeight * 1.2, 6));
    if (hGaps.length) {
      const cuts = hGaps.map(g => g.at).sort((a, b) => a - b);
      const bands = cuts.map(() => []).concat([[]]);
      for (const s of segs) bands[cuts.filter(c => c < s.top).length].push(s);
      const nonEmpty = bands.filter(b => b.length);
      if (nonEmpty.length > 1) {
        // Bandes voisines qui ont les mêmes colonnes → on les regroupe, pour lire chaque colonne en entier.
        // Sinon, quand les espaces des deux colonnes tombent à la même hauteur, la colonne de droite
        // se retrouverait mélangée sous un titre de la colonne de gauche.
        const groups = [];
        for (const band of nonEmpty) {
          const last = groups[groups.length - 1];
          if (last && last.cut && findColumnCut(band) && findColumnCut(last.segs.concat(band))) {
            last.segs = last.segs.concat(band);
          } else {
            groups.push({ segs: band, cut: !!findColumnCut(band) });
          }
        }
        if (groups.length > 1) return groups.flatMap(g => xyCut(g.segs, depth + 1));
        return nonEmpty.flatMap(band => xyCut(band, depth + 1));
      }
    }
    return readingOrder(segs);
  }


  /* =========================================================
     2. OUTILS DE TEXTE
     ========================================================= */

  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ');
  const letters = s => norm(s).replace(/[^a-z]/g, '');
  const words = s => s.trim().split(/\s+/).filter(Boolean);
  const BULLET_RE = /^\s*[•●○◦▪▫■□►▸➢➤✓✔·*–—-]\s*/;
  const isBullet = s => BULLET_RE.test(s);
  const stripBullet = s => s.replace(BULLET_RE, '').trim();
  const capFirst = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

  // « STAGE DÉVELOPPEUR DE DONNÉES » → « Stage développeur de données » (sigles courts gardés : CDI, BUT, SAS)
  const SMALL_WORDS = new Set(['de', 'du', 'des', 'en', 'et', 'la', 'le', 'les', 'a', 'à', 'au', 'aux', 'pour', 'sur', 'par', 'l', 'd']);
  function tidyCase(s) {
    if (!s || s !== s.toUpperCase() || !/[A-ZÀ-Ý]{4,}/.test(s)) return s;
    if (!/\s/.test(s.trim()) && s.trim().length <= 5) return s; // sigle : UPPA, IUT, CNAM
    return s.split(/(\s+)/).map((w, i) => {
      if (/^\s+$/.test(w)) return w;
      const lower = w.toLowerCase();
      if (SMALL_WORDS.has(lower)) return lower;
      if (w.length <= 3 && /^[A-Z]+$/.test(w)) return w;
      return i === 0 ? capFirst(lower) : lower;
    }).join('');
  }

  const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
  const PHONE_RE = /(?:\+\d{1,3}[\s.]?(?:\(0\)\s?)?|\b0)[1-9](?:[\s.-]?\d{2}){4}\b/;
  const URL_RE = /\b(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/[^\s,;]+|github\.com\/[^\s,;]+|(?:[a-z0-9-]+\.)+(?:dev|io|me|site|fr|com|net|org|eu|app|page)(?:\/[^\s,;]*)?)/i;
  const CONTACT_LABEL_RE = /\b(e-?mail|courriel|t[ée]l[ée]phone|t[ée]l|mobile|portable|linkedin|github|site( web)?|portfolio|adresse)\b\s*:?/gi;

  const withoutEmail = s => s.replace(new RegExp(EMAIL_RE.source, 'g'), ' ');
  function isContactOnly(text) {
    const hasContact = EMAIL_RE.test(text) || PHONE_RE.test(text) || URL_RE.test(withoutEmail(text));
    if (!hasContact) return false;
    const rest = withoutEmail(text).replace(new RegExp(PHONE_RE.source, 'g'), '')
      .replace(new RegExp(URL_RE.source, 'gi'), '').replace(CONTACT_LABEL_RE, '').replace(/[\s|•·:,/-]+/g, '');
    return rest.length < 3;
  }
  const looksLikeAddress = t => words(t).length <= 10 && !EMAIL_RE.test(t) &&
    (/\b\d{5}\b/.test(t) && /\p{L}{3}/u.test(t) || /^[\p{Lu}][\p{L}' -]+,\s*(France|Belgique|Suisse|Luxembourg|Canada)\b/u.test(t) ||
     /^[\p{Lu}][\p{L}'’ -]+\s*\((?:\d{2,3}|2A|2B)\)$/u.test(t)); // « Navailles-Angos (64) »


  /* =========================================================
     3. RUBRIQUES
     ========================================================= */

  // Clé de rubrique → débuts possibles du titre (sans accents, sans espaces)
  const HEADINGS = {
    profile: ['profil', 'profile', 'apropos', 'aboutme', 'resume', 'presentation', 'objectif', 'summary', 'quisuisje'],
    experiences: ['experiencesprofessionnelles', 'experienceprofessionnelle', 'experiences', 'experience', 'parcoursprofessionnel', 'emplois', 'workexperience', 'stages'],
    education: ['formations', 'formation', 'etudes', 'diplomes', 'education', 'parcoursscolaire', 'parcoursacademique', 'cursus'],
    soft: ['softskills', 'savoiretre', 'qualitespersonnelles', 'qualites', 'competencescomportementales', 'atouts'],
    tools: ['logiciels', 'outilsinformatiques', 'outils', 'langagesdeprogrammation', 'langagesutilises', 'informatique', 'environnementtechnique', 'technologies', 'stacktechnique', 'bureautique', 'maitriseinformatique'],
    skills: ['competencestechniques', 'competencesclefs', 'competencescles', 'competences', 'hardskills', 'skills', 'savoirfaire', 'expertises', 'aptitudes'],
    languages: ['languesetrangeres', 'langues', 'languages'],
    interests: ['centresdinterets', 'centresdinteret', 'centredinteret', 'loisirs', 'interets', 'passions', 'hobbies', 'activitesextraprofessionnelles'],
    contact: ['coordonnees', 'contact', 'informationspersonnelles', 'infospersonnelles'],
    certifs: ['certifications', 'certification', 'certificats'],
    projects: ['projetspersonnels', 'projetsacademiques', 'projets', 'realisations'],
    volunteer: ['engagementassociatif', 'vieassociative', 'benevolat', 'associatif', 'engagements'],
    misc: ['divers', 'autres'],
    permis: ['permisdeconduire', 'permis'],
    references: ['references'],
  };
  const HEADING_KEYS = Object.entries(HEADINGS)
    .flatMap(([key, list]) => list.map(prefix => ({ key, prefix })))
    .sort((a, b) => b.prefix.length - a.prefix.length);

  // Vocabulaire pour distinguer un savoir-être d'un outil / langage
  const SOFT_RE = /(ecoute|equipe|autonom|rigueur|rigoureu|curios|adapta|communica|organis|creativ|leadership|apprentissage|apprendre|ponctu|empath|patien|perseveran|stress|sens d|sens de|esprit|capacite|motiv|dynami|polyvalen|initiative|diplomat|bienveill|fiab|resilien|confiance|gestion du temps|prise de parole|pedagog|aisance|relationnel|synthese|critique|implication|investi|serieux|soft|learner|team|calme|reactivite|methodi|minuti|perfectionn|collaborat|cooperat|ouverture)/;
  const TECH_RE = /(python|\bsql\b|nosql|mysql|postgre|mongo|oracle|excel|\bvba\b|power ?bi|power query|\bdax\b|tableau|qlik|looker|html|\bcss\b|javascript|\bjs\b|typescript|\bphp\b|\bjava\b|c\+\+|c#|\br\b|r ?studio|matlab|\bsas\b|spss|stata|pandas|numpy|pytorch|tensorflow|scikit|spark|hadoop|airflow|\bdbt\b|snowflake|bigquery|databricks|docker|kubernetes|\bgit\b|github|gitlab|linux|windows|mac ?os|office|\bword\b|powerpoint|outlook|google (sheets|docs|analytics|apps)|apps script|figma|photoshop|illustrator|indesign|canva|premiere|after effects|davinci|blender|autocad|solidworks|catia|revit|sketchup|\bsap\b|salesforce|hubspot|jira|notion|trello|wordpress|shopify|react|angular|vue|node|django|flask|laravel|symfony|\baws\b|azure|\bgcp\b|terraform|ansible|jenkins|\bapi\b|json|\bxml\b|latex|arduino|unity|unreal|labview|\bsage\b|cegid|zapier|\bn8n\b|ms project|visio|sharepoint|talend|ssis|knime|alteryx|minitab|\blims\b|\berp\b|\bcrm\b|logiciel|langage|programmation|\/)/;
  const looksSoft = t => SOFT_RE.test(norm(t));
  const looksTech = t => !looksSoft(t) && TECH_RE.test(norm(t));

  const CUSTOM_TITLES = { soft: 'Soft skills', tools: 'Logiciels & langages', certifs: 'Certifications',
    projects: 'Projets', volunteer: 'Bénévolat & associatif', misc: 'Divers' };

  // Titre de rubrique ? Renvoie { key, content } (content = texte après « : » s'il y en a)
  function detectHeading(text) {
    const t = stripBullet(text);
    const colon = t.indexOf(':');
    const label = colon > -1 ? t.slice(0, colon) : t;
    const content = colon > -1 ? t.slice(colon + 1).trim() : '';
    const allCaps = label === label.toUpperCase();
    // En majuscules, les lettres espacées (« LOG I C I EL S ») faussent le nombre de mots : on compte les lettres
    if ((allCaps ? letters(label).length > 45 : words(label).length > 6) || /[.!?]$/.test(label.trim())) return null;
    // Un titre commence par une majuscule (« formation afin de… » est une phrase coupée, pas un titre)
    if (!/^[\p{Lu}\d]/u.test(label.trim())) return null;
    const l = letters(label);
    if (!l) return null;
    for (const { key, prefix } of HEADING_KEYS) {
      if (l.startsWith(prefix) && l.length <= prefix.length + (allCaps ? 18 : 12)) return { key, content };
    }
    return null;
  }


  /* =========================================================
     4. ANALYSE DES RUBRIQUES
     ========================================================= */

  // Lignes coupées en deux par la mise en page → on les recolle
  const MONTH_ONLY_RE = () => new RegExp(`^(?:${MONTHS})\\.?(?:\\s*[-–—/à]\\s*(?:${MONTHS})\\.?)?$`, 'i');
  // Ligne de description : puce, ou phrase longue, ou « Libellé : texte »
  // (beaucoup de PDF dessinent les puces au lieu de les écrire : on ne peut pas compter dessus)
  const isDescLike = t => isBullet(t) || words(t).length > 8 || /\S\s?:\s\S/.test(stripBullet(t)) && words(t).length > 3;

  function mergeContinuations(lines) {
    const out = [];
    let lastDesc = null;
    const ENDS_SENTENCE = /[.!?;:)]$/;
    for (const raw of lines) {
      const t = raw.trim();
      if (!t) continue;
      const prev = out[out.length - 1];
      const bullet = isBullet(t);
      const startsLower = /^[a-zà-ÿ(]/.test(t);
      const shortCaps = words(t).length <= 4 && t === t.toUpperCase() && /\p{L}{2}/u.test(t);

      // « AVRIL-JUIN » … « 2025 » (année passée à la ligne) → une seule date
      if (new RegExp(`^${YEAR}$`).test(t)) {
        const monthLine = out.slice(-3).reverse().find(x => MONTH_ONLY_RE().test(x.text));
        if (monthLine) { monthLine.text += ' ' + t; continue; }
      }
      if (bullet || dateAtStart(t) || dateAnywhere(t) || t.endsWith(':')) {
        const item = { text: t, bullet };
        out.push(item);
        lastDesc = bullet ? item : null;
        continue;
      }
      // Ligne qui finit par une virgule : la suite est forcément sur la ligne d'après
      if (prev && /[,&(/]$/.test(prev.text)) {
        prev.text += ' ' + t;
        continue;
      }
      // Suite d'une description, même si une ligne courte (entreprise, date) s'est intercalée
      // (« Pytorch) » ferme une parenthèse ouverte avant ; « Business intelligence (BI) » est un nouvel élément)
      const closesParen = /\)$/.test(t) && !t.includes('(');
      if (lastDesc && !shortCaps && !ENDS_SENTENCE.test(lastDesc.text) && (startsLower || /[.!?]$/.test(t) || closesParen)) {
        lastDesc.text += ' ' + t;
        continue;
      }
      // Phrase coupée (profil…)
      if (prev && !prev.desc && !dateAtStart(prev.text) && (/[,&(/-]$/.test(prev.text) || (startsLower && !shortCaps))) {
        prev.text += ' ' + t;
        continue;
      }
      // Intitulé coupé avec la date intercalée à droite : « Stage développeur … » / « 2025 » / « process »
      const before = out[out.length - 2];
      if (prev && dateAtStart(prev.text) && before && !before.desc && !before.bullet && !dateAtStart(before.text) &&
          startsLower && words(t).length <= 3) {
        before.text += ' ' + t;
        continue;
      }
      const item = { text: t, bullet: false, desc: isDescLike(t) };
      out.push(item);
      if (item.desc) lastDesc = item;
    }
    return out.map(x => ({ ...x, bullet: x.bullet || !!x.desc }));
  }

  // ---- Dates ----
  const MONTHS = 'janv(?:ier)?|f[ée]vr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|ao[uû]t|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|d[ée]c(?:embre)?|jan(?:uary)?|feb(?:ruary)?|march|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:tember)?|october|november|december';
  const YEAR = '(?:19|20)\\d{2}';
  const POINT = `(?:(?:${MONTHS})\\.?\\s*|\\d{1,2}\\s*/\\s*)?${YEAR}`;
  const START = `(?:${POINT}|(?:${MONTHS})\\.?)`;
  const END = `(?:${POINT}|aujourd[’']?\\s?hui|pr[ée]sent|actuel(?:lement)?|en cours|ce jour|now|current)`;
  const RANGE = `(${START})\\s*(?:-|–|—|à|au|to|>|→)\\s*(${END})`;
  const RANGE_AT_START = new RegExp(`^\\s*(?:de\\s+|du\\s+)?${RANGE}`, 'iu');
  const SINCE_AT_START = new RegExp(`^\\s*depuis\\s+(${POINT})`, 'iu');
  const POINT_AT_START = new RegExp(`^\\s*(${POINT})(?![\\d])`, 'iu');
  const RANGE_ANYWHERE = new RegExp(`\\(?\\s*(?:de\\s+|du\\s+)?${RANGE}\\s*\\)?`, 'iu');

  const fmtDate = d => {
    let t = d.trim().replace(/\s+/g, ' ');
    if (t === t.toUpperCase()) t = t.toLowerCase(); // « AVRIL 2025 » → « Avril 2025 »
    return capFirst(t.replace(/^aujourd\s?[’']?\s?hui$/i, "Aujourd'hui"));
  };
  function splitRange(m) {
    let [start, end] = [m[1], m[2]];
    const endYear = end.match(new RegExp(YEAR));
    if (!new RegExp(YEAR).test(start) && endYear) start += ' ' + endYear[0]; // « avril - juin 2025 »
    return { start: fmtDate(start), end: fmtDate(end) };
  }
  function dateAtStart(text) {
    const t = stripBullet(text);
    let m = t.match(RANGE_AT_START);
    if (m) return { ...splitRange(m), rest: t.slice(m[0].length) };
    m = t.match(SINCE_AT_START);
    if (m) return { start: fmtDate(m[1]), end: "Aujourd'hui", rest: t.slice(m[0].length) };
    m = t.match(POINT_AT_START);
    if (m) return { start: fmtDate(m[1]), end: '', rest: t.slice(m[0].length) };
    return null;
  }
  function dateAnywhere(text) {
    if (isBullet(text) || words(text).length > 14) return null;
    const m = text.match(RANGE_ANYWHERE);
    if (!m) return null;
    return { ...splitRange(m.slice(0)), rest: (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)) };
  }
  const trimSeparators = s => s.replace(/^[\s\-–—|:,.)]+|[\s\-–—|:,(]+$/g, '').trim();

  // ---- Expériences, formations, projets… ----
  function parseEntries(rawLines) {
    const entries = [];
    let cur = null;
    const fresh = () => { cur = { title: '', org: '', location: '', start: '', end: '', desc: [] }; entries.push(cur); };
    const fillFromText = text => {
      const parts = text.split(/\s+[-–—|·•]\s+|\s+chez\s+|\s+@\s+|\s+at\s+/).map(trimSeparators).filter(Boolean);
      for (const part of parts) {
        if (!cur.title) cur.title = tidyCase(part);
        else if (!cur.org) cur.org = tidyCase(part);
        else if (!cur.location && words(part).length <= 3 && !/\d/.test(part) && !/diplôme|obtenu|en cours/i.test(part)) cur.location = part;
        else cur.desc.push(part);
      }
    };

    const merged = mergeContinuations(rawLines);
    const hasDate = x => x && (dateAtStart(x.text) || dateAnywhere(x.text));
    merged.forEach(({ text, bullet }, i) => {
      const date = (!bullet || dateAtStart(text)) ? (dateAtStart(text) || dateAnywhere(text)) : null;
      if (date) {
        // Nouvelle entrée, sauf si la date complète l'entrée en cours (date écrite à droite du poste)
        if (!cur || cur.start || cur.desc.length) fresh();
        cur.start = date.start;
        cur.end = date.end;
        const rest = trimSeparators(date.rest);
        if (rest) fillFromText(rest);
        return;
      }
      const clean = stripBullet(text);
      // Intitulé court juste avant une date (« Stagiaire développeuse web » puis « 2022 – 2023 ») : nouvelle entrée
      if (cur && !bullet && cur.desc.length && words(clean).length <= 8 && hasDate(merged[i + 1])) fresh();
      if (!cur) fresh();
      if (bullet || words(clean).length > 12) cur.desc.push(clean);
      else if (!cur.title || !cur.org) fillFromText(clean);
      else cur.desc.push(clean);
    });
    return entries.filter(e => e.title || e.org || e.desc.length)
      .map(e => ({ ...e, description: e.desc.join('\n') }));
  }

  // Éléments d'une liste : « a, b, c » ou une puce par ligne ; « Sports : rugby, rando » → rugby, rando
  function listItems(rawLines) {
    const items = [];
    for (const { text } of mergeContinuations(rawLines)) {
      let t = stripBullet(text);
      if (t.endsWith(':')) continue; // petit titre seul (« LOISIRS : »)
      if (t.includes(':')) t = t.slice(t.indexOf(':') + 1);
      const parts = /[,;•·|]/.test(t.replace(/\([^)]*\)/g, '')) ? t.split(/[;•·|]|,(?![^(]*\))/) : [t];
      for (const p of parts) { const v = trimSeparators(p); if (v) items.push(capFirst(v)); }
    }
    return [...new Set(items)];
  }

  const LEVEL_RE = /\b(A1|A2|B1|B2|C1|C2|langue maternelle|maternelle|natif|native|bilingue|courant|professionnel|interm[ée]diaire|notions?|scolaire|d[ée]butant|avanc[ée]|fluent)\b/i;
  const LEVEL_START_RE = new RegExp(`^(?:[ée]quivalent|niveau|niv\\.|${LEVEL_RE.source.slice(3, -3)})`, 'i');
  function parseLanguages(rawLines) {
    const langs = [];
    // Lignes brutes (pas recollées) : dans une colonne, langue et niveau sont souvent sur deux lignes
    for (const raw of rawLines) {
      const t = stripBullet(raw);
      if (!t || t.endsWith(':')) continue;
      const last = langs[langs.length - 1];
      // Niveau seul (« Courant », « équivalent B2/C1 ») → complète la langue précédente
      if (last && !last.level && LEVEL_START_RE.test(t)) { last.level = capFirst(t); continue; }
      // Suite d'un niveau coupé (« (pratique » / « courante) »)
      const openParen = last && last.level && /\([^)]*$/.test(last.level);
      if (last && last.level && (openParen || (/^[a-zà-ÿ(]/.test(t) && !LEVEL_START_RE.test(t)))) { last.level += ' ' + t; continue; }
      // « Anglais : B2, Espagnol : notions » → deux langues
      for (const part of t.split(/[,;•·|](?![^(]*\))/)) {
        const x = part.trim();
        if (!x) continue;
        const m = x.match(/^([^:(\-–—]+?)\s*([:(\-–—])\s*(.+)$/);
        if (m) {
          const level = m[2] === '(' ? m[3].replace(/\)\s*$/, '') : m[3];
          langs.push({ name: capFirst(m[1].trim()), level: capFirst(level.trim()) });
          continue;
        }
        const l2 = x.match(LEVEL_RE);
        langs.push(l2 && l2.index > 0 ? { name: capFirst(x.slice(0, l2.index).trim()), level: capFirst(x.slice(l2.index)) }
                                       : { name: capFirst(x), level: '' });
      }
    }
    return langs.filter(l => l.name);
  }

  // « Data Science & BDD : Python, R, SQL » → { name, values }
  function parseCategories(rawLines) {
    const cats = [];
    let label = null;
    const merged = mergeContinuations(rawLines);
    const addTo = (name, value) => {
      const cat = cats.find(c => c.name === name);
      if (cat) cat.values += (cat.values ? ', ' : '') + value;
      else cats.push({ name, values: value });
    };
    merged.forEach((item, i) => {
      const t = stripBullet(item.text);
      if (!t) return;
      const isListItem = isBullet(item.text);
      if (t.endsWith(':')) { label = t.slice(0, -1).trim(); return; }
      const colon = t.indexOf(':');
      if (!isListItem && colon > 0 && colon < 50) { cats.push({ name: t.slice(0, colon).trim(), values: t.slice(colon + 1).trim() }); label = null; return; }
      // « Data science et BDD » puis « – Python », « – R Studio » : libellé suivi d'une liste
      const next = merged[i + 1];
      if (!isListItem && next && isBullet(next.text) && words(t).length <= 6) { label = t; addTo(label, ''); return; }
      if (label) addTo(label, t.replace(/\.$/, ''));
      else cats.push({ name: '', values: t });
    });
    return cats.filter(c => c.values);
  }


  /* =========================================================
     5. ASSEMBLAGE
     ========================================================= */

  function findNameIndex(lines) {
    const candidates = lines.map((l, i) => ({ ...l, i })).filter(l => {
      const w = words(l.text);
      return l.page === 1 && w.length >= 2 && w.length <= 4 && l.text.length <= 40 &&
        /^[\p{L}][\p{L}' .-]+$/u.test(l.text) && !detectHeading(l.text) && !isContactOnly(l.text);
    });
    if (!candidates.length) return -1;
    if (candidates.some(c => c.size)) return candidates.reduce((a, b) => (b.size > a.size ? b : a)).i; // le plus gros texte
    return candidates.find(c => c.i < 6)?.i ?? -1;
  }

  function splitName(full) {
    const parts = words(full);
    const upper = parts.filter(p => p.length > 1 && p === p.toUpperCase());
    if (upper.length && upper.length < parts.length) {
      return { firstName: parts.filter(p => !upper.includes(p)).join(' '), lastName: upper.map(tidyCase).join(' ') };
    }
    const fixed = parts.map(p => (p === p.toUpperCase() ? capFirst(p.toLowerCase()) : p));
    return { firstName: fixed.slice(0, -1).join(' '), lastName: fixed[fixed.length - 1] };
  }

  function parse(lines) {
    const result = {
      personal: { firstName: '', lastName: '', jobTitle: '', email: '', phone: '', address: '', website: '', license: '' },
      summary: '', experiences: [], education: [], skills: [], languages: [], interests: [], customSections: [],
    };
    const p = result.personal;
    const allText = lines.map(l => l.text).join('\n');

    // Contact, cherché dans tout le CV
    p.email = (allText.match(EMAIL_RE) || [''])[0];
    p.phone = (allText.match(PHONE_RE) || [''])[0].trim();
    const urls = withoutEmail(allText).match(new RegExp(URL_RE.source, 'gi')) || [];
    p.website = urls.find(u => /linkedin/i.test(u)) || urls[0] || '';
    const addressIdx = lines.findIndex(l => looksLikeAddress(l.text));
    const addressLine = lines[addressIdx];
    const STREET_RE = /^\d+[\s,]*(bis|ter)?[\s,]*(rue|avenue|av\.|bd|boulevard|chemin|all[ée]e|impasse|place|route|quai|cours|r[ée]sidence|lotissement|lieu[- ]dit)\b/i;
    const streetLine = addressIdx > 0 && STREET_RE.test(lines[addressIdx - 1].text) ? lines[addressIdx - 1] : null;
    if (addressLine) {
      p.address = (streetLine ? streetLine.text + '\n' : '') + addressLine.text.replace(CONTACT_LABEL_RE, '').trim();
    }

    // Nom (le plus gros texte en haut) et titre (la ligne qui suit)
    const nameIdx = findNameIndex(lines);
    if (nameIdx > -1) Object.assign(p, splitName(lines[nameIdx].text));

    // Répartition des lignes dans les rubriques
    const buckets = [];
    let current = { key: 'header', lines: [] };
    buckets.push(current);
    let nameBucket = nameIdx < 0 ? current : null; // les lignes juste sous le nom : titre du poste
    const PERMIS_RE = /^permis\s+\S/i; // « Permis B », pas le titre « Permis » seul
    const permis = [];
    // Mots qui terminent un titre coupé sur deux lignes (« EXPÉRIENCES / PROFESSIONNELLES »)
    const HEADING_TAILS = new Set(['professionnelles', 'professionnelle', 'dinteret', 'dinterets', 'interet', 'interets',
      'techniques', 'personnelles', 'utilises', 'informatiques', 'academique', 'academiques', 'scolaire', 'linguistiques',
      'complementaires', 'cles', 'clefs', 'etrangeres']);
    let skip = -1;
    const MAIN_KEYS = ['profile', 'experiences', 'education', 'projects', 'certifs', 'volunteer'];
    let lastMain = null;
    lines.forEach((line, i) => {
      if (i <= skip) return;
      const text = line.text;
      // Nouvelle page : la suite appartient en général à la colonne principale (expériences, formation…),
      // pas à la dernière rubrique de la colonne latérale (passions, langues…)
      if (i > 0 && line.page !== lines[i - 1].page && lastMain && !MAIN_KEYS.includes(current.key) && !detectHeading(text)) {
        current = { key: lastMain.key, lines: [] };
        buckets.push(current);
      }
      if (MAIN_KEYS.includes(current.key)) lastMain = current;
      const next = lines[i + 1]?.text || '';
      if (i === nameIdx) { current = nameBucket = { key: 'header', lines: [] }; buckets.push(current); return; }
      if (line === addressLine || line === streetLine || isContactOnly(text)) return;
      if ((EMAIL_RE.test(text) || PHONE_RE.test(text)) && words(text).length <= 16) {
        // « sophie@mail.fr | 06 11 22 33 44 | 33000 Bordeaux » : on garde l'adresse, on écarte la ligne
        const part = text.split(/\s[|•·–-]\s|\s{2,}/).find(x => looksLikeAddress(x.trim()));
        if (part && !p.address) p.address = part.trim();
        return;
      }
      if (PERMIS_RE.test(stripBullet(text)) && words(text).length <= 8) { permis.push(stripBullet(text)); return; }
      let heading = detectHeading(text);
      // Titre coupé : « CENTRES » + « D'INTÉRÊT »
      if (!heading && text === text.toUpperCase() && next && next === next.toUpperCase() && words(text + ' ' + next).length <= 5) {
        heading = detectHeading(text + ' ' + next);
        if (heading) skip = i + 1;
      }
      if (heading && skip < i + 1 && HEADING_TAILS.has(letters(next)) && next === next.toUpperCase()) skip = i + 1;
      if (heading) {
        const ENTRY_KEYS = ['experiences', 'education', 'projects', 'certifs', 'volunteer'];
        if (heading.content && ENTRY_KEYS.includes(current.key) && words(heading.content).length > 3) {
          // « Formation : accompagnement des utilisateurs… » dans une expérience = une ligne de description
          current.lines.push(text);
          return;
        }
        if (heading.content) {
          // « Langues : français, anglais » : rubrique sur une seule ligne
          buckets.push({ key: heading.key, lines: [heading.key === 'tools' ? stripBullet(text) : heading.content] });
          return;
        }
        current = { key: heading.key, lines: [] };
        buckets.push(current);
        return;
      }
      current.lines.push(text);
    });

    const custom = (key, type) => {
      const title = CUSTOM_TITLES[key];
      let sec = result.customSections.find(s => s.title === title);
      if (!sec) { sec = { title, type, items: [] }; result.customSections.push(sec); }
      return sec;
    };

    for (const b of buckets) {
      if (!b.lines.length) continue;
      switch (b.key) {
        case 'header': {
          const merged = mergeContinuations(b.lines).map(x => stripBullet(x.text));
          const title = merged.find(t => words(t).length <= 10 && !detectHeading(t));
          if (title && b === nameBucket && !p.jobTitle) p.jobTitle = title;
          const long = merged.filter(t => t !== title && words(t).length > 12);
          if (long.length && !result.summary) result.summary = long.join(' ');
          break;
        }
        case 'profile':
          result.summary = (result.summary ? result.summary + '\n' : '') +
            mergeContinuations(b.lines).map(x => stripBullet(x.text)).join(' ');
          break;
        case 'experiences':
          result.experiences.push(...parseEntries(b.lines).map(e => ({
            title: e.title, company: e.org, location: e.location, start: e.start, end: e.end, description: e.description })));
          break;
        case 'education':
          result.education.push(...parseEntries(b.lines).map(e => ({
            degree: e.title, school: e.org, location: e.location, start: e.start, end: e.end, description: e.description })));
          break;
        case 'skills': {
          // Dans « Compétences », une ligne « Libellé : a, b » devient une catégorie de logiciels
          const plain = [];
          for (const { text } of mergeContinuations(b.lines)) {
            const t = stripBullet(text);
            if (/^[^:]{2,50}:\s*\S/.test(t)) custom('tools', 'categories').items.push(...parseCategories([t]));
            else plain.push(text);
          }
          result.skills.push(...listItems(plain).filter(x => words(x).length <= 8).map(name => ({ name, level: 3 })));
          break;
        }
        case 'soft': {
          // Garde-fou : un outil arrivé ici par erreur (mise en page en colonnes) part dans « Logiciels & langages »
          const strayTools = [];
          for (const { text } of mergeContinuations(b.lines)) {
            const t = stripBullet(text);
            const labelled = t.match(/^([^:]{2,50}):\s*(\S.*)$/);
            if (labelled && looksTech(labelled[2]) && !looksSoft(labelled[1])) {
              custom('tools', 'categories').items.push({ name: labelled[1].trim(), values: labelled[2].trim() });
              continue;
            }
            for (const name of listItems([text])) {
              if (looksTech(name)) strayTools.push(name.replace(/\.$/, ''));
              else custom('soft', 'list').items.push({ name });
            }
          }
          if (strayTools.length) custom('tools', 'categories').items.push({ name: 'Autres outils', values: strayTools.join(', ') });
          break;
        }
        case 'tools':
          custom('tools', 'categories').items.push(...parseCategories(b.lines));
          break;
        case 'languages':
          result.languages.push(...parseLanguages(b.lines));
          break;
        case 'interests':
          result.interests.push(...listItems(b.lines).map(name => ({ name })));
          break;
        case 'permis':
          for (const t of b.lines) if (stripBullet(t)) permis.push(stripBullet(t));
          break;
        case 'contact':
        case 'misc':
          for (const t of b.lines) {
            if (b.key === 'misc') custom('misc', 'list').items.push({ name: stripBullet(t) });
            else if (!p.address && looksLikeAddress(t)) p.address = t;
          }
          break;
        case 'certifs':
        case 'projects':
        case 'volunteer':
          custom(b.key, 'entries').items.push(...parseEntries(b.lines).map(e => ({
            title: e.title, org: e.org, start: e.start, end: e.end, description: e.description })));
          break;
        default: break; // références : ignorées
      }
    }
    if (permis.length) p.license = [...new Set(permis)].join(', '); // avec les coordonnées, pas en rubrique
    result.summary = result.summary.replace(/\s+/g, ' ').trim();
    result.customSections = result.customSections.filter(s => s.items.length);
    return result;
  }


  /* =========================================================
     6. POINT D'ENTRÉE
     ========================================================= */

  async function readFile(file) {
    const name = file.name.toLowerCase();
    let lines;
    if (name.endsWith('.pdf') || file.type === 'application/pdf') lines = await pdfToLines(file);
    else if (name.endsWith('.docx')) lines = await docxToLines(file);
    else if (name.endsWith('.doc')) throw new Error('Les anciens fichiers Word (.doc) ne sont pas lisibles : enregistre-le en .docx ou en PDF depuis Word.');
    else throw new Error('Format non pris en charge : choisis un PDF, un .docx ou une sauvegarde .json.');
    if (lines.length < 5) {
      throw new Error("Je n'ai trouvé presque aucun texte. Si c'est un CV scanné ou une image, exporte-le en PDF depuis l'outil qui l'a créé (Word, Canva…).");
    }
    return { data: parse(lines), lines };
  }

  return { readFile, _internals: { parse, dateAtStart, parseEntries, detectHeading, cleanText, xyCut } };
})();
