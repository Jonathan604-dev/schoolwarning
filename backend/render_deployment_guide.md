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
| `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY` | From EmailJS, see below. Leave empty to keep email off |
| `GROQ_API_KEY` | Optional. Without it, the system uses its own risk calculation |

4. Click **Apply** and wait for the build. Render then shows the address of the site.

## Email and SMS to parents
**SMS:** create an account at [Africa's Talking](https://africastalking.com/), add credit, and create an API key. Use the username `sandbox` to test without sending real messages.

**Email:**
1. Create an account at [EmailJS](https://www.emailjs.com/) and add an email service (for example the school's Gmail). This gives the service ID.
2. Create a template. Set **To Email** to `{{to_email}}`, **Subject** to `{{subject}}`, and the content to `{{message}}`. This gives the template ID.
3. In **Account > Security**, allow API requests from non-browser applications. Without this, every email is refused.
4. Copy the public and private keys from **Account**.

Then log in as super administrator and send a test SMS and a test email from the settings page. Every student also needs a parent phone or email: use **Parents > Add parent contacts from a list**.

## 3. Check it
- `https://YOUR-ADDRESS/api/health` shows `{"success":true}`.
- Log in, open Students, and check the number of students.

## Good to know
- The free Render plan sleeps when nobody uses it, so the first visit can take about a minute. SMS held back during quiet hours then leave only when somebody opens the site again. A paid plan does not sleep.
- If `backend/.env` has the same `DATABASE_URL`, a server on your computer uses the **live** data. Make the value empty to work on the local file instead. Do not run two servers on the same database at the same time.
- Save a copy of the live data with `npm run db:export`. The file contains student data, so keep it private.
- If you host the website at another address, for example on Vercel, set `FRONTEND_URL` on the server to that address.
