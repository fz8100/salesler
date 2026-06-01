export {};

interface GmailDealData {
  source: 'gmail';
  type: 'deal';
  data: {
    senderName: string;
    senderEmail: string;
    subject: string;
  };
}

interface GmailUnknown {
  source: 'gmail';
  type: 'unknown';
}

type GmailPageData = GmailDealData | GmailUnknown;

function getGmailText(selectors: string[]): string {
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

function scrapeEmail(): GmailPageData {
  try {
    // Subject line
    const subject = getGmailText([
      'h2[data-thread-perm-id]',
      'h2.hP',
      '.ha h2',
      'h2',
    ]);

    // Sender name — from the expanded email header
    const senderName = getGmailText([
      '.gD',
      'span[email]',
      '.go',
    ]);

    // Sender email — from the email attribute or expanded details
    let senderEmail = '';
    try {
      const emailEl = document.querySelector('span[email]');
      if (emailEl) {
        senderEmail = emailEl.getAttribute('email') ?? '';
      }
    } catch {
      // Fallback: try to extract from text
    }

    if (!senderEmail) {
      const detailText = getGmailText(['.g3', '.gD']);
      const emailMatch = detailText.match(/[\w.-]+@[\w.-]+\.\w+/);
      if (emailMatch) senderEmail = emailMatch[0];
    }

    if (!subject && !senderName) {
      return { source: 'gmail', type: 'unknown' };
    }

    return {
      source: 'gmail',
      type: 'deal',
      data: { senderName, senderEmail, subject },
    };
  } catch {
    return { source: 'gmail', type: 'unknown' };
  }
}

chrome.runtime.onMessage.addListener(
  (message: { type: string }, _sender, sendResponse) => {
    if (message.type === 'GET_PAGE_DATA') {
      sendResponse(scrapeEmail());
    }
    return true; // Keep message channel open for async
  },
);
