# World Pub — ce qu'il faut pour publier sur iOS et Android

Mise à jour du 8 décembre 2026. Détail et suivi : `docs/rapport-publication.html`.

Les mots de passe et clés secrètes ne doivent pas être envoyés par message : ils se saisissent directement
dans un terminal, Supabase ou EAS.

## 0. Avant le premier build
- [x] `package-lock.json` rétabli et vérifié avec `npm ci`
- [x] Travail commité et poussé sur `feat/preparation-publication`
- [x] Branche `worktree-supabase-deploy-fix` fusionnée (nouveau projet Supabase, confirmation d'email)
- [x] Connexion sans profil renvoyée vers l'accueil ; tous les inscrits listés (« Découvrir les influenceurs / marques ») ;
      vérification sociale masquée tant qu'elle n'est pas configurée
- [x] Achat des services d'un influenceur (« Mes services à vendre ») : bouton « Ajouter au panier » sur le profil,
      l'accueil et l'exploration. Testé en local jusqu'à la commande
- [x] Carte MapLibre et achat des services commités et poussés
- [x] Tests complets avant production (7 décembre) : failles d'accès, publication des services, temps réel et
      ville sur la carte corrigés, commités et poussés
- [x] Contenus à la une : ajout réparé, visibles sur le profil public, suppression possible (commit `5120499`)

## 1. Comptes et accès
- [ ] Compte Apple Developer (99 $/an)
- [ ] Compte Google Play Console (25 $ une fois)
- [x] Compte Expo ayant accès au projet EAS `28fa1eab-0872-4b73-822a-4b4039ddbff6` (référencé dans `app.json`),
      connecté sur le PC : `npx eas-cli@latest login`
      (compte `rouleralakanel`, projet `@rouleralakanels-team/world-pub`, offre gratuite)
- [ ] Acheter un nom de domaine : l'app affiche des adresses `@worldpub.app` que nous ne possédons pas.
      Nécessaire aux emails, aux pages publiques et au site web
- [x] Node.js installé sur le PC
- [x] Accès au projet Supabase et au compte Stripe

## 2. Clés à créer (à saisir dans EAS, environnements preview et production)
- [x] `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` : clé publiable de test (preview) et de production (production)
- [x] Ajout des variables : `npx eas-cli@latest env:set`
- [x] Carte : plus de clé Google Maps. MapLibre + OpenFreeMap (sans compte ni clé), vérifiée sur Android
- [ ] Relire les conditions d'utilisation d'OpenFreeMap (service fourni sans garantie) avant publication

## 3. Supabase
Projet : `sielvdohzpvabehurkdv` (compte World Pub). L'ancien projet `lksjophszubhbsoqcojm` n'existe plus.
- [x] Appliquer les migrations : `supabase db push`
- [x] 3 migrations du 7 décembre appliquées en production (`20261207130000` publication des services,
      `20261207140000` failles d'accès, `20261207150000` temps réel)
- [x] Ville du profil recopiée pour la carte (`20261207160000`), appliquée le 7 décembre
- [x] Déployer les fonctions : `supabase functions deploy delete-account` et
      `supabase functions deploy stripe-webhook --no-verify-jwt` (puis vérifier les autres fonctions)
- [ ] Secrets : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `APP_ORIGINS`,
      identifiants des réseaux sociaux (`*_CLIENT_ID` / `*_CLIENT_SECRET`)
      - [x] `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` enregistrés
      - [ ] `APP_ORIGINS` (adresse du site web)
      - [ ] Identifiants des réseaux sociaux
- [x] Vérifier le mode Stripe : `STRIPE_SECRET_KEY` (`sk_test_` pendant les tests) et
      `STRIPE_WEBHOOK_SECRET` doivent être du même mode que la clé publiable du build
      (mode test, webhook `world-pub-supabase-test` créé le 7 décembre)
- [ ] Avant la mise en vente : créer le webhook de production et remettre les secrets `sk_live_` / `whsec_`
- [x] Modèle d'email « Reset password » : ajouter `{{ .Token }}` (sinon le mot de passe oublié ne marche pas)
- [x] Configurer un serveur d'envoi d'emails (SMTP) : nécessaire aussi à la confirmation d'inscription
      (Gmail `worldpub.contact`, provisoire : passer à un domaine avant publication. Envoi vérifié le 7 décembre)
- [x] Activer l'extension `pg_cron` avant les migrations, ou planifier `renew_commission_packs` ensuite
- [x] Désigner un administrateur (`profiles.is_admin = true`) : retraits et signalements
- [ ] Conseillé : un projet Supabase séparé pour les tests (aujourd'hui « preview » et « production » partagent la même base)

## 4. Réseaux sociaux
- [ ] Déclarer l'adresse de retour `worldpub://auth/verify-identity` chez chaque réseau utilisé
- [ ] Ajouter aussi les identifiants publics dans EAS (`EXPO_PUBLIC_INSTAGRAM_CLIENT_ID`, `_TIKTOK_`,
      `_GOOGLE_`, `_TWITCH_`, `_SNAPCHAT_`). Sans eux, la vérification d'identité affiche « pas encore disponible »

## 5. Décisions à prendre
- [ ] Icône : garder l'icône provisoire « WP » ou fournir un logo carré 1024×1024
- [x] Packs de commission et boosts : décision du 9 décembre, on les garde et on accepte la commission des stores.
      Ils seront payés par le paiement intégré d'Apple et de Google (à développer une fois les comptes créés).
      Les commandes avec séquestre restent payées par Stripe, hors paiement intégré
- [ ] Développer le paiement intégré des packs et des boosts : produits à créer dans App Store Connect et Google Play
      Console, achat dans l'app, puis activation côté serveur. Le portefeuille ne doit plus servir à les payer
- [x] Suppression de compte : décision du 10 décembre. Un solde de 10 € ou plus bloque la suppression tant qu'il n'est pas retiré ;
      en dessous de 10 €, le solde restant est abandonné après confirmation (déjà en place, `delete_account`).
      Testé sur Android le 10 décembre avec un solde de 29,10 € : message de refus demandant de retirer le solde
- [ ] Signalements : qui les traite, et en combien de temps (Apple attend environ 24 h)
- [ ] Notifications push : le module est configuré mais aucun code de l'app ne l'utilise. Les développer ou le retirer
- [ ] Apple Pay / Google Pay : créer l'identifiant marchand `merchant.app.worldpub` ou retirer l'option
- [ ] Images de banque d'images sur les cartes de service : les garder ou les remplacer
- [ ] Anciens « services » (`influencer_services`) et offres flash : aucun écran ne permet de créer les premiers ni
      d'ouvrir les secondes. Les brancher ou les retirer
- [ ] Ouvrir une pull request vers `main`

### Corrections à faire dans l'app
- [x] SIRET visible par tout utilisateur connecté : déplacé dans une table privée
      (`20261208120000_private_siret`), appliqué en production et vérifié le 8 décembre
- [ ] Les autres colonnes de `profiles` restent lisibles par tout utilisateur connecté (administrateur, dernière
      connexion, parrain…) : à examiner avant l'ouverture au public
      Examiné le 10 décembre : règle `USING (true)` sur `profiles`, donc tout est lisible par tout connecté, dont `is_admin`,
      `last_seen`, `deleted_at`. L'interrupteur « Profil public » ne protégeait rien : retiré de l'écran (en attente de commit).
      Reste à décider : retirer la lecture de `is_admin` / `last_seen` / `deleted_at` (migration à tester écran par écran)
- [x] Confirmation avant d'accepter une offre de prix, avec le montant débité, remboursé ou reçu (8 décembre,
      testée en local ; à vérifier sur téléphone avec le prochain build)
- [x] Boutons d'ajout au panier des anciens « services » retirés (accueil, exploration, matching)
- [x] Contenus à la une : vidéos lues en boucle (à vérifier sur téléphone avec le prochain build)
- [x] Montants affichés avec la virgule en français
- [x] Messages de refus de la messagerie traduits en anglais
- [x] Matching et benchmark branchés sur les annonces en vente, avec les types de publicité
      (testé en local le 9 décembre)

### Assistant IA retiré (9 décembre)
- [ ] En production, la fonction `ai-assistant` est encore déployée et la clé `ANTHROPIC_API_KEY` enregistrée :
      les retirer (`supabase functions delete ai-assistant`, `supabase secrets unset ANTHROPIC_API_KEY`)

## 6. Juridique
- [ ] Faire relire CGU et politique de confidentialité : durée de conservation des pièces d'identité,
      données gardées après suppression de compte (aucune purge automatique), tolérance zéro pour les abus
- [ ] Vérifier que `support@`, `legal@` et `privacy@worldpub.app` reçoivent bien les emails

## 7. Fiches des stores
- [ ] Nom, descriptions, mots-clés, catégorie
- [ ] Captures d'écran (à faire après la première version sur téléphone)
- [ ] URL publiques de la politique de confidentialité, du support et de la suppression de compte
- [ ] Compte de démonstration pour les examinateurs Apple et Google
- [ ] Questionnaires « App Privacy » (Apple), « Data safety » (Google) et classification d'âge
- [ ] Comptes Google Play personnels récents : un test fermé peut être exigé avant publication (à vérifier)

## 8. Tests sur vrais téléphones (un iPhone et un Android)
Comptes de test sur la base : un influenceur (administrateur) et une marque.
Tous les tests Android sont validés au 8 décembre. Les tests sur iPhone restent à faire.
- [x] Premier build Android de test : `npx eas-cli@latest build -p android --profile preview`
- [x] Deuxième et troisième builds Android (carte MapLibre, achat des services) installés et testés le 7 décembre
- [x] Quatrième build Android (contenus à la une) : installé et testé le 8 décembre
      (`b169402a-40c6-461c-8810-ddf3ea8e966c`)
- [ ] Premier build iPhone de test : `npx eas-cli@latest device:create` puis `build -p ios --profile preview`
- [ ] Inscription avec confirmation par email, connexion, mot de passe oublié (vrai email)
      (inscription, connexion et mot de passe oublié réussis sur Android le 7 décembre ; reste l’iPhone)
- [x] Envoi d'une photo et d'une vidéo (Android, 8 décembre) : profil, bannière, contenus à la une, affichage chez un
      visiteur et suppression
- [x] Paiement Stripe en mode test (build « preview ») : 10 € crédités à la marque sur Android le 7 décembre
- [x] Carte (Android, 7 décembre) : affichage clair et sombre, marqueurs, fiche vers le profil, recentrage, mention des sources
      (la ville du profil doit être reconnue ; carte web vérifiée en local)
- [x] Listes « Découvrir les influenceurs / marques » (Android, 8 décembre)
- [x] Messages en direct entre les deux comptes (Android et web, 8 décembre)
- [x] Signalement et blocage, puis traitement dans l'administration (Android, 8 décembre)
- [x] Suppression de compte avec un compte jetable (Android, 8 décembre ; confirmée de nouveau le 10 décembre)
- [x] Campagne, matching et benchmark (Android, 10 décembre, build `ee498edb`) : création d'une campagne, matching sur les annonces,
      benchmark par type de publicité. Ligne « Benchmark » dans les Paramètres à vérifier avec le build `1bea468b`
- [x] Commande complète avec les deux comptes : achat, acceptation, livraison, validation, facture (7 décembre)
