# Secret Santa de Noël

Un lien **par personne**. Chaque lien ouvre directement la carte à gratter de la personne concernée (« Salut Paul ! »). Il n'y a pas de liste de prénoms : personne ne peut voir ceux des autres. Le tirage est chiffré, une clé différente par personne.

## 1. Lancer le tirage

Il faut [Node.js](https://nodejs.org) (version 18 ou plus). Dans un terminal, dans ce dossier :

```powershell
node tirage.js
```

Le script demande ton nom d'utilisateur GitHub et le nom du dépôt (par exemple `secret-santa`). Il fait un tirage **en boucle unique** (A offre à B, B à C… et le dernier à A : aucun tirage mutuel), respecte `exclusions.txt`, vérifie le résultat, puis :
- écrit un fichier chiffré par personne dans `docs/t/` (nom aléatoire, publié) ;
- écrit `docs/tirage.json` (tirage complet chiffré, pour le lien de secours) ;
- écrit `liens.txt` : en première ligne le **lien de secours**, puis une ligne par personne avec **son lien** (les clés sont après le `#`, elles ne sont dans aucun fichier du dépôt).

Le résultat n'est affiché nulle part. Relancer le script est refusé tant que `liens.txt` existe (`node tirage.js --refaire` pour refaire exprès, mais alors tous les liens changent).

## 2. Publier sur GitHub Pages

1. Sur github.com, crée un dépôt **public** avec le nom donné au script (sans README ni autre fichier).
2. Envoie le contenu du dossier (`liens.txt` et `exclusions.txt` sont exclus par `.gitignore`) :

```powershell
git init
git add .
git commit -m "Secret Santa"
git branch -M main
git remote add origin https://github.com/TON-UTILISATEUR/TON-DEPOT.git
git push -u origin main
```

3. Dans le dépôt : **Settings → Pages → Build and deployment → Deploy from a branch**, branche `main`, dossier `/docs`, puis **Save**. Après une minute ou deux, le site est en ligne.

## 3. Envoyer les liens

Envoie à chacun **son** lien, en entier (jusqu'au bout, avec le `?p=…` et le `#` et ce qui suit). Le fichier `liens.txt` donne la correspondance prénom → lien.

**Lien de secours** : le lien de la première ligne ouvre la liste de tous les prénoms (chacun clique sur le sien). À ne donner qu'à quelqu'un dont le lien personnel ne marche pas : quiconque l'a peut lire tout le tirage.

## Limites à connaître

- Un lien donne accès uniquement au tirage de la personne. Si quelqu'un transmet son lien, l'autre voit sa carte.
- Si tu participes, tu as `liens.txt` donc tu pourrais ouvrir les liens des autres. Pour une surprise garantie, fais lancer le script par un proche : il te donne seulement ton lien et envoie les autres.
- Si quelqu'un perd son lien, il faut le lui renvoyer depuis `liens.txt` (la clé n'existe nulle part ailleurs).

## Fichiers

- `participants.txt` : un prénom par ligne.
- `exclusions.txt` : une paire par ligne (`Prénom1,Prénom2`), valable dans les deux sens.
