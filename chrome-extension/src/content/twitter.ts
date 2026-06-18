export {};

// ─── Types ───

interface DmConversation {
  conversationId: string;
  participantHandle: string;
  participantName: string;
  lastMessagePreview: string;
}

interface DmMessage {
  text: string;
  senderHandle: string;
  senderName: string;
  timestamp: string;
  isFromSelf: boolean;
  attachmentUrls: string[];
  messageId: string;
}

interface ConversationData {
  conversationId: string;
  participantHandle: string;
  participantName: string;
  messages: DmMessage[];
  isGroup: boolean;
}

// ─── Helpers ───

function getText(selectors: string[]): string {
  for (const sel of selectors) {
    try {
      const el = document.querySelector(sel);
      if (el?.textContent?.trim()) return el.textContent.trim();
    } catch {
      // Selector may be invalid
    }
  }
  return '';
}

function getLoggedInHandle(): string {
  try {
    // Try to get logged-in user handle from navigation or header
    const handleEl = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"] [dir="ltr"] span');
    if (handleEl?.textContent?.trim()) return handleEl.textContent.trim().replace('@', '');

    const profileLink = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
    if (profileLink) {
      const href = profileLink.getAttribute('href');
      if (href) return href.replace('/', '');
    }
  } catch {
    // Fallback
  }
  return '';
}

function extractConversationIdFromUrl(): string {
  // URL patterns: /messages/123456789 or /messages/123456789/
  const match = window.location.pathname.match(/\/messages\/(\d+)(?:\/|$)/);
  return match?.[1] ?? '';
}

// ─── Scraping Functions ───

function scrapeConversationList(): DmConversation[] {
  const conversations: DmConversation[] = [];

  try {
    const startTime = performance.now();

    // Twitter DM sidebar conversation items
    const convItems = document.querySelectorAll('[data-testid="conversation"]');

    for (const item of convItems) {
      try {
        // Extract participant name from conversation cell
        const nameEl = item.querySelector('[dir="ltr"] > span > span') ?? item.querySelector('[dir="ltr"]');
        const participantName = nameEl?.textContent?.trim() ?? '';

        // Extract handle if visible
        const handleEl = item.querySelector('[dir="ltr"] + [dir="ltr"]');
        let participantHandle = handleEl?.textContent?.trim()?.replace('@', '') ?? '';

        // Use conversation link as fallback ID
        const linkEl = item.closest('a') ?? item.querySelector('a');
        const href = linkEl?.getAttribute('href') ?? '';
        const convIdMatch = href.match(/\/messages\/(\d+)/);
        const conversationId = convIdMatch?.[1] ?? '';

        if (!participantHandle) participantHandle = conversationId;

        // Last message preview
        const previewEl = item.querySelector('[data-testid="tweetText"]') ?? item.querySelector('[dir="auto"]:last-child');
        const lastMessagePreview = previewEl?.textContent?.trim() ?? '';

        if (conversationId && participantName) {
          conversations.push({ conversationId, participantHandle, participantName, lastMessagePreview });
        }
      } catch {
        // Skip invalid conversation entry
      }
    }

    const elapsed = performance.now() - startTime;
    if (elapsed > 500) {
      console.warn(`[Salesler] scrapeConversationList took ${elapsed.toFixed(0)}ms`);
    }
  } catch (err) {
    chrome.runtime.sendMessage({
      type: 'PARSER_ERROR',
      source: 'twitter_dm',
      error: err instanceof Error ? err.message : String(err),
    });
  }

  return conversations;
}

