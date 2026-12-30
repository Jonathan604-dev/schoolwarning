# Put the system online (Render + Neon)

One Render service runs both the website and the backend. The school data is in PostgreSQL on Neon. The settings are in `render.yaml`.

## 1. Before you start
- The code must be on GitHub, on the branch named in `render.yaml`.
- The database must already contain the school data. For a new, empty database, set `DATABASE_URL` in `backend/.env` and run `npm run db:import` in the `backend` folder.
- No account may use a published default password.

## 2. Create the service
1. Open the [Render Dashboard](https://dashboard.render.com/) and choose **New > Blueprint**.
2. Choose this GitHub repository and the branch named in `render.yaml`.
3. Paste the secret values:

| Key | Value |
| :--- | :--- |
| `DATABASE_URL` | The Neon connection string |
| `JWT_SECRET` | A long random value. Use the same one in `backend/.env`, or enrollment PINs made on one side will not work on the other |
| `AT_USERNAME`, `AT_API_KEY` | From Africa's Talking. Leave empty to keep SMS off |
| `GROQ_API_KEY` | Optional. Without it, the system uses its own risk calculation |

4. Click **Apply** and wait for the build. Render then shows the address of the site.

## 3. Check it
- `https://YOUR-ADDRESS/api/health` shows `{"success":true}`.
- Log in, open Students, and check the number of students.

## Good to know
- The free Render plan sleeps when nobody uses it, so the first visit can take about a minute.
- If `backend/.env` has the same `DATABASE_URL`, a server on your computer uses the **live** data. Make the value empty to work on the local file instead. Do not run two servers on the same database at the same time.
- Save a copy of the live data with `npm run db:export`. The file contains student data, so keep it private.
- If you host the website at another address, for example on Vercel, set `FRONTEND_URL` on the server to that address.
