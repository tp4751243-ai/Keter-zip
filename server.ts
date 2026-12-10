import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');

const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const GEMINI_FALLBACK_MODEL = 'gemini-3.8-flash';

function parseCliPort(argv: string[]): number | null {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port' && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
    if (arg.startsWith('--port=')) {
      const parsed = Number(arg.slice('--port='.length));
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  return null;
}

async function startServer() {
  const isDev = process.argv.includes('--dev');
  const cliPort = parseCliPort(process.argv);
  const port = isDev ? (cliPort ?? 3000) : (cliPort ?? (Number(process.env.PORT) || 3000));

  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/gemini', async (req, res) => {
    const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
    if (!apiKey) {
      res.status(503).json({ error: 'GEMINI_API_KEY_NOT_CONFIGURED' });
      return;
    }

    const body = req.body as { prompt?: unknown; context?: unknown } | undefined;
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    const context = typeof body?.context === 'string' ? body.context.trim() : '';
    if (!prompt) {
      res.status(400).json({ error: 'PROMPT_REQUIRED' });
      return;
    }

    const contents = context ? `${context}\n\nUser request:\n${prompt}` : prompt;
    const ai = new GoogleGenAI({ apiKey });

    const callModel = async (model: string) => {
      const response = await ai.models.generateContent({ model, contents });
      return response.text?.trim() ?? '';
    };

    try {
      let text = await callModel(GEMINI_MODEL);
      if (!text) {
        res.status(502).json({ error: 'EMPTY_RESPONSE' });
        return;
      }
      res.json({ text });
    } catch (err) {
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      if (status === 404) {
        try {
          const fallbackText = await callModel(GEMINI_FALLBACK_MODEL);
          if (fallbackText) {
            res.json({ text: fallbackText });
            return;
          }
        } catch {
          // fall through to original error reporting
        }
      }
      const message = err instanceof Error ? err.message : String(err);
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: message });
    }
  });

  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    if (!fs.existsSync(path.join(distDir, 'index.html'))) {
      throw new Error(`Production build missing at ${distDir}. Run "npm run build" first.`);
    }
    app.use(express.static(distDir, { index: 'index.html' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port} (${isDev ? 'dev' : 'production'})`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
