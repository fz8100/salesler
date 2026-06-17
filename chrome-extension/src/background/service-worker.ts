import * as api from '../lib/api';
import {
  getApiKey,
  getMessageQueue,
  setMessageQueue,
  setAuthExpired,
  setUpdateRequired,
  setLatestVersion,
  addRecentActivity,
  type QueuedMessage,
} from '../lib/storage';

export {};

// ─── Constants ───

const HEARTBEAT_ALARM = 'salesler_heartbeat';
const POLL_ALARM = 'salesler_poll';
const MAX_RETRY = 3;

// In-memory buffer for parser errors, flushed on heartbeat
const parserErrorBuffer: Array<{ source: string; error: string; timestamp: string }> = [];
const MAX_PARSER_ERRORS = 50;

// ─── Installation ───

chrome.runtime.onInstalled.addListener((details) => {
  const manifest = chrome.runtime.getManifest();
  console.log(`Salesler extension v${manifest.version} installed (${details.reason})`);

  // Set up periodic alarms
  chrome.alarms.create(HEARTBEAT_ALARM, { periodInMinutes: 5 });
  chrome.alarms.create(POLL_ALARM, { periodInMinutes: 0.5 });
});

// Also set up alarms on startup (alarms don't persist across browser restarts in MV3)
chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(HEARTBEAT_ALARM, { periodInMinutes: 5 });
  chrome.alarms.create(POLL_ALARM, { periodInMinutes: 0.5 });
});

// ─── Alarm Handlers ───

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === HEARTBEAT_ALARM) {
    await handleHeartbeat();
  } else if (alarm.name === POLL_ALARM) {
    await handlePoll();
  }
});

// ─── Heartbeat ───

async function handleHeartbeat(): Promise<void> {
  const apiKey = await getApiKey();
  if (!apiKey) return;

  try {
    const manifest = chrome.runtime.getManifest();
    const errors = parserErrorBuffer.splice(0, MAX_PARSER_ERRORS);
    const result = await api.post<{ ok: boolean; version: string; updateRequired: boolean }>(
      '/extension/heartbeat',
      { version: manifest.version, errors: errors.length > 0 ? errors : undefined },
    );

    // Store latest server version and check for updates
    await setLatestVersion(result.version);

    if (result.updateRequired) {
      await setUpdateRequired(true);
      chrome.action.setBadgeText({ text: '!' });
      chrome.action.setBadgeBackgroundColor({ color: '#f59e0b' });
    } else {
      await setUpdateRequired(false);
    }

    await addRecentActivity({
      timestamp: new Date().toISOString(),
      type: 'heartbeat',
      detail: `v${manifest.version} — server v${result.version}`,
    });
  } catch (err) {
    if (err instanceof api.ApiError && err.status === 401) {
      await setAuthExpired(true);
      chrome.action.setBadgeText({ text: '!' });
      chrome.action.setBadgeBackgroundColor({ color: '#ef4444' });
    }

    await addRecentActivity({
      timestamp: new Date().toISOString(),
      type: 'error',
      detail: `Heartbeat failed: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
}

// ─── Polling ───

async function handlePoll(): Promise<void> {
  const apiKey = await getApiKey();
  if (!apiKey) return;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url) return;

    const url = tab.url;
    const isTwitterDm = /x\.com\/messages|twitter\.com\/messages/.test(url);
    const isLinkedInDm = /linkedin\.com\/messaging/.test(url);

    if (!isTwitterDm && !isLinkedInDm) return;

    const source = isTwitterDm ? 'twitter_dm' : 'linkedin_dm';

    // Ask content script for new messages
    const response = await chrome.tabs.sendMessage(tab.id, { type: 'POLL_NEW_MESSAGES' });

    if (!response?.signedIn) {
      return;
    }

    if (response.newMessages && response.newMessages.length > 0 && response.conversation) {
      const conv = response.conversation;

      for (const msg of response.newMessages) {
        await enqueueMessage({
          source: source as 'twitter_dm' | 'linkedin_dm',
          conversationId: conv.conversationId,
          participant: {
            handle: conv.participantHandle,
            displayName: conv.participantName,
            profileUrl: conv.participantProfileUrl,
            company: conv.participantCompany,
            role: conv.participantRole,
          },
          message: {
            text: msg.text,
            timestamp: msg.timestamp,
            attachmentUrls: msg.attachmentUrls,
            messageId: msg.messageId,
            isFromSelf: msg.isFromSelf,
          },
          isGroup: conv.isGroup ?? false,
          retries: 0,
        });
      }

      await addRecentActivity({
        timestamp: new Date().toISOString(),
        type: 'poll',
        detail: `${response.newMessages.length} new message(s) from ${source}`,
      });
    }
  } catch {
    // Content script not available (different page) — silently ignore
  }

  // Flush queue after polling
  await flushQueue();
}

// ─── Message Queue ───

async function enqueueMessage(msg: QueuedMessage): Promise<void> {
  const queue = await getMessageQueue();
  queue.push(msg);
  await setMessageQueue(queue);
}

async function flushQueue(): Promise<void> {
  const queue = await getMessageQueue();
  if (queue.length === 0) return;

  const remaining: QueuedMessage[] = [];

  for (const msg of queue) {
    try {
      await api.post('/extension/ingest', {
        source: msg.source,
        conversationId: msg.conversationId,
        participant: msg.participant,
        message: msg.message,
        isGroup: msg.isGroup,
      });

      await addRecentActivity({
        timestamp: new Date().toISOString(),
        type: 'message_sent',
        detail: `${msg.source}: ${msg.participant.displayName || msg.participant.handle}`,
      });
    } catch (err) {
      msg.retries += 1;
      if (msg.retries < MAX_RETRY) {
        remaining.push(msg);
      } else {
        await addRecentActivity({
          timestamp: new Date().toISOString(),
          type: 'message_failed',
          detail: `Dropped after ${MAX_RETRY} retries: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }
  }

  await setMessageQueue(remaining);
}

// ─── Message Handler from Content Scripts ───

chrome.runtime.onMessage.addListener((message, _sender, _sendResponse) => {
  if (message.type === 'PARSER_ERROR') {
    const timestamp = new Date().toISOString();
    parserErrorBuffer.push({
      source: message.source || 'unknown',
      error: message.error ? String(message.error).slice(0, 500) : 'Unknown error',
      timestamp,
    });
    // Trim buffer if it exceeds max
    if (parserErrorBuffer.length > MAX_PARSER_ERRORS) {
      parserErrorBuffer.splice(0, parserErrorBuffer.length - MAX_PARSER_ERRORS);
    }
    addRecentActivity({
      timestamp,
      type: 'error',
      detail: `Parser error (${message.source}): ${String(message.error).slice(0, 200)}`,
    }).catch(() => {});
  }
});
