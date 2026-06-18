# End-to-End Salesler Codebase Audit Report

**Date:** 2026-06-13
**Scope:** Full codebase review against `features.md` and feature specifications to identify gaps, incomplete implementations, and blockers.
**Status:** This document tracks the remaining missing features and required fixes. 

---

## Executive Summary

While the core functionality of Salesler (login, deal tracking, email classification, proposal generation) is functional, the application suffers from numerous incomplete feature implementations. Many features are fully functional on the backend but completely lack the necessary frontend UI, while others are "mocked" or partially implemented. The most critical gap is the Chrome Extension, which diverges completely from the original spec.

---

## 1. Pipeline & Deal Management

The core CRM functionality is mostly present, but advanced views and bulk operations are missing.

### 🔴 Missing Features & Gaps
- **Table View:** The `TableView.tsx` component is completely missing. Only Kanban and List views exist (`frontend/src/app/(app)/pipeline`).
- **Advanced Filtering UI:** The pipeline lacks UI for filtering by stage (multi-select), owner, value ranges, and date ranges. Only basic search is implemented.
- **Bulk Operations:** Missing bulk select checkboxes and the floating action toolbar for bulk moving stages, assigning owners, or bulk deleting deals.
- **Deal Snoozing UI:** The backend endpoints for snoozing exist, but there is no "Snooze" button or date picker UI on the deal card or detail page.
- **CSV Export:** Deal export functionality is missing from both the frontend UI and backend endpoints.

---

## 2. AI & Smart Features

Salesler's key differentiators (AI features) have significant implementation gaps, particularly on the frontend.

### 🔴 Missing Features & Gaps
- **Needs Attention & Reminders UI:** The backend fully implements scoring algorithms for "Needs Attention" and generates "Smart Reminders" (`dashboard.service.ts`). However, **there are no frontend panels** to display this data. The AI's work is currently invisible to the user.
- **Brief Email Delivery:** The AI Daily Brief is generated but is never delivered via email as specified. 
- **Model Discrepancies:** AI Follow-up drafts incorrectly use `claude-haiku-4-5-20250514` instead of the more capable `claude-sonnet-4-20250514`.
- **Multi-thread Deal Matching:** Email classification creates a new deal for every classified email. It does not group emails from the same project/topic into a single deal, leading to duplicates.
- **Classification Threshold:** The auto-pipeline creation confidence threshold is set to `0.7` in the code, whereas the spec requires `0.8`, resulting in more false positives.
- **Free Tier UX:** When a Free tier user hits their AI quota (e.g., for follow-up drafts), they receive a generic 402 error instead of a pre-emptive upgrade modal.

---

## 3. Inbox & Multi-Channel Conversations

The inbox currently only supports email and is missing crucial management features.

### 🔴 Missing Features & Gaps
- **Gmail OAuth:** The application only supports Gmail via App Passwords (`imapflow`). The OAuth flow has not been implemented.
- **Channel Filters & Badges:** The inbox lacks UI filters for different channels (LinkedIn, WhatsApp). 
- **Conversation Management Endpoints:** Endpoints to Archive, Snooze, and Unlink Deals from conversations are missing.
- **Bidirectional Sync:** Marking an email as read in Salesler does not sync the `\Seen` flag back to Gmail.
- **Attachments:** Email attachments are entirely ignored. They are not extracted, saved to S3, or displayed in the UI.

---

## 4. Proposals & E-Signature

The proposal engine works but lacks the tooling for reusability and detailed analytics.

### 🔴 Missing Features & Gaps
- **Proposal Templates:** The template repository and management UI do not exist. Users cannot save or reuse proposal structures.
- **Signature Storage:** Signatures are currently stored as base64 strings directly in DynamoDB, bloating the database records. They should be stored in S3 with KMS encryption.
- **Public Viewer Analytics:** The public proposal viewer lacks scroll-depth tracking and bot filtering, leading to inflated and less detailed analytics.
- **PDF Export:** There is no functionality to export a proposal to a PDF document.
- **Real-time Notifications:** The `proposal.signed` WebSocket event is not listened to by the frontend, so users are not notified in real-time when a proposal is accepted.

---

## 5. Voice Memos

Voice recording works but lacks basic user controls.

### 🔴 Missing Features & Gaps
- **Pause/Resume:** The `VoiceRecorder.tsx` lacks pause and resume functionality.
- **Visual Waveform:** No audio waveform visualization is provided during recording.
- **Playback Controls:** Missing playback speed controls (1x, 1.5x, 2x).
- **Audio Download:** Users cannot download the original MP3/WebM audio file.
- **S3 Lifecycle Policy:** There is no lifecycle policy to automatically delete old voice memos from S3, leading to unbounded storage costs.

---

## 6. Chrome Extension

The Chrome extension is in a state of **Critical Failure** relative to the original spec. 

### 🔴 Missing Features & Gaps
- **Fundamental Architecture Drift:** The spec calls for a passive DM capture tool for Twitter (X) and LinkedIn messaging. The actual implementation is a LinkedIn profile scraper and Gmail scraper.
- **Twitter (X) Support:** Completely missing. No permissions or content scripts exist for x.com.
- **LinkedIn DM Support:** The extension scrapes LinkedIn *profiles*, not the *messaging* interface. 
- **Backend Ingestion:** There is no dedicated `/extension/ingest` endpoint. The extension directly calls `/contacts` and `/deals` using manual API keys instead of an extension-specific auth token exchange.
- **Sync Controls:** The popup UI lacks the required conversation list and per-conversation sync toggles.

---

## 7. Infrastructure & Security

### 🔴 Missing Features & Gaps
- **WebSocket Stale Connections:** DynamoDB TTL is not enabled via Infrastructure as Code (IaC). Stale WebSocket connections are never deleted, which will eventually degrade broadcast performance.
- **Missing KMS Encryption:** Integration credentials (like Gmail app passwords) are encrypted using a local AES key rather than AWS KMS.
- **REST Method Inconsistencies:** Disconnecting the Gmail integration incorrectly uses a `POST` request on both the frontend and backend, violating the spec's `DELETE` requirement.

---

## Recommended Fix Sequence

To ensure the product is end-to-end complete, tackle the gaps in the following order:

1. **Surface Invisible AI Features:** Build the frontend panels for "Needs Attention" and "Smart Reminders" so the existing backend logic is actually usable.
2. **Complete the Chrome Extension:** Rewrite the Chrome extension to scrape DMs rather than profiles, and build the dedicated backend ingestion pipeline.
3. **Pipeline Parity:** Build the Table View and Advanced Filters for the deals pipeline.
4. **Inbox & Integrations:** Implement Gmail OAuth and bidirectional read sync. Add email attachment support.
5. **Quality of Life:** Add proposal templates, voice memo pause/resume, and correct the AI models being used.
