# T-Connect Control Tower — External Partner Lead & Ad Analytics REST API Documentation

- **System Name**: T-Connect Control Tower
- **Production Subdomain**: `https://hotspot.tconnect.co.ls`
- **Partner Web Portal (Read-Only)**: `https://hotspot.tconnect.co.ls/partner`
- **API Architecture & Protocol**: **REST API** over HTTPS (`REST/JSON` & `RFC 4180 CSV`)
- **API Version**: `v1` (`/api/v1/partner/*`)
- **Authentication**: Header (`X-API-Key: tc_live_...`) or Bearer Token (`Authorization: Bearer tc_live_...`)
- **Access Mode**: **Strictly Read-Only by Default** (configurable per partner by T-Connect Super Admin)
- **Data Isolation Model**: **Super Admin Governed Leads + Ad Clicks Only** (Zero access to routers, revenue amounts, voucher PINs, client MAC/IPs, or system settings)

> **Partner-Specific Guide:** External partners (such as LenderU IT) can also use the standalone guide at **`LENDERU_HOTSPOT_INTEGRATION_GUIDE.md`** in the repository root or download it live via `GET https://hotspot.tconnect.co.ls/api/v1/partner/docs.md`.

---

## 1. Overview & Architecture Format

The **T-Connect Control Tower Partner API** is a **RESTful HTTPS API** hosted at **`https://hotspot.tconnect.co.ls`** for external brand sponsors, financial partners (such as **LenderU**), and analytics teams across T-Connect Wi-Fi hotspots in Lesotho.

### Format & Standards

| Capability | Protocol / Format | Content-Type |
| :--- | :--- | :--- |
| **Policy & Hotspot Inspection** | REST HTTP `GET` | `application/json; charset=utf-8` |
| **Lead Retrieval & Filtering** | REST HTTP `GET` | `application/json; charset=utf-8` |
| **Partner Reporting Export** | REST HTTP `GET` | `text/csv; charset=utf-8` (RFC 4180, formula-sanitized) |
| **Ad Impressions & Clicks Analytics** | REST HTTP `GET` | `application/json; charset=utf-8` |
| **Real-Time Lead Push** | Outbound REST Webhook `POST` | `application/json` signed with `HMAC-SHA256` |
| **Partner Web Portal** | Isolated Browser UI (`/partner`) | Read-only memory-only Bearer session (`tc_partner_sess.`) |

---

## 2. Security, Governance & Zero-Trust Isolation

Every Partner API key (`tc_live_...`) and Partner Portal login is governed in real time by the **T-Connect Super Admin** policy engine:

1. **Gate 0 — Clean-Slate Timestamp Isolation (`leadsResetAt` / `createdAt`)**: New partner keys start from a clean slate or their configured baseline.
2. **Gate 1 — Hotspot / Router Scope (`allowedRouterIds` & `allowedScopes`)**: Defaults to **All Adopted Hotspots (`*`)**, and can be narrowed by T-Connect Super Admin to specific adopted MikroTik routers, sites, or verticals at any time.
3. **Gate 2 — Lead Source Mode (`allowedAccessModes`)**: Super Admin chooses `all` (**Free + Paid**, default), `free_only`, or `paid_only`.
4. **Gate 3 — Selectable Lead Field Projection (`allowedFields`)**: Super Admin toggles `fullName`, `phone`, `email`, `location`, `accessMode` (label only: `"Free Wi-Fi"` or `"Paid Pass"`), and `timestamp`.
5. **Permanent Exclusions**: Commercial revenue amounts, prices, M-Pesa/EcoCash/Khetsi transaction refs, 16-digit OTT voucher PINs, client MAC addresses, internal DHCP/WireGuard IPs, and router credentials are **permanently blocked** on all partner routes.
6. **Strict Read-Only Default (`apiAccessMode: 'read_only'`)**: `POST /api/v1/partner/leads` returns `HTTP 403 PARTNER_READ_ONLY` unless explicitly changed to `read_write` by the Super Admin.
7. **Endpoint Isolation**: Using a `tc_live_...` API key or `tc_partner_sess.` portal session against any internal route (`/api/devices`, `/api/gateways`, `/api/vouchers`, `/api/admin/*`) immediately returns `HTTP 403`.
8. **Per-Key Rate Limiting**: Defaults to `60 requests / minute` per key (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `HTTP 429` + `Retry-After`).

