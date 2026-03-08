/**
 * PERF.LAB — Lighthouse Analysis Server
 * Node.js + Express + Lighthouse + WebSocket
 */

import express from 'express';
import cors from 'cors';
import http from 'http';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'url';
import path from 'path';

import { runLighthouse } from './lighthouse.js';
import { validateUrl } from './utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : '*' }));
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// ─── WEBSOCKET ───────────────────────────────────────────
const clients = new Map();

wss.on('connection', (ws) => {
  const clientId = Date.now() + Math.random().toString(36).slice(2);
  clients.set(clientId, ws);
  console.log(`[WS] Client connected: ${clientId}`);
  ws.on('close', () => { clients.delete(clientId); });
});

function broadcast(clientId, data) {
  const ws = clients.get(clientId);
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(data));
}

// ─── ROUTES ──────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.post('/api/analyze', async (req, res) => {
  const { url, device = 'desktop', throttle = 'none', categories, clientId } = req.body;

  const validation = validateUrl(url);
  if (!validation.valid) return res.status(400).json({ error: validation.message });

  console.log(`[ANALYZE] Starting: ${url} [${device}/${throttle}]`);

  try {
    const onProgress = (step, message) => {
      if (clientId) broadcast(clientId, { type: 'progress', step, message });
      console.log(`[PROGRESS] ${step}: ${message}`);
    };

    const result = await runLighthouse({
      url: validation.normalizedUrl,
      device,
      throttle,
      categories: categories || ['performance', 'accessibility', 'best-practices', 'seo'],
      onProgress
    });

    if (clientId) broadcast(clientId, { type: 'complete' });
    res.json({ success: true, data: result });

  } catch (err) {
    console.error('[ERROR]', err.message);
    if (clientId) broadcast(clientId, { type: 'error', message: err.message });
    res.status(500).json({ error: err.message });
  }
});

// ─── HISTORY ─────────────────────────────────────────────
const analysisHistory = [];
const MAX_HISTORY = 50;

app.post('/api/history/save', (req, res) => {
  const { url, score, timestamp } = req.body;
  analysisHistory.unshift({ url, score, timestamp: timestamp || new Date().toISOString() });
  if (analysisHistory.length > MAX_HISTORY) analysisHistory.pop();
  res.json({ success: true });
});

app.get('/api/history', (req, res) => res.json(analysisHistory));

// ─── START ────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════╗
║       PERF.LAB Server Online         ║
║  HTTP : http://localhost:${PORT}        ║
║  WS   : ws://localhost:${PORT}          ║
╚══════════════════════════════════════╝
  `);
});