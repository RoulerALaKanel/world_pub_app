# World Pub — ce qu'il faut pour publier sur iOS et Android

Mise à jour du 7 décembre 2026. Détail et suivi : `docs/rapport-publication.html`.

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
- [x] Carte : plus de clé Google Maps. MapLibre + OpenFreeMap (sans compte ni clé), à vérifier sur téléphone
- [ ] Relire les conditions d'utilisation d'OpenFreeMap (service fourni sans garantie) avant publication

## 3. Supabase
Projet : `sielvdohzpvabehurkdv` (compte World Pub). L'ancien projet `lksjophszubhbsoqcojm` n'existe plus.
- [x] Appliquer les migrations : `supabase db push`
- [x] 3 migrations du 7 décembre appliquées en production (`20261207130000` publication des services,
      `20261207140000` failles d'accès, `20261207150000` temps réel)
- [x] Ville du profil recopiée pour la carte (`20261207160000`), appliquée le 7 décembre
- [x] Déployer les fonctions : `supabase functions deploy delete-account` et
      `supabase functions deploy stripe-webhook --no-verify-jwt` (puis vérifier les autres fonctions)
- [ ] Secrets : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `APP_ORIGINS`, `ANTHROPIC_API_KEY`,
      identifiants des réseaux sociaux (`*_CLIENT_ID` / `*_CLIENT_SECRET`)
      - [x] `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY` enregistrés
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
- [ ] Packs de commission et boosts : Apple et Google peuvent exiger leur paiement intégré. À trancher avant l'envoi
- [ ] Suppression de compte : un solde de moins de 10 € est abandonné après confirmation. D'accord ?
- [ ] Signalements : qui les traite, et en combien de temps (Apple attend environ 24 h)
- [ ] Notifications push : le module est configuré mais aucun code de l'app ne l'utilise. Les développer ou le retirer
- [ ] Apple Pay / Google Pay : créer l'identifiant marchand `merchant.app.worldpub` ou retirer l'option
- [ ] Images de banque d'images sur les cartes de service : les garder ou les remplacer
- [ ] Anciens « services » (`influencer_services`) et offres flash : aucun écran ne permet de créer les premiers ni
      d'ouvrir les secondes. Les brancher ou les retirer
- [ ] Ouvrir une pull request vers `main`

- [ ] Le SIRET (et les autres colonnes de `profiles`) est lisible par tout utilisateur connecté : le restreindre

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
- [x] Premier build Android de test : `npx eas-cli@latest build -p android --profile preview`
- [ ] Deuxième build Android (corrections et carte MapLibre) : prêt le 7 décembre
      (`b8e5dfa2-09e6-4eb6-861f-8fe52c3027d3`), à installer par-dessus l'ancien
- [x] Troisième build Android (achat des services) : prêt et accessible le 7 décembre
      (`9c1f7c29-1d70-49e8-ae87-20b483211653`), remplace le deuxième
- [ ] Premier build iPhone de test : `npx eas-cli@latest device:create` puis `build -p ios --profile preview`
- [ ] Inscription avec confirmation par email, connexion, mot de passe oublié (vrai email)
      (inscription et connexion réussies sur Android le 7 décembre ; reste le mot de passe oublié et l'iPhone)
- [ ] Envoi d'une photo et d'une vidéo
- [x] Paiement Stripe en mode test (build « preview ») : 10 € crédités à la marque sur Android le 7 décembre
- [x] Carte (Android, 7 décembre) : affichage clair et sombre, marqueurs, fiche vers le profil, recentrage, mention des sources
      (la ville du profil doit être reconnue). Vérifier aussi la carte sur le web
- [ ] Listes « Découvrir les influenceurs / marques »
- [ ] Messages, signalement et blocage (puis traitement dans l'administration)
- [ ] Suppression de compte (avec un compte jetable)
- [x] Commande complète avec les deux comptes : achat, acceptation, livraison, validation, facture (7 décembre)
