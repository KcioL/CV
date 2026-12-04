// ===== Analyse ATS =====
// Compare le texte du CV aux mots-clés du métier visé et/ou de l'offre d'emploi,
// calcule un score pondéré et vérifie quelques bonnes pratiques.
// Tout se fait dans le navigateur, sans API.
//
// Étapes :
//   1. Normalisation : minuscules, sans accents, pluriels et féminins ramenés à une forme commune
//   2. Synonymes     : « JS » = « JavaScript », « K8s » = « Kubernetes »…
//   3. Lecture de l'offre : sections (profil, missions, avantages…) et importance de chaque ligne
//   4. Extraction    : mots-clés connus, listes à puces, sigles, expressions et mots répétés
//   5. Score         : les mots-clés exigés comptent plus que les atouts

const ATS = (() => {

  /* =========================================================
     1. NORMALISATION
     ========================================================= */

  const normalize = str => String(str ?? '')
    .toLowerCase()
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // retire les accents
    .replace(/[’'`]/g, ' ')
    .replace(/-/g, ' ');

  // Ramène un mot à une forme commune : pluriel → singulier, féminin → masculin.
  // Appliqué au CV ET aux mots-clés, donc les deux restent toujours comparables.
  function stemWord(w) {
    if (w.length <= 3 || /^\d+$/.test(w)) return w;
    if (w.endsWith('aux')) return w.slice(0, -3) + 'al';               // techniques/journaux
    if ((w.endsWith('s') && !w.endsWith('ss')) || w.endsWith('x')) w = w.slice(0, -1);
    if (w.length > 5) {
      if (w.endsWith('euse')) return w.slice(0, -4) + 'eur';           // développeuse → développeur
      if (w.endsWith('rice')) return w.slice(0, -4) + 'eur';           // formatrice → formateur
      if (w.endsWith('iere')) return w.slice(0, -4) + 'ier';           // infirmière → infirmier
      if (w.endsWith('ienne')) return w.slice(0, -5) + 'ien';          // technicienne → technicien
      if (w.endsWith('elle')) return w.slice(0, -4) + 'el';            // professionnelle → professionnel
      if (w.endsWith('ive')) return w.slice(0, -3) + 'if';             // créative → créatif
      if (w.endsWith('ee')) return w.slice(0, -1);                     // confirmée → confirmé
    }
    return w;
  }

  const prep = str => normalize(str).replace(/[a-z0-9]+/g, stemWord).replace(/\s+/g, ' ');

  const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const capitalize = s => (s === s.toLowerCase() ? s.charAt(0).toUpperCase() + s.slice(1) : s);


  /* =========================================================
     2. SYNONYMES
     Chaque groupe = des façons différentes de dire la même chose.
     Le premier terme est le nom affiché.
     ========================================================= */

  const SYNONYM_GROUPS = [
    ['JavaScript', 'js', 'ecmascript'],
    ['TypeScript', 'ts'],
    ['Node.js', 'nodejs', 'node js', 'node'],
    ['React', 'reactjs', 'react.js'],
    ['Vue.js', 'vue', 'vuejs'],
    ['Angular', 'angularjs'],
    ['PostgreSQL', 'postgres', 'postgre'],
    ['Kubernetes', 'k8s'],
    ['Power BI', 'powerbi'],
    ['Scikit-learn', 'sklearn'],
    ['Python', 'python3'],
    ['Machine learning', 'apprentissage automatique', 'ml'],
    ['Deep learning', 'apprentissage profond'],
    ['Intelligence artificielle', 'ia', 'artificial intelligence'],
    ['IA générative', 'genai', 'generative ai', 'ia gen'],
    ['LLM', 'large language model', 'grand modele de langage'],
    ['NLP', 'traitement automatique du langage', 'natural language processing', 'tal'],
    ['Computer vision', 'vision par ordinateur'],
    ['Visualisation de données', 'data visualisation', 'data visualization', 'dataviz', 'datavisualisation'],
    ['Analyse de données', 'data analysis', 'analyse des donnees'],
    ['Data warehouse', 'entrepot de donnees', 'datawarehouse', 'dwh'],
    ['Data lake', 'lac de donnees', 'datalake'],
    ['ETL', 'extract transform load'],
    ['Business Intelligence', 'bi', 'informatique decisionnelle', 'decisionnel'],
    ['Gestion de projet', 'project management', 'conduite de projet', 'pilotage de projet', 'management de projet'],
    ['Méthode agile', 'agile', 'agilite', 'methodologie agile', 'mode agile'],
    ['CI/CD', 'ci cd', 'integration continue', 'deploiement continu'],
    ['Infrastructure as Code', 'iac'],
    ['Google Cloud', 'gcp', 'google cloud platform'],
    ['AWS', 'amazon web services'],
    ['Azure', 'microsoft azure'],
    ['Pack Office', 'microsoft office', 'suite office', 'ms office'],
    ['Excel', 'microsoft excel', 'ms excel'],
    ['Travail en équipe', 'esprit d equipe', 'travailler en equipe', 'teamwork', 'travail d equipe'],
    ['Relation client', 'relation clientele', 'customer relationship'],
    ['Service client', 'customer service', 'service apres vente', 'sav'],
    ['Satisfaction client', 'customer satisfaction'],
    ['Gestion des stocks', 'gestion de stock', 'gestion du stock', 'stock management'],
    ['Tests unitaires', 'unit test', 'unit testing', 'test unitaire'],
    ['Tests automatisés', 'test automation', 'automatisation des tests'],
    ['API REST', 'rest api', 'api restful', 'restful'],
    ['Responsive design', 'responsive', 'design responsive'],
    ['UX design', 'experience utilisateur', 'user experience', 'ux'],
    ['UI design', 'interface utilisateur', 'user interface', 'ui'],
    ['SEO', 'referencement naturel', 'search engine optimization'],
    ['SEA', 'referencement payant'],
    ['Réseaux sociaux', 'social media', 'medias sociaux'],
    ['Esprit d’analyse', 'esprit analytique', 'capacite d analyse', 'analytical skills'],
    ['Gestion du stress', 'resistance au stress', 'gestion de la pression', 'gerer le stress', 'gerer son stress', 'gerer la pression'],
    ['Négociation', 'negocier', 'negociation commerciale'],
    ['Prospection', 'prospecter', 'prospection commerciale'],
    ['Recrutement', 'recruter', 'recruitment'],
    ['Anglais', 'anglais courant', 'english', 'anglais professionnel'],
    ['CRM', 'gestion de la relation client', 'customer relationship management'],
    ['ERP', 'progiciel de gestion integre', 'pgi'],
    ['Ressources humaines', 'rh', 'human resources'],
    ['Réponse à incident', 'incident response', 'gestion des incidents'],
    ['Tests d’intrusion', 'pentest', 'penetration testing', 'test d intrusion'],
    ['Cybersécurité', 'cyber securite', 'securite informatique', 'cybersecurity'],
    ['Accessibilité', 'a11y', 'accessibilite numerique', 'rgaa'],
    ['Accueil client', 'accueil des clients', 'accueil clientele'],
    ['Encaissement', 'encaisser', 'tenue de caisse'],
    ['Montage vidéo', 'video editing'],
    ['Copywriting', 'redaction publicitaire'],
    ['Google Analytics', 'ga4', 'google analytics 4'],
    ['Recueil des besoins', 'recueillir les besoins', 'analyser les besoins', 'analyse des besoins', 'expression des besoins'],
    ['Modélisation de données', 'modeliser les donnees', 'modelisation des donnees', 'modeles de donnees', 'data modeling', 'modelisation'],
    ['Formation utilisateurs', 'former les utilisateurs', 'formation des utilisateurs'],
    ['Documentation technique', 'rediger la documentation', 'documentation'],
    ['Statistiques', 'analyses statistiques', 'analyse statistique'],
  ];

  const synonymIndex = new Map(); // forme préparée → toutes les formes du groupe
  for (const group of SYNONYM_GROUPS) {
    const prepared = group.map(g => prep(g).trim());
    prepared.forEach(p => synonymIndex.set(p, prepared));
  }

  const variantsOf = kw => { const p = prep(kw).trim(); return synonymIndex.get(p) || [p]; };
  const keyOf = kw => variantsOf(kw)[0]; // identifiant unique d'un mot-clé (synonymes inclus)

  // Le mot-clé (ou un de ses synonymes) est-il présent en tant que mot entier ?
  // Mots très courts (« R », « C », « UX ») : règle plus stricte, pour que
  // « R&D » ne compte pas comme « R », ni « C++ » comme « C ».
  const regexCache = new Map();
  function regexFor(variant) {
    if (!regexCache.has(variant)) {
      const k = escapeRegex(variant);
      regexCache.set(variant, variant.length <= 2
        ? new RegExp(`(^|[\\s,;:()/])${k}(?=$|[\\s,;:()/.])`)
        : new RegExp(`(^|[^a-z0-9])${k}(?=$|[^a-z0-9])`));
    }
    return regexCache.get(variant);
  }
  const containsPrepared = (preparedText, kw) => variantsOf(kw).some(v => regexFor(v).test(preparedText));

  // Logiciels dont le nom est aussi un mot courant : « Notion » ≠ « notions de… »,
  // « Tableau » ≠ « tableau de bord ». On exige alors la majuscule exacte,
  // sans « de / du / des » juste après.
  const AMBIGUOUS = new Set(['Notion', 'Tableau', 'Sage', 'Word', 'Make', 'Rise', 'Vue.js', 'Go', 'Looker', 'Canva', 'Bubble', 'Opera']);
  const ambiguousRegex = new Map();
  function containsKeyword(rawText, preparedText, kw) {
    if (!AMBIGUOUS.has(kw)) return containsPrepared(preparedText, kw);
    if (!ambiguousRegex.has(kw)) {
      const base = kw === 'Vue.js' ? 'Vue(?:\\.js|JS)?' : escapeRegex(kw);
      ambiguousRegex.set(kw, new RegExp(`(^|[^\\p{L}])${base}(?![\\p{L}.])(?!\\s+(?:de|du|des|d['’])(?![\\p{L}]))`, 'u'));
    }
    return ambiguousRegex.get(kw).test(rawText);
  }


  /* =========================================================
     3. MOTS À IGNORER
     ========================================================= */

  const STOPWORDS = new Set(`
    a au aux avec ce ces cet cette ceux celle celles chez comme dans de des du d donc dont elle elles en entre est et
    etc etre eux il ils je j la le les l leur leurs lui ma mais me meme mes moi mon ne ni nos notre nous on ou par pas
    pour qu que qui quoi sa sans se ses si son sous sur ta te tes toi ton tu un une vos votre vous y c s n m t
    afin ainsi alors apres aussi autre autres avant bien car chaque deja depuis encore ici lors moins pendant peu
    plusieurs plus selon tant tous tout toute toutes tres vers voire notamment egalement ensemble travers partir
    differents differentes divers diverses certains certaines quelques via cadre sein
    ai as avons avez ont avoir etes sommes sont sera seront serez seriez serait fait faire faites peut peuvent
    pouvez doit doivent devez devra devrez disposez dispose possedez justifiez beneficierez beneficier
    poste postes profil profils mission missions entreprise entreprises societe groupe equipe equipes candidat
    candidate candidats candidature experience experiences an ans annee annees mois jour jours semaine semaines
    heure heures salaire remuneration avantage avantages contrat type temps plein partiel cdi cdd stage stagiaire
    alternance alternant interim lieu ville france recherche recherchons recrute recrutons rejoindre rejoignez
    rejoint rejoindrez offre offres emploi emplois job jobs debutant debutants accepte acceptes souhaite souhaitee
    souhaitable requis requise exige exigee exigees niveau minimum maximum idealement hf client clients service
    services projet projets environ nouveau nouvelle nouveaux nouvelles grand grande grands grandes bon bonne bons
    bonnes forte fort fortes solide solides excellent excellente reelle reel vrai vraie premiere premier
    maitrise maitriser maitrisez maitrisee connaissance connaissances connaitre competence competences capacite
    capacites aptitude aptitudes qualite qualites savoir sens esprit gout appetence interet interesse curieux
    curiosite envie motivation motive motivee dynamique rigoureux rigoureuse autonome autonomie
    participer participez participerez assurer assurez assurerez gerer gerez gererez realiser realisez
    realiserez mettre mettrez travailler travaillerez travaillez accompagner accompagnerez contribuer
    contribuerez concevoir concevrez developper developperez piloter piloterez aider aiderez integrer integrerez
    definir definirez suivre suivrez analyser analyserez proposer proposerez construire construirez optimiser
    optimiserez garantir garantirez veiller veillerez assister animer animerez elaborer elaborerez coordonner
    coordonnerez rediger redigerez identifier identifierez evoluer evoluerez utiliser utilisez issu issue
    diplome diplomee titulaire atout atouts apprecie appreciee indispensable obligatoire imperatif necessaire
    idealement serieux sein role roles taches tache activite activites quotidien environnement
    notion notions bases base evolution mise place lien partie besoin besoins sujet sujets enjeux usage
    idee contexte objectif objectifs type types forme maniere facon etat realisation participation
    situation situations gestion metier metiers pratique pratiques interaction lien larges large volume
    volumes impact fort operationnel operationnels decision expert expertise avance avances cle cles
    optionnel optionnelle facultatif facultative requise souhaitee obligatoires indispensables
    the and or of to in for with an you we our your is are be will on at as by from this that
  `.trim().split(/\s+/));

  const LINKERS = new Set(['de', 'des', 'du', 'd', 'en', 'et', 'a', 'au', 'aux', 'la', 'le', 'l', 'pour', 'sur']);

  const ACRONYM_STOP = new Set(['CDI', 'CDD', 'H', 'F', 'HF', 'RTT', 'BAC', 'SMIC', 'TPE', 'PME', 'ETI', 'CE', 'PDG',
    'CEO', 'SA', 'SARL', 'EURL', 'TTC', 'HT', 'K', 'KE', 'NB', 'OK', 'UE', 'EU', 'FR', 'EN', 'US', 'UK', 'IDF', 'JO']);

  // Mot (ou expression) avec lettres, chiffres et + # & . internes : C++, Node.js, R&D
  const TOKEN_RE = /[\p{L}\p{N}][\p{L}\p{N}+#&.]*[\p{L}\p{N}+#]|[\p{L}\p{N}]/gu;

  const toTokens = text => [...text.matchAll(TOKEN_RE)].map(m => ({ orig: m[0], n: normalize(m[0]).trim(), index: m.index }));
  // Texte d'origine entre le premier et le dernier mot (garde les apostrophes : « situations d'urgence »)
  const sliceOf = (text, toks) => text.slice(toks[0].index, toks[toks.length - 1].index + toks[toks.length - 1].orig.length);
  const isStopTok = t => !t.n || t.n.length < 2 || STOPWORDS.has(t.n) || STOPWORDS.has(stemWord(t.n)) || /^\d+([.,]\d+)?$/.test(t.n);


  /* =========================================================
     4. LECTURE DE L'OFFRE : sections et importance
     Poids : 3 = exigé, 2 = normal, 1 = atout, 0 = à ignorer
     ========================================================= */

  const H = words => new RegExp(`^\\s*(?:vos |votre |nos |notre |les |le |la |l |ce que |ce qu )?(?:${words})`);
  const IGNORE_HEAD = H('contrat|type de contrat|secteur|teletravail|date|debut|demarrage|prise de poste|duree|statut|reference|publie|disponibilite|horaires?|avantages?|nous offrons|nous vous offrons|pourquoi nous rejoindre|pourquoi rejoindre|qui sommes|a propos|entreprise|societe|remuneration|salaire|package|process|processus|deroulement|informations|conditions|infos|localisation|lieu|presentation');
  const BONUS_HEAD = H('atouts?|un plus|bonus|seraient un plus|serait un plus|apprecie|nice to have');
  const REQUIRED_HEAD = H('profil|competences|qualifications|prerequis|requis|vous etes|vous avez|attendons|apportez|savoir|exigences|requirements|formation|experience|qualites|stack|environnement technique|technologies|outils');
  const NORMAL_HEAD = H('missions?|responsabilites|description|poste|taches|au quotidien|role|descriptif|activites');

  const REQUIRED_MARK = /(indispensable|obligatoire|imperati|exige|requis|maitrise|vous devez|necessaire|must have|required|solide experience|minimum)/;
  const BONUS_MARK = /(un plus|apprecie|souhaite|souhaitable|atout|idealement|bonus|nice to have|un avantage|valorise|serait un|optionnel|facultatif)/;

  // Texte des boutons des sites, copié par erreur avec l'annonce
  const UI_NOISE = /^(voir (plus|moins)|afficher (plus|moins)|lire la suite|en savoir plus|postuler|partager|enregistrer|sauvegarder|signaler)\b/;
  const cleanHead = text => normalize(text).replace(/^[^a-z0-9]+/, '').trim(); // retire emojis et puces

  function headingWeight(head) {
    if (IGNORE_HEAD.test(head)) return 0;
    if (BONUS_HEAD.test(head)) return 1;
    if (REQUIRED_HEAD.test(head)) return 3;
    if (NORMAL_HEAD.test(head)) return 2;
    return null; // ce n'est pas un titre de section
  }

  // « indispensable » → 3, « un plus » → 1, les deux ou aucun → null
  function markerWeight(text) {
    const n = normalize(text);
    const bonus = BONUS_MARK.test(n);
    const required = REQUIRED_MARK.test(n);
    if (bonus && !required) return 1;
    if (required && !bonus) return 3;
    return null;
  }

  // Poids d'un morceau de texte : son propre marqueur, sinon celui de la ligne, sinon la section.
  // Ex. « 3 ans minimum en prospection B2B, idéalement dans le SaaS » :
  //     prospection B2B → exigé (3), SaaS → atout (1)
  const weightFor = (piece, line) => markerWeight(piece) ?? line.lineMarker ?? line.sectionWeight;

  const BULLET_RE = /^\s*[-•*·–▪✓►>●○]\s*/;

  // Écriture inclusive : « infirmier(ère) », « développeur·euse », « diplômé(e) » → forme simple
  const removeInclusive = text => text
    .replace(/\((?:e|es|ère|ere|euse|euses|rice|trice|ne|nne|le|lle|s|x)\)/gi, '')
    .replace(/[·•.](?:e|es|ère|euse|rice|trice|ne)(?![\p{L}])/gu, '');

  function parseOfferLines(offer) {
    let sectionWeight = 2;
    const lines = [];
    for (let raw of removeInclusive(offer).split(/\n+/)) {
      raw = raw.trim();
      if (!raw) continue;
      if (UI_NOISE.test(cleanHead(raw))) continue;
      const bullet = BULLET_RE.test(raw);
      let content = raw;
      let lineWeight = sectionWeight;

      if (!bullet) {
        // Titre de section ? « Profil recherché : », « Votre mission 💼 », « Qui sommes-nous ? »
        const colon = raw.indexOf(':');
        const labelled = colon > -1 && colon < 60;
        let head = null;
        if (labelled) head = cleanHead(raw.slice(0, colon));
        else if (raw.split(/\s+/).length <= 6 && !/[.!]$/.test(raw)) head = cleanHead(raw);
        const w = head !== null ? headingWeight(head) : null;
        if (w !== null) {
          const after = labelled ? raw.slice(colon + 1).trim() : '';
          if (after) { lineWeight = w; content = after; } // « Contrat : CDI » : ne concerne que cette ligne
          else { sectionWeight = w; lineWeight = w; content = ''; } // vrai titre : change la section
        }
      }
      if (lineWeight === 0 || !content.trim()) continue;

      const text = content.replace(BULLET_RE, '');
      // Marqueur de toute la ligne : seulement s'il est dans le libellé (« Indispensable : … »)
      // ou si la ligne n'a qu'un seul élément. Sinon chaque élément garde le sien :
      // « SQL, Python (un plus) » → SQL normal, Python atout.
      const colonIdx = text.indexOf(':');
      const single = !/[,;]/.test(colonIdx > -1 ? text.slice(colonIdx + 1) : text);
      const lineMarker = colonIdx > -1 ? markerWeight(text.slice(0, colonIdx)) : single ? markerWeight(text) : null;
      const line = { text, bullet, hasColon: colonIdx > -1, sectionWeight: lineWeight, lineMarker };
      // Morceaux de phrase séparés par des virgules / points-virgules
      line.clauses = text.split(/[,;]\s|\.\s/).filter(c => c.trim())
        .map(c => ({ text: c, prepared: prep(c), weight: weightFor(c, line) }));
      line.prepared = prep(text);
      lines.push(line);
    }
    return lines;
  }


  /* =========================================================
     5. EXTRACTION DES MOTS-CLÉS DE L'OFFRE
     ========================================================= */

  const ALL_KEYWORDS = [...new Set(Object.values(JOBS).flat())];
  const KIND_RANK = { known: 5, list: 4, acronym: 3, phrase: 2, word: 1 };

  const FRAGMENT_LINKERS = new Set(['de', 'des', 'du', 'd', 'et', 'en', 'l', 'la', 'le', 'a']);

  function cleanFragment(fragment) {
    const toks = toTokens(fragment);
    while (toks.length && isStopTok(toks[0])) toks.shift();
    while (toks.length && isStopTok(toks[toks.length - 1])) toks.pop();
    // « Kafka pour le streaming » : bout de phrase, pas un mot-clé
    if (toks.slice(1, -1).some(t => isStopTok(t) && !FRAGMENT_LINKERS.has(t.n))) return null;
    return toks;
  }

  function computeOfferKeywords(offer) {
    const lines = parseOfferLines(offer);
    const cands = new Map();
    const add = (display, kind, weight, count = 1) => {
      const key = keyOf(display);
      if (!key || (key.length < 2 && kind !== 'known')) return; // « R » ou « C » : seulement s'ils sont connus
      const c = cands.get(key);
      if (!c) { cands.set(key, { key, display, kind, weight, count }); return; }
      c.weight = Math.max(c.weight, weight);
      c.count = Math.max(c.count, count);
      if (KIND_RANK[kind] > KIND_RANK[c.kind]) { c.kind = kind; c.display = display; }
    };

    // a) Mots-clés connus (base des 171 métiers + synonymes)
    const allText = lines.map(l => l.prepared).join('\n');
    const allRaw = lines.map(l => l.text).join('\n');
    const clauses = lines.flatMap(l => l.clauses);
    for (const kw of ALL_KEYWORDS) {
      if (!containsKeyword(allRaw, allText, kw)) continue;
      let w = 0;
      for (const c of clauses) if (containsKeyword(c.text, c.prepared, kw)) w = Math.max(w, c.weight);
      add(kw, 'known', w || 2);
    }

    // b) Éléments de listes : « - Python », « Stack : React, Node.js, PostgreSQL »
    for (const l of lines) {
      let body = l.text;
      if (body.includes(':')) body = body.slice(body.indexOf(':') + 1);
      // Éléments séparés par des virgules ; chacun garde son poids avec sa parenthèse :
      // « SQL, Python (un plus), R (optionnel) » → SQL normal, Python et R atouts
      const items = body.split(/[,;]|\s\/\s/).map(f => f.trim()).filter(Boolean);
      if (!items.length) continue;
      // Une vraie liste n'a que des éléments courts. Une phrase (« Mettre en place des
      // modèles de données robustes et efficaces… ») n'en est pas une.
      const wordCount = item => item.replace(/\([^)]*\)?/g, ' ').trim().split(/\s+/).filter(Boolean).length;
      if (!items.every(item => wordCount(item) <= 5)) continue;
      const isList = l.bullet || l.hasColon || items.length >= 3;
      if (!isList) continue;

      const pieces = items.flatMap(item => item.split(/\s+(?:et|ou|and|or)\s+|[()]/)
        .map(f => f.trim()).filter(Boolean)
        .map(f => ({ text: f, weight: weightFor(item, l), toks: cleanFragment(f) })));
      if (!pieces.every(p => p.toks && p.toks.length <= 4)) continue;
      for (const p of pieces) {
        if (!p.toks.length) continue;
        const display = sliceOf(p.text, p.toks);
        if (display.length <= 40) add(display, 'list', p.weight);
      }
    }

    // c) Sigles : SQL, AWS, ERP, KPI…
    for (const l of lines) {
      if (l.text === l.text.toUpperCase() && /[A-Z]{4}/.test(l.text)) continue; // ligne tout en majuscules = titre
      for (const c of l.clauses) {
        for (const m of c.text.matchAll(/\b[A-Z][A-Z0-9]{1,5}\b/g)) {
          if (!ACRONYM_STOP.has(m[0]) && !STOPWORDS.has(normalize(m[0]))) add(m[0], 'acronym', c.weight);
        }
      }
    }

    // d) Expressions de 2-3 mots qui reviennent au moins 2 fois (« jumeau numérique »)
    // e) Mots isolés qui reviennent au moins 2 fois
    const phrases = new Map();
    const words = new Map();
    const bump = (map, display, weight) => {
      const key = keyOf(display);
      const e = map.get(key) || { display, count: 0, weight: 0 };
      e.count++;
      e.weight = Math.max(e.weight, weight);
      map.set(key, e);
    };
    for (const c of clauses) {
      for (const segment of c.text.split(/[:()!?]/)) {
        const toks = toTokens(segment);
        toks.forEach(t => { if (!isStopTok(t) && t.n.length >= 4) bump(words, t.orig, c.weight); });
        for (let size = 2; size <= 3; size++) {
          for (let i = 0; i + size <= toks.length; i++) {
            const win = toks.slice(i, i + size);
            if (isStopTok(win[0]) || isStopTok(win[size - 1])) continue;
            if (win.slice(1, -1).some(t => isStopTok(t) && !LINKERS.has(t.n))) continue;
            bump(phrases, sliceOf(segment, win), c.weight);
          }
        }
      }
    }
    for (const e of phrases.values()) if (e.count >= 2) add(e.display, 'phrase', e.weight, e.count);
    for (const e of words.values()) if (e.count >= 2) add(e.display, 'word', e.weight, e.count);

    // Nettoyage : on retire un mot déjà contenu dans un mot-clé plus long et au moins aussi fréquent
    // (« learning » quand « machine learning » est déjà là)
    let list = [...cands.values()];
    const wrap = k => ' ' + k + ' ';
    list = list.filter(c => c.kind === 'known' || !list.some(o =>
      o !== c && o.key.length > c.key.length &&
      wrap(o.key).includes(wrap(c.key)) &&
      (o.kind === 'known' || o.count >= c.count)));
    // … et ce qui n'est qu'un assemblage de mots-clés déjà trouvés
    // (« Travail en équipe pluridisciplinaire » = « Travail en équipe » + « Équipe pluridisciplinaire »)
    const solid = list.filter(c => c.kind === 'known' || c.kind === 'acronym');
    list = list.filter(c => {
      if (c.kind === 'known' || c.kind === 'acronym' || !c.key.includes(' ')) return true;
      const inside = solid.filter(o => o !== c && wrap(c.key).includes(wrap(o.key)));
      if (!inside.length) return true;
      const covered = new Set(inside.flatMap(o => o.key.split(' ')));
      return !c.key.split(' ').every(w => covered.has(w) || LINKERS.has(w));
    });

    // Tri : les plus importants d'abord
    list.sort((a, b) => b.weight - a.weight || KIND_RANK[b.kind] - KIND_RANK[a.kind] || b.count - a.count);

    return list.slice(0, 30).map(c => ({ kw: c.kind === 'known' ? c.display : capitalize(c.display), weight: c.weight, kind: c.kind, count: c.count }));
  }

  // Mise en cache : l'offre change rarement, le CV souvent
  let cache = { offer: null, result: [] };
  function extractFromOffer(offer) {
    if (cache.offer !== offer) cache = { offer, result: computeOfferKeywords(offer) };
    return cache.result;
  }


  /* =========================================================
     6. ANALYSE DU CV
     ========================================================= */

  function cvText(s) {
    const parts = [...Object.values(s.personal), s.summary];
    for (const key of ['experiences', 'education', 'skills', 'languages', 'interests']) {
      for (const item of s[key]) parts.push(...Object.values(item).filter(v => typeof v === 'string'));
    }
    for (const sec of s.customSections || []) {
      parts.push(sec.title);
      for (const item of sec.items) parts.push(...Object.values(item).filter(v => typeof v === 'string'));
    }
    return parts.join(' \n ');
  }

  // Compétences + éléments des rubriques « liste » et « catégories »
  function countSkills(s) {
    let n = s.skills.filter(x => x.name).length;
    for (const sec of s.customSections || []) {
      if (sec.type === 'list') n += sec.items.filter(x => x.name).length;
      if (sec.type === 'categories') n += sec.items.reduce((sum, c) => sum + (c.values || '').split(',').filter(v => v.trim()).length, 0);
    }
    return n;
  }

  function runChecks(s, templateIsAts) {
    const p = s.personal;
    const exps = s.experiences.filter(e => e.title || e.company);
    return [
      { ok: !!p.jobTitle.trim(), label: 'Un titre de poste clair sous ton nom' },
      { ok: !!(p.email && p.phone), label: 'E-mail et téléphone renseignés' },
      { ok: s.summary.trim().length >= 150, label: 'Un profil de 2 à 4 phrases (150 caractères min.)' },
      { ok: exps.length > 0 && exps.every(e => (e.description || '').trim().length >= 40), label: 'Chaque expérience a une description détaillée' },
      { ok: exps.length > 0 && exps.every(e => e.start), label: 'Des dates pour chaque expérience' },
      { ok: countSkills(s) >= 5, label: 'Au moins 5 compétences (toutes rubriques confondues)' },
      { ok: templateIsAts, label: 'Modèle facile à lire par un ATS',
        warn: 'Les mises en page à plusieurs colonnes sont parfois mal lues. Pour une candidature en ligne, préfère un modèle marqué « ATS ».' },
    ];
  }

  function analyze(s, job, offer, templateIsAts) {
    const raw = cvText(s);
    const text = prep(raw);
    const hasOffer = !!offer && offer.trim().length > 30;

    let targets = [];
    if (hasOffer) targets.push(...extractFromOffer(offer).map(k => ({ ...k, source: 'offre' })));
    // Sans offre, tous les mots du métier comptent pareil ; avec une offre, ils passent après
    if (job && JOBS[job]) targets.push(...JOBS[job].map(kw => ({ kw, weight: hasOffer ? 1 : 2, source: 'métier' })));

    // Retire les doublons (synonymes compris)
    const seen = new Set();
    targets = targets.filter(t => {
      const k = keyOf(t.kw);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 40);

    const keywords = targets.map(t => ({ ...t, found: containsKeyword(raw, text, t.kw) }));
    const total = keywords.reduce((sum, k) => sum + k.weight, 0);
    const got = keywords.reduce((sum, k) => sum + (k.found ? k.weight : 0), 0);
    const score = total ? Math.round((100 * got) / total) : null;

    return { keywords, score, hasOffer, checks: runChecks(s, templateIsAts) };
  }

  // `_internals` sert uniquement aux tests
  return { analyze, _internals: { prep, keyOf, containsPrepared, containsKeyword, computeOfferKeywords, parseOfferLines } };
})();
