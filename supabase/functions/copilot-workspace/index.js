import { createEdgeWorkspace } from './workspace.generated.mjs';

const projectUrl = Deno.env.get('SUPABASE_URL');
const publicKey = Deno.env.get('SUPABASE_ANON_KEY');
const frontendOrigin = Deno.env.get('COPILOT_WEB_ORIGIN') ?? 'https://katknova.github.io';

if (!projectUrl || !publicKey) throw new Error('Supabase workspace configuration is missing.');

createEdgeWorkspace(projectUrl, publicKey, frontendOrigin).listen(3000);
