// ===== Bouton « Importer l'offre » (bookmarklet) =====
// Cette fonction n'est PAS exécutée dans le générateur : elle est transformée
// en lien « javascript: » que l'utilisateur glisse dans ses favoris.
// Quand il clique sur ce favori depuis une annonce, elle s'exécute sur la page de l'annonce.
//
// Important : uniquement des commentaires /* */ à l'intérieur de la fonction,
// car certains navigateurs mettent le code des favoris sur une seule ligne.

function importOfferBookmarklet(appUrl) {

  /* --- Conversion HTML → texte lisible (garde les titres, listes et retours à la ligne) --- */
  function htmlToText(html) {
    let source = String(html || '');
    if (/&lt;\w/.test(source)) {
      source = new DOMParser().parseFromString(source, 'text/html').documentElement.textContent;
    }
    const doc = new DOMParser().parseFromString(source, 'text/html');
    doc.querySelectorAll('script, style, noscript, svg, button').forEach(el => el.remove());
    doc.querySelectorAll('br').forEach(el => el.replaceWith('\n'));
    doc.querySelectorAll('li').forEach(el => el.prepend('- '));
    doc.querySelectorAll('p, div, li, h1, h2, h3, h4, h5, h6, ul, ol, tr, section, dt, dd')
      .forEach(el => el.append('\n'));
    return doc.body.textContent
      .replace(/ /g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /* --- 1. Version structurée de l'annonce (schema.org JobPosting) --- */
  function findJob(data) {
    if (!data || typeof data !== 'object') return null;
    if (Array.isArray(data)) {
      for (const item of data) { const found = findJob(item); if (found) return found; }
      return null;
    }
    const type = data['@type'];
    if (type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'))) return data;
    return findJob(data['@graph']);
  }

  let job = null;
  document.querySelectorAll('script[type="application/ld+json"]').forEach(script => {
    if (job) return;
    try { job = findJob(JSON.parse(script.textContent)); } catch (e) { /* JSON invalide : on ignore */ }
  });

  function fieldToText(value) {
    if (!value) return '';
    if (typeof value === 'string') return htmlToText(value);
    if (Array.isArray(value)) return value.map(fieldToText).filter(Boolean).join('\n');
    return htmlToText(value.description || value.name || '');
  }

  let text = '';
  if (job) {
    const parts = [job.title || ''];
    const addPart = (label, value) => {
      const content = fieldToText(value);
      if (content) parts.push((label ? label + ' :\n' : '') + content);
    };
    addPart('', job.description);
    addPart('Missions', job.responsibilities);
    addPart('Profil recherché', job.qualifications);
    addPart('Compétences', job.skills);
    addPart('Expérience', job.experienceRequirements);
    addPart('Formation', job.educationRequirements);
    text = parts.filter(Boolean).join('\n\n');
  }

  /* --- 2. Sinon : le texte sélectionné, ou le contenu principal de la page (blocs repliés compris) --- */
  const selection = String(window.getSelection ? window.getSelection() : '').trim();
  if (selection.length > 150) {
    text = selection;
  } else if (text.length < 150) {
    const main = document.querySelector('main, [role="main"], article') || document.body;
    const clone = main.cloneNode(true);
    clone.querySelectorAll('script, style, noscript, svg, nav, header, footer, aside, form, button, iframe')
      .forEach(el => el.remove());
    text = htmlToText(clone.innerHTML);
  }

  if (text.length < 80) {
    alert("Je n'ai pas trouvé le texte de l'annonce sur cette page.\nSélectionne le texte de l'offre à la souris, puis reclique sur le favori.");
    return;
  }

  /* --- 3. Envoi vers le générateur --- */
  function toast(message) {
    const box = document.createElement('div');
    box.textContent = message;
    box.style.cssText = 'position:fixed;z-index:2147483647;top:20px;right:20px;max-width:340px;padding:14px 18px;' +
      'background:#111827;color:#fff;font:14px/1.4 system-ui,sans-serif;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.3)';
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 4500);
  }

  if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});

  if (appUrl) {
    window.open(appUrl + '#offre=' + encodeURIComponent(text), 'generateur-cv');
    toast('✅ Offre envoyée au générateur de CV');
  } else {
    toast('✅ Offre copiée ! Colle-la (Ctrl+V) dans le champ « Offre d’emploi » du générateur.');
  }
}
