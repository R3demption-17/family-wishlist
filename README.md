# Family Wishlist

A small wishlist site for the family. Hosted for free on GitHub Pages, with a
private Google Sheet as the database and Google Apps Script as the backend.

- Nobody needs an account: everyone gets a personal link.
- The backend never tells you what was claimed on your own list.
- This repository contains **no data and no secrets**. Everything lives in your private Sheet.

## Setup (once, about 15 minutes)

### 1. Google Sheet + backend
1. Create a new, empty Google Sheet (e.g. "Wishlist backend"). Don't share it with anyone.
2. Open **Extensions → Apps Script**. Delete the sample code and paste the contents of
   [`apps-script/Code.gs`](apps-script/Code.gs). Save.
3. Reload the Sheet. A **🎁 Wishlist** menu appears (top bar).
4. **🎁 Wishlist → 1. Set up sheets.** Google will ask for permission the first time:
   choose your account → *Advanced* → *Go to (project name)* → *Allow*.
   (This warning shows up because it's your own unverified script.)
5. **🎁 Wishlist → 2. Add people…** and enter the names, separated by commas.
6. Back in the Apps Script editor: **Deploy → New deployment** → gear icon → **Web app**.
   - *Execute as:* **Me**
   - *Who has access:* **Anyone**
   - Click **Deploy** and copy the **Web app URL** (ends in `/exec`).

### 2. Website
1. Put the Web app URL in [`config.js`](config.js) (`apiUrl`), then commit and push.
2. On GitHub: **Settings → Pages → Build and deployment → Deploy from a branch →
   `main` / `(root)`**. After a minute the site is at `https://<user>.github.io/<repo>/`.

### 3. Hand out links
1. In the Sheet: **🎁 Wishlist → 3. Set website address…** and paste the GitHub Pages address.
2. The **Link** column of the **People** sheet now has everyone's personal link. Send each
   person *their own* link (WhatsApp, e.g.).

## Managing access
| You want to… | Do this |
|---|---|
| Add someone | 🎁 Wishlist → Add people… (then send them their link) |
| Temporarily block someone | Uncheck **Active** in the People sheet |
| Replace a leaked link | 🎁 Wishlist → Give someone a new link… |

## Updating the backend
After changing `Code.gs`: **Deploy → Manage deployments → ✏️ → Version: New version → Deploy**.
That keeps the same URL. (Creating a *new* deployment gives a new URL, which you'd then
have to put into `config.js` again.)

## Trying it locally without a backend
Open the site with `?mock` in the address, e.g. `index.html?mock#k=demo-sam-00000000000`.
That uses fake demo data stored in your own browser.

## A note on privacy
The Sheet stores everything, including who claimed what (as short IDs in the **Claims** tab).
Whoever owns the Sheet can technically look. Don't peek at the Claims tab. 😉
