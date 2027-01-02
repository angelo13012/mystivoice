# MeetVoice — pilote multi-utilisateur privé, étape 1

**Ce pilote est local, non commercial et ne doit jamais être exposé à Internet.** L'application immuable V5 est le commit `f60547bb9d85a56d6571b85ec82a53da3aa00e86` sur `preview/voice-first`. Aucun changement à `main`, à l'URL de l'iPhone, aux données cloud, aux secrets ou au forfait Firebase. Les nouvelles routes ne sont incluses que dans la version de développement locale. La branche `pilot/private-foundations` ne déclenche pas de déploiement Vercel.

## Démarrage (gratuit, sans compte Firebase)

Prérequis : Node récent, Java 21 (CLI Firebase 14, verrouillée), `ffprobe`, npm, `curl`. À la racine :

```sh
npm ci
npm run pilot:emulators    # terminal 1
npm run pilot:api          # terminal 2
npm run dev -- --port 5173 # terminal 3
```

Ouvrir http://127.0.0.1:5173/?pilot=local. L'émulateur utilise exclusivement `demo-meetvoice-pilot`, sur loopback. Adresses factices invitées par défaut : `pilot-a@example.test`, `pilot-b@example.test`, `pilot-c@example.test`. Les liens de vérification / réinitialisation sont imprimés dans le terminal des émulateurs (aucun e-mail réel). Choisir un mot de passe test unique. Photos et voix de test seulement. Pour autoriser d'autres adresses factices, définir `PILOT_EMAILS` au démarrage du serveur. L'autorisation est vérifiée **sur le serveur**, après vérification e-mail. Les comptes non invités ne peuvent accéder à aucune donnée même s'ils arrivent à produire un compte dans l'émulateur. Ne pas exposer les émulateurs, qui utilisent des jetons non signés et ne remplacent pas un système d'authentification de production.

## Architecture et audit

* L'ancienne app Firebase est conservée à titre de référence, mais n'est plus activable par un simple flag dans cette branche. L'ancien service récupérait toute la collection utilisateurs, écrivait les matchs et messages directement côté client et distribuait des URLs à jeton permanent pour les photos et vocaux. Les règles effectivement installées dans le projet cloud ne sont pas connues ; ne pas supposer que ces accès sont actuellement sûrs.
* `src/screens/voiceDemoState.ts` et `VoiceDemoParts.tsx` extraient la persistance et des composants de la démo ; l'UI de démonstration garde ses données, sa clé locale et ses fonctionnalités. `src/pilot/` isole l'auth, les requêtes, les écrans, les médias protégés et la présentation. Le serveur `pilot/server/` sépare l'accès Firebase, la génération des médias, le calcul du dévoilement et les routes.
* Les collections `pilotUsers`, `pilotRelations`, sous-collections `messages`, `pilotReports` et les objets privés sont distincts des anciens documents et des profils fictifs. L'accès direct Firestore et Storage est interdit à tous les clients par les règles versionnées. L'API vérifie à chaque requête le jeton, l'invitation, la vérification d'adresse et les permissions relationnelles. Les secrets serveur n'existent pas dans ce pilote.
* Les portraits sont redimensionnés et leurs métadonnées retirées. Six images fixes sont calculées **sur le serveur**, incluant un niveau 0 fortement dégradé et une image nette privée. Le navigateur demande uniquement `/people/:id/photo`, sans pouvoir choisir un niveau ; chaque requête est vérifiée. Le serveur ne renvoie ni chemin privé, ni URL publique persistante, ni image originale pour un profil non autorisé. Le niveau d'accord est lié aux versions des photos ; changer une photo demande de renouveler le double consentement. Blocage, fin de match et retrait du consentement coupent les futurs accès non autorisés. On ne peut pas retirer une image déjà légitimement enregistrée/saisie par un destinataire. Ce n'est pas une protection absolue contre l'identification à partir des niveaux partiellement nets.
* Le serveur décide de la progression : 50 messages réciproques ou 900 secondes d'appel vérifiées pour le tarif gratuit ; 20 ou 420 pour Premium. Les proportions s'additionnent. Deux messages distincts (un de chaque côté) valident une paire ; les répétitions normalisées et les messages très courts sont ignorés. Les messages vocaux sont stockés et lisibles après contrôle mais ne comptent pas encore dans la progression (leur unicité et durée devront être vérifiées). Lorsque l'un est gratuit, le seuil gratuit s'applique aux deux : le premium d'un seul ne doit pas accélérer l'exposition du partenaire gratuit sans sa préférence. **Aucun endpoint ne permet au navigateur de déclarer du temps d'appel ou de devenir Premium.** Le bonus appels est un calcul testé, pas encore connecté à WebRTC. Aucun abonnement réel.
* Les listes de découverte sont paginées (12 documents, filtre ville et profils prêts, préférences mutuelles), puis filtrées par les décisions et blocages. La conversation synchronise réellement deux clients par interrogation toutes les 2,5 secondes ; avec pagination historique, lecture et saisie, pas encore un flux temps réel/push. Les médias audio sont contrôlés par durée/format via ffprobe. Les signalements sont enregistrés pour revue future. La suppression ferme les relations et efface les documents, messages, voix et photos du pilote ; le marqueur de désactivation et les journaux d'exécution de test ne constituent pas une procédure RGPD de production.

