# Application mobile communautaire Nasongon — Conception

Date : 2026-11-17
Statut : en attente de validation

## 1. Intention

Remplacer le canal Telegram VIP par une application mobile à nous, et en faire
le point d'entrée d'une communauté qui grandit : un espace gratuit ouvert à
tous qui donne envie de passer VIP ou de suivre une formation, des signaux
réservés aux VIP, un suivi pédagogique des étudiants par promotion, et l'accès
aux formations achetées sans passer par le site.

Un seul compte pour le site et l'application. Chaque personne voit les espaces
que ses accès lui ouvrent (elle peut être à la fois membre gratuit, VIP et
étudiante).

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Application iPhone + Android publiée sur l'App Store et Google Play.
- Quatre espaces : Communauté (gratuit), Signaux VIP, Ma promotion, Mes formations.
- Notifications push fiables, en particulier à chaque nouveau signal VIP.
- Réutiliser la base Supabase et les règles d'accès existantes (comptes, rôles,
  abonnements VIP, accès formations).

**Non-objectifs**
- Aucun paiement dans l'application. Abonnement VIP et achat de formation
  restent sur le site (Orange Money, PayTech, Moneroo).
- Pas de messagerie privée entre membres.
- Pas de gestion des promotions/formateurs dans l'application : elle se fait
  dans le tableau de bord admin du site.

**Anti-objectifs (échec même si « ça marche »)**
- Un non-VIP qui peut lire un signal complet (via l'API, le cache ou une URL d'image).
- Un étudiant qui voit l'analyse privée d'un autre étudiant.
- Une analyse d'étudiant qui peut être confondue avec un signal VIP.
- Un signal VIP qui arrive en retard parce que la notification n'est pas partie.
- Une application refusée par Apple/Google pour non-respect des règles
  (paiement, contenu généré par les utilisateurs, suppression de compte).

## 3. Existant à réutiliser

| Besoin | Existant |
|---|---|
| Comptes | Supabase Auth + `users_profile` (rôles `client`, `admin`) |
| Statut VIP | `telegram_subscriptions` : VIP = `status = 'active'` et `subscription_expires_at > now()`. Le statut ne dépend pas d'un compte Telegram lié (`telegram_user_id` peut être nul). |
| Accès formation | `course_access` (accès donné) ou `orders.status = 'paid'` ; admin = tout |
| Vidéos protégées | `GET /api/courses/[id]/video/[videoId]/url` (auth par en-tête `Authorization: Bearer <jwt>`, déjà compatible mobile) |
| Étudiants | `students` avec `linked_user_id` → `users_profile` |
| Protection des rôles | trigger `prevent_role_self_escalation`, helper `is_admin()` |

## 4. Approches envisagées

- **A. Expo / React Native (retenue).** Une base de code iOS + Android, même
  langage que le site (TypeScript/React), branchement direct sur Supabase,
  notifications push fiables, caméra et enregistrement vocal simples.
  Contraintes : publication et validation par les stores, comptes développeur
  (Apple 99 $/an, Google 25 $ une fois).
- **B. Flutter.** Solide, mais en Dart : aucun partage avec le site, deux
  technologies à maintenir, sans avantage ici.
- **C. Application web installable (PWA).** Plus rapide et hors stores, mais
  notifications iPhone peu fiables (uniquement si ajoutée à l'écran d'accueil)
  — rédhibitoire pour des signaux — et absente des stores.

Choix : **A**, validé par le porteur du projet.

## 5. Décisions prises avec le porteur du projet

- Un même compte site + application.
- Paiements uniquement sur le site.
- **Signaux VIP** : section à part, publiés **uniquement par les admins**
  (traders expérimentés). Catégories : *Indices synthétiques* et *Forex*.
- **Communauté gratuite** : fil de publications avec commentaires, ouvert à
  tous, avec quelques extraits VIP pour donner envie.
- **Ma promotion** : chaque étudiant appartient à une promotion précise.
  L'étudiant envoie une **photo de son analyse** et pose des questions ; les
  **formateurs** corrigent et répondent **en texte ou en vocal**. Privé par
  défaut (les autres étudiants ne voient pas), avec possibilité de partager à
  la promotion.
- **Mes formations** : ceux qui ont payé une formation y accèdent dans
  l'application.

## 6. Conception

### 6.1 Navigation

Barre d'onglets en bas ; un onglet n'apparaît que si l'utilisateur y a droit,
sauf Signaux qui reste visible pour tous (aperçu verrouillé pour les non-VIP).

```
[ Communauté ] [ Signaux 🔒 ] [ Ma promo 🎓 ] [ Formations ] [ Profil ]
```

- Communauté : tout compte connecté.
- Signaux : tous ; contenu complet si VIP actif ou admin.
- Ma promo : étudiant affecté à une promotion, formateur, admin.
- Formations : si au moins une formation accessible (sinon masqué).
- Profil : compte, statut VIP + date d'expiration, préférences de notification,
  suppression du compte.

### 6.2 Rôles et accès

- Rôle `formateur` ajouté à `users_profile.role` (`client`, `formateur`, `admin`).
  *Notre choix.* Un formateur est affecté à une ou plusieurs promotions et ne
  voit que celles-ci. Un admin voit tout et peut corriger.
