import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCS_DIR = path.resolve(__dirname, '../docs');
const SHARED_WEBDATA_SRC = path.join(DOCS_DIR, 'webdata');
const SHARED_FONTS_SRC = path.join(DOCS_DIR, 'fonts');
const SHARED_WASM_SRC = path.join(DOCS_DIR, 'wasm');

/**
 * Shared static assets consumed by the React workbench (`client/`) directly from the
 * single source of truth in `docs/` (eliminating ~23 MB of duplicated copies in `client/public/`).
 */
const SHARED_WEBDATA_ENTRIES = [
  'project_stats.json',
  'font_maps.json',
  'tangut_buddhist_fewshot_bank.json',
  'tangut_buddhist_lexicon.json',
  'tangut_cangjie.json.gz',
  'tangut_catalog_2024.json',
  'tangut_chars.json',
  'tangut_philology_ext.json.gz',
  'tangut_verb_dictionary.json',
  'wenhai_index.json',
  'mkpoli',
  'vyutpatti-shapes',
];

const STATIC_ONLY_WEBDATA_ENTRIES = [
  'han_index.json',
  'dict_shards',
  'pregloss_shards',
  'suijin_ancient_book.json',
  'leilin_ancient_book.json',
  'ezang15_ancient_book.json',
  'juyongguan_corpus.json',
  'reader_ma_2025.json',
  'tangut_radicals.json',
  'tangut_catalog_extra.json.gz',
  'tangut_words.json',
  'tinbreaker_corpus.json',
  'ud',
];

const STATIC_ROOT_ASSETS = [
  '.nojekyll',
  'favicon.ico',
  'favicon-32x32.png',
  'favicon-192x192.png',
  'apple-touch-icon.png',
  'og-cover.jpg',
  'manuscript-bg.jpg',
  'robots.txt',
  'sitemap.xml',
  'manifest.webmanifest',
  'ancient-books',
  'screenshots',
];

const SHARED_FONT_ENTRIES = [
  'CharisSIL-Italic.woff2',
  'CharisSIL-Regular.woff2',
  'PlangothicP1-Regular.woff2',
  'PlangothicP2-Regular.woff2',
  'Qomolangma-Betsu.woff2',
  'Tangut_N4694_V17.woff2',
  'TiroDevanagariSanskrit-Regular.woff2',
];

const SHARED_WASM_ENTRIES = ['chimera.wasm'];

function contentTypeFor(filePath: string): string {
  if (filePath.endsWith('.json')) return 'application/json; charset=utf-8';
  if (filePath.endsWith('.woff2')) return 'font/woff2';
  if (filePath.endsWith('.wasm')) return 'application/wasm';
  // Serve .json.gz / .bin.gz as raw bytes so browser DecompressionStream('gzip') receives gzip payload intact
  return 'application/octet-stream';
}

function createStaticFallbackMiddleware(baseDir: string) {
  return (
    req: { url?: string },
    res: { setHeader: (k: string, v: string) => void },
    next: () => void,
  ) => {
    const rawUrl = (req.url || '/').split('?')[0];
    let decoded: string;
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
    const fullPath = path.resolve(baseDir, rel);
    if (!fullPath.startsWith(baseDir + path.sep) || !fs.existsSync(fullPath)) {
      next();
      return;
    }
    if (fs.statSync(fullPath).isDirectory()) {
      next();
      return;
    }
    res.setHeader('Content-Type', contentTypeFor(fullPath));
    fs.createReadStream(fullPath).pipe(res as unknown as NodeJS.WritableStream);
  };
}

function sharedDocsAssetsPlugin(outDirName: string): Plugin {
  return {
    name: 'vyutpatti-shared-docs-assets',
    configureServer(server) {
      server.middlewares.use('/webdata', createStaticFallbackMiddleware(SHARED_WEBDATA_SRC));
      server.middlewares.use('/fonts', createStaticFallbackMiddleware(SHARED_FONTS_SRC));
      server.middlewares.use('/wasm', createStaticFallbackMiddleware(SHARED_WASM_SRC));
    },
    closeBundle() {
      const copySubset = (srcDir: string, distSubDir: string, entries: string[]) => {
        if (!fs.existsSync(srcDir)) return;
        const dstDir = path.resolve(__dirname, outDirName, distSubDir);
        fs.mkdirSync(dstDir, { recursive: true });
        for (const entry of entries) {
          const src = path.join(srcDir, entry);
          const dst = path.join(dstDir, entry);
          if (!fs.existsSync(src)) continue;
          fs.cpSync(src, dst, { recursive: true, force: true });
        }
      };

      copySubset(
        SHARED_WEBDATA_SRC,
        'webdata',
        outDirName === 'dist-static'
          ? [...SHARED_WEBDATA_ENTRIES, ...STATIC_ONLY_WEBDATA_ENTRIES]
          : SHARED_WEBDATA_ENTRIES,
      );
      copySubset(SHARED_FONTS_SRC, 'fonts', SHARED_FONT_ENTRIES);
      copySubset(SHARED_WASM_SRC, 'wasm', SHARED_WASM_ENTRIES);
      if (outDirName === 'dist-static') {
        const dstRoot = path.resolve(__dirname, outDirName);
        for (const entry of STATIC_ROOT_ASSETS) {
          const src = path.join(DOCS_DIR, entry);
          const dst = path.join(dstRoot, entry);
          if (fs.existsSync(src)) {
            fs.cpSync(src, dst, { recursive: true, force: true });
          }
        }
      }
    },
  };
}

const isStaticMode = process.env.VITE_STATIC_MODE === '1';
const outDirName = isStaticMode ? 'dist-static' : 'dist';

export default defineConfig({
  base: isStaticMode ? './' : '/',
  plugins: [react(), tailwindcss(), sharedDocsAssetsPlugin(outDirName)],
  build: {
    outDir: outDirName,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (id.includes('/node_modules/lucide-react/')) {
            return 'vendor-icons';
          }
          if (
            id.includes('/node_modules/react-markdown/') ||
            id.includes('/node_modules/remark-') ||
            id.includes('/node_modules/rehype-') ||
            id.includes('/node_modules/micromark') ||
            id.includes('/node_modules/mdast-') ||
            id.includes('/node_modules/hast-') ||
            id.includes('/node_modules/unist-') ||
            id.includes('/node_modules/vfile') ||
            id.includes('/node_modules/property-information/') ||
            id.includes('/node_modules/comma-separated-tokens/') ||
            id.includes('/node_modules/space-separated-tokens/') ||
            id.includes('/node_modules/decode-named-character-reference/') ||
            id.includes('/node_modules/character-entities') ||
            id.includes('/node_modules/markdown-table/') ||
            id.includes('/node_modules/stringify-entities/') ||
            id.includes('/node_modules/html-url-attributes/') ||
            id.includes('/node_modules/trough/') ||
            id.includes('/node_modules/zwitch/') ||
            id.includes('/node_modules/bail/') ||
            id.includes('/node_modules/ccount/') ||
            id.includes('/node_modules/devlop/') ||
            id.includes('/node_modules/trim-lines/') ||
            id.includes('/node_modules/longest-streak/') ||
            id.includes('/node_modules/is-plain-obj/')
          ) {
            return 'vendor-markdown';
          }
          return undefined;
        },
      },
    },
  },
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
