import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function stage1FeedbackBridge(): Plugin {
  const feedbackPath = path.resolve(__dirname, 'docs', 'STAGE1_FEEDBACK.md');

  return {
    name: 'stage1-feedback-bridge',
    configureServer(server) {
      server.middlewares.use('/__stage1/export-feedback', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }

        let rawBody = '';
        req.on('data', (chunk: Buffer) => {
          rawBody += chunk.toString('utf8');
          if (rawBody.length > 262_144) {
            req.destroy();
          }
        });

        req.on('end', async () => {
          try {
            const payload = JSON.parse(rawBody) as { markdown?: unknown };
            if (typeof payload.markdown !== 'string' || payload.markdown.trim().length === 0) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: false, error: 'Missing markdown payload.' }));
              return;
            }

            await fs.mkdir(path.dirname(feedbackPath), { recursive: true });
            await fs.writeFile(feedbackPath, payload.markdown, 'utf8');

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                ok: true,
                path: 'docs/STAGE1_FEEDBACK.md',
                savedAt: new Date().toISOString(),
              }),
            );
          } catch (error) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                ok: false,
                error: error instanceof Error ? error.message : 'Failed to write feedback file.',
              }),
            );
          }
        });
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), stage1FeedbackBridge()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          art: [
            './src/art/fighterRenderer.ts',
            './src/art/portraitRenderer.ts',
            './src/art/stageRenderer.ts',
          ],
          engine: [
            './src/engine/frameData.ts',
            './src/engine/animator.ts',
            './src/engine/combatEngine.ts',
            './src/engine/arcadeAudio.ts',
            './src/engine/inputManager.ts',
          ],
        },
      },
    },
  },
  server: {
    host: true,
    port: 5188,
    strictPort: true,
  },
});
