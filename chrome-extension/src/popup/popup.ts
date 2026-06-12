import {
  getApiKey, setApiKey, getApiUrl, setApiUrl, clear,
  getAuthExpired, getUpdateRequired, getRecentActivity,
} from '../lib/storage';
import * as api from '../lib/api';

// ─── DOM Elements ───

const loginSection = document.getElementById('login-section') as HTMLElement;
const mainSection = document.getElementById('main-section') as HTMLElement;
const apiUrlInput = document.getElementById('api-url') as HTMLInputElement;
const apiKeyInput = document.getElementById('api-key') as HTMLInputElement;
const loginBtn = document.getElementById('login-btn') as HTMLButtonElement;
const loginError = document.getElementById('login-error') as HTMLElement;
const logoutBtn = document.getElementById('logout-btn') as HTMLButtonElement;
const authExpiredBanner = document.getElementById('auth-expired-banner') as HTMLElement;
const updateBanner = document.getElementById('update-banner') as HTMLElement;
const pageContext = document.getElementById('page-context') as HTMLElement;
const contextIcon = document.getElementById('context-icon') as HTMLElement;
const contextLabel = document.getElementById('context-label') as HTMLElement;
const contextDetail = document.getElementById('context-detail') as HTMLElement;
const pageGuidance = document.getElementById('page-guidance') as HTMLElement;
const actionsDiv = document.getElementById('actions') as HTMLElement;
const saveContactBtn = document.getElementById('save-contact-btn') as HTMLButtonElement;
const saveDealBtn = document.getElementById('save-deal-btn') as HTMLButtonElement;
const conversationsSection = document.getElementById('conversations-section') as HTMLElement;
const syncAllBtn = document.getElementById('sync-all-btn') as HTMLButtonElement;
const conversationsList = document.getElementById('conversations-list') as HTMLElement;
const conversationsLoading = document.getElementById('conversations-loading') as HTMLElement;
const conversationsEmpty = document.getElementById('conversations-empty') as HTMLElement;
const activityList = document.getElementById('activity-list') as HTMLElement;
const activityEmpty = document.getElementById('activity-empty') as HTMLElement;
const manualName = document.getElementById('manual-name') as HTMLInputElement;
const manualEmail = document.getElementById('manual-email') as HTMLInputElement;
const manualSaveBtn = document.getElementById('manual-save-btn') as HTMLButtonElement;
const statusDiv = document.getElementById('status') as HTMLElement;

// ─── State ───

interface PageDataContact {
  source: 'linkedin';
  type: 'contact';
  data: { name: string; headline: string; company: string; location: string; profileUrl: string };
}

interface PageDataDeal {
  source: 'gmail';
  type: 'deal';
  data: { senderName: string; senderEmail: string; subject: string };
}

interface PageDataDmPage {
  source: 'twitter_dm' | 'linkedin_dm';
  type: 'dm_page';
}

interface PageDataUnknown {
  source: string;
  type: 'unknown';
}

type PageData = PageDataContact | PageDataDeal | PageDataDmPage | PageDataUnknown;

interface ConversationItem {
  source: string;
  conversationId: string;
  participantHandle: string;
  participantName: string;
  isSynced: boolean;
  lastMessageAt?: string;
}

let currentPageData: PageData | null = null;

// ─── Helpers ───

function showStatus(message: string, type: 'success' | 'error') {
  statusDiv.textContent = message;
  statusDiv.className = `status ${type}`;
  statusDiv.hidden = false;
  setTimeout(() => {
    statusDiv.hidden = true;
  }, 3000);
}

function setLoading(btn: HTMLButtonElement, loading: boolean) {
  btn.disabled = loading;
  if (loading) {
    btn.dataset.originalText = btn.textContent ?? '';
    btn.textContent = 'Saving...';
  } else {
    btn.textContent = btn.dataset.originalText ?? btn.textContent;
  }
}

function formatRelativeDate(dateStr?: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  if (diffHr < 24) return `${diffHr}h`;
  if (diffDay < 7) return `${diffDay}d`;
  return date.toLocaleDateString();
}

// ─── Login ───

async function validateApiKey(): Promise<boolean> {
  try {
    await api.get<{ keys: unknown[] }>('/api-keys');
    return true;
  } catch {
    return false;
  }
}

loginBtn.addEventListener('click', async () => {
  loginBtn.disabled = true;
  loginError.hidden = true;

  const key = apiKeyInput.value.trim();
  const url = apiUrlInput.value.trim();

  if (!key) {
    loginError.textContent = 'Please enter an API key';
    loginError.hidden = false;
    loginBtn.disabled = false;
    return;
  }

  if (url) await setApiUrl(url);
  await setApiKey(key);

  const valid = await validateApiKey();
  if (!valid) {
    loginError.textContent = 'Invalid API key. Please check and try again.';
    loginError.hidden = false;
    await clear();
    loginBtn.disabled = false;
    return;
  }

  loginBtn.disabled = false;
  showMainSection();
});

