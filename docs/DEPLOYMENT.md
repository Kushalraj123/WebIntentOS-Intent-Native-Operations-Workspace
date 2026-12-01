# Production Deployment Guide (MongoDB Atlas + Render + Vercel)

Follow these 3 steps in order to deploy **WebIntentOS** completely.

---

## Step 1: Database on MongoDB Atlas

1. Sign in to [MongoDB Atlas](https://cloud.mongodb.com/) and create a free **M0** cluster.
2. Under **Database Access**, create a database user (e.g., `webintentos_admin`) with **Read and write to any database** permissions and save the password.
3. Under **Network Access**, click **Add IP Address** → **Allow Access from Anywhere** (`0.0.0.0/0`) so Render's dynamic IPs can connect.
4. Click **Connect** → **Drivers** → copy your SRV connection string and append the database name `webintentos`:
   ```text
   mongodb+srv://webintentos_admin:<PASSWORD>@<CLUSTER>.mongodb.net/webintentos?retryWrites=true&w=majority
   ```

---

## Step 2: Backend API on Render

You can deploy via the included [render.yaml](../render.yaml) Blueprint or manually as a **Web Service**:

1. In [Render Dashboard](https://dashboard.render.com/), click **New +** → **Web Service** and connect your GitHub repo (`Kushalraj123/WebIntentOS-Intent-Native-Operations-Workspace`).
2. Configure build settings:
   - **Root Directory**: `server`
   - **Runtime**: `Node`
   - **Build Command**: `npm install --include=dev && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
3. Add **Environment Variables**:
   - `NODE_ENV` = `production`
   - `USE_IN_MEMORY_DB_FALLBACK` = `false`
   - `MONGODB_URI` = *(your MongoDB Atlas SRV string from Step 1)*
   - `JWT_SECRET` = *(a long random secret string)*
   - `CLIENT_ORIGIN` = `https://your-app.vercel.app` *(update this right after Step 3)*
   - `ALLOW_VERCEL_PREVIEWS` = `true`
   - *(Optional)* `GEMINI_API_KEY` or `OPENAI_API_KEY`
4. Deploy and open `https://<your-render-service>.onrender.com/api/health`. Confirm it returns:
   `{"status":"ok","databaseMode":"external-mongodb",...}`.
   *(The server automatically seeds the demo accounts, products, customers, orders, and payments into MongoDB Atlas on first startup!)*

---

## Step 3: Frontend on Vercel

1. In [Vercel Dashboard](https://vercel.com/), click **Add New...** → **Project** and import `Kushalraj123/WebIntentOS-Intent-Native-Operations-Workspace`.
2. Configure Project Settings:
   - **Root Directory**: `client`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   *(SPA routing is preconfigured via [client/vercel.json](../client/vercel.json).)*
3. Add **Environment Variable**:
   - `VITE_API_URL` = `https://<your-render-service>.onrender.com` *(no trailing slash)*
4. Click **Deploy**.
5. Once Vercel finishes, copy your live `https://...vercel.app` URL and set it as `CLIENT_ORIGIN` in Render's Environment tab (Render will redeploy cleanly).

---

## Post-Deploy Verification

1. Open your Vercel URL and sign in using any one-click persona (`admin@webintentos.io` / `Demo@2026`).
2. Run **Demo 1–5** in the **AI Command Center** and inspect **Products**, **Analytics**, and **Action History** to verify MongoDB Atlas persistence.
