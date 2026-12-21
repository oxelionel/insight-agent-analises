import { copyFileSync, createReadStream, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const root = dirname(fileURLToPath(import.meta.url));

// Leitor de print (OCR): os arquivos pesados do leitor não ficam guardados no
// repositório. Eles vêm dos pacotes instalados (tesseract.js, tesseract.js-core
// e @tesseract.js-data/por) e são copiados para a pasta publicada na hora de
// montar o site — assim a demonstração no ar lê print sem depender de baixar
// o leitor de fora, e a imagem continua nunca saindo do navegador.
const READER_FILES: Array<[string, string]> = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'tesseract/worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract/core/tesseract-core-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract/core/tesseract-core-simd-lstm.wasm.js'],
  [
    'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
    'tesseract/core/tesseract-core-relaxedsimd-lstm.wasm.js',
  ],
  ['node_modules/@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz', 'tesseract/lang/por.traineddata.gz'],
];

function ocrReaderPlugin(): Plugin {
  return {
    name: 'leitor-de-print',
    // Na montagem (build): copia o leitor para dentro da pasta publicada.
    writeBundle(options) {
      const outDir = options.dir ?? resolve(root, 'dist');
      for (const [from, to] of READER_FILES) {
        const source = resolve(root, from);
        if (!existsSync(source)) continue;
        const target = join(outDir, to);
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(source, target);
      }
    },
    // No modo de desenvolvimento: serve o leitor direto dos pacotes instalados.
    configureServer(server) {
      const byUrl = new Map(READER_FILES.map(([from, to]) => [`/${to}`, resolve(root, from)]));
      server.middlewares.use((req, res, next) => {
        const file = req.url ? byUrl.get(req.url.split('?')[0]) : undefined;
        if (!file || !existsSync(file)) return next();
        res.setHeader('Content-Type', file.endsWith('.gz') ? 'application/gzip' : 'text/javascript');
        createReadStream(file).pipe(res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), ocrReaderPlugin()],
  base: './',
  // Com o servidor ligado (npm run server), a tela de desenvolvimento
  // conversa com ele em /api — login e dados da empresa funcionam.
  // Sem servidor, a tela abre sozinha na demonstração pública.
  server: { proxy: { '/api': 'http://localhost:8787' } },
  // O preview serve só a demonstração (sem servidor): sem proxy, para a
  // tela cair no modo demo limpo. Com login, use npm run server (porta 8787).
  preview: { proxy: {} },
});
