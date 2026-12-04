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
| `ats.js` | L'analyse ATS : score, mots-clés présents ou manquants, bonnes pratiques |

## Le principe
1. Toutes les infos sont dans un objet `state`.
2. Quand l'utilisateur tape quelque chose, on met à jour `state`.
3. `renderCV()` appelle la fonction du modèle choisi, qui transforme `state` en HTML.

Les données ne sont jamais mélangées à la présentation : changer de modèle ne fait que changer la fonction qui les affiche.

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

## Export PDF
Le bouton appelle `window.print()`. Dans la fenêtre d'impression, choisis **« Enregistrer au format PDF »**, désactive les en-têtes et pieds de page, et active **« Graphiques d'arrière-plan »** si les couleurs n'apparaissent pas.

## Idées d'évolutions
- Recadrage de la photo (librairie Cropper.js)
- Glisser-déposer pour réordonner les sections
- Plus de modèles, ou un mode sombre
- Export/import du CV en fichier `.json` pour le modifier plus tard (toujours sans base de données)
- Traduction de l'interface et des titres de sections en anglais
