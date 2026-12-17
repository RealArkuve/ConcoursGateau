# Concours de gâteaux · Équipe Q560

Le Pôle animation crée une manche, partage un code ou un lien, puis ouvre le vote. Les participants choisissent leur gâteau préféré pour chacun des quatre critères. À la clôture, le classement s’affiche sur les téléphones et sur la vue participants, que l’équipe peut projeter.

## Essayer la démo

Extrayez le dossier et ouvrez `docs/index.html` dans un navigateur. Cliquez sur **Essayer une manche** pour voter dans l’exemple. Pour révéler son classement, ouvrez **Pôle animation**, sélectionnez **La manche de démonstration**, puis clôturez les votes. Vous pouvez aussi créer votre propre manche.

Si l’ouverture directe du fichier bloque le stockage du navigateur, servez le dossier avec `python -m http.server 8000 --directory docs`, puis ouvrez [localhost:8000](http://localhost:8000/). En mode démo, les onglets d’un même navigateur partagent les manches et les votes.

## Activer les votes partagés

1. Créez un projet [Supabase](https://supabase.com/dashboard), puis exécutez le fichier `supabase/schema.sql` dans **SQL Editor**. Gardez le schéma `concoursq560` hors de la liste des schémas exposés dans les paramètres de l’API. Les fonctions nécessaires sont déjà dans `public`.
2. Dans **Authentication**, activez les connexions anonymes. Pour un groupe sur un même réseau Wi-Fi, vérifiez la limite de connexions anonymes par adresse IP en fonction de l’effectif attendu. [Limites Supabase](https://supabase.com/docs/guides/auth/rate-limits)
3. Créez un compte e-mail avec mot de passe pour chaque membre habilité du Pôle animation dans **Authentication → Users**. Confirmez l’adresse lors de la création ou faites confirmer l’invitation. Pour chaque compte, copiez son **User UID** et autorisez-le dans **SQL Editor**.

   ```sql
   insert into concoursq560.animators (user_id)
   values ('REMPLACER-PAR-LE-USER-UID'::uuid)
   on conflict do nothing;
   ```

4. Dans `docs/config.js`, renseignez l’URL du projet et sa **clé publiable** (`sb_publishable_…`). Utilisez exclusivement cette clé côté site. [Clés API Supabase](https://supabase.com/docs/guides/getting-started/api-keys)
5. Ajoutez les fichiers à un dépôt GitHub. Dans **Settings → Pages**, choisissez **Deploy from a branch**, la branche `main` (ou celle qui contient les fichiers), puis le dossier `/docs`. Enregistrez et récupérez l’adresse du site dans ce même écran. Aucun build n’est nécessaire. [Publication GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
6. Avant la première manche, testez depuis deux appareils. Connectez-vous côté animation sur l’un, rejoignez la manche sur l’autre, puis vérifiez l’ouverture, l’enregistrement du vote et le classement à la clôture.

## Règles de la première version

- Chaque bulletin contient un choix de gâteau par critère. Les critères sont l’aspect visuel, la texture, le goût et les toppings. Le même gâteau peut être choisi pour plusieurs critères.
- Une session anonyme de navigateur peut déposer un bulletin par manche. Les participants ne saisissent ni adresse e-mail ni nom. Effacer les données du navigateur ou changer d’appareil permet d’obtenir une autre session.
- Les organisateurs voient le nombre de bulletins pendant le vote. À la clôture, le classement additionne les voix des quatre critères, affiche le détail par critère et signale les ex æquo. Les bulletins et leurs identifiants techniques restent dans la base.
- La clôture est définitive. Après la fermeture du vote, le dépouillement affiche le compte à rebours, le classement par critère, les scores totaux puis le gagnant. Les écrans se calent sur l’heure de clôture enregistrée par Supabase. Un écran ouvert en cours de dépouillement rejoint l’étape en cours.
- L’accès participant se fait avec le code de la manche. Toute personne qui reçoit le code ou le lien peut participer pendant l’ouverture.

Le client Web `@supabase/supabase-js` 2.119.2 et ses licences sont inclus dans `docs/vendor`.

### Mise à jour d’une base déjà installée

Pour activer le décompte commun, exécutez de nouveau [`supabase/schema.sql`](supabase/schema.sql) dans **SQL Editor**. Le script ajoute l’heure de clôture et met à jour les fonctions utilisées par le site. Les manches et bulletins existants sont conservés. Une manche clôturée avant la mise à jour affiche directement son classement.

## Visuel

Le visuel d’accueil `docs/assets/cuisine-retro.jpg` a été créé avec ImageGen. Il montre un gâteau aux fraises sur un présentoir vert, dans une cuisine française des années 1960 avec un carrelage émaillé et un torchon vichy.
