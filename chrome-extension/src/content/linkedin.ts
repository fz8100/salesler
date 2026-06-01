export {};

interface LinkedInContactData {
  source: 'linkedin';
  type: 'contact';
  data: {
    name: string;
    headline: string;
    company: string;
    location: string;
    profileUrl: string;
  };
}

interface LinkedInUnknown {
  source: 'linkedin';
  type: 'unknown';
}

type LinkedInPageData = LinkedInContactData | LinkedInUnknown;

function isProfilePage(): boolean {
  return /\/in\/[^/]+/.test(window.location.pathname);
}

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

function parseCompanyFromHeadline(headline: string): string {
  // Common patterns: "Title at Company" or "Title | Company"
  const atMatch = headline.match(/\bat\s+(.+)/i);
  if (atMatch) return atMatch[1].trim();

  const pipeMatch = headline.match(/\|\s*(.+)/);
  if (pipeMatch) return pipeMatch[1].trim();

  return '';
}

function scrapeProfile(): LinkedInPageData {
  try {
    if (!isProfilePage()) return { source: 'linkedin', type: 'unknown' };

    const name = getText([
      'h1.text-heading-xlarge',
      'h1.inline',
      '.pv-text-details--left-aligned h1',
      'h1',
    ]);

    const headline = getText([
      '.text-body-medium.break-words',
      '.pv-text-details--left-aligned .text-body-medium',
    ]);

    const location = getText([
      '.text-body-small.inline.t-black--light.break-words',
      '.pv-text-details--left-aligned .text-body-small',
    ]);

    const company = parseCompanyFromHeadline(headline);

    const profileUrl = window.location.href.split('?')[0];

    if (!name) return { source: 'linkedin', type: 'unknown' };

    return {
      source: 'linkedin',
      type: 'contact',
      data: { name, headline, company, location, profileUrl },
    };
  } catch {
    return { source: 'linkedin', type: 'unknown' };
  }
}

chrome.runtime.onMessage.addListener(
  (message: { type: string }, _sender, sendResponse) => {
    if (message.type === 'GET_PAGE_DATA') {
      sendResponse(scrapeProfile());
    }
    return true; // Keep message channel open for async
  },
);
