import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { requireAuth } from './server/middleware/auth.ts';
import { isCorsOriginAllowed } from './server/middleware/corsConfig.ts';
import { handleMcpRequest } from './server/mcp/server.ts';
import { apiRouter } from './server/routes/apiRoutes.ts';

const PORT = Number(process.env['PORT'] ?? '3000') || 3000;
const isProd = process.env['NODE_ENV'] === 'production';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );

  // Strict exact-origin CORS allowlist (no substring or wildcard .run.app matching in production)
  app.use(
    cors({
      origin: (origin, callback) => {
        const allowed = isCorsOriginAllowed(origin, {
          isProd,
          appUrl: process.env['APP_URL'],
          allowedOriginsEnv: process.env['ALLOWED_ORIGINS'],
        });
        callback(null, allowed);
      },
      credentials: false,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'Mcp-Session-Id'],
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'twiggy-genie' });
  });

  // REST API routes
  app.use('/api', apiRouter);

  // Streamable HTTP MCP endpoint protected by verified bearer token
  app.all('/mcp', requireAuth, (req, res) => {
    void handleMcpRequest(req, res);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Twiggy Genie server listening on http://0.0.0.0:${PORT} (${isProd ? 'prod' : 'dev'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
