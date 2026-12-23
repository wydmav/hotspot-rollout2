# T-Connect Hotspot — Partner Integration Guide (`hotspot.tconnect.co.ls`)

**Prepared for:** External Partner & Sponsor Engineering Teams (LenderU)  
**Production Subdomain:** `https://hotspot.tconnect.co.ls`  
**Partner Web Portal (Read-Only):** `https://hotspot.tconnect.co.ls/partner`  
**API Version:** `v1` (`/api/v1/partner/*`)  
**Transport Security:** HTTPS Only (TLS 1.2 / 1.3 with HSTS)  
**Access Mode:** Strictly Read-Only by Default

---

## 1. Overview & Access Channels

The T-Connect Hotspot Partner Platform gives authorized partners secure, real-time access to:

1. **Hotspot Guest Leads** (across all T-Connect hotspots by default, or specific venues/sites configured by the T-Connect Super Admin) — available via **REST JSON API**, **RFC 4180 CSV Export**, and **HMAC-SHA256 Real-Time Webhooks**.
2. **Live Ad Impressions & Clicks Analytics** — whenever your sponsored ads are published on T-Connect hotspots, track total ad views, verified clicks, Click-Through Rate (`CTR%`), per-slide performance, top hotspot locations, and a 14-day daily trend via **REST API (`GET /api/v1/partner/ads`)** or the **Partner Web Portal**.
3. **Read-Only Partner Web Portal (`https://hotspot.tconnect.co.ls/partner`)** — browser workspace for non-engineering or analytics staff to search leads, download CSVs, monitor ad clicks in real time, and review recent webhook deliveries.

### Privacy & Data Governance Guarantees

Every partner API key and portal account is governed by a live T-Connect Super Admin policy:

- **Default Scope:** All active T-Connect hotspots across Lesotho (`*`), covering both **Free Wi-Fi** and **Paid Pass** guest authentications (the T-Connect team can narrow hotspots, access modes, or fields at any time).
- **Selectable Lead Fields:** `fullName`, `phone`, `email`, `location` (`siteName`, `routerName`, `district`, `authenticatedAtLocation`), `accessMode` (`"Free Wi-Fi"` or `"Paid Pass"` — label only), and `authenticatedAt` (ISO-8601).
- **Permanently Excluded Data:** Commercial revenue amounts, prices, M-Pesa/EcoCash/Khetsi transaction references, 16-digit OTT voucher PINs, client device MAC addresses, and internal network IPs are **never** exposed on any partner endpoint or webhook.
- **Strict Read-Only Enforcement:** Partner API keys cannot create, modify, or delete platform records (`POST /api/v1/partner/leads` returns `HTTP 403 PARTNER_READ_ONLY` by default).

---

## 2. Authentication & Rate Limits

All Partner REST API requests must be sent over **HTTPS** to `https://hotspot.tconnect.co.ls` with your issued `tc_live_...` key in the `X-API-Key` header (or `Authorization: Bearer tc_live_...`).

```bash
curl -s \
  -H "X-API-Key: tc_live_YOUR_API_KEY" \
  "https://hotspot.tconnect.co.ls/api/v1/partner/policies"
```

### Rate Limits

- **Default Limit:** `60 requests / minute` per API key (configurable by T-Connect Super Admin).
- Every response includes `X-RateLimit-Limit` and `X-RateLimit-Remaining` headers.
- Exceeding the limit returns `HTTP 429 RATE_LIMIT_EXCEEDED` with a `Retry-After` header in seconds.

### Error Codes

| HTTP Status | Error Code | Meaning |
| :--- | :--- | :--- |
| `401` | `UNAUTHORIZED_API_KEY` | Missing `X-API-Key` header |
| `401` | `INVALID_OR_REVOKED_API_KEY` | Key is invalid or revoked by T-Connect |
| `403` | `PARTNER_READ_ONLY` | Write operation attempted on a Read-Only key |
| `403` | `FORBIDDEN_POLICY_SCOPE` | Requested hotspot/scope is outside your assigned policy |
| `403` | `AD_ANALYTICS_DISABLED` | Ad analytics access is currently disabled on your policy |
| `429` | `RATE_LIMIT_EXCEEDED` | Per-minute request quota reached (check `Retry-After`) |

---

## 3. REST API Endpoints

### 3.1 Inspect Authorized Policy & Hotspots

`GET https://hotspot.tconnect.co.ls/api/v1/partner/policies`

Returns your active hotspot coverage, allowed lead fields, access mode filter (`all`, `free_only`, `paid_only`), API mode (`read_only`), ad analytics status, and rate limit.

