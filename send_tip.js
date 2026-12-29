const fs = require('fs');

const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
const geminiKey = process.env.GEMINI_API_KEY;
const themes = JSON.parse(fs.readFileSync('astuces.json', 'utf8'));

if (!webhookUrl) throw new Error('Secret DISCORD_WEBHOOK_URL manquant.');
if (!geminiKey) throw new Error('Secret GEMINI_API_KEY manquant.');

// Rotation quotidienne basée sur le jour de l'année
const now = new Date();
const start = new Date(now.getFullYear(), 0, 0);
const dayOfYear = Math.floor((now - start) / 86400000);
const item = themes[dayOfYear % themes.length];

async function genererFicheWakfu() {
  const prompt = [
    `Tu es un guide expert du MMORPG Wakfu.`,
    `Rédige UNE astuce détaillée et actionnable sur le thème : "${item.theme}" (catégorie : ${item.categorie}, niveau cible : ${item.niveau}).`,
    `Réponds UNIQUEMENT avec un objet JSON valide (sans markdown) contenant exactement ces clés :`,
    `{"titre": "...", "resume": "...", "etapes": ["...", "..."], "piege": "...", "verification": "..."}`,
    `Règles : français clair, concret, pas d'invention de chiffres de patch incertains, 2 à 4 étapes courtes.`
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
          { name: 'Catégorie / Niveau', value: `${item.categorie} • ${item.niveau}`, inline: false },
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