function scrapeActiveConversation(): ConversationData | null {
  try {
    const startTime = performance.now();
    const conversationId = extractConversationIdFromUrl();
    if (!conversationId) return null;

    const loggedInHandle = getLoggedInHandle();

    // Get participant info from conversation header
    const headerName = getText([
      '[data-testid="DmScrollerContainer"] [data-testid="UserAvatar"] + div [dir="ltr"]',
      '[data-testid="conversation_header"] [dir="ltr"]',
      'h2[role="heading"] [dir="ltr"]',
    ]);

    const headerHandle = getText([
      '[data-testid="conversation_header"] [dir="ltr"]:nth-child(2)',
    ]).replace('@', '');

    // Detect group conversation
    const participantAvatars = document.querySelectorAll('[data-testid="DmScrollerContainer"] [data-testid="UserAvatar"]');
    const isGroup = participantAvatars.length > 2;

    // Scrape messages
    const messages: DmMessage[] = [];
    const messageElements = document.querySelectorAll('[data-testid="messageEntry"], [data-testid="tweetText"]');

    for (const msgEl of messageElements) {
      try {
        const container = msgEl.closest('[data-testid="messageEntry"]') ?? msgEl;
        const textEl = container.querySelector('[data-testid="tweetText"]') ?? container.querySelector('[dir="auto"]');
        const text = textEl?.textContent?.trim() ?? '';
        if (!text) continue;

        // Determine sender — use data-testid attributes (Twitter's standard mechanism)
        // Self messages have data-testid="message-bubble-self", others have no such marker
        const isFromSelf = container.closest('[data-testid="messageEntry"]')
          ? container.querySelector('[data-testid="message-bubble-self"]') !== null
            || container.closest('[data-testid="message-bubble-self"]') !== null
          : false;

        // Extract timestamp
        const timeEl = container.querySelector('time');
        const timestamp = timeEl?.getAttribute('datetime') ?? new Date().toISOString();

        // Extract attachments (images/videos)
        const attachmentUrls: string[] = [];
        const imgEls = container.querySelectorAll('img[src*="pbs.twimg.com"], img[src*="ton.twitter.com"]');
        for (const img of imgEls) {
          const src = img.getAttribute('src');
          if (src) attachmentUrls.push(src);
        }

        // Generate a stable message ID
        const messageId = `tw_${conversationId}_${timestamp}_${text.slice(0, 20).replace(/\s/g, '_')}`;

        messages.push({
          text,
          senderHandle: isFromSelf ? loggedInHandle : (headerHandle || conversationId),
          senderName: isFromSelf ? 'You' : (headerName || 'Unknown'),
          timestamp,
          isFromSelf,
          attachmentUrls,
          messageId,
        });
      } catch {
        // Skip invalid message
      }
    }

    const elapsed = performance.now() - startTime;
    if (elapsed > 500) {
      console.warn(`[Salesler] scrapeActiveConversation took ${elapsed.toFixed(0)}ms`);
    }

    return {
      conversationId,
      participantHandle: headerHandle || conversationId,
      participantName: headerName || 'Unknown',
      messages,
      isGroup,
    };
  } catch (err) {
    chrome.runtime.sendMessage({
      type: 'PARSER_ERROR',
      source: 'twitter_dm',
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

// Track known message IDs per conversation for new message detection
const knownMessageIds = new Map<string, Set<string>>();

function detectNewMessages(): { newMessages: DmMessage[]; conversation: ConversationData | null } {
  const conversation = scrapeActiveConversation();
  if (!conversation) return { newMessages: [], conversation: null };

  const conversationId = conversation.conversationId;
  if (!knownMessageIds.has(conversationId)) {
    knownMessageIds.set(conversationId, new Set<string>());
  }
  const knownSet = knownMessageIds.get(conversationId)!;

  const newMessages: DmMessage[] = [];
  const currentIds = new Set<string>();

  for (const msg of conversation.messages) {
    currentIds.add(msg.messageId);
    if (!knownSet.has(msg.messageId)) {
      newMessages.push(msg);
    }
  }

  knownMessageIds.set(conversationId, currentIds);
  return { newMessages, conversation };
}

// ─── Check if user is signed into X ───

function isPlatformSignedIn(): boolean {
  // If we can find the sidebar navigation, user is signed in
  return document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]') !== null
    || document.querySelector('[data-testid="AppTabBar_Home_Link"]') !== null;
}

// ─── Message Handler ───

chrome.runtime.onMessage.addListener(
  (message: { type: string }, _sender, sendResponse) => {
    try {
      switch (message.type) {
        case 'GET_PAGE_DATA':
          sendResponse({ source: 'twitter_dm', type: 'dm_page' });
          break;

        case 'GET_DM_CONVERSATIONS':
          sendResponse({
            conversations: scrapeConversationList(),
            signedIn: isPlatformSignedIn(),
          });
          break;

        case 'GET_DM_DATA': {
          const data = scrapeActiveConversation();
          sendResponse({
            data,
            signedIn: isPlatformSignedIn(),
          });
          break;
        }

        case 'POLL_NEW_MESSAGES': {
          const { newMessages, conversation: conv } = detectNewMessages();
          sendResponse({
            newMessages,
            conversation: conv ? {
              conversationId: conv.conversationId,
              participantHandle: conv.participantHandle,
              participantName: conv.participantName,
              isGroup: conv.isGroup,
            } : null,
            signedIn: isPlatformSignedIn(),
          });
          break;
        }

        case 'CHECK_PLATFORM_AUTH':
          sendResponse({ signedIn: isPlatformSignedIn() });
          break;

        default:
          sendResponse({ error: 'unknown message type' });
      }
    } catch (err) {
      chrome.runtime.sendMessage({
        type: 'PARSER_ERROR',
        source: 'twitter_dm',
        error: err instanceof Error ? err.message : String(err),
      });
      sendResponse({ error: 'parser error' });
    }

    return true; // Keep message channel open for async
  },
);

// Initialize known messages once the message list is available
function initKnownMessageIds(): void {
  const conversationId = extractConversationIdFromUrl();
  if (!conversationId) return;

  const messageContainer = document.querySelector('[data-testid="DmScrollerContainer"]');
  if (messageContainer && messageContainer.children.length > 0) {
    const conv = scrapeActiveConversation();
    if (conv) {
      knownMessageIds.set(conversationId, new Set(conv.messages.map((m) => m.messageId)));
    }
    return;
  }
  // If the message container isn't loaded yet, observe for it
  const observer = new MutationObserver((_mutations, obs) => {
    const container = document.querySelector('[data-testid="DmScrollerContainer"]');
    if (container && container.children.length > 0) {
      const conv = scrapeActiveConversation();
      if (conv) {
        knownMessageIds.set(conversationId, new Set(conv.messages.map((m) => m.messageId)));
      }
      obs.disconnect();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  // Fallback: if observer doesn't fire within 10s, try once
  setTimeout(() => {
    observer.disconnect();
    const knownSet = knownMessageIds.get(conversationId);
    if (!knownSet || knownSet.size === 0) {
      const conv = scrapeActiveConversation();
      if (conv) {
        knownMessageIds.set(conversationId, new Set(conv.messages.map((m) => m.messageId)));
      }
    }
  }, 10000);
}

initKnownMessageIds();
