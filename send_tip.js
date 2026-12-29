const fs = require('fs');

const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
const geminiKey = process.env.GEMINI_API_KEY;

if (!webhookUrl) throw new Error('Secret DISCORD_WEBHOOK_URL manquant.');
if (!geminiKey) throw new Error('Secret GEMINI_API_KEY manquant.');

// 1. Charger groupe.json (avec valeurs par défaut si absent)
let groupe = {
  niveau_moyen: 42,
  abonnement: 'Starter Pack',
  mode: 'groupe',
  taille_groupe: 3,
  roles: [],
  objectif: 'montée en niveau rapide'
};

if (fs.existsSync('groupe.json')) {
  groupe = { ...groupe, ...JSON.parse(fs.readFileSync('groupe.json', 'utf8')) };
}

// 2. Charger astuces.json et filtrer selon niveau_moyen
const themes = JSON.parse(fs.readFileSync('astuces.json', 'utf8'));
const niveau = Number(groupe.niveau_moyen) || 1;

const filtres = themes.filter((t) => {
  const min = t.min_niv !== undefined ? Number(t.min_niv) : 0;
  const max = t.max_niv !== undefined ? Number(t.max_niv) : 999;
  return niveau >= min && niveau <= max;
});

// Repli sur tous les thèmes si le filtrage ne laisse rien
const pool = filtres.length > 0 ? filtres : themes;

// Rotation quotidienne basée sur le jour de l'année
const now = new Date();
const start = new Date(now.getFullYear(), 0, 0);
const dayOfYear = Math.floor((now - start) / 86400000);
const item = pool[dayOfYear % pool.length];

async function genererFicheWakfu() {
  const rolesTexte = Array.isArray(groupe.roles) && groupe.roles.length > 0
    ? groupe.roles.join(', ')
    : 'non précisés';

  const prompt = [
    'Tu es un guide expert du MMORPG Wakfu.',
    `Contexte joueur : niveau moyen ${niveau}, abonnement ${groupe.abonnement}, mode ${groupe.mode} (${groupe.taille_groupe} joueurs), rôles : ${rolesTexte}, objectif : ${groupe.objectif}.`,
    `Rédige UNE astuce détaillée et actionnable sur le thème : "${item.theme}" (catégorie : ${item.categorie}).`,
    'Adapte explicitement les conseils à la montée en niveau rapide (éviter le sur-investissement dans du stuff transitoire) et aux synergies de groupe.',
    'Réponds UNIQUEMENT avec un objet JSON valide (sans markdown) contenant exactement ces clés :',
    '{"titre": "...", "resume": "...", "etapes": ["...", "..."], "piege": "...", "verification": "..."}',
    'Règles : français clair, concret, pas d\'invention de chiffres de patch incertains, 2 à 4 étapes courtes.'
  ].join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(geminiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.6
      }
    })
  });

  if (!res.ok) {
    throw new Error(`Erreur Gemini ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) throw new Error('Réponse Gemini vide.');

  return JSON.parse(rawText);
}

async function run() {
  const fiche = await genererFicheWakfu();

  const etapesTexte = Array.isArray(fiche.etapes)
    ? fiche.etapes.map((e, i) => `${i + 1}. ${e}`).join('\n')
    : String(fiche.etapes || '');

  const payload = {
    username: 'Guide Wakfu',
    embeds: [
      {
        title: `Wakfu — ${fiche.titre || item.categorie}`,
        description: fiche.resume || '',
        color: 0x3498db,
        fields: [
          {
            name: 'Contexte groupe',
            value: `Niv. ${niveau} • ${groupe.abonnement} • ${pool === themes ? 'Repli (tous thèmes)' : 'Filtré'}`,
            inline: false
          },
          { name: 'Étapes clés', value: etapesTexte || '—', inline: false },
          { name: 'Piège à éviter', value: fiche.piege || '—', inline: false },
          { name: 'À vérifier en jeu', value: fiche.verification || '—', inline: false }
        ],
        timestamp: new Date().toISOString()
      }
    ]
  };

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    throw new Error(`Erreur Discord ${res.status}: ${await res.text()}`);
  }

  console.log('Fiche détaillée Wakfu envoyée !');
}

run();

}

run();
