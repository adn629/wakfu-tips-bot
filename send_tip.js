const fs = require('fs');

const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
const astuces = JSON.parse(fs.readFileSync('astuces.json', 'utf8'));

// Choisit une astuce différente chaque jour (basé sur le jour de l'année)
const now = new Date();
const start = new Date(now.getFullYear(), 0, 0);
const dayOfYear = Math.floor((now - start) / 86400000);
const tip = astuces[dayOfYear % astuces.length];

async function run() {
  const payload = {
    username: 'Astuce Wakfu',
    embeds: [
      {
        title: `Astuce Wakfu — ${tip.categorie}`,
        description: tip.astuce,
        color: 0x3498db, // Bleu Wakfu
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
    throw new Error(`Erreur Discord: ${res.status} ${await res.text()}`);
  }
  console.log('Astuce Wakfu envoyée avec succès !');
}

run();
