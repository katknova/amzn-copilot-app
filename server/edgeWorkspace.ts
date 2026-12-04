import express from 'express';
import { HostedWorkspace } from './hostedWorkspace.js';
import { createWorkspaceApi } from './workspaceApi.js';

export function createEdgeWorkspace(projectUrl: string, publicKey: string, frontendOrigin: string) {
  const app = express();
  const api = createWorkspaceApi(new HostedWorkspace(projectUrl, publicKey));

  app.use((req, res, next) => {
    res.vary('Origin');
    if (req.headers.origin === frontendOrigin) {
      res.set({
        'Access-Control-Allow-Origin': frontendOrigin,
        'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
        'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      });
    }
    if (req.method === 'OPTIONS') {
      res.status(req.headers.origin === frontendOrigin ? 204 : 403).end();
      return;
    }
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(['/copilot-workspace', '/functions/v1/copilot-workspace'], api);
  app.use((_req, res) => {
    res.status(404).json({ error: 'Workspace endpoint not found.' });
  });
  return app;
}
