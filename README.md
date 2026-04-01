# 💈 Salon Progress Tracker

Track your salon clients' onboarding progress via Asana. Each Asana project = one client/business.

## What it tracks

| Area | What it looks for |
|------|------------------|
| **Text Owner** | Tasks mentioning "text owner", "text business owner", "reach out", "intro text", etc. |
| **Website** | Tasks mentioning "website", "web design", "go live", "domain", etc. |
| **Facebook Page** | Tasks mentioning "facebook page", "fb page", "facebook access", etc. |
| **Instagram** | Tasks mentioning "instagram", "ig account", etc. |
| **Google Business** | Tasks mentioning "google business", "gmb", "google my business", etc. |
| **Yelp** | Tasks mentioning "yelp", "yelp listing", etc. |
| **Ads** | Tasks mentioning "ads", "facebook ads", "google ads", "meta ads", etc. |
| **Soft Opening** | Tasks mentioning "soft opening", "soft launch" — extracts date |
| **Grand Opening** | Tasks mentioning "grand opening", "opening day" — extracts date |

---

## Quick Start

### 1. Get your Asana PAT
Go to [https://app.asana.com/0/my-apps](https://app.asana.com/0/my-apps) → create a Personal Access Token.

### 2. Configure environment
```bash
cp .env.example .env
# Edit .env and set your ASANA_PAT
```

### 3. Install & run
```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000)

---

## Usage

1. **Add clients** — Go to **Clients** tab → **+ Add Client** → paste your Asana project URL (e.g. `https://app.asana.com/0/1234567890/list`)
2. **Generate a report** — Click **⚡ Generate Report Now** (sidebar) to pull live data from all tracked projects
3. **Daily reports** — The app automatically generates a report every day at the time set in `REPORT_TIME` (default: 8:00 AM)
4. **View history** — Go to **Reports** tab to browse past daily reports

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `ASANA_PAT` | — | **Required.** Your Asana Personal Access Token |
| `PORT` | `3000` | HTTP server port |
| `REPORT_TIME` | `08:00` | Daily report time in 24h format (HH:MM) |
| `TIMEZONE` | `America/Los_Angeles` | Timezone for the cron scheduler |

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/projects` | List all tracked projects |
| `POST` | `/api/projects` | Add a project `{ url, name?, notes? }` |
| `PATCH` | `/api/projects/:id` | Update project name/notes/active |
| `DELETE` | `/api/projects/:id` | Remove a project |
| `GET` | `/api/reports` | List all saved report dates |
| `GET` | `/api/reports/:date` | Get JSON report for a date (YYYY-MM-DD) |
| `GET` | `/api/reports/:date/text` | Get plain-text report |
| `POST` | `/api/reports/generate` | Trigger immediate report generation |
| `POST` | `/api/projects/:id/report` | Generate report for one project |
| `GET` | `/api/health` | Health check & config status |