// ─── Logout ───

logoutBtn.addEventListener('click', async () => {
  await clear();
  showLoginSection();
});

// ─── Section Visibility ───

function showLoginSection() {
  loginSection.hidden = false;
  mainSection.hidden = true;
}

function showMainSection() {
  loginSection.hidden = true;
  mainSection.hidden = false;
  loadBanners();
  loadPageData();
  loadConversations();
  loadRecentActivity();
}

// ─── Banners ───

async function loadBanners() {
  const authExpired = await getAuthExpired();
  authExpiredBanner.hidden = !authExpired;

  const updateRequired = await getUpdateRequired();
  updateBanner.hidden = !updateRequired;
}

// ─── Page Data ───

async function loadPageData() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;

    const response = await chrome.tabs.sendMessage(tab.id, { type: 'GET_PAGE_DATA' });
    currentPageData = response as PageData;

    if (currentPageData.type === 'contact') {
      const data = (currentPageData as PageDataContact).data;
      pageContext.hidden = false;
      pageGuidance.hidden = true;
      contextIcon.className = 'context-icon linkedin';
      contextIcon.textContent = 'in';
      contextLabel.textContent = 'LinkedIn Profile';
      contextDetail.textContent = data.name;

      actionsDiv.hidden = false;
      saveContactBtn.hidden = false;
      saveDealBtn.hidden = true;
    } else if (currentPageData.type === 'deal') {
      const data = (currentPageData as PageDataDeal).data;
      pageContext.hidden = false;
      pageGuidance.hidden = true;
      contextIcon.className = 'context-icon gmail';
      contextIcon.textContent = 'M';
      contextLabel.textContent = 'Gmail';
      contextDetail.textContent = data.subject || data.senderName;

      actionsDiv.hidden = false;
      saveContactBtn.hidden = true;
      saveDealBtn.hidden = false;
    } else if (currentPageData.type === 'dm_page') {
      const source = (currentPageData as PageDataDmPage).source;
      pageContext.hidden = false;
      pageGuidance.hidden = true;
      contextIcon.className = source === 'twitter_dm' ? 'context-icon twitter' : 'context-icon linkedin-dm';
      contextIcon.textContent = source === 'twitter_dm' ? 'X' : 'in';
      contextLabel.textContent = source === 'twitter_dm' ? 'X (Twitter) Messages' : 'LinkedIn Messages';
      contextDetail.textContent = 'DM capture active';

      actionsDiv.hidden = true;
      conversationsSection.hidden = false;
    } else {
      pageContext.hidden = true;
      actionsDiv.hidden = true;
      pageGuidance.hidden = false;
    }
  } catch {
    // Content script not available on this page
    pageContext.hidden = true;
    actionsDiv.hidden = true;
    pageGuidance.hidden = false;
  }
}

// ─── Conversations ───

async function loadConversations() {
  conversationsSection.hidden = false;
  conversationsLoading.hidden = false;
  conversationsEmpty.hidden = true;

  try {
    const result = await api.get<{
      conversations: ConversationItem[];
      cursor?: string;
    }>('/extension/conversations?limit=50');

    conversationsLoading.hidden = true;

    if (!result.conversations || result.conversations.length === 0) {
      conversationsEmpty.hidden = false;
      return;
    }

    // Sort by lastMessageAt desc
    const sorted = result.conversations.sort((a, b) => {
      const aTime = a.lastMessageAt ?? '';
      const bTime = b.lastMessageAt ?? '';
      return bTime.localeCompare(aTime);
    });

    renderConversations(sorted);
  } catch {
    conversationsLoading.hidden = true;
    conversationsEmpty.textContent = 'Failed to load conversations.';
    conversationsEmpty.hidden = false;
  }
}

function renderConversations(conversations: ConversationItem[]) {
  // Remove any existing conversation items
  const existing = conversationsList.querySelectorAll('.conv-item');
  existing.forEach((el) => el.remove());

  for (const conv of conversations) {
    const isTwitter = conv.source === 'twitter_dm';
    const item = document.createElement('div');
    item.className = 'conv-item';
    item.innerHTML = `
      <div class="conv-icon ${isTwitter ? 'twitter' : 'linkedin'}">${isTwitter ? 'X' : 'in'}</div>
      <div class="conv-info">
        <div class="conv-name">${escapeHtml(conv.participantName)}</div>
        <div class="conv-handle">@${escapeHtml(conv.participantHandle)}</div>
      </div>
      <div class="conv-date">${formatRelativeDate(conv.lastMessageAt)}</div>
      <label class="toggle">
        <input type="checkbox" ${conv.isSynced ? 'checked' : ''} data-source="${conv.source}" data-id="${conv.conversationId}" />
        <span class="toggle-slider"></span>
      </label>
    `;

    const toggle = item.querySelector('input[type="checkbox"]') as HTMLInputElement;
    toggle.addEventListener('change', () => handleSyncToggle(conv.source, conv.conversationId, toggle.checked));

    conversationsList.appendChild(item);
  }
}

