import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

// Load .env if present (Node native or simple parser)
const envPath = path.join(rootDir, '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx > 0) {
      const k = trimmed.slice(0, idx).trim();
      const v = trimmed.slice(idx + 1).trim();
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

const { createApp } = await import('./app.js');
const dataFilePath = path.join(rootDir, 'data', 'db.json');
const clientDistDir = path.join(rootDir, 'client', 'dist');

const PORT = process.env.PORT || 3001;
const { app } = createApp({ dataFilePath, clientDistDir });

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Munim server running on http://localhost:${PORT}`);
});
