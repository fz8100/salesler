export interface CalendarAttendee {
  email: string;
  displayName?: string;
  responseStatus: 'needsAction' | 'declined' | 'tentative' | 'accepted';
}

export interface CalendarEventRecord {
  eventId: string;
  workspaceId: string;
  userId: string;
  calendarId: string;
  title: string;
  description?: string;
  location?: string;
  start: string; // ISO 8601
  end: string;   // ISO 8601
  allDay: boolean;
  attendees: CalendarAttendee[];
  linkedDealId?: string;
  linkSource: 'auto' | 'user' | 'none';
  aiConfidence?: number; // 0-1
  isSalesRelevant?: boolean;
  status: 'confirmed' | 'tentative' | 'cancelled';
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarCredentials {
  refreshToken: string;
  accessToken?: string; // Stored access token for reuse across sync runs
  expiresAt: number; // Unix milliseconds — tracks last-known access token expiry
  selectedCalendarIds: string[];
  syncTokens: Record<string, string>; // calendarId -> syncToken
}

export interface ClassificationResult {
  isSalesRelevant: boolean;
  confidence: number;
  suggestedDealId: string | null;
  reason: string;
}

export interface CalendarStatusResponse {
  connected: boolean;
  email?: string;
  status?: string;
  lastSuccessAt?: string;
  lastError?: string;
  selectedCalendarIds?: string[];
}

export interface CalendarListItem {
  id: string;
  name: string;
  isPrimary: boolean;
  isSelected: boolean;
}
