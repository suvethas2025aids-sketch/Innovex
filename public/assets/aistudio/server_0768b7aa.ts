import express from 'express';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const BRIDGE_SCRIPT = path.resolve(__dirname, 'scripts', 'python_bridge.py');
const ZIP_PATH = path.resolve(__dirname, 'public', 'ops-control-tower.zip');

function callPythonBridge(action: string, payload?: unknown): Promise<{ status: number; data: unknown }> {
  return new Promise((resolve, reject) => {
    const pythonCommand = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
    const child = spawn(pythonCommand, [BRIDGE_SCRIPT, action], {
      cwd: __dirname,
      env: process.env,
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (!stdout.trim()) {
        reject(new Error(stderr.trim() || `Python bridge exited with code ${code}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout.trim()));
      } catch (err) {
        reject(new Error(`Invalid JSON from Python bridge: ${stderr || stdout}`));
      }
    });

    if (payload !== undefined) {
      child.stdin.write(JSON.stringify(payload));
    }
    child.stdin.end();
  });
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // Direct ZIP download with attachment header
  app.get('/download/ops-control-tower.zip', (_req, res) => {
    if (!fs.existsSync(ZIP_PATH)) {
      res.status(404).json({ error: 'ZIP package not found.' });
      return;
    }
    res.download(ZIP_PATH, 'ops-control-tower.zip');
  });

  // Real Python SQLite Multi-Agent API Routes
  app.get('/api/state', async (_req, res) => {
    try {
      const out = await callPythonBridge('state');
      res.status(out.status).json(out.data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Bridge error' });
    }
  });

  app.post('/api/orders', async (req, res) => {
    try {
      const out = await callPythonBridge('create_order', req.body || {});
      res.status(out.status).json(out.data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Bridge error' });
    }
  });

  app.post('/api/orders/:id/advance', async (req, res) => {
    try {
      const orderId = Number(req.params.id);
      if (!Number.isInteger(orderId)) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }
      const out = await callPythonBridge('advance_order', {
        ...(req.body || {}),
        order_id: orderId,
      });
      res.status(out.status).json(out.data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Bridge error' });
    }
  });

  app.post('/api/approvals/:id/decide', async (req, res) => {
    try {
      const approvalId = Number(req.params.id);
      if (!Number.isInteger(approvalId)) {
        res.status(400).json({ error: 'Invalid approval ID.' });
        return;
      }
      const out = await callPythonBridge('decide_approval', {
        ...(req.body || {}),
        approval_id: approvalId,
      });
      res.status(out.status).json(out.data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Bridge error' });
    }
  });

  app.post('/api/simulate/delay', async (req, res) => {
    try {
      const out = await callPythonBridge('simulate_delay', req.body || {});
      res.status(out.status).json(out.data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Bridge error' });
    }
  });

  app.post('/api/reset', async (_req, res) => {
    try {
      const out = await callPythonBridge('reset');
      res.status(out.status).json(out.data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Bridge error' });
    }
  });

  // Serve standalone vanilla HTML version on /standalone
  app.get('/standalone', (_req, res) => {
    res.sendFile(path.resolve(__dirname, 'ops_control_tower', 'frontend', 'index.html'));
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXUS OPS Control Tower running at http://localhost:${PORT}`);
  });
}

startServer();
