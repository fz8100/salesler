export {};

// ─── Types ───

interface DmConversation {
  conversationId: string;
  participantHandle: string;
  participantName: string;
  participantCompany?: string;
  participantRole?: string;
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
  participantCompany?: string;
  participantRole?: string;
  participantProfileUrl?: string;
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

function getLoggedInName(): string {
  try {
    const nameEl = document.querySelector('.feed-identity-module__actor-meta a, .global-nav__me img');
    if (nameEl) {
      return nameEl.getAttribute('alt') ?? nameEl.textContent?.trim() ?? '';
    }
  } catch {
    // Fallback
  }
  return '';
}

function safeQuery(primary: string, fallback: string): Element | null {
  return document.querySelector(primary) || document.querySelector(fallback);
}

function safeQueryAll(primary: string, fallback: string): NodeListOf<Element> {
  const primaryResult = document.querySelectorAll(primary);
  return primaryResult.length > 0 ? primaryResult : document.querySelectorAll(fallback);
}

function extractConversationIdFromUrl(): string {
  // URL pattern: linkedin.com/messaging/thread/2-abc123...
  const match = window.location.pathname.match(/\/messaging\/thread\/([^/]+)/);
  return match?.[1] ?? '';
}

// ─── Scraping Functions ───

function scrapeConversationList(): DmConversation[] {
  const conversations: DmConversation[] = [];

  try {
    const startTime = performance.now();

    // LinkedIn messaging sidebar list items
    const convItems = document.querySelectorAll('.msg-conversation-listitem, .msg-conversations-container__convo-item, li.msg-conversation-card');

    for (const item of convItems) {
      try {
        // Extract participant name
        const nameEl = item.querySelector('.msg-conversation-card__participant-names, .msg-conversation-listitem__participant-names, h3.msg-conversation-card__title');
        const participantName = nameEl?.textContent?.trim() ?? '';

        // Extract company/role from subtitle
        const subtitleEl = item.querySelector('.msg-conversation-card__subtitle, .msg-conversation-listitem__message-snippet');
        const subtitle = subtitleEl?.textContent?.trim() ?? '';

        // Get conversation link for ID
        const linkEl = item.querySelector('a') ?? item.closest('a');
        const href = linkEl?.getAttribute('href') ?? '';
        const convIdMatch = href.match(/\/messaging\/thread\/([^/?]+)/);
        const conversationId = convIdMatch?.[1] ?? '';

        // Extract handle from profile URL if available
        const profileLink = item.querySelector('a[href*="/in/"]');
        const profileHref = profileLink?.getAttribute('href') ?? '';
        const handleMatch = profileHref.match(/\/in\/([^/?]+)/);
        const participantHandle = handleMatch?.[1] ?? conversationId;

        // Last message preview
        const previewEl = item.querySelector('.msg-conversation-card__message-snippet, .msg-conversation-card__message-snippet-body');
        const lastMessagePreview = previewEl?.textContent?.trim() ?? '';

        // Check if group by number of participant names (comma-separated)
        const isGroup = participantName.includes(',');

        if (conversationId && participantName) {
          conversations.push({
            conversationId,
            participantHandle,
            participantName,
            lastMessagePreview,
          });
        }
      } catch {
        // Skip invalid conversation entry
      }
    }

    const elapsed = performance.now() - startTime;
    if (elapsed > 500) {
      console.warn(`[Salesler] LinkedIn scrapeConversationList took ${elapsed.toFixed(0)}ms`);
    }
  } catch (err) {
    chrome.runtime.sendMessage({
      type: 'PARSER_ERROR',
      source: 'linkedin_dm',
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

    const loggedInName = getLoggedInName();

    // Get participant info from conversation header
    const headerName = getText([
      '.msg-thread__link-to-profile h2',
      '.msg-overlay-conversation-bubble__title h2',
      '.msg-thread__topic-name',
      '[data-test-message-thread-header] h2',
      '[data-test-message-thread-name]',
    ]);

    // Try to get profile URL and extract handle
    let participantProfileUrl: string | undefined;
    let participantHandle = conversationId;
    const profileLink = safeQuery(
      '.msg-thread__link-to-profile a[href*="/in/"], .msg-s-message-group__profile-link',
      '[data-test-message-profile-link]',
    );
    if (profileLink) {
      participantProfileUrl = profileLink.getAttribute('href') ?? undefined;
      if (participantProfileUrl) {
        const handleMatch = participantProfileUrl.match(/\/in\/([^/?]+)/);
        if (handleMatch) participantHandle = handleMatch[1];
      }
    }

    // Extract company and role from profile subtitle in messaging
    const participantCompany = getText([
      '.msg-thread__link-to-profile .msg-thread__occupation',
      '.msg-s-message-group__occupation',
      '[data-test-message-occupation]',
    ]);
    let company: string | undefined;
    let role: string | undefined;
    if (participantCompany) {
      // Common pattern: "Role at Company"
      const atMatch = participantCompany.match(/^(.+?)\s+at\s+(.+)$/i);
      if (atMatch) {
        role = atMatch[1].trim();
        company = atMatch[2].trim();
      } else {
        role = participantCompany;
      }
    }

    // Detect group conversation
    const participantNames = headerName.split(',');
    const isGroup = participantNames.length > 1;

    // Scrape messages
    const messages: DmMessage[] = [];
    const messageGroups = safeQueryAll(
      '.msg-s-message-list__event, .msg-s-event-listitem',
      '[data-test-message-list-item]',
    );

    for (const msgEl of messageGroups) {
      try {
        // Extract message text
        const textEl = msgEl.querySelector('.msg-s-event-listitem__body, .msg-s-event__content p, [data-test-message-body]');
        const text = textEl?.textContent?.trim() ?? '';
        if (!text) continue;

        // Determine sender
        const senderEl = msgEl.querySelector('.msg-s-message-group__name, .msg-s-event-listitem__sender, [data-test-message-sender-name]');
        const senderName = senderEl?.textContent?.trim() ?? '';
        const isFromSelf = senderName === loggedInName || msgEl.classList.contains('msg-s-message-list--is-own');

        // Extract timestamp
        const timeEl = msgEl.querySelector('time');
        const timestamp = timeEl?.getAttribute('datetime') ?? new Date().toISOString();

        // Extract attachments
        const attachmentUrls: string[] = [];
        const imgEls = msgEl.querySelectorAll('img.msg-s-event-listitem__image');
        for (const img of imgEls) {
          const src = img.getAttribute('src');
          if (src && !src.includes('data:')) attachmentUrls.push(src);
        }

        // Generate stable message ID
        const messageId = `li_${conversationId}_${timestamp}_${text.slice(0, 20).replace(/\s/g, '_')}`;

        messages.push({
          text,
          senderHandle: isFromSelf ? 'self' : participantHandle,
          senderName: isFromSelf ? 'You' : (senderName || headerName || 'Unknown'),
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
      console.warn(`[Salesler] LinkedIn scrapeActiveConversation took ${elapsed.toFixed(0)}ms`);
    }

    return {
      conversationId,
      participantHandle,
      participantName: headerName || 'Unknown',
      participantCompany: company,
      participantRole: role,
      participantProfileUrl,
      messages,
      isGroup,
    };
  } catch (err) {
    chrome.runtime.sendMessage({
      type: 'PARSER_ERROR',
      source: 'linkedin_dm',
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

// ─── Check if user is signed into LinkedIn ───

function isPlatformSignedIn(): boolean {
  // Use data-test attributes and ARIA roles instead of fragile CSS class names
  return document.querySelector('[data-test-global-nav-link="messaging"]') !== null
    || document.querySelector('[role="navigation"]') !== null
    || document.querySelector('.msg-conversations-container') !== null;
}

// ─── Message Handler ───

chrome.runtime.onMessage.addListener(
  (message: { type: string }, _sender, sendResponse) => {
    try {
      switch (message.type) {
        case 'GET_PAGE_DATA':
          sendResponse({ source: 'linkedin_dm', type: 'dm_page' });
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
              participantCompany: conv.participantCompany,
              participantRole: conv.participantRole,
              participantProfileUrl: conv.participantProfileUrl,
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
        source: 'linkedin_dm',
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

  const messageContainer = document.querySelector('.msg-s-message-list__events, .msg-s-event-listitem');
  if (messageContainer) {
    const conv = scrapeActiveConversation();
    if (conv) {
      knownMessageIds.set(conversationId, new Set(conv.messages.map((m) => m.messageId)));
    }
    return;
  }
  // If the message container isn't loaded yet, observe for it
  const observer = new MutationObserver((_mutations, obs) => {
    const container = document.querySelector('.msg-s-message-list__events, .msg-s-event-listitem');
    if (container) {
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
