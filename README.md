# 💈 Salon Progress Tracker

Track your salon clients' onboarding progress via Asana. Runs on **Cloudflare Pages + Workers** — no server to maintain.

Each Asana project = one client/business.

---

## What it tracks

| Area | Keywords it looks for in Asana tasks |
|------|--------------------------------------|
| **Text Owner** | "text owner", "text business owner", "reach out", "intro text" … |
| **Website** | "website", "web design", "go live", "domain" … |
| **Facebook Page** | "facebook page", "fb page", "facebook access" … |
| **Instagram** | "instagram", "ig account", "ig access" … |
| **Google Business** | "google business", "gmb", "google my business" … |
| **Yelp** | "yelp", "yelp listing", "yelp account" … |
| **Ads** | "ads", "facebook ads", "meta ads", "google ads" … |
| **Soft Opening** | "soft opening", "soft launch" — also extracts date |
| **Grand Opening** | "grand opening", "opening day" — also extracts date |

---

## Deploy to Cloudflare Pages

### Step 1 — Create a KV Namespace
1. Go to **Cloudflare dashboard → Workers & Pages → KV**
2. Click **Create a namespace** → name it anything (e.g. `salon-kv`)
3. Copy the **Namespace ID**
4. Edit `wrangler.toml` → replace `REPLACE_WITH_YOUR_KV_NAMESPACE_ID` with the real ID

### Step 2 — Connect to Cloudflare Pages
1. **Workers & Pages → Create application → Pages → Connect to Git**
2. Select your repo and branch (`claude/asana-project-tracker-nYuiE`)
3. Build settings:

| Setting | Value |
|---------|-------|
| Framework preset | `None` |
| Build command | *(leave empty)* |
| Build output directory | `public` |

### Step 3 — Add your Asana PAT as a Secret
1. After creating the project: **Settings → Environment Variables**
2. Click **Add variable**
   - Variable name: `ASANA_PAT`
   - Value: your Asana Personal Access Token (from [app.asana.com/0/my-apps](https://app.asana.com/0/my-apps))
   - **Check "Encrypt"** so it's stored as a secret

### Step 4 — Bind the KV namespace
1. Still in Pages project settings → **Functions → KV namespace bindings**
2. Click **Add binding**
   - Variable name: `SALON_KV`
   - KV namespace: select the one you created in Step 1

### Step 5 — Configure the cron trigger
The daily report cron is set in `wrangler.toml` (`0 16 * * *` = 8 AM PST / 4 PM UTC).
You can also trigger it manually from **Workers & Pages → your project → Functions → Cron Triggers**.

---

## Local Development

```bash
# Install wrangler
npm install

# Create local secrets file (never commit this)
cp .env.example .dev.vars
# Edit .dev.vars → set ASANA_PAT=your_token

# Run locally (hot reload)
npm run dev
# Open http://localhost:8788
```

---

## Usage

1. **Add clients** — Go to **Clients** tab → **+ Add Client** → paste Asana project URL  
   e.g. `https://app.asana.com/0/1234567890/list`
2. **Generate a report** — Click **⚡ Generate Report Now** to pull live data from all clients
3. **Daily reports** — Auto-generated every day at the time set in `wrangler.toml` cron expression
4. **View history** — Go to **Reports** tab to browse past reports

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/projects` | List all tracked projects |
| `POST` | `/api/projects` | Add project `{ url, name?, notes? }` |
| `PATCH` | `/api/projects/:id` | Update project |
| `DELETE` | `/api/projects/:id` | Remove project |
| `GET` | `/api/reports` | List report dates |
| `GET` | `/api/reports/:date` | JSON report for YYYY-MM-DD |
| `GET` | `/api/reports/:date/text` | Plain text report |
| `POST` | `/api/reports/generate` | Trigger report for all projects |
| `POST` | `/api/projects/:id/report` | Trigger report for one project |
