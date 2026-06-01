import { getApiKey, setApiKey, getApiUrl, setApiUrl, clear } from '../lib/storage';
import * as api from '../lib/api';

// ─── DOM Elements ───

const loginSection = document.getElementById('login-section') as HTMLElement;
const mainSection = document.getElementById('main-section') as HTMLElement;
const apiUrlInput = document.getElementById('api-url') as HTMLInputElement;
const apiKeyInput = document.getElementById('api-key') as HTMLInputElement;
const loginBtn = document.getElementById('login-btn') as HTMLButtonElement;
const loginError = document.getElementById('login-error') as HTMLElement;
const logoutBtn = document.getElementById('logout-btn') as HTMLButtonElement;
const pageContext = document.getElementById('page-context') as HTMLElement;
const contextIcon = document.getElementById('context-icon') as HTMLElement;
const contextLabel = document.getElementById('context-label') as HTMLElement;
const contextDetail = document.getElementById('context-detail') as HTMLElement;
const actionsDiv = document.getElementById('actions') as HTMLElement;
const saveContactBtn = document.getElementById('save-contact-btn') as HTMLButtonElement;
const saveDealBtn = document.getElementById('save-deal-btn') as HTMLButtonElement;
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

interface PageDataUnknown {
  source: string;
  type: 'unknown';
}

type PageData = PageDataContact | PageDataDeal | PageDataUnknown;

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
  loadPageData();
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
      contextIcon.className = 'context-icon gmail';
      contextIcon.textContent = 'M';
      contextLabel.textContent = 'Gmail';
      contextDetail.textContent = data.subject || data.senderName;

      actionsDiv.hidden = false;
      saveContactBtn.hidden = true;
      saveDealBtn.hidden = false;
    } else {
      pageContext.hidden = true;
      actionsDiv.hidden = true;
    }
  } catch {
    // Content script not available on this page
    pageContext.hidden = true;
    actionsDiv.hidden = true;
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