```bash
curl -s \
  -H "X-API-Key: tc_live_YOUR_API_KEY" \
  "https://hotspot.tconnect.co.ls/api/v1/partner/policies"
```

---

### 3.2 Retrieve Hotspot Leads (JSON)

`GET https://hotspot.tconnect.co.ls/api/v1/partner/leads`

#### Query Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `page` | integer | `1` | Page number (1-indexed) |
| `limit` | integer | `50` | Results per page (max `200`) |
| `router` / `routerId` | string | — | Filter by hotspot router ID or name |
| `site` | string | — | Filter by venue / site name (partial match) |
| `district` | string | — | Filter by Lesotho district (e.g. `Maseru`, `Berea`, `Leribe`) |
| `search` | string | — | Free-text search across allowed fields |
| `since` | ISO-8601 | — | Return leads captured at or after this timestamp |
| `until` | ISO-8601 | — | Return leads captured at or before this timestamp |

#### Example Request

```bash
curl -s \
  -H "X-API-Key: tc_live_YOUR_API_KEY" \
  "https://hotspot.tconnect.co.ls/api/v1/partner/leads?limit=50&page=1&since=2026-01-01T00:00:00Z"
```

#### Example Response

*(Returned fields dynamically match your Super Admin policy.)*

```json
{
  "success": true,
  "apiFormat": "REST/JSON",
  "leadsOnly": true,
  "partner": {
    "companyName": "LenderU",
    "campaignName": "LenderU Lesotho Wi-Fi",
    "apiAccessMode": "read_only",
    "allowedAccessModes": "all",
    "allowedFields": {
      "fullName": true,
      "phone": true,
      "email": true,
      "location": true,
      "timestamp": true,
      "accessMode": true
    },
    "allowedRouterIds": ["*"]
  },
  "summary": {
    "totalLeads": 142,
    "assignedRoutersCount": 7
  },
  "pagination": {
    "page": 1,
    "limit": 50,
    "totalLeads": 142,
    "totalPages": 3
  },
  "leads": [
    {
      "leadId": "guest_1760000123456",
      "fullName": "Thabo Mokoena",
      "firstName": "Thabo",
      "lastName": "Mokoena",
      "phone": "+266 58123456",
      "email": "thabo@example.ls",
      "routerId": "rtr_maseru_mall",
      "routerName": "hAP-ax3-Maseru-Mall",
      "siteName": "Maseru Mall Food Court",
      "authenticatedAtLocation": "Maseru Mall Food Court (hAP-ax3-Maseru-Mall) — Maseru",
      "district": "Maseru",
      "roamedSites": ["Maseru Mall Food Court"],
      "hotspotPolicyScope": "hotspot",
      "accessMode": "Free Wi-Fi",
      "authenticatedAt": "2026-12-22T09:42:18.000Z"
    }
  ]
}
```

---

### 3.3 Export Hotspot Leads as CSV

`GET https://hotspot.tconnect.co.ls/api/v1/partner/leads/export.csv`

Downloads an RFC 4180 CSV file containing only your authorized fields (with spreadsheet formula-injection neutralization). Accepts the same filter parameters (`router`, `site`, `since`, `until`).

```bash
curl -s \
  -H "X-API-Key: tc_live_YOUR_API_KEY" \
  "https://hotspot.tconnect.co.ls/api/v1/partner/leads/export.csv" \
  -o lenderu_hotspot_leads.csv
```

---

### 3.4 Retrieve Live Ad Impressions & Clicks Analytics

`GET https://hotspot.tconnect.co.ls/api/v1/partner/ads`

Returns real-time impressions, clicks, Click-Through Rate (`ctrPercent`), per-slide metrics, top hotspot venues, 14-day daily totals, and recent click events strictly for your assigned sponsor campaigns.

#### Example Request

```bash
curl -s \
  -H "X-API-Key: tc_live_YOUR_API_KEY" \
  "https://hotspot.tconnect.co.ls/api/v1/partner/ads"
```

#### Example Response

