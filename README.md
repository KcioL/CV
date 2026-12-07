# Générateur de CV

Application 100 % navigateur : on remplit ses infos, on ajoute sa photo, on choisit un modèle, et on télécharge le CV en PDF.
Aucune base de données et aucun serveur : rien n'est envoyé ni sauvegardé.

## Lancer le projet
Ouvre `index.html` dans ton navigateur, ou utilise l'extension **Live Server** de VS Code pour que la page se recharge à chaque modification.

## Les fichiers
| Fichier | Rôle |
|---|---|
| `index.html` | Structure de la page : formulaire à gauche, aperçu à droite |
| `style.css` | Style de l'application, plus les règles d'impression (PDF) |
| `templates.css` | Style de chaque modèle de CV (`.tpl-moderne`, `.tpl-classique`…) |
| `script.js` | Les données (`state`), les modèles (`TEMPLATES`) et les événements |
| `jobs.js` | Les mots-clés de 171 métiers classés en 18 domaines (facile à compléter) |
| `import-cv.js` | Lecture d'un CV existant (PDF, Word .docx) pour pré-remplir le formulaire |
| `import-offre.js` | Le bouton « Importer l'offre » à glisser dans les favoris |
| `ats.js` | L'analyse ATS : score, mots-clés présents ou manquants, bonnes pratiques |

## Le principe
1. Toutes les infos sont dans un objet `state`.
2. Quand l'utilisateur tape quelque chose, on met à jour `state`.
3. `renderCV()` appelle la fonction du modèle choisi, qui transforme `state` en HTML.

Les données ne sont jamais mélangées à la présentation : changer de modèle ne fait que changer la fonction qui les affiche.

## Importer un CV existant / sauvegarder
- **💾 Sauvegarder** : enregistre tout le CV, photo comprise, dans un fichier `.json` sur ton ordinateur.
- **📂 Importer un CV** :
  - une sauvegarde `.json` est restaurée à l'identique ;
  - un **PDF** ou un **Word (.docx)** est lu et le formulaire est pré-rempli. Une fenêtre résume ce qui a été trouvé avant de remplacer quoi que ce soit.

