# Notifications push — mise en place

Écrit le 10 décembre 2026. Le code est prêt ; rien n'est encore déployé en production.

## Ce qui déclenche une notification
| Événement | Où la ligne `notifications` est créée | Texte |
|---|---|---|
| Message privé reçu | trigger `messages_notify` (nouveau) | « Nouveau message » + nom de l'expéditeur. Le texte du message n'est jamais copié |
| Nouvelle commande, statut d'une commande | `_notify` dans `_create_paid_order` (nouvelle commande) et `update_order_status` | titres français déjà en base |
| Offre de prix et contre-offre | `propose_order_price` | « Nouvelle proposition de prix » + montant |
| Offre acceptée ou refusée | `respond_order_offer` | « Proposition acceptée » / « refusée » |

Chaque nouvelle ligne de `notifications` est envoyée au téléphone par la fonction `send-push`.
Les titres viennent de la base, donc ils sont en français même si l'app est en anglais.

## À faire pour que ça marche en production
1. **Firebase (Android)** — sans lui, aucun jeton n'est délivré sur un build publié :
   - créer un projet sur https://console.firebase.google.com, y ajouter une app Android de package `app.worldpub.mobile` ;
   - télécharger `google-services.json` et le placer à la racine du projet ;
   - ajouter dans `app.json`, sous `android` : `"googleServicesFile": "./google-services.json"` ;
   - dans Firebase > Paramètres > Comptes de service, générer une clé privée (clé FCM V1), puis la charger dans EAS
     **dans un terminal** : `npx eas-cli@latest credentials` > Android > Google Service Account > FCM V1.
     Cette clé est secrète : ne l'envoyez pas par message et ne la commitez pas.
2. **Migration** : `supabase db push` applique `20261210120000_push_notifications.sql`.
3. **Fonction** : `supabase functions deploy send-push`.
4. **Webhook** : dans Supabase > Database > Webhooks > Create : table `notifications`, événement `INSERT`,
   type « Supabase Edge Functions », fonction `send-push`, méthode POST. Le tableau de bord ajoute lui-même
   l'en-tête d'autorisation avec la clé de service ; la fonction refuse tout autre appelant.
5. **Nouveau build** (la configuration native change), puis test sur téléphone : se connecter avec les deux comptes,
   envoyer un message, passer une commande, faire une offre et une contre-offre.

Optionnel : `EXPO_ACCESS_TOKEN` (secret Supabase) si la « sécurité renforcée » des notifications est activée chez Expo.

## Comportement de l'app
- Une fois connecté, l'app demande l'autorisation (Android 13 ou plus), puis enregistre le jeton (`register_push_token`).
- Un appui sur une notification ouvre l'écran correspondant (conversation, commandes, portefeuille). Seuls les chemins
  de l'app sont acceptés (`src/lib/pushLinks.ts`).
- À la déconnexion, le téléphone est retiré (`unregister_push_token`). Un compte supprimé perd tous ses jetons.
- Tant que Firebase n'est pas configuré, l'enregistrement échoue sans bruit (journalisé) : l'app marche normalement.
- Le web n'a pas de notifications push (`push.web.ts`, `PushBridge.tsx` vides).

## Non couvert
- Pas de réglage par type de notification dans l'app.
- Le mock local (`npm run db:local`) crée la notification d'un message mais n'envoie pas de push.
