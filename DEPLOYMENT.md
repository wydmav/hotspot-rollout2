# T-Connect Cloud Controller — VPS Deployment & `hotspot.tconnect.co.ls` HTTPS Guide

Complete production deployment guide for hosting **T-Connect Control Tower** and the external partner gateway on **`https://hotspot.tconnect.co.ls`** using **Docker Compose + Caddy v2 Automatic HTTPS**, while keeping your existing adopted MikroTik routers online without interruption.

---

## 1. DNS `A` Record Configuration (`hotspot.tconnect.co.ls`)

In your `.co.ls` DNS zone manager for `tconnect.co.ls`, create the following DNS record:

| Type | Host / Name | Value (VPS Public IPv4) | TTL |
| :--- | :--- | :--- | :--- |
| **`A`** | `hotspot` | `169.58.98.92` | `300` (5 minutes) |

Verify DNS propagation before starting Caddy:

```bash
dig +short A hotspot.tconnect.co.ls
# Expected output: 169.58.98.92
```

---

## 2. Architecture: Why Docker + Caddy v2 Is the Most Secure Setup

- **Single TLS Termination Point (Caddy v2):** Caddy listens on ports `80` and `443`, automatically issues and renews Let's Encrypt TLS certificates for `hotspot.tconnect.co.ls`, enforces HTTPS redirects, adds `Strict-Transport-Security` (HSTS), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and strips `Server` banners.
- **Internal App Isolation:** The Node.js / Express application (`app`) runs behind Caddy on Docker's internal bridge network (`app:3000`).
- **Safe Transitional Port `3000` Lockdown:** While existing MikroTik routers still report to `http://169.58.98.92:3000`, the VPS host firewall (`ufw`) allows port `3000` **only** from your WireGuard tunnel (`10.99.0.0/16`) and adopted router WAN IPs — blocking the public internet and external partners from accessing raw port `3000`. Once all routers are synced to `https://hotspot.tconnect.co.ls`, remove the port `3000` rules and comment out the host port mapping in `docker-compose.yml`.

---

## 3. Configure `.env` on the VPS

SSH into your VPS (`/opt/tconnect` or your deployment directory):

```bash
cd /opt/tconnect
cp -n .env.example .env
nano .env
```

Confirm these values in `.env`:

```env
DOMAIN=hotspot.tconnect.co.ls
ACME_EMAIL=admin@tconnect.co.ls
PORT=3000
NODE_ENV=production
TRUST_PROXY=true

PARTNER_PUBLIC_BASE_URL=https://hotspot.tconnect.co.ls
VITE_CONTROLLER_DOMAIN=hotspot.tconnect.co.ls
PORTAL_ORIGIN=https://hotspot.tconnect.co.ls
ADMIN_ORIGIN=https://hotspot.tconnect.co.ls
VITE_CURRENCY=M

# Keep your existing secrets unchanged so current sessions & routers stay connected
ADMIN_SESSION_SECRET=REPLACE_WITH_LONG_RANDOM_SECRET
RADIUS_SECRET=radsec_tconnect_lesotho_99120
ROUTER_API_PASSWORD=REPLACE_WITH_STRONG_SECRET
```

> **Data Persistence Guarantee:** Your existing `./data` directory (SQLite / `server-portal-store.json`, adopted routers, leads, transactions, vouchers, and partner keys) is mounted into Docker via `./data:/app/data`. Rebuilding containers **preserves 100% of your live data**.

---

## 4. Lock Down the VPS Host Firewall (`ufw`)

Run these commands on your Ubuntu VPS to enforce public HTTPS on `80`/`443` while keeping port `3000` restricted strictly to your routers during transition:

```bash
# 1. Core public ports
ufw allow 22/tcp       # SSH
ufw allow 80/tcp       # HTTP (Let's Encrypt ACME + auto-redirect to HTTPS)
ufw allow 443/tcp      # HTTPS (hotspot.tconnect.co.ls — Control Tower, Captive Portal & Partner API/Portal)
ufw allow 51820/udp    # WireGuard router management tunnel

# 2. Transitional Port 3000 (RESTRICTED — NEVER open 3000 to 0.0.0.0/0!)
# Remove any old public rule if one exists:
ufw delete allow 3000/tcp 2>/dev/null || true

# Allow port 3000 strictly from WireGuard tunnel peers:
ufw allow in on wg0 to any port 3000 proto tcp
ufw allow from 10.99.0.0/16 to any port 3000 proto tcp

# Optional: allow port 3000 from specific adopted router WAN IPs (e.g. Starlink gateway IP) until migrated to HTTPS:
# ufw allow from <ROUTER_WAN_IP>/32 to any port 3000 proto tcp

ufw --force enable
ufw status numbered
```

> **Important Docker Note:** Because Docker writes its own `iptables` NAT rules for published ports (`"3000:3000"`), once all MikroTik routers are updated to use `https://hotspot.tconnect.co.ls`, edit `docker-compose.yml` to remove `"3000:3000"` under `app.ports` (leaving `app` reachable only by Caddy inside Docker) and re-run `docker compose up -d`.

---

## 5. Build & Launch Docker + Caddy

```bash
cd /opt/tconnect
git pull origin main
docker compose up -d --build
```

Check container health and automatic Let's Encrypt TLS certificate issuance:

```bash
docker compose ps
docker compose logs -f caddy
```

---

## 6. Post-Deployment HTTPS & Isolation Verification

Run these checks from your workstation (outside the VPS):

```bash
# 1. Verify valid Let's Encrypt HTTPS certificate & HSTS header
curl -sI https://hotspot.tconnect.co.ls/api/health | grep -iE "HTTP/|strict-transport-security|x-content-type-options"

# 2. Verify Partner Integration Guide is served cleanly over HTTPS
curl -s https://hotspot.tconnect.co.ls/api/v1/partner/docs.md | head -n 10

# 3. Verify Read-Only Partner API & Admin Isolation (must return HTTP 403)
curl -i -H "X-API-Key: tc_live_test_probe" https://hotspot.tconnect.co.ls/api/devices

# 4. Open Read-Only Partner Web Portal in browser
# https://hotspot.tconnect.co.ls/partner
```

---

## 7. Onboarding External Partners (e.g. LenderU)

1. Sign in to **T-Connect Control Tower** as Super Admin at `https://hotspot.tconnect.co.ls`.
2. Navigate to **Guest Leads** → **External Partner Governance & API**.
3. Create a Partner Policy for **LenderU** (defaults to **All Hotspots**, **Free + Paid Leads**, **Read-Only API**, and **Ad Impressions & Clicks Enabled** — changeable anytime).
4. Under **Read-Only Partner Portal Logins**, add email/password logins for the LenderU team.
5. Share with LenderU IT:
   - **`LENDERU_HOTSPOT_INTEGRATION_GUIDE.md`** (located in the repository root, or download via the dashboard button)
   - Their `tc_live_...` API Key (and `whsec_...` Webhook Secret if using webhooks)
   - Their `https://hotspot.tconnect.co.ls/partner` email & password credentials.