Comment fonctionne la lecture (`import-cv.js`) :
1. **Extraction du texte** avec [pdf.js](https://mozilla.github.io/pdf.js/) (PDF) ou [mammoth](https://github.com/mwilliamson/mammoth.js) (Word). Ces bibliothèques sont chargées depuis cdnjs, seulement au premier import.
2. **Ordre de lecture** : un PDF ne connaît que la position des mots. Un découpage « XY-cut » sépare la colonne latérale, les sous-colonnes et les blocs. Une colonne étroite (dates à gauche) ou un tableau aligné (« Français …… Courant ») n'est pas découpé.
3. **Rubriques** : repérées par leur titre, même en lettres espacées (« F O R M A T I O N ») ou coupé sur deux lignes (« CENTRES / D'INTÉRÊT »).
4. **Analyse** : dates (« 2023 – Aujourd'hui », « Avril-Juin 2025 », « sept. 2018 – juin 2021 »), poste, entreprise et lieu, descriptions, lignes coupées recollées (même quand les puces sont dessinées au lieu d'être écrites), langues et niveaux, catégories de logiciels, permis, contact (e-mail, téléphone, LinkedIn, ville).

Garde-fous :
- si la mise en page mélange les colonnes et qu'un outil (Power BI, Excel, Python…) atterrit sous « Soft skills », il est replacé dans « Logiciels & langages » ;
- une adresse sur deux lignes (« 12 rue des Lilas » puis « 64000 Pau ») est reprise en entier.

Limites : un CV scanné (image) n'a pas de texte à lire, et une mise en page très originale peut mélanger certains éléments. La photo n'est pas reprise. Il faut toujours vérifier après l'import.

## Rubriques supplémentaires
En plus des rubriques de base, on peut en ajouter autant qu'on veut, en partant d'un modèle prêt à l'emploi (Soft skills, Logiciels & langages, Certifications, Projets, Bénévolat) ou d'une rubrique libre. Chaque rubrique a un titre modifiable et l'un de ces 3 formats :

| Format | Exemple | Place dans le CV |
|---|---|---|
| Liste simple | Soft skills : Écoute, Esprit d'équipe | colonne latérale |
| Liste par catégories | Data Science & BDD : Python, R, SQL | colonne latérale |
| Entrées détaillées | Projet, organisme, dates, description | colonne principale |

Dans les modèles à une colonne, tout s'affiche à la suite. Le module ATS lit aussi ces rubriques. Un clic sur un mot-clé manquant demande où le ranger : Compétences, Soft skills, Logiciels › Data Science…

## Les modèles
10 modèles : Moderne, Simple, Classique, Élégant, Minimaliste, Chronologie, Sombre, Bandeau, Colonne droite et Créatif.
Chacun se décline avec 13 couleurs (ou une couleur libre), 5 polices, avec ou sans photo.
Ceux marqués **ATS** ont une mise en page sur une colonne, la plus sûre pour les logiciels de tri.

### Ajouter un modèle
1. Dans `script.js`, ajoute une entrée dans `TEMPLATES` : `monmodele: { name: 'Mon modèle', ats: true, render: s => \`...\` }`.
2. Dans `templates.css`, écris son style sous `.tpl-monmodele`.

La miniature et le bouton se créent automatiquement.

## Le module ATS (`ats.js`)
On choisit un métier et/ou on colle l'offre d'emploi. L'analyse se fait en 5 étapes :

1. **Normalisation** : minuscules et sans accents ; pluriels et féminins ramenés à une forme commune (« compétences » = « compétence », « développeuse » = « développeur », « infirmier(ère) » = « infirmier »).
2. **Synonymes** : « JS » = JavaScript, « K8s » = Kubernetes, « apprentissage automatique » = machine learning… (liste `SYNONYM_GROUPS`, facile à compléter).
3. **Lecture de l'offre par sections** :
   - « Qui sommes-nous », « Avantages », « Salaire » → ignorés ;
   - « Profil recherché », « Compétences » → exigé (poids 3) ;
   - « Missions » → normal (poids 2) ;
   - « Les plus », « Atouts » → atout (poids 1).
   Les mots « indispensable », « maîtrise » ou « un plus » dans un morceau de phrase priment sur la section.
4. **Extraction** : mots-clés connus (base des 171 métiers), éléments de listes (« Stack : Airflow, dbt »), sigles (SQL, GCP…), expressions répétées (« jumeau numérique ») et mots répétés. Les doublons et les assemblages de mots-clés déjà trouvés sont retirés.
5. **Score pondéré** : somme des poids trouvés dans le CV divisée par la somme totale.

Précautions :
- Les logiciels au nom courant (Notion, Tableau, Sage…) demandent la majuscule : « tableau de bord » ne compte pas comme « Tableau ».
- Les mots très courts sont vérifiés strictement : « R&D » ne compte pas comme « R », ni « j'ai » comme « IA ».

Le champ de recherche filtre les métiers par nom, par domaine ou par mot-clé. Pour ajouter un métier, ajoute une ligne dans `jobs.js`.

## Tenir sur une page
L'option **« Tenir sur une page »** (panneau Modèle, cochée par défaut) ajuste le CV en deux temps :
1. **les espacements verticaux d'abord** (marges entre rubriques, expériences, en-tête), resserrés jusqu'à 55 % au maximum pour que les rubriques restent bien séparées ;
2. **le texte ensuite**, seulement si ça ne suffit pas, et jamais sous 90 % pour rester lisible. À 100 %, le texte principal fait 9,5 à 10 pt.

Un indicateur au-dessus de l'aperçu affiche l'état : ✅ tient sur 1 page, 📏 espaces resserrés (et éventuellement texte réduit), ou ⚠️ 2 pages. Dans ce dernier cas, une ligne rouge montre où commence la page 2.

Technique :
- les marges, retraits et écarts verticaux de `templates.css` sont multipliés par `--space`, et le texte est réduit avec `zoom` ;
- la mise en page est calculée plus large (210 mm ÷ zoom), donc la largeur finale reste exactement 210 mm ;
- les meilleures valeurs sont trouvées par dichotomie, avec une marge de sécurité de 2 px. À l'impression, un CV d'une page est calé exactement sur la hauteur A4.

## Importer une offre en 1 clic
Les offres sont souvent découpées en blocs repliables (« Voir plus », « Le profil recherché »…) et pénibles à copier. Le panneau ATS propose donc un bouton **📥 Importer l'offre** à glisser dans la barre de favoris (un « bookmarklet »).

Sur la page d'une annonce, un clic sur ce favori :
1. cherche la version structurée de l'annonce (`JobPosting` de schema.org), que beaucoup de sites d'emploi intègrent pour Google et qui contient en général le texte complet ;
2. sinon, prend le texte sélectionné à la souris, ou le contenu principal de la page, **blocs repliés compris** (menus, pied de page et boutons sont retirés) ;
3. envoie l'offre au générateur.

Deux modes :
- **Appli en ligne** (Firebase Hosting, GitHub Pages…) : l'offre s'ouvre directement dans le générateur, via `#offre=…` dans l'adresse. Elle n'est envoyée à aucun serveur, car la partie après `#` ne quitte pas le navigateur.
- **Appli en fichier local** : les navigateurs interdisent à un site d'ouvrir un fichier local. L'offre est alors copiée dans le presse-papiers, et il suffit de la coller.

Pourquoi ne pas simplement coller l'adresse de l'annonce ? Un site n'a pas le droit de lire une page d'un autre site depuis le navigateur (règle de sécurité CORS). Il faudrait un serveur intermédiaire, et beaucoup de sites d'emploi bloquent ce type de lecture.

## Export PDF
Le bouton appelle `window.print()`. Dans la fenêtre d'impression, choisis **« Enregistrer au format PDF »**, désactive les en-têtes et pieds de page, et active **« Graphiques d'arrière-plan »** si les couleurs n'apparaissent pas.

## Idées d'évolutions
- Recadrage de la photo (librairie Cropper.js)
- Glisser-déposer pour réordonner les sections
- Plus de modèles, ou un mode sombre
- Export/import du CV en fichier `.json` pour le modifier plus tard (toujours sans base de données)
- Traduction de l'interface et des titres de sections en anglais
