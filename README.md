<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/9ae98f03-c877-4968-ba47-b19ab4b318f1

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Update the hosted workspace

GitHub Pages builds the frontend using the repository's `SUPABASE_URL` and `SUPABASE_PUBLIC_KEY` Actions variables. The frontend signs in with Supabase Auth and sends workspace requests to the `copilot-workspace` Edge Function. Each opportunity is stored in a row owned by the signed-in user.

For backend changes, install dependencies from `bun.lock`, authenticate the Supabase CLI, and run these commands from the app directory. Replace `PROJECT_REF` with the existing Supabase project reference.

```sh
bun install --frozen-lockfile
bun run build:edge
supabase migration up --remote=PROJECT_REF
supabase functions deploy copilot-workspace --remote=PROJECT_REF --use-api
```

Set `COPILOT_WORKSPACE_GEMINI_API_KEY` in the project's Edge Function secrets. The browser build uses a Supabase publishable or legacy anon key. Keep the Gemini key in the function's environment. If the Pages host changes, set `COPILOT_WEB_ORIGIN` to the new origin and update the Supabase Auth redirect URL.
