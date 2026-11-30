# 🚀 G.S NYAGATARE Early Warning System Early Warning System
## Render Hosting & Decoupled Frontend Integration Playbook

This guide provides step-by-step instructions to host your Express Early Warning backend on Render and connect your local frontend to the hosted cloud server. This allows you to run only the frontend on your local computer without keeping the backend terminal active.

---

## 📦 Part 1: Deploying the Backend on Render

Render is an excellent cloud hosting platform that supports automatic deployments directly from GitHub.

### Step 1: Push Code to GitHub
Ensure all recent changes in your repository (including this decoupled configuration) are committed and pushed to your remote GitHub repository.

### Step 2: Create a New Web Service on Render
1. Go to the [Render Dashboard](https://dashboard.render.com/) and click **New > Web Service**.
2. Connect your GitHub account and select your `ukDroputretention` repository.
3. Configure the following deployment parameters:
   - **Name**: `gs-nyagatare-ews-backend` (or any custom name)
   - **Environment**: `Node`
   - **Region**: Select the region closest to your target audience (e.g., `Oregon (US West)` or `Frankfurt (EU)`)
   - **Branch**: `main`
   - **Root Directory**: `backend` *(⚠️ VERY IMPORTANT: This tells Render to compile and run only the backend codebase)*
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: `Free`

### Step 3: Add Environment Variables in Render
In the **Environment** tab of your Render Web Service, add the following key-value pairs (copied from your backend's local `.env` file):

| Key | Example Value | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | Production environment flag |
| `JWT_SECRET` | `uk_retention_intelligence_secret_key_2026` | Keep secure for session encryption |
| `DATABASE_URL` | `postgresql://neondb_owner:npg_IWZvQR27MNje@ep-sweet-heart-ap6zphxq-pooler.c-7.us-east-1.aws.neon.tech/ealywarning?sslmode=require` | Your Postgres Neon connection URL |
| `GROQ_API_KEY` | `gsk_HMFb1zCH1...` | Active AI insights Groq engine key |

4. Click **Create Web Service**. Render will now automatically fetch your code, configure the database pool, check the server health, and allocate a live URL like:
   `https://gs-nyagatare-ews-backend.onrender.com`

---

## 💻 Part 2: Connecting Your Local Frontend

Once your backend is live on Render, your local frontend will communicate directly with the cloud.

### Step 1: Update Your Local `.env` File
Open the **.env** file located in the root of your local workspace directory and update the variables to point to your live Render URL:

```ini
# Vite Frontend Environment Variables
# Point these directly to your live hosted Render Web Service

VITE_API_URL=https://gs-nyagatare-ews-backend.onrender.com/api
VITE_SOCKET_URL=https://gs-nyagatare-ews-backend.onrender.com
```

### Step 2: Run Only the Frontend Locally
Since the backend is fully active and maintained in the cloud on Render:
1. You **do not** need to open or run any terminal command inside the `backend` directory.
2. In your local workspace terminal, simply boot up the frontend:
   ```bash
   npm run dev
   ```
3. Open your browser to `http://localhost:5173`. 
   * The early warning dashboard will pull real statistics live from PostgreSQL in the cloud.
   * Student self-enrollments will immediately persist in Neon.
   * Real-time notifications will continue syncing reactively via Socket.io cloud webSockets.
