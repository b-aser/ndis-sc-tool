# NDIS SC Progress Note Tool — Netlify Deployment

## Quick Deploy Steps

### 1. Push to GitHub
```bash
cd ndis-netlify
git init
git add .
git commit -m "Initial commit"
gh repo create ndis-sc-tool --private --push
```
Or create a repo manually at github.com and push.

### 2. Deploy on Netlify
1. Go to https://app.netlify.com
2. Click **"Add new site" → "Import an existing project"**
3. Connect your **GitHub** account and select your repo
4. Build settings should auto-detect from `netlify.toml`:
   - Build command: `npm install && npm run build`
   - Publish directory: `dist`
5. Click **Deploy**

### 3. Add your Anthropic API Key
1. In Netlify dashboard → your site → **Site configuration → Environment variables**
2. Click **Add a variable**
3. Key: `ANTHROPIC_API_KEY`
4. Value: your API key from https://console.anthropic.com/settings/keys
5. Click **Save**
6. **Redeploy** the site (Deploys tab → Trigger deploy)

### 4. Done!
Your site will be live at `https://your-site-name.netlify.app`

## Local Development
```bash
npm install
npm run dev
```
Note: AI features won't work locally unless you also run `netlify dev`
(install Netlify CLI: `npm i -g netlify-cli`).

## Project Structure
```
ndis-netlify/
├── index.html              # HTML entry point
├── netlify.toml             # Netlify build + function config
├── netlify/functions/
│   └── claude.mjs           # Serverless API proxy (keeps key secret)
├── src/
│   ├── App.tsx              # Main application
│   ├── main.tsx             # React entry point
│   └── vite-env.d.ts        # TypeScript types
├── package.json
├── tsconfig.json
└── vite.config.ts
```
