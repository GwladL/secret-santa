#!/usr/bin/env node
// Secret Santa : tirage en boucle unique + un lien PERSONNEL par participant.
// Aucune dépendance. Le résultat du tirage n'est JAMAIS affiché ni écrit en clair.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');

const ROOT = process.env.SANTA_DOSSIER || __dirname;
const b64u = (b) => Buffer.from(b).toString('base64url');
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function lire(nom) {
  return fs.readFileSync(path.join(ROOT, nom), 'utf8').replace(/^\uFEFF/, '')
    .split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

function melanger(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const interdit = (set, a, b) => set.has(norm(a) + '|' + norm(b)) || set.has(norm(b) + '|' + norm(a));

// Vérification indépendante : une seule boucle, personne ne se tire soi-même,
// personne n'est tiré deux fois, aucun tirage mutuel, aucune exclusion.
function verifier(noms, paires, set) {
  const donneurs = Object.keys(paires);
  if (donneurs.length !== noms.length) return false;
  if (new Set(Object.values(paires)).size !== noms.length) return false;
  if (!noms.every((n) => n in paires && Object.values(paires).includes(n))) return false;
  for (const [a, b] of Object.entries(paires)) {
    if (a === b || paires[b] === a || interdit(set, a, b)) return false;
  }
  let courant = noms[0], pas = 0;
  do { courant = paires[courant]; pas++; } while (courant !== noms[0] && pas <= noms.length);
  return pas === noms.length; // la boucle passe par tout le monde
}

function tirer(noms, set) {
  for (let essai = 0; essai < 1000000; essai++) {
    const ordre = melanger(noms.slice());
    const paires = {};
    ordre.forEach((n, i) => { paires[n] = ordre[(i + 1) % ordre.length]; });
    if (verifier(noms, paires, set)) return paires;
  }
  throw new Error('Aucune boucle possible avec ces exclusions.');
}

function poser(question) {
  return new Promise((res) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (a) => { rl.close(); res(a.trim()); });
  });
}

async function main() {
  const noms = lire('participants.txt');
  if (new Set(noms.map(norm)).size !== noms.length) throw new Error('Prénom en double dans participants.txt.');
  if (noms.length < 3) throw new Error('Il faut au moins 3 participants.');

  const set = new Set();
  for (const l of lire('exclusions.txt')) {
    const [a, b] = l.split(',').map((x) => x.trim());
    const na = noms.find((n) => norm(n) === norm(a || ''));
    const nb = noms.find((n) => norm(n) === norm(b || ''));
    if (!na || !nb) throw new Error('Exclusion inconnue (prénom absent de participants.txt) : ' + l);
    set.add(norm(na) + '|' + norm(nb));
  }

  const fLien = path.join(ROOT, 'liens.txt');
  if (fs.existsSync(fLien) && !process.argv.includes('--refaire')) {
    console.error(
      'liens.txt existe déjà : un tirage a déjà été fait.\n' +
      'Relancer le script referait un NOUVEAU tirage (les liens déjà envoyés ne donneraient plus le bon résultat).\n' +
      'Si c\'est voulu : node tirage.js --refaire'
    );
    process.exit(1);
  }

  const utilisateur = process.env.SANTA_USER || (await poser('Nom d\'utilisateur GitHub : '));
  const depot = process.env.SANTA_DEPOT || (await poser('Nom du dépôt GitHub (ex. secret-santa) : '));
  if (!/^[A-Za-z0-9-]+$/.test(utilisateur) || !/^[A-Za-z0-9._-]+$/.test(depot)) {
    throw new Error('Nom d\'utilisateur ou de dépôt invalide.');
  }

  const paires = tirer(noms, set);
  if (!verifier(noms, paires, set)) throw new Error('Tirage invalide (ne devrait jamais arriver).');

  // Chiffrement : une clé PAR PERSONNE, qui n'existe que dans son lien (après le #).
  // Le fichier de chaque personne porte un nom aléatoire (pas son prénom).
  const dossier = path.join(ROOT, 'docs', 't');
  fs.rmSync(dossier, { recursive: true, force: true });
  fs.rmSync(path.join(ROOT, 'docs', 'tirage.json'), { force: true });
  for (const n of noms) fs.rmSync(path.join(ROOT, 'docs', slug(n)), { recursive: true, force: true });
  fs.mkdirSync(dossier, { recursive: true });
  const base = `https://${utilisateur}.github.io/${depot}/`;
  const lignes = [];
  for (const nom of noms) {
    const cle = crypto.randomBytes(32), iv = crypto.randomBytes(12);
    const id = crypto.randomBytes(8).toString('hex');
    const c = crypto.createCipheriv('aes-256-gcm', cle, iv);
    const ct = Buffer.concat([c.update(JSON.stringify({ noms, moi: nom, tire: paires[nom] }), 'utf8'), c.final(), c.getAuthTag()]);
    fs.writeFileSync(path.join(dossier, id + '.json'), JSON.stringify({ iv: b64u(iv), ct: b64u(ct) }));
    lignes.push({ nom, id, cle });
    fs.mkdirSync(path.join(ROOT, 'docs', slug(nom)), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'docs', slug(nom), 'index.html'), `<!DOCTYPE html>\n<html lang="fr"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>Secret Santa</title>\n<script>location.replace('../?p=${id}'+location.hash);</script></head>\n<body><noscript>Active JavaScript pour ouvrir ta carte.</noscript></body></html>\n`);
    // Relecture depuis le disque
    const obj = JSON.parse(fs.readFileSync(path.join(dossier, id + '.json'), 'utf8'));
    const buf = Buffer.from(obj.ct, 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', cle, Buffer.from(obj.iv, 'base64url'));
    d.setAuthTag(buf.subarray(buf.length - 16));
    const relu = JSON.parse(Buffer.concat([d.update(buf.subarray(0, buf.length - 16)), d.final()]).toString('utf8'));
    if (relu.moi !== nom || relu.tire !== paires[nom]) throw new Error('Relecture : incohérence.');
  }
  // Lien de SECOURS : une seule clé, la page propose alors la liste de tous les prénoms (à ne PAS diffuser).
  const cleS = crypto.randomBytes(32), ivS = crypto.randomBytes(12);
  const cS = crypto.createCipheriv('aes-256-gcm', cleS, ivS);
  const ctS = Buffer.concat([cS.update(JSON.stringify({ noms, paires }), 'utf8'), cS.final(), cS.getAuthTag()]);
  fs.writeFileSync(path.join(ROOT, 'docs', 'tirage.json'), JSON.stringify({ iv: b64u(ivS), ct: b64u(ctS) }));
  fs.writeFileSync(fLien, 'SECOURS (liste de tous les prénoms, à ne pas diffuser) : ' + base + '#' + b64u(cleS) + '\n\n' + lignes.map((l) => `${l.nom} : ${base}${slug(l.nom)}/#${b64u(l.cle)}`).join('\n') + '\n');

  console.log('OK : tirage en boucle vérifié (aucun tirage mutuel, aucune exclusion).');
  console.log('Le résultat n\'est affiché nulle part. Un lien personnel par participant est dans liens.txt');
  console.log('Un lien de secours (liste de tous les prénoms) y figure aussi, en première ligne.');
  console.log('(chaque lien ouvre uniquement la carte de la personne concernée).');
}

main().catch((e) => { console.error('Erreur : ' + e.message); process.exit(1); });
