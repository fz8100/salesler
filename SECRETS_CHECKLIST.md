# GitHub Actions Secrets Checklist

Go to: https://github.com/fz8100/salesler/settings/secrets/actions

> **Never put secret values in this file or anywhere in the repo.** This checklist lists secret *names* only; values live in GitHub Actions secrets and local, git-ignored `.env` files.

Add ALL of the following as **Repository secrets**.

---

## ✅ Group 1 — AWS Credentials (salesler-deploy IAM user)

| Secret Name | Value |
|-------------|-------|
| `AWS_ACCESS_KEY_ID` | (stored in GitHub secrets — never commit) |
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
| `MASTER_ENCRYPTION_KEY` | (stored in GitHub secrets — never commit) |

---

## ✅ Group 4 — VAPID Keys (Web Push)

| Secret Name | Value |
|-------------|-------|
| `VAPID_PUBLIC_KEY` | (public key; see backend .env) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Same as above (used by frontend) |
| `VAPID_PRIVATE_KEY` | (stored in GitHub secrets — never commit) |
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
- AWS account: (see AWS console)
