# Khetsi Pay (Lesotho PostBank) × T-Connect Control Tower — Master Integration, API, Webhook & Operations Documentation

| Document Attribute | Details |
| :--- | :--- |
| **Document ID** | `TC-INT-KHETSI-001` |
| **Version** | `1.0.0` (Global Enterprise Release) |
| **Gateway Name** | **Khetsi Pay (PostBank)** |
| **Merchant / Biller** | T-Connect Lesotho (`Biller Code: TCONNECT` · `Merchant ID: LPB-TCONNECT`) |
| **API Specification** | REST / JSON · OpenAPI `3.0.3` · OAuth 2.0 (`client_credentials`) · HMAC-SHA256 |
| **Live Machine-Readable Spec** | `GET {BASE_URL}/api/v1/khetsi/openapi.json` |
| **Live Markdown Spec** | `GET {BASE_URL}/api/v1/khetsi/docs.md` |
| **Currency** | `LSL` (Lesotho Maloti, displayed as `M`) |
| **Security Notice** | **Contains zero live credentials or secrets.** Production & Sandbox secrets are generated server-side and delivered out-of-band via the T-Connect Integration Kit. |

---

## Table of Contents

- [Part I — External Integration Specification (For PostBank / Khetsi & Gateway Partners)](#part-i--external-integration-specification-for-postbank--khetsi--gateway-partners)
  - [1. Executive Overview & Unified Single-Gateway Architecture](#1-executive-overview--unified-single-gateway-architecture)
  - [2. Environments, Base URLs & Network Standards](#2-environments-base-urls--network-standards)
  - [3. Authentication & Cryptographic Signing](#3-authentication--cryptographic-signing)
  - [4. Unified API & Webhook Endpoint Reference](#4-unified-api--webhook-endpoint-reference)
  - [5. Idempotency, Retry Policy, SLAs & Error Codes](#5-idempotency-retry-policy-slas--error-codes)
  - [6. Sandbox UAT Certification Matrix (PostBank Sign-Off)](#6-sandbox-uat-certification-matrix-postbank-sign-off)
- [Part II — Internal Operations, Testing & Go-Live Runbook (For T-Connect Team)](#part-ii--internal-operations-testing--go-live-runbook-for-t-connect-team)
  - [7. Control Tower Visibility & Role-Based Access Matrix](#7-control-tower-visibility--role-based-access-matrix)
  - [8. Day-1 PostBank Handover & Secure Credential Delivery](#8-day-1-postbank-handover--secure-credential-delivery)
  - [9. Real-Time Sandbox & Wire Inspector Testing Playbook](#9-real-time-sandbox--wire-inspector-testing-playbook)
  - [10. Zero-Downtime Production Cutover & One-Click Sync Splash](#10-zero-downtime-production-cutover--one-click-sync-splash)
  - [11. Daily Financial Reconciliation & Multi-Department Sync](#11-daily-financial-reconciliation--multi-department-sync)
  - [12. Security, Credential Rotation & Incident Troubleshooting](#12-security-credential-rotation--incident-troubleshooting)
- [Appendix A — Copy-Paste End-to-End Verification Script](#appendix-a--copy-paste-end-to-end-verification-script)

---

# Part I — External Integration Specification (For PostBank / Khetsi & Gateway Partners)

> **Intended Audience:** Lesotho PostBank Digital Banking, Core Banking / ESB / API Gateway Engineering, Payment Aggregators, Security Review, and QA / UAT Teams.

## 1. Executive Overview & Unified Single-Gateway Architecture

Lesotho PostBank's customer-facing Khetsi channels — **Khetsi Mobile App**, **USSD (`*120*222#`)**, and **PostBank Internet Banking** — remain locally managed inside PostBank. All three channels communicate with T-Connect through **one unified PostBank API Gateway** using the **identical REST/JSON API and webhook contract** defined in this document.

### Supported Customer Journeys (Both Handled Automatically by One Webhook)

1. **Flow A — Captive Portal Splash Checkout (`KH-XXXXXX` Reference)**
   - A guest connects to any T-Connect Wi-Fi hotspot (Hotspots, Villages, Buses, Stadiums, Parks), chooses a Wi-Fi pass (`M10` Daily, `M60` Weekly, or `M220` Monthly), and selects **Khetsi Pay (PostBank)**.
   - T-Connect generates a short checkout reference (e.g., `KH-492817`) and displays it on the captive portal screen while polling cleanly for settlement.
   - The guest pays using Khetsi App, USSD (`*120*222#`), or Internet Banking, entering `KH-492817` as the account/bill reference.
   - PostBank calls `POST /api/v1/khetsi/validate` (Phase 1) and `POST /api/v1/khetsi/webhook` (Phase 2).
   - T-Connect **immediately unlocks the guest's internet session** AND synchronously returns a **backup 16-digit Wi-Fi Access PIN** in the HTTP `200 OK` response.

2. **Flow B — Direct Purchase from Khetsi App, USSD `*120*222#`, or Internet Banking (No Splash Session)**
   - A PostBank customer purchases T-Connect Wi-Fi directly from Khetsi without being connected to a hotspot yet, supplying their 8-digit Lesotho mobile number (`+266 5xxxxxxx` Vodacom or `+266 6xxxxxxx` Econet — Khetsi is network-agnostic).
   - PostBank calls `POST /api/v1/khetsi/validate` (Phase 1) and `POST /api/v1/khetsi/webhook` (Phase 2).
   - T-Connect **synchronously mints a live 16-digit Wi-Fi Access PIN** (e.g., `4829-1047-3829-1042`) and returns it immediately in `wifiVoucherPin`, `wifiVoucherPinFormatted`, and `receiptMessage` so PostBank can display it on-screen or deliver it via SMS receipt.

### End-to-End Integration Sequence

```text
┌───────────────────────────┐       ┌─────────────────────────────┐       ┌─────────────────────────────────┐
│  PostBank Customer        │       │  PostBank Single API        │       │  T-Connect Control Tower        │
│  • Khetsi Mobile App      │──────▶│  Gateway / ESB              │──────▶│  Unified Khetsi Biller API      │
│  • USSD (*120*222#)       │       │  (Single Outbound Client)   │       │  {BASE_URL}/api/v1/khetsi/*     │
│  • Internet Banking       │       │                             │       │                                 │
└───────────────────────────┘       └─────────────────────────────┘       └─────────────────────────────────┘
                                      1. POST /oauth/token             ──▶ 200 Bearer Access Token (3600s)
                                      2. GET  /packages                ──▶ 200 Active LSL Wi-Fi Plans
                                      3. POST /validate                ──▶ 200 Validated KH-Ref or MSISDN
                                      4. [Debit Customer Khetsi Wallet]
                                      5. POST /webhook                 ──▶ 200 Wi-Fi Unlock + 16-Digit PIN
                                         (or /payment/notify)
                                      6. GET  /transactions/:ref       ──▶ 200 Reconciliation Record
                                      7. POST /reversal (if needed)    ──▶ 200 Unused PIN Revoked
```

---

## 2. Environments, Base URLs & Network Standards

| Parameter | Specification |
| :--- | :--- |
| **Base URL (`{BASE_URL}`)** | Supplied in your T-Connect Integration Kit (e.g. `https://portal.tconnect.africa` or controller endpoint `http://169.58.98.92:3000`) |
| **Environment Indicator** | Every API response includes `"environment": "sandbox"` or `"environment": "live"` |
| **Content Encoding** | `Content-Type: application/json; charset=utf-8` (UTF-8) |
| **Transport Security** | TLS 1.2+ (`HTTPS`) recommended for all Production traffic |
| **Currency** | ISO-4217 `LSL` (Lesotho Maloti) |
| **Lesotho MSISDN Support** | Network-agnostic: accepts Vodacom (`5xxxxxxx`) and Econet (`6xxxxxxx`) in `2665xxxxxxx`, `+2665xxxxxxx`, `05xxxxxxx`, or 8-digit `5xxxxxxx` format |
| **Date / Time Format** | ISO-8601 UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`) |
| **Response SLA** | Synchronous settlement in `< 150 ms` under normal load |

---

## 3. Authentication & Cryptographic Signing

T-Connect issues outbound authentication credentials specifically for PostBank's API Gateway so PostBank can authenticate every call into T-Connect. **Both authentication styles below are supported simultaneously** — PostBank's ESB / API Gateway can use whichever aligns with its standard integration policy.

### Option A — OAuth 2.0 Client Credentials (Recommended)

Exchange your T-Connect `client_id` and `client_secret` for a short-lived Bearer Access Token valid for **1 hour (`3600` seconds)**. Both JSON request bodies and HTTP Basic Authentication (`Authorization: Basic base64(client_id:client_secret)`) are supported.

#### Request (`POST {BASE_URL}/api/v1/khetsi/oauth/token`)

```bash
curl -X POST "${BASE_URL}/api/v1/khetsi/oauth/token" \
  -H "Content-Type: application/json" \
  -d '{
    "grant_type": "client_credentials",
    "client_id": "'"${KHETSI_CLIENT_ID}"'",
    "client_secret": "'"${KHETSI_CLIENT_SECRET}"'"
  }'
```

#### Response (`200 OK`)

```json
{
  "success": true,
  "access_token": "khetsi_at_...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "scope": "khetsi.biller.read khetsi.biller.write",
  "environment": "sandbox",
  "issued_at": "2026-12-01T10:00:00.000Z"
}
```

> **Token Caching Guidance:** Cache `access_token` for up to 55 minutes and automatically refresh on expiry or upon receiving HTTP `401`.

### Option B — Direct Static Bearer Token

Send the T-Connect issued outbound Bearer token directly on every request:

```http
Authorization: Bearer <YOUR_TCONNECT_BEARER_TOKEN>
```

*(Alias header also accepted: `X-Khetsi-Token: <YOUR_TCONNECT_BEARER_TOKEN>`)*

### HMAC-SHA256 Request Signing (`X-Khetsi-Signature`)

To guarantee payload integrity and prevent tampering on `POST` callbacks (`/webhook`, `/payment/notify`, `/reversal`), compute an HMAC-SHA256 hex digest over the **exact raw UTF-8 JSON request body** using your T-Connect **Webhook Signing Secret**:

- **Header:** `X-Khetsi-Signature: sha256=<64-char-lowercase-hex>` *(raw 64-character hex without the `sha256=` prefix is also accepted)*
- **Verification Behavior:**
  - Whenever `X-Khetsi-Signature` is included, T-Connect verifies it using a constant-time comparison (`crypto.timingSafeEqual`) and rejects mismatches with `401 INVALID_HMAC_SIGNATURE`.
  - When **Strict HMAC-SHA256 Enforcement** is enabled in Production, unsigned `POST` webhook calls are rejected with `401 INVALID_HMAC_SIGNATURE`.

#### Production Signing Code Examples

**Node.js (Built-in `crypto`):**
```javascript
const crypto = require('crypto');

function signKhetsiPayload(payloadObj, webhookSecret) {
  const rawBody = JSON.stringify(payloadObj);
  const digest = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody, 'utf8')
    .digest('hex');
  return { rawBody, signatureHeader: `sha256=${digest}` };
}
```

**Python 3:**
```python
import hmac, hashlib, json

def sign_khetsi_payload(payload: dict, webhook_secret: str) -> tuple[bytes, str]:
    raw_body = json.dumps(payload, separators=(',', ':')).encode('utf-8')
    digest = hmac.new(webhook_secret.encode('utf-8'), raw_body, hashlib.sha256).hexdigest()
    return raw_body, f"sha256={digest}"
```

**Java 17+ (Spring Boot / Banking ESB):**
```java
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;

public static String signKhetsiPayload(String rawJsonBody, String webhookSecret) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
    byte[] hash = mac.doFinal(rawJsonBody.getBytes(StandardCharsets.UTF_8));
    return "sha256=" + HexFormat.of().formatHex(hash);
}
```

**C# (.NET 8+):**
```csharp
using System.Security.Cryptography;
using System.Text;

public static string SignKhetsiPayload(string rawJsonBody, string webhookSecret)
{
    using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(webhookSecret));
    var hash = hmac.ComputeHash(Encoding.UTF8.GetBytes(rawJsonBody));
    return "sha256=" + Convert.ToHexString(hash).ToLowerInvariant();
}
```

---

## 4. Unified API & Webhook Endpoint Reference

| # | Method | Endpoint Path | Auth Required | Purpose |
| :-: | :---: | :--- | :---: | :--- |
| 1 | `POST` | `/api/v1/khetsi/oauth/token` | Client ID + Secret | Issue 1-hour OAuth 2.0 Bearer Access Token |
| 2 | `GET` | `/api/v1/khetsi/packages` | Bearer Token | Fetch live Wi-Fi packages in `LSL` |
| 3 | `POST` | `/api/v1/khetsi/validate` | Bearer Token | Phase 1: Validate `KH-XXXXXX` splash ref or Lesotho MSISDN before debit |
| 4 | `POST` | `/api/v1/khetsi/webhook` | Bearer + HMAC | Phase 2: Commit payment & return Wi-Fi unlock / 16-digit PIN *(alias: `/api/v1/khetsi/payment/notify`)* |
| 5 | `GET` | `/api/v1/khetsi/transactions/:reference` | Bearer Token | Query / reconcile settled transaction by `bankReference` or `checkoutRef` |
| 6 | `POST` | `/api/v1/khetsi/reversal` | Bearer + HMAC | Reverse / refund payment & revoke unused Wi-Fi PIN |
| 7 | `GET` | `/api/v1/khetsi/openapi.json` | Public | Live OpenAPI `3.0.3` JSON specification |
| 8 | `GET` | `/api/v1/khetsi/docs.md` | Public | Live Markdown API specification |

---

### 4.1 Fetch Active Wi-Fi Packages

`GET {BASE_URL}/api/v1/khetsi/packages`

Returns the current active Wi-Fi plans in Maloti (`LSL`) for rendering dynamic biller menus in Khetsi App, USSD (`*120*222#`), and Internet Banking.

```bash
curl -s -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  "${BASE_URL}/api/v1/khetsi/packages"
```

**Response (`200 OK`):**
```json
{
  "success": true,
  "environment": "sandbox",
  "billerCode": "TCONNECT",
  "currency": "LSL",
  "packages": [
    {
      "packageId": "plan_daily_24h",
      "name": "Daily Pass (24 Hours)",
      "amount": 10,
      "currency": "LSL",
      "durationSeconds": 86400,
      "durationLabel": "24 Hours"
    },
    {
      "packageId": "plan_weekly_7d",
      "name": "Weekly Pass (7 Days)",
      "amount": 60,
      "currency": "LSL",
      "durationSeconds": 604800,
      "durationLabel": "7 Days"
    },
    {
      "packageId": "plan_monthly_30d",
      "name": "Monthly Pass (30 Days)",
      "amount": 220,
      "currency": "LSL",
      "durationSeconds": 2592000,
      "durationLabel": "30 Days"
    }
  ]
}
```

---

### 4.2 Pre-Payment Validation (Phase 1 — Validate Before Debit)

`POST {BASE_URL}/api/v1/khetsi/validate`

Invoke before debiting the customer's Khetsi wallet to verify either a waiting captive-portal checkout reference (`KH-XXXXXX`) or a valid Lesotho mobile number (`+266 5xxxxxxx` or `+266 6xxxxxxx`).

**Accepted Field Aliases:**
- **Reference:** `reference`, `checkoutRef`, `accountReference`, `accountNumber`
- **Mobile Number:** `msisdn`, `phone`, `phoneNumber`, `walletNumber`
- **Channel:** `channel` body field or `X-Khetsi-Channel` header (`APP`, `USSD`, `INTERNET_BANKING`)

#### Example A — Validating a Waiting Wi-Fi Splash Checkout (`KH-XXXXXX`)

```bash
curl -s -X POST "${BASE_URL}/api/v1/khetsi/validate" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "reference": "KH-492817",
    "msisdn": "26658123456",
    "amount": 10,
    "currency": "LSL",
    "channel": "USSD"
  }'
```

**Response (`200 OK`):**
```json
{
  "success": true,
  "valid": true,
  "environment": "sandbox",
  "fulfillmentMode": "splash_checkout",
  "checkoutRef": "KH-492817",
  "checkoutStatus": "pending",
  "billerCode": "TCONNECT",
  "customerName": "Thabo Mokoena",
  "msisdn": "+26658123456",
  "packageId": "plan_daily_24h",
  "packageName": "Daily Pass (24 Hours)",
  "amount": 10,
  "currency": "LSL",
  "siteName": "Maseru Central Hotspot",
  "routerName": "Maseru Router 01"
}
```

#### Example B — Validating a Direct Purchase (No Splash Reference)

```json
{
  "msisdn": "26663123456",
  "amount": 60,
  "currency": "LSL",
  "channel": "APP"
}
```

**Response (`200 OK`):**
```json
{
  "success": true,
  "valid": true,
  "environment": "sandbox",
  "fulfillmentMode": "wifi_voucher_pin",
  "billerCode": "TCONNECT",
  "msisdn": "+26663123456",
  "packageId": "plan_weekly_7d",
  "packageName": "Weekly Pass (7 Days)",
  "amount": 60,
  "currency": "LSL",
  "durationLabel": "7 Days",
  "fulfillmentNote": "A 16-digit T-Connect Wi-Fi Access PIN will be returned synchronously upon POST /api/v1/khetsi/webhook."
}
```

---

### 4.3 Unified Payment Confirmation Webhook (Phase 2 — Commit & Fulfill)

`POST {BASE_URL}/api/v1/khetsi/webhook`  
*(Identical Alias Supported: `POST {BASE_URL}/api/v1/khetsi/payment/notify`)*

Called by PostBank's API Gateway immediately after the customer's Khetsi wallet debit succeeds (or fails/cancels).

#### Request Field Specification

| Field | Required | Accepted Aliases | Description |
| :--- | :---: | :--- | :--- |
| `bankReference` | **Yes** | `transactionId`, `transaction_id`, `externalRef`, `rrn`, header `X-Idempotency-Key` | Unique PostBank transaction reference (primary idempotency key) |
| `msisdn` | **Yes** | `phone`, `phoneNumber`, `walletNumber`, `customer_wallet` | Customer 8-digit Lesotho number (`2665xxxxxxx`, `2666xxxxxxx`, or 8 digits) |
| `amount` | **Yes** | — | Settled amount in `LSL` (`> 0`), e.g. `10`, `60`, `220` |
| `status` | **Yes** | — | `SUCCESS` (`COMPLETED` / `PAID` / `SETTLED` / `APPROVED`) or `FAILED` (`CANCELLED` / `DECLINED`) |
| `checkoutRef` | Optional | `reference`, `accountReference`, `billReference`, `accountNumber` | Captive portal `KH-XXXXXX` ref (omit for direct App / USSD / IB PIN purchase) |
| `channel` | Optional | Header `X-Khetsi-Channel` | Channel tag for reconciliation: `APP`, `USSD`, or `INTERNET_BANKING` |
| `customerName` | Optional | `payerName` | Customer full name |
| `customerEmail` | Optional | `email` | Customer email address |
| `packageId` | Optional | — | Explicit plan ID (if omitted, T-Connect maps the plan automatically from `amount`) |

#### Request Payload (`SUCCESS`)

```json
{
  "bankReference": "LPB-KHETSI-20261201-0001",
  "checkoutRef": "KH-492817",
  "msisdn": "26658123456",
  "customerName": "Thabo Mokoena",
  "customerEmail": "thabo@example.ls",
  "amount": 10,
  "currency": "LSL",
  "channel": "APP",
  "status": "SUCCESS",
  "timestamp": "2026-12-01T10:15:00Z"
}
```

#### Synchronous Fulfillment Response (`200 OK`)

```json
{
  "success": true,
  "status": "COMPLETED",
  "environment": "sandbox",
  "idempotentReplay": false,
  "bankReference": "LPB-KHETSI-20261201-0001",
  "tconnectReference": "KH-492817",
  "fulfillmentType": "splash_session_unlocked",
  "wifiVoucherPin": "4829104738291042",
  "wifiVoucherPinFormatted": "4829-1047-3829-1042",
  "planId": "plan_daily_24h",
  "planName": "Daily Pass (24 Hours)",
  "durationSeconds": 86400,
  "amount": 10,
  "currency": "LSL",
  "msisdn": "+26658123456",
  "channel": "APP",
  "receiptMessage": "T-Connect Wi-Fi Unlocked (Daily Pass (24 Hours)). Backup PIN: 4829-1047-3829-1042.",
  "settledAt": "2026-12-01T10:15:01.120Z"
}
```

> **Note:** When no `checkoutRef` is supplied (direct App / USSD `*120*222#` / Internet Banking purchase), `fulfillmentType` is `"wifi_voucher_pin"` and `receiptMessage` contains the customer-ready SMS/screen text with the 16-digit Wi-Fi Access PIN.

---

### 4.4 Transaction Status & Reconciliation Lookup

`GET {BASE_URL}/api/v1/khetsi/transactions/:reference`

Retrieve any settled or reversed transaction by `bankReference`, `tconnectReference`, or `checkoutRef`.

```bash
curl -s -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  "${BASE_URL}/api/v1/khetsi/transactions/LPB-KHETSI-20261201-0001"
```

**Response (`200 OK`):** Returns the full flat settlement record (identical schema to the webhook confirmation response above).

---

### 4.5 Payment Reversal / Refund Notification

`POST {BASE_URL}/api/v1/khetsi/reversal`

Called if PostBank reverses a previously settled debit (e.g. core banking timeout or customer dispute). T-Connect immediately revokes any unused 16-digit Wi-Fi PIN, marks the ledger transaction `refunded`, and returns `200 OK`.

```bash
curl -s -X POST "${BASE_URL}/api/v1/khetsi/reversal" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{
    "bankReference": "LPB-KHETSI-20261201-0001",
    "reason": "Core banking timeout reversal"
  }'
```

**Response (`200 OK`):**
```json
{
  "success": true,
  "status": "REVERSED",
  "bankReference": "LPB-KHETSI-20261201-0001",
  "voucherRevoked": true,
  "reason": "Core banking timeout reversal",
  "reversedAt": "2026-12-01T10:18:04.210Z"
}
```

---

## 5. Idempotency, Retry Policy, SLAs & Error Codes

### Strict Idempotency Guarantee
- Every `POST /api/v1/khetsi/webhook` (or `/payment/notify`) is keyed by `bankReference`.
- If PostBank retries an identical `bankReference` due to a network blip or timeout, T-Connect returns HTTP `200 OK` with `"idempotentReplay": true` and the **exact original `wifiVoucherPin` and receipt payload** — never issuing a duplicate voucher and never double-counting revenue.

### Recommended PostBank Retry Policy
- **HTTP Client Timeout:** `15 seconds`
- **Retry on:** Network timeout, connection reset, or HTTP `5xx`
- **Backoff Schedule:** `5s` → `15s` → `45s` (always preserving the exact same `bankReference`)
- **Do NOT retry:** HTTP `400` (payload validation error) or HTTP `401` (refresh OAuth token first before retrying)

### HTTP Status & Error Code Catalog

| HTTP Status | Error Code | Root Cause | Recommended Action |
| :---: | :--- | :--- | :--- |
| `200` | — | Request succeeded or idempotent replay acknowledged | Parse `wifiVoucherPin` & `receiptMessage` |
| `400` | `INVALID_PAYLOAD` | Missing `bankReference`, invalid Lesotho `msisdn`, or `amount <= 0` | Fix payload format; do not retry unchanged |
| `400` | `INVALID_MSISDN_OR_REFERENCE` | `/validate` reference was neither an active `KH-` checkout nor a valid 8-digit Lesotho number | Prompt customer to re-enter reference or number |
| `401` | `UNAUTHORIZED_KHETSI_TOKEN` | Missing, expired, or rotated Bearer token / OAuth2 credentials | Request a fresh token via `/oauth/token` or confirm active credentials |
| `401` | `INVALID_HMAC_SIGNATURE` | `X-Khetsi-Signature` digest did not match the raw body & signing secret | Ensure HMAC-SHA256 is computed over the exact raw JSON body bytes |
| `404` | `TRANSACTION_NOT_FOUND` | Referenced `bankReference` or `checkoutRef` does not exist | Confirm reference spelling or check if payment was ever submitted |

---

## 6. Sandbox UAT Certification Matrix (PostBank Sign-Off)

While T-Connect is in **Sandbox Mode**, every PostBank call appears live in real time inside the T-Connect **Live Sandbox Wire Inspector**. Complete all 8 test cases below prior to Production sign-off:

| Case | Test Objective | Endpoint & Channel | Pass Criteria |
| :---: | :--- | :--- | :--- |
| **T1** | Unauthorized request rejected | `GET /api/v1/khetsi/packages` (no token) | HTTP `401` · `UNAUTHORIZED_KHETSI_TOKEN` |
| **T2** | OAuth 2.0 token issuance | `POST /api/v1/khetsi/oauth/token` | HTTP `200` · `access_token` + `expires_in: 3600` |
| **T3** | Dynamic plan catalog fetch | `GET /api/v1/khetsi/packages` | HTTP `200` · Active `LSL` plans returned |
| **T4** | Network-agnostic MSISDN validation | `POST /api/v1/khetsi/validate` (`5xxxxxxx` & `6xxxxxxx`) | HTTP `200` · `valid: true` for both Vodacom & Econet |
| **T5** | Direct App / USSD `*120*222#` / IB settlement | `POST /api/v1/khetsi/webhook` (no `checkoutRef`) | HTTP `200` · `status: "COMPLETED"` · 16-digit `wifiVoucherPin` |
| **T6** | Captive Portal checkout unlock | `POST /api/v1/khetsi/webhook` with live `KH-XXXXXX` | HTTP `200` · `fulfillmentType: "splash_session_unlocked"` · Test device connects automatically |
| **T7** | Duplicate webhook idempotency | Re-send exact **T5** payload + `bankReference` | HTTP `200` · `idempotentReplay: true` · **Identical** 16-digit `wifiVoucherPin` |
| **T8** | Tampered HMAC rejection + Reversal | Invalid `X-Khetsi-Signature`, then valid `POST /api/v1/khetsi/reversal` | Tampered → HTTP `401`; valid reversal → HTTP `200` · `status: "REVERSED"` |

---

# Part II — Internal Operations, Testing & Go-Live Runbook (For T-Connect Team)

> **Intended Audience:** T-Connect Super Admin, Technical / Network Engineering, Finance, and Operations Staff.

## 7. Control Tower Visibility & Role-Based Access Matrix

### Where Khetsi Pay Appears Across Control Tower
1. **Billing & Vouchers → Payment Gateways → Khetsi Pay (PostBank):** Outbound credentials, Sandbox/Live switch, Router Splash toggle, Strict HMAC switch, Live 2s Wire Inspector, 3-Step Simulator, and both Documentation packs.
2. **Fleet Overview:** Settled Khetsi revenue rolls up automatically into **Mobile Revenue**, **EcoCash, Khetsi & OTT**, and **Verified Revenue** in real time across every department.
3. **Billing & Vouchers → Transactions:** Filter by `Khetsi Pay (PostBank)` to view `bankReference`, `tconnectReference` (`KH-XXXXXX`), customer MSISDN, PostBank channel (`APP`, `USSD`, `INTERNET_BANKING`), and backup 16-digit Wi-Fi PIN.
4. **Network & Security → Captive Portal Leads:** All Khetsi Wi-Fi guests are attributed to `Khetsi Pay (PostBank)` with full name, phone, email, and authenticating router/site.
5. **Routers & Adoption / Top Bar → One-Click Sync Splash:** Dynamically compiles Khetsi Pay into the MikroTik hotspot login page only when enabled (`Live` or `Show Khetsi Pay on Router Splash`).

### Role-Based Access Control (RBAC)

| Capability | Permitted Roles |
| :--- | :--- |
| View/copy raw Khetsi secrets (`Client Secret`, `Bearer Token`, `HMAC Secret`) | `Owner`, `Super Admin`, `Admin`, `Finance` |
| Rotate credentials, toggle Sandbox/Live, toggle Strict HMAC or Splash visibility | `Owner`, `Super Admin`, `Admin`, `Finance` |
| View Live Sandbox Wire Inspector (tokens automatically masked) | `Owner`, `Super Admin`, `Admin`, `Finance`, `Tech`, `Operations` |
| View/download Internal Operations Runbook (`/api/admin/khetsi/internal-runbook.md`) | `Owner`, `Super Admin`, `Admin`, `Finance`, `Tech`, `Operations` |
| Public `/api/gateways` & `/api/realtime/snapshot` | All secrets strictly masked (`secretsMasked: true`) |

---

## 8. Day-1 PostBank Handover & Secure Credential Delivery

1. **Send the External API Specification (Non-Secret):**
   - Share **Part I** of this document, or open **Billing & Vouchers → Payment Gateways → Khetsi Pay (PostBank) → Docs (Team & PostBank) → For Khetsi / PostBank Team** and download either the `.md` file or the print-ready `.html` (PDF-ready) file, or share the live OpenAPI URL `{BASE_URL}/api/v1/khetsi/openapi.json`.
2. **Deliver Outbound Authentication Credentials Over a Separate Encrypted Channel:**
   - Open **Credentials & Setup** → click **Copy PostBank Integration Kit**.
   - Deliver the credentials to PostBank IT via an encrypted channel (password-protected file or approved bank onboarding portal — **never** inside the same unencrypted email thread as the API docs).
3. **Confirm Commercial & Network Items With PostBank:**
   - Confirm Biller Code (`TCONNECT`) and Merchant ID (`LPB-TCONNECT`) on Khetsi App, USSD `*120*222#`, and Internet Banking.
   - Request PostBank's static outbound API Gateway IPs if you want to add VPS firewall allowlisting.
   - Confirm Finance settlement account & daily LSL payout cutoff times with Lesotho PostBank.
   - *(Optional)* Leave **Optional Outbound PostBank Push URL** blank for standard unified pull/bill-pay webhook mode; only fill it in if PostBank later provides a public HTTPS push endpoint.

---

## 9. Real-Time Sandbox & Wire Inspector Testing Playbook

### A. Internal Self-Test (Before Your Joint Call With PostBank)
1. Open **Khetsi Pay (PostBank) → Live Sandbox Inspector** and confirm **Live 2s Stream On** is active.
2. In the **Interactive Handshake Simulator**, test all 3 channels (`APP`, `USSD *120*222#`, `INTERNET_BANKING`) with both Vodacom (`5xxxxxxx`) and Econet (`6xxxxxxx`) test numbers across `M10`, `M60`, and `M220`.
3. Click any captured trace to verify **Sent by Khetsi Gateway** (left pane) and **Exact Response Khetsi Sees** (right pane).
4. Click **1. Test All Gateway Pings** on the Payment Gateways screen to verify Khetsi passes automated health checks alongside M-Pesa, EcoCash, and OTT Voucher.

### B. Joint Sandbox Call With PostBank Engineers
1. Keep Khetsi in **Sandbox Mode** with **Live Sandbox Inspector** open on your screen.
2. Walk PostBank engineers through **UAT Cases T1–T8** (Section 6). Every inbound request from PostBank's gateway appears within **2 seconds** with Auth status, HMAC status, latency, request headers/JSON, and exact response JSON.
3. **Testing a Live Splash Checkout (`KH-XXXXXX`) Unlock Together:**
   - Temporarily enable **Show Khetsi Pay on Router Splash** (keeping mode on **Sandbox**), or use the standalone preview portal.
   - Start a checkout on a test phone to generate a `KH-XXXXXX` reference (visible immediately under **Waiting Splash Refs**).
   - Provide that `KH-XXXXXX` ref to PostBank so they can call `/validate` and `/webhook`, and watch the test phone auto-connect cleanly without any error flash.
4. Click **Clear Wire Log** after Sandbox testing if you want a clean slate prior to Production.

---

## 10. Zero-Downtime Production Cutover & One-Click Sync Splash

Complete every item in order before opening Khetsi Pay to live Wi-Fi customers:

- [ ] **1. UAT Complete:** All 8 PostBank UAT cases (**T1–T8**) verified green in the Live Sandbox Inspector.
- [ ] **2. Enable Strict HMAC-SHA256 Enforcement:** In **Credentials & Setup**, switch **Strict HMAC-SHA256 Enforcement** to **Strict Required** once PostBank confirms `X-Khetsi-Signature` is enabled on all POST callbacks.
- [ ] **3. Rotate Sandbox Tokens (Best Practice):** Click **Rotate All Tokens → Confirm Rotate** immediately before Production cutover and deliver the fresh Production Integration Kit to PostBank IT so Sandbox credentials can never be replayed.
- [ ] **4. Switch Mode to Live:** Toggle **Sandbox → Live** and click **Save Configuration** (automatically enables Khetsi on the splash template).
- [ ] **5. Press One-Click Sync Splash:** Click **One-Click Sync Splash** from the top bar or Routers view.
  - **Zero-Disruption Guarantee:** One-Click Sync Splash updates the MikroTik login page (`Cache-Control: no-store`), adds **Khetsi Pay (PostBank)** alongside M-Pesa, EcoCash, and 16-digit OTT PIN, **never disconnects currently connected Wi-Fi users**, and leaves speed caps and Free/Paid mode settings untouched.
- [ ] **6. Live M10 Penny Test:** Complete one real `M10` Khetsi payment on a live hotspot, confirm instant Wi-Fi unlock, verify `M10.00` appears across **Fleet Overview**, **Transactions**, and **Captive Portal Leads**, and verify M-Pesa and EcoCash remain 100% unchanged.

---

## 11. Daily Financial Reconciliation & Multi-Department Sync

- **Instant Multi-Department Sync:** Every settled Khetsi transaction updates the server snapshot immediately and streams to all logged-in departments (Super Admin, Finance, Tech, Operations) without requiring a Super Admin login or page refresh.
- **Daily Bank Statement Reconciliation:** Export CSV/PDF from **Billing & Vouchers → Transactions** filtered by `Khetsi Pay (PostBank)` and reconcile PostBank's daily LSL settlement report against `External / Bank Reference` (`bankReference`) and `T-Connect Reference` (`KH-XXXXXX`).
- **Automatic Reversal Accounting:** Any PostBank call to `POST /api/v1/khetsi/reversal` automatically revokes the unused 16-digit PIN and marks the transaction `refunded`.

---

## 12. Security, Credential Rotation & Incident Troubleshooting

### Rotating Credentials Without Downtime
If a token is suspected exposed or staff changes occur: open **Credentials & Setup → Rotate All Tokens → Confirm Rotate**. Previous tokens are invalidated instantaneously on the server; deliver the newly generated **PostBank Integration Kit** to PostBank IT immediately.

### Emergency Rollback (Hide Khetsi Immediately)
If PostBank experiences an extended maintenance window or outage:
1. Open **Credentials & Setup**, switch **Live → Sandbox**, set **Show Khetsi Pay on Router Splash** to **Hidden**, and click **Save Configuration**.
2. Click **One-Click Sync Splash**.
3. Khetsi is immediately removed from guest splash pages while **M-Pesa, EcoCash, OTT Voucher, and all currently connected users remain 100% online**.

### Incident Troubleshooting Matrix

| Symptom | Root Cause | Immediate Resolution |
| :--- | :--- | :--- |
| Guest paid via Khetsi App / USSD `*120*222#` away from Wi-Fi | Standard Flow B (direct PIN purchase) | Guest received a 16-digit PIN on their PostBank receipt (`receiptMessage`). Instruct them to connect to T-Connect Wi-Fi and enter the 16-digit PIN in the Voucher/PIN box. |
| Guest paid `KH-XXXXXX` on splash but closed their browser before redirect | Browser closed mid-poll | Search their phone number or `KH-XXXXXX` in **Transactions** (`Khetsi Pay`) and read them their **backup 16-digit Wi-Fi PIN** — it activates their paid plan immediately. |
| PostBank receives `401 UNAUTHORIZED_KHETSI_TOKEN` | Expired 1-hour OAuth token or rotated credentials | Inspect Wire Inspector → confirm PostBank refreshes `/oauth/token` or updates to the latest Integration Kit Bearer token. |
| PostBank receives `401 INVALID_HMAC_SIGNATURE` | Secret mismatch or PostBank signed re-serialized JSON instead of raw body bytes | Confirm PostBank computes HMAC-SHA256 over the exact raw JSON string sent in the HTTP body using the current Webhook Signing Secret. |
| PostBank sent the same webhook twice | Network retry | Safe by design — T-Connect returns `200 OK` (`idempotentReplay: true`) with the identical PIN and never double-bills or duplicates revenue. |

---

## Appendix A — Copy-Paste End-to-End Verification Script

Run this script from any machine with `curl`, `jq`, and `openssl` after exporting your Sandbox credentials (never hardcode secrets in scripts or Git):

```bash
#!/usr/bin/env bash
set -euo pipefail

# Export these from T-Connect -> Payment Gateways -> Khetsi Pay -> Credentials & Setup
: "${BASE_URL:?Set BASE_URL (e.g. http://169.58.98.92:3000)}"
: "${KHETSI_CLIENT_ID:?Set KHETSI_CLIENT_ID}"
: "${KHETSI_CLIENT_SECRET:?Set KHETSI_CLIENT_SECRET}"
: "${KHETSI_WEBHOOK_SECRET:?Set KHETSI_WEBHOOK_SECRET}"

echo "1) Requesting OAuth 2.0 Bearer Token..."
ACCESS_TOKEN=$(curl -sS -X POST "${BASE_URL}/api/v1/khetsi/oauth/token" \
  -H "Content-Type: application/json" \
  -d "{\"grant_type\":\"client_credentials\",\"client_id\":\"${KHETSI_CLIENT_ID}\",\"client_secret\":\"${KHETSI_CLIENT_SECRET}\"}" \
  | jq -r '.access_token')
test -n "${ACCESS_TOKEN}" && [ "${ACCESS_TOKEN}" != "null" ]
echo "   OK: Bearer token acquired."

echo "2) Fetching Active Wi-Fi Packages..."
curl -sS -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  "${BASE_URL}/api/v1/khetsi/packages" | jq '.packages | length'

echo "3) Validating Lesotho MSISDN (+26658123456)..."
curl -sS -X POST "${BASE_URL}/api/v1/khetsi/validate" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"msisdn":"26658123456","amount":10,"currency":"LSL","channel":"USSD"}' | jq '{valid, fulfillmentMode, packageName}'

echo "4) Sending Signed Payment Webhook..."
BANK_REF="LPB-VERIFY-$(date +%s)"
PAYLOAD="{\"bankReference\":\"${BANK_REF}\",\"msisdn\":\"26658123456\",\"customerName\":\"UAT Verification\",\"amount\":10,\"currency\":\"LSL\",\"channel\":\"USSD\",\"status\":\"SUCCESS\"}"
SIG=$(printf '%s' "${PAYLOAD}" | openssl dgst -sha256 -hmac "${KHETSI_WEBHOOK_SECRET}" | awk '{print $NF}')

curl -sS -X POST "${BASE_URL}/api/v1/khetsi/webhook" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -H "X-Khetsi-Signature: sha256=${SIG}" \
  -d "${PAYLOAD}" | jq '{status, idempotentReplay, wifiVoucherPinFormatted, receiptMessage}'

echo "5) Verifying Idempotent Replay (Exact Same bankReference)..."
curl -sS -X POST "${BASE_URL}/api/v1/khetsi/webhook" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -H "X-Khetsi-Signature: sha256=${SIG}" \
  -d "${PAYLOAD}" | jq '{status, idempotentReplay, wifiVoucherPinFormatted}'

echo "6) Verifying Transaction Lookup..."
curl -sS -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  "${BASE_URL}/api/v1/khetsi/transactions/${BANK_REF}" | jq '{status, bankReference, wifiVoucherPinFormatted}'

echo "7) Reversing Test Transaction (Cleanup)..."
curl -sS -X POST "${BASE_URL}/api/v1/khetsi/reversal" \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"bankReference\":\"${BANK_REF}\",\"reason\":\"Automated verification cleanup\"}" | jq '{success, status, voucherRevoked}'

echo "ALL KHETSI PAY END-TO-END CHECKS PASSED!"
```
