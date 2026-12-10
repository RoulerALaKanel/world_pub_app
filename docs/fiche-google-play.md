# Fiche Google Play — World Pub (brouillon du 10 décembre 2026)

À relire et adapter avant de coller dans la Play Console. Package : `app.worldpub.mobile`.

## Textes
- **Nom (30 car. max) :** World Pub
- **Description courte (80 car. max) :** Marques et influenceurs : trouvez-vous, échangez et collaborez en toute sécurité.
- **Description complète :**
  World Pub met en relation les marques et les influenceurs.

  Marques : créez une campagne, trouvez les influenceurs adaptés grâce au matching, comparez les prix du marché
  avec le benchmark, achetez une annonce et suivez votre commande.

  Influenceurs : publiez vos annonces avec un prix, mettez en avant vos contenus, échangez avec les marques par
  messagerie et suivez vos commandes et vos revenus.

  Paiement sécurisé : le paiement d'une commande est conservé en séquestre jusqu'à la validation de la livraison.
  Carte des créateurs et des marques, messagerie en direct, factures, portefeuille intégré, signalement et blocage
  des utilisateurs. Disponible en français et en anglais.
- **Catégorie :** Business (ou Réseaux sociaux). **Étiquettes :** marketing d'influence, publicité, créateurs, marques.
- **Mots-clés à placer dans le texte :** influenceur, marque, publicité, collaboration, campagne.

## Questionnaire « Sécurité des données » (Data safety)
À vérifier par vous ; c'est une déclaration engageante.
| Donnée | Collectée | Partagée | Pourquoi |
|---|---|---|---|
| Nom, e-mail, mot de passe | Oui | Non | Compte, connexion. Les profils (nom, bio, photo, ville, tarifs) sont visibles par tous les utilisateurs connectés |
| Photos et vidéos (profil, annonces, contenus à la une) | Oui | Non (visibles des autres utilisateurs) | Fonction de l'app |
| Messages | Oui | Non | Messagerie |
| Infos de paiement | Oui, traitées par Stripe | Oui, avec Stripe | Paiement |
| Historique d'achats / commandes | Oui | Non | Fonction de l'app |
| Pièce d'identité et SIRET (comptes pro) | Oui | Non | Vérification, stockée à part |
| Localisation précise | Position de l'appareil lue seulement pour centrer la carte, non envoyée au serveur (à confirmer) ; la ville du profil est saisie par l'utilisateur | Non | Carte |
| Journaux d'erreurs (`app_logs`) | Oui | Non | Diagnostic |
- Chiffrement en transit : oui (HTTPS).
- Suppression de compte : oui, dans l'app (Paramètres > Zone sensible > Supprimer mon compte). L'URL publique de suppression reste à créer.

## Classification du contenu
- Pas de violence, de contenu sexuel, de jeux d'argent, de drogue.
- **Contenu généré par les utilisateurs :** oui (messages, photos, vidéos), avec signalement, blocage et modération.
- **Achats :** la commande de services entre utilisateurs est payée par Stripe. Packs et boosts : à trancher (voir plus bas).
- Public visé : 18 ans et plus recommandé (transactions financières entre utilisateurs).

## Éléments à fournir ou à créer
- Icône 512×512 et image de présentation 1024×500 (aucune n'existe à ma connaissance).
- Au moins 2 captures d'écran téléphone, à prendre sur la version publiée.
- URL de la politique de confidentialité : l'écran existe dans l'app (`app/legal/privacy.tsx`), mais il faut une page publique.
- URL de support et e-mail de contact : aujourd'hui `@worldpub.app`, domaine non acheté.
- Compte de démonstration et note pour l'examinateur : voir la conversation.

## Points qui peuvent faire refuser l'app
- **Packs et boosts payés par le portefeuille** : Google exige son paiement intégré pour les contenus numériques.
- **Autorisations déclarées :** `ACCESS_FINE_LOCATION` et `ACCESS_COARSE_LOCATION` (la carte s'en sert), caméra et micro bloqués.
  `expo-notifications` est configuré mais aucun code de l'app ne l'utilise : à retirer pour ne pas déclarer d'usage inutile.
- **Pas de domaine** : les adresses affichées dans l'app ne reçoivent pas d'e-mails.
