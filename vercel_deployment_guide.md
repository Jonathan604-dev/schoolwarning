# ⚡ EW&SRMS Early Warning System
## Vercel Frontend Deployment Playbook

This guide details how to deploy your Vite React frontend to Vercel and connect it to your live Render backend, while keeping your local machine as your active development sandbox.

---

## 🚀 Part 1: Deploying the Frontend on Vercel

Vercel is the ultimate hosting platform for Vite/React applications, offering instant CD (Continuous Delivery) from GitHub.

### Step 1: Push Changes to GitHub
Make sure all recent commits (including the newly added `vercel.json` rewrite file) are pushed to your remote repository.

### Step 2: Import Project on Vercel
1. Log in to your [Vercel Dashboard](https://vercel.com/dashboard).
2. Click **Add New > Project**.
3. Select your GitHub repository `kigali-student-insight`.
4. Configure the following deployment parameters:
   * **Project Name**: `kigali-student-insight` (or any custom name)
   * **Framework Preset**: `Vite` *(Vercel will auto-detect this)*
   * **Root Directory**: `./` *(Leave as root, since the frontend package.json is in the root directory)*
   * **Build Command**: `npm run build`
   * **Output Directory**: `dist`

### Step 3: Add Frontend Environment Variables in Vercel
Expand the **Environment Variables** section in your Vercel Project Setup and add the following keys to bind it to your live Render server:

| Key | Value | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | `https://earlywarning.onrender.com/api` | The live Render backend REST API endpoint |
| `VITE_SOCKET_URL` | `https://earlywarning.onrender.com` | The live Render Socket.io real-time server |

5. Click **Deploy**. Vercel will build your static files and generate a fast, production CDN URL like `https://kigali-student-insight.vercel.app`!

---

## 💻 Part 2: Continuing Local Sandbox Development

You can keep developing and modifying code locally on your machine without disrupting the live production site!

* **Your Local Sandbox**:
  When running `npm run dev` locally, your browser opens `http://localhost:5173`. 
  Because your local [**.env**](file:///c:/Users/HODALI%20ROGER/Documents/ukDroputretention/.env) is configured, your local browser sandbox communicates with your live cloud backend. You can safely code, test new features, and preview database changes locally!
  
* **Production Deployment**:
  Once you are happy with any local changes, simply run `git commit` and `git push`. Vercel and Render will automatically capture the push, compile the fresh builds, and update your live production link within 30 seconds!