```json
{
  "success": true,
  "apiFormat": "REST/JSON",
  "partner": {
    "companyName": "LenderU",
    "campaignName": "LenderU Lesotho Wi-Fi"
  },
  "summary": {
    "totalCampaigns": 1,
    "activeCampaigns": 1,
    "totalImpressions": 1840,
    "totalClicks": 127,
    "overallCtrPercent": 6.9
  },
  "campaigns": [
    {
      "id": "vid_lenderu_promo_1",
      "title": "LenderU Instant Loans Banner",
      "sponsorName": "LenderU",
      "enabled": true,
      "targetScope": "all",
      "impressions": 1840,
      "clicks": 127,
      "ctrPercent": 6.9,
      "lastClickAt": "2026-12-22T10:15:04.000Z",
      "topSites": [
        { "siteName": "Maseru Mall Food Court", "clicks": 64, "impressions": 910 },
        { "siteName": "Butha-Buthe Bus Stop", "clicks": 38, "impressions": 540 }
      ],
      "slides": [
        {
          "index": 0,
          "title": "Apply in 2 Minutes",
          "impressions": 1210,
          "clicks": 89,
          "ctrPercent": 7.36
        }
      ]
    }
  ],
  "dailyBreakdown": [
    { "date": "2026-12-21", "impressions": 412, "clicks": 29 },
    { "date": "2026-12-22", "impressions": 508, "clicks": 36 }
  ],
  "recentClicks": [
    {
      "id": "adev_1766401234567",
      "adTitle": "LenderU Instant Loans Banner",
      "sponsorName": "LenderU",
      "siteName": "Maseru Mall Food Court",
      "routerName": "hAP-ax3-Maseru-Mall",
      "district": "Maseru",
      "timestamp": "2026-12-22T10:15:04.000Z"
    }
  ]
}
```

---

## 4. Real-Time Webhooks (`lead.captured`)

When a webhook URL is configured on your partner policy, T-Connect sends an HTTPS `POST` request immediately after each authorized guest lead authenticates.

### Delivery Guarantees & Retries

- **Timeout:** 8 seconds per attempt.
- **Automatic Retries:** Up to **3 attempts** with exponential backoff (`1s`, `3s`) on network errors or `5xx` responses.
- **Signature Header:** Every request includes `X-TConnect-Signature` containing a hex-encoded `HMAC-SHA256` digest of the raw JSON request body, signed with your unique `whsec_...` Webhook Secret.
- **Idempotency:** Deduplicate incoming leads using `data.leadId`.

### Webhook Headers

```http
Content-Type: application/json
X-TConnect-Event: lead.captured
X-TConnect-Signature: <hex-hmac-sha256>
X-TConnect-Delivery: <unique-delivery-id>
```

### Webhook Payload Example

```json
{
  "event": "lead.captured",
  "deliveredAt": "2026-12-22T09:42:19.104Z",
  "partner": {
    "companyName": "LenderU",
    "campaignName": "LenderU Lesotho Wi-Fi"
  },
  "data": {
    "leadId": "guest_1760000123456",
    "fullName": "Thabo Mokoena",
    "phone": "+266 58123456",
    "email": "thabo@example.ls",
    "siteName": "Maseru Mall Food Court",
    "routerName": "hAP-ax3-Maseru-Mall",
    "district": "Maseru",
    "accessMode": "Free Wi-Fi",
    "authenticatedAt": "2026-12-22T09:42:18.000Z"
  }
}
```

### Verifying `X-TConnect-Signature`

#### Node.js (Express)

```js
import crypto from 'crypto';

export function verifyTConnectWebhook(rawBodyBuffer, signatureHeader, webhookSecret) {
  if (!signatureHeader || !webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBodyBuffer)
    .digest('hex');
  const provided = String(signatureHeader).replace(/^sha256=/i, '').trim();
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(provided, 'utf8'));
}
```

#### Python (FastAPI / Flask)

```python
import hmac
import hashlib

def verify_tconnect_webhook(raw_body: bytes, signature_header: str, webhook_secret: str) -> bool:
    if not signature_header or not webhook_secret:
        return False
    provided = signature_header.replace("sha256=", "").strip()
    expected = hmac.new(
        webhook_secret.encode("utf-8"),
        raw_body,
        hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, provided)
```

---

## 5. Read-Only Partner Web Portal

External team members can view live leads and ad click metrics in any browser without writing code:

- **URL:** `https://hotspot.tconnect.co.ls/partner`
- **Credentials:** Issued individually by T-Connect Super Admin (email + password).
- **Capabilities (Strictly Read-Only):**
  - Search and filter authorized hotspot leads by hotspot/district and export CSV files.
  - Monitor real-time Ad Views, Ad Clicks, Click-Through Rate (`CTR%`), 14-day bar chart, and top-performing hotspot venues.
  - Review active policy permissions and recent real-time webhook delivery logs.
- **Session Security:** Partner portal sessions are held in browser memory only (cleared when closing/reloading the tab) and expire automatically after 8 hours.

---

## 6. Support & Credential Rotation

To request a new Partner Portal login, rotate your `tc_live_...` API key or `whsec_...` webhook secret, or adjust your hotspot/field scope, contact the T-Connect Operations Team.
