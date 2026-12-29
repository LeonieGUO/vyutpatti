import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHARED_WEBDATA_SRC = path.resolve(__dirname, '../docs/webdata');

/**
 * Shared webdata assets consumed by the React workbench (`client/`) directly from the
 * single source of truth in `docs/webdata/` (eliminating duplicated copies in `client/public/webdata/`).
 */
const SHARED_WEBDATA_ENTRIES = [
  'project_stats.json',
  'tangut_buddhist_fewshot_bank.json',
  'tangut_buddhist_lexicon.json',
  'tangut_cangjie.json.gz',
  'tangut_chars.json',
  'tangut_philology_ext.json.gz',
  'tangut_verb_dictionary.json',
  'wenhai_index.json',
  'mkpoli',
  'vyutpatti-shapes',
];

function sharedWebdataPlugin(): Plugin {
  return {
    name: 'vyutpatti-shared-webdata',
    configureServer(server) {
      server.middlewares.use('/webdata', (req, res, next) => {
        const rawUrl = (req.url || '/').split('?')[0];
        let decoded = '';
        try {
          decoded = decodeURIComponent(rawUrl);
        } catch {
          next();
          return;
        }
        const rel = decoded.replace(/^\/+/, '');
        if (!rel || rel.includes('..')) {
          next();
          return;
        }
        const fullPath = path.resolve(SHARED_WEBDATA_SRC, rel);
        if (!fullPath.startsWith(SHARED_WEBDATA_SRC + path.sep) || !fs.existsSync(fullPath)) {
          next();
          return;
        }
        if (fs.statSync(fullPath).isDirectory()) {
          next();
          return;
        }
        if (fullPath.endsWith('.json')) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
        } else {
          // Serve .json.gz / .bin.gz as raw bytes so browser DecompressionStream('gzip') receives gzip payload intact
          res.setHeader('Content-Type', 'application/octet-stream');
        }
        fs.createReadStream(fullPath).pipe(res);
      });
    },
    closeBundle() {
      if (!fs.existsSync(SHARED_WEBDATA_SRC)) return;
      const distWebdataDir = path.resolve(__dirname, 'dist/webdata');
      fs.mkdirSync(distWebdataDir, { recursive: true });
      for (const entry of SHARED_WEBDATA_ENTRIES) {
        const src = path.join(SHARED_WEBDATA_SRC, entry);
        const dst = path.join(distWebdataDir, entry);
        if (!fs.existsSync(src)) continue;
        fs.cpSync(src, dst, { recursive: true, force: true });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), sharedWebdataPlugin()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3188',
        changeOrigin: true,
      },
    },
  },
});