async function handleSyncToggle(source: string, conversationId: string, isSynced: boolean) {
  try {
    await api.patch(`/extension/conversations/${source}/${conversationId}`, { isSynced });
  } catch (err) {
    showStatus('Failed to update sync', 'error');
    // Revert toggle
    const toggle = conversationsList.querySelector(
      `input[data-source="${source}"][data-id="${conversationId}"]`,
    ) as HTMLInputElement | null;
    if (toggle) toggle.checked = !isSynced;
  }
}

// Sync All button
syncAllBtn.addEventListener('click', async () => {
  if (!confirm('Enable sync for all conversations?')) return;

  const toggles = conversationsList.querySelectorAll('input[type="checkbox"]') as NodeListOf<HTMLInputElement>;
  for (const toggle of toggles) {
    if (!toggle.checked) {
      toggle.checked = true;
      const source = toggle.dataset.source!;
      const id = toggle.dataset.id!;
      try {
        await api.patch(`/extension/conversations/${source}/${id}`, { isSynced: true });
      } catch {
        // Continue with others
      }
    }
  }
  showStatus('All conversations synced', 'success');
});

// ─── Recent Activity ───

async function loadRecentActivity() {
  const entries = await getRecentActivity();

  if (entries.length === 0) {
    activityEmpty.hidden = false;
    return;
  }

  activityEmpty.hidden = true;

  // Remove existing activity items
  const existing = activityList.querySelectorAll('.activity-item');
  existing.forEach((el) => el.remove());

  for (const entry of entries) {
    const item = document.createElement('div');
    item.className = 'activity-item';
    const time = new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    item.innerHTML = `
      <span class="activity-time">${time}</span>
      <span class="activity-detail">${escapeHtml(entry.detail)}</span>
    `;
    activityList.appendChild(item);
  }
}

// ─── Save Actions ───

saveContactBtn.addEventListener('click', async () => {
  if (!currentPageData || currentPageData.type !== 'contact') return;
  const data = (currentPageData as PageDataContact).data;

  setLoading(saveContactBtn, true);
  try {
    const nameParts = data.name.split(' ');
    const firstName = nameParts[0] ?? '';
    const lastName = nameParts.slice(1).join(' ');

    await api.post('/contacts', {
      firstName,
      lastName,
      email: '',
      companyName: data.company,
      title: data.headline,
      notes: `LinkedIn: ${data.profileUrl}`,
      source: 'chrome_extension',
    });
    showStatus('Contact saved!', 'success');
  } catch (err) {
    const msg = err instanceof api.ApiError ? err.message : 'Failed to save contact';
    showStatus(msg, 'error');
  } finally {
    setLoading(saveContactBtn, false);
  }
});

saveDealBtn.addEventListener('click', async () => {
  if (!currentPageData || currentPageData.type !== 'deal') return;
  const data = (currentPageData as PageDataDeal).data;

  setLoading(saveDealBtn, true);
  try {
    await api.post('/deals', {
      name: data.subject || 'New deal from Gmail',
      contactName: data.senderName,
      contactEmail: data.senderEmail,
      source: 'chrome_extension',
    });
    showStatus('Deal saved!', 'success');
  } catch (err) {
    const msg = err instanceof api.ApiError ? err.message : 'Failed to save deal';
    showStatus(msg, 'error');
  } finally {
    setLoading(saveDealBtn, false);
  }
});

manualSaveBtn.addEventListener('click', async () => {
  const name = manualName.value.trim();
  const email = manualEmail.value.trim();

  if (!name && !email) {
    showStatus('Please enter a name or email', 'error');
    return;
  }

  setLoading(manualSaveBtn, true);
  try {
    const nameParts = name.split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ');

    await api.post('/contacts', {
      firstName: firstName || email.split('@')[0] || 'Unknown',
      lastName,
      email: email || '',
      source: 'chrome_extension',
    });
    showStatus('Contact saved!', 'success');
    manualName.value = '';
    manualEmail.value = '';
  } catch (err) {
    const msg = err instanceof api.ApiError ? err.message : 'Failed to save contact';
    showStatus(msg, 'error');
  } finally {
    setLoading(manualSaveBtn, false);
  }
});

// ─── Utility ───

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ─── Init ───

async function init() {
  const apiUrl = await getApiUrl();
  apiUrlInput.value = apiUrl;

  const key = await getApiKey();
  if (key) {
    showMainSection();
  } else {
    showLoginSection();
  }
}

init();
