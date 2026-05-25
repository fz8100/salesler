# GitHub Actions Secrets Checklist

Go to: https://github.com/fz8100/salesler/settings/secrets/actions

Add ALL of the following as **Repository secrets**.

---

## ✅ Group 1 — AWS Credentials (salesler-deploy IAM user)

| Secret Name | Value |
|-------------|-------|
| `AWS_ACCESS_KEY_ID` | `REDACTED-AWS-ACCESS-KEY-ID` |
| `AWS_SECRET_ACCESS_KEY` | (see secure handoff below) |

---

## ✅ Group 2 — JWT Keypair (ES256)

| Secret Name | Value |
|-------------|-------|
| `JWT_PRIVATE_KEY` | (full PEM including BEGIN/END lines) |
| `JWT_PUBLIC_KEY` | (full PEM including BEGIN/END lines) |

Values were generated and displayed in terminal — copy from there.
Do NOT store in any file.

---

## ✅ Group 3 — Master Encryption Key (AES-256)

| Secret Name | Value |
|-------------|-------|
| `MASTER_ENCRYPTION_KEY` | `REDACTED-MASTER-ENCRYPTION-KEY` |

---

## ✅ Group 4 — VAPID Keys (Web Push)

| Secret Name | Value |
|-------------|-------|
| `VAPID_PUBLIC_KEY` | `BE7gTiu1pPcjcvNe2LPVUR4UO2NcWx_uOmNC48FuLw8rVZo54AsouwN0w6etVypvpjB6ZsKHRhXQPuggF81eu8g` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Same as above (used by frontend) |
| `VAPID_PRIVATE_KEY` | `REDACTED-VAPID-PRIVATE-KEY` |
| `VAPID_SUBJECT` | `mailto:fz8100@gmail.com` |

---

## ⏳ Group 5 — Third-Party API Keys (add when ready)

| Secret Name | Placeholder | Source |
|-------------|-------------|--------|
| `ANTHROPIC_API_KEY` | `sk-ant-PLACEHOLDER` | console.anthropic.com |
| `DODO_API_KEY` | `PLACEHOLDER` | dodopayments.com |
| `DODO_WEBHOOK_SECRET` | `PLACEHOLDER` | dodopayments.com |
| `DEEPGRAM_API_KEY` | `PLACEHOLDER` | console.deepgram.com |

---

## ⏳ Group 6 — Superadmin (add after Sprint 3 auth is built)

| Secret Name | Value |
|-------------|-------|
| `SUPERADMIN_USER_IDS` | (userId of fz8100@gmail.com — available after first signup in Sprint 3) |

---

## Notes

- Domain: salesler.com (subdomains: app.salesler.com, api.salesler.com, ws.salesler.com)
- AWS region: us-east-1
- DDB table naming: salesler-main-dev / salesler-main-prod
- AWS account: REDACTED-AWS-ACCOUNT-ID