- VIP = règle de la section 3, centralisée dans une fonction SQL
  `is_vip(uid)` (security definer, même style que `is_admin`) utilisée par les
  politiques RLS. *Notre choix.*
- Tout le contrôle d'accès se fait côté base (RLS) et stockage, jamais
  seulement dans l'interface.

### 6.3 Signaux VIP

Un signal contient (*notre choix, à confirmer à la relecture*) :
catégorie (Indices synthétiques / Forex), actif (ex. Boom 1000, EUR/USD),
sens (achat / vente), entrée, stop loss, un ou plusieurs take profit,
capture du graphique, commentaire, statut.

- Publication et modification : admins uniquement, depuis l'application.
- Statut mis à jour par l'admin : en cours / TP atteint / SL touché / clôturé.
  *Notre choix* — remplace les messages de suivi qu'on poste sur Telegram.
- Les VIP peuvent réagir et commenter. *Notre choix.*
- Nouveau signal → notification push à tous les VIP actifs.
- **Extraits pour la communauté** : l'admin coche « Montrer en aperçu » ; le
  signal apparaît dans le fil Communauté avec catégorie, actif et début du
  commentaire, sans entrée/SL/TP ni capture lisible.

### 6.4 Communauté

- Fil chronologique de publications (texte + image facultative) ; tout membre
  peut publier, commenter, aimer.
- Aperçus de signaux VIP intercalés (6.3).
- Modération obligatoire pour les stores (contenu publié par les utilisateurs) :
  signaler une publication/un commentaire, bloquer un membre, et côté admin
  supprimer un contenu ou suspendre un membre.

### 6.5 Ma promotion — correction des analyses

- Nouvelles notions : **promotion** (nom, formation liée, dates), affectation
  étudiant ↔ promotion (via `students.linked_user_id`), affectation
  formateur ↔ promotion. Gérées dans le tableau de bord admin du site.
- L'étudiant soumet une analyse : une ou plusieurs photos + question.
- Chaque analyse est un fil de discussion : messages texte ou vocaux de
  l'étudiant et du formateur, à la suite.
- Statut : à corriger / corrigée. Le formateur a une liste « à corriger » de
  ses promotions, les plus anciennes d'abord.
- Notifications : nouvelle analyse → formateurs de la promotion ; réponse du
  formateur → étudiant.
- **Partage** : privé par défaut. Le formateur peut partager une analyse
  corrigée avec la promotion ; elle apparaît alors dans « Corrections
  partagées » de la promotion. *Notre choix : c'est le formateur qui décide.*
- Visuellement distinct des signaux (couleur, libellé « Analyse d'étudiant »),
  jamais dans l'onglet Signaux.

### 6.6 Mes formations

- Liste des formations accessibles (règle section 3), puis leurs vidéos dans
  l'ordre de `position`.
- Lecture via l'URL protégée renvoyée par la route existante.

### 6.7 Paiement et passage au VIP

- Aucun achat ni prix dans l'application.
- Les règles Apple/Google limitent les liens et incitations vers un paiement
  externe pour du contenu numérique, et elles varient selon les pays. Par
  défaut, l'écran verrouillé dit simplement que la section est réservée aux
  membres VIP, sans lien d'achat. Le constructeur vérifie les règles en vigueur
  au moment de la soumission et n'ajoute un lien vers le site que là où c'est
  autorisé.
- Une fois l'abonnement payé sur le site, l'accès s'ouvre dans l'application
  sans action (même base).

### 6.8 Telegram pendant la transition

Le canal Telegram et l'application fonctionnent en parallèle : le paiement VIP
reste le même et ouvre les deux. La fermeture du canal est une décision
ultérieure de l'admin, hors de ce projet. *Notre choix.*

### 6.9 Comptes et conformité stores

- Inscription et connexion dans l'application (email + mot de passe, comme le site).
- Suppression du compte depuis l'application (exigence Apple).
- Pages confidentialité et conditions accessibles depuis le Profil.
- Langue : français.

## 7. Découpage proposé (notre choix)

Les parties partagent le même socle mais peuvent être livrées l'une après l'autre :

1. **Socle + Signaux VIP + Formations** : application, connexion, navigation,
   rôles/VIP, signaux et notifications, formations. Permet déjà de remplacer
   Telegram.
2. **Communauté** : fil, commentaires, aperçus VIP, modération.
3. **Promotions et corrections** : promotions et formateurs (admin site),
   soumission d'analyses, réponses texte/vocal, partage.
4. **Publication** sur les stores (peut se faire dès la fin de l'étape 1).

## 8. Laissé au constructeur

- Structure du code mobile (proposition : dossier `mobile/` dans ce dépôt pour
  partager types et migrations) et bibliothèques Expo précises.
- Schéma détaillé des tables et politiques RLS, organisation du stockage
  (buckets privés pour captures, photos d'analyses et vocaux).
- Service d'envoi des notifications (Expo Push + déclencheur côté serveur).
- Design visuel, en cohérence avec l'identité du site.
- Lecture vidéo selon le format réel de `course_videos.video_url`.
- Pagination, limites de taille des images et durée max des vocaux.