---

## 3. Authentication

Send your Partner API key in `X-API-Key` (recommended) or `Authorization: Bearer`:

```http
X-API-Key: tc_live_9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c
Accept: application/json
```

---

## 4. REST API Endpoints (`https://hotspot.tconnect.co.ls`)

### 4.1 Inspect Authorized Policy & Hotspots

`GET https://hotspot.tconnect.co.ls/api/v1/partner/policies`

Returns your assigned hotspots, `apiAccessMode`, `allowedAccessModes`, `allowedFields`, `adAnalyticsEnabled`, `rateLimitPerMinute`, and `exposedLeadFields`.

```bash
curl -s \
  -H "X-API-Key: tc_live_YOUR_API_KEY" \
  "https://hotspot.tconnect.co.ls/api/v1/partner/policies"
```

---

### 4.2 Retrieve Captured Leads (JSON)

`GET https://hotspot.tconnect.co.ls/api/v1/partner/leads`

#### Query Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `page` | integer | `1` | Page number (1-indexed) |
| `limit` | integer | `50` | Records per page (`1`–`200`) |
| `router` / `routerId` | string | All assigned | Filter by router ID or name |
| `site` | string | All assigned | Case-insensitive venue/site filter |
| `district` | string | All | Lesotho district filter |
| `search` | string | None | Search across allowed lead fields |
| `since` / `until` | ISO-8601 | None | Time window filter |

```bash
curl -s \
  -H "X-API-Key: tc_live_YOUR_API_KEY" \
  "https://hotspot.tconnect.co.ls/api/v1/partner/leads?page=1&limit=50"
```

---

### 4.3 Export Leads as CSV (RFC 4180 + Formula-Sanitized)

`GET https://hotspot.tconnect.co.ls/api/v1/partner/leads/export.csv`

Columns dynamically match your Super Admin `allowedFields` policy, with spreadsheet formula-injection neutralization (`=`, `+`, `-`, `@`).

```bash
curl -s \
  -H "X-API-Key: tc_live_YOUR_API_KEY" \
  "https://hotspot.tconnect.co.ls/api/v1/partner/leads/export.csv" \
  -o tconnect_partner_leads.csv
```

---

### 4.4 Retrieve Live Ad Impressions & Clicks Analytics

`GET https://hotspot.tconnect.co.ls/api/v1/partner/ads`

Returns real-time impressions, verified clicks, Click-Through Rate (`ctrPercent`), per-slide metrics, top hotspot venues, 14-day daily totals, and recent click events strictly for campaigns assigned to your partner account.

```bash
curl -s \
  -H "X-API-Key: tc_live_YOUR_API_KEY" \
  "https://hotspot.tconnect.co.ls/api/v1/partner/ads"
```

Returns `HTTP 403 AD_ANALYTICS_DISABLED` if disabled on the partner policy.

---

### 4.5 Submit External Lead (Disabled by Default — `read_write` Only)

`POST https://hotspot.tconnect.co.ls/api/v1/partner/leads`

Returns `HTTP 403 PARTNER_READ_ONLY` by default. Only enabled if T-Connect Super Admin explicitly switches the key to `read_write`.

---

## 5. Real-Time Webhooks (`lead.captured`)

When configured with a `webhookUrl`, T-Connect sends an HTTPS `POST` request signed with `HMAC-SHA256` (`X-TConnect-Signature`) using your `whsec_...` secret, with up to **3 automatic retry attempts** on network or `5xx` errors. Payloads include only the Super Admin-authorized lead fields.

```typescript
import crypto from 'crypto';

export function verifyTConnectWebhook(rawBody: Buffer | string, signatureHeader: string, webhookSecret: string): boolean {
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  const provided = String(signatureHeader || '').replace(/^sha256=/i, '').trim();
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(provided, 'utf8'));
}
```