## Tests emulés, sur données fictives

Avec les trois émulateurs et le serveur actifs : `npm run pilot:test` (ne pas le lancer sur les comptes de test existants : utiliser une session fraîche). Le script `bash pilot/run-local-tests.sh api` démarre une session locale isolée et lance les tests ; `bash pilot/run-local-tests.sh browser` lance deux contextes Chromium indépendants, viewport 393×852, micro de test, photo synthétique, inscription, vérification, profil, match et messages. La démo autonome peut être testée après `npm run build` en servant `dist` et en lançant `node tests/demo-smoke.mjs`. Le microphone de test n'est pas le microphone physique de l'iPhone. Les données de cet environnement sont locales ; un redémarrage du serveur conserve les données tant que les émulateurs tournent. Export/import des données d'émulateur possible lors d'une future session, jamais avec des informations personnelles réelles.

## Suite avant un lien utilisable sur deux téléphones

1. Vérifier les accès au vrai projet, sa facturation (Blaze est facturé à l'usage, les budgets sont des alertes, pas des plafonds garantis), l'état des règles et les quotas. Ne pas toucher aux règles existantes ou aux données de production. Aucun accès Firebase admin vérifié, aucune consommation cloud engagée. Sans accès, le travail local reste possible.
2. Configurer un projet pilote séparé, authentification sur invitation, autorisation côté serveur, projet/règles et index versionnés, environnement HTTPS privé, compte de service à privilèges minimaux avec secrets uniquement dans l'hébergeur. Décider d'une solution d'hébergement sans risque de dépense autorisé. Interdire les inscriptions publiques et séparer le pilote de la démo V5. Évaluer des limites de taille, de fréquence, durée de conservation et quotas applicatifs ; garantir le refus fermé de tout accès non permis. Ne jamais déployer le serveur local en l'état.
3. Développer écoute temps réel / notifications, vocaux avancés, réactions et réponses, filtrage géographique approximatif, validation de vérification d'identité, limitation des abus et signalements modérés, administration avec droits serveur. Réaliser les appels WebRTC authentifiés (signalisation, STUN/TURN selon le réseau, comptabilisation serveur, gestion des interruptions) et Blind Call volontaire / Tonight. Le réseau mobile peut nécessiter un relais TURN ; ne souscrire aucun service.
4. Préparer l'architecture de validation serveur des abonnements Apple/Google et les tests sandbox ; démarrer sans paiement réel. 4,99 €/mois ou 49,99 €/an, tarifs existants conservés dans V5. Vérifier les politiques des stores et les droits des utilisateurs avant publication. Faire un véritable essai sur deux iPhones/Android avec des comptes invités et des fichiers consentis. Puis test de qualité et sécurité indépendant.

## État de la livraison

- V5 : 🟠 démo complète, pas inscrite à la production Firebase.
- Authentification, profils, photos/voix privées, découverte paginée, matchs, textes/vocaux, règles, révocation, suppression : 🟢 uniquement dans l'environnement d'émulation après tests.
- Progression mixte : 🟢 calcul + messages en émulation ; appels vérifiés et validation Premium ⚪.
- Vraie base distante / lien à deux téléphones : 🔴 accès et choix d'environnement de test nécessaires.
- WebRTC, Blind Call et Tonight réels, questions quotidiennes, compatibilité pondérée, notifications push, paiements et admin sécurisé : ⚪ à intégrer. Les équivalents de démo existants sont conservés sans prétention de fonctionnement commercial.
