// Importa o progress.json da versão antiga (Python/Flask).
// Uso:  npm run import-progress -- caminho/para/progress.json [id-do-perfil]
// No Docker: docker compose cp progress.json streamflix:/tmp/p.json
//            docker compose exec streamflix node scripts/import-progress.js /tmp/p.json
// (Também dá para importar pela interface: Ajustes → Importar progress.json.)
import fs from 'node:fs';
import { db } from '../src/db.js';
import { importLegacy } from '../src/progress.js';

const [file, profileArg] = process.argv.slice(2);
if (!file) {
  console.error('Uso: npm run import-progress -- <progress.json> [id-do-perfil]');
  process.exit(1);
}
const profile = profileArg ? Number(profileArg) : db.prepare('SELECT id FROM profiles ORDER BY id LIMIT 1').get().id;
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const r = importLegacy(data, profile);
console.log(`✓ ${r.imported} aulas importadas para o perfil ${profile}.`);
if (r.unmatched.length) {
  console.log(`  ${r.unmatched.length} sem curso correspondente (adicione a pasta do curso antes):`);
  for (const k of r.unmatched) console.log('   - ' + k);
}
