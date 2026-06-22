/* eslint-disable no-restricted-syntax */
import { Page, View, Text, Svg, Defs, Stop, LinearGradient, Rect, Circle } from '@react-pdf/renderer';
import { styles, colors } from './pdfStyles';
import { COLORS } from '@/lib/designTokens';

interface PdfCoverSectionProps {
  title: string;
  contactName?: string;
  contactEmail?: string;
  preparedBy?: string;
  workspaceName?: string;
  date: string;
  brandColor?: string;
}

/**
 * Lightens a hex color by the given percentage (0-1).
 * Returns an rgba string suitable for react-pdf.
 */
function lightenColor(hex: string, percent: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const amt = Math.round(255 * percent);
  const r = Math.min(255, (num >> 16) + amt);
  const g = Math.min(255, ((num >> 8) & 0x00ff) + amt);
  const b = Math.min(255, (num & 0x0000ff) + amt);
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Extracts month-year from a date string like "June 17, 2026".
 */
function formatCoverDate(dateStr: string): string {
  const parts = dateStr.split(', ');
  if (parts.length === 2) {
    const monthDay = parts[0].split(' ');
    if (monthDay.length >= 2) {
      return `${monthDay[0]} ${parts[1]}`;
    }
  }
  return dateStr;
}

export default function PdfCoverSection({
  title,
  contactName,
  contactEmail,
  preparedBy,
  workspaceName,
  date,
  brandColor,
}: PdfCoverSectionProps) {
  const accentColor = brandColor || colors.accent;
  const accentLight = lightenColor(accentColor.replace('rgb', '').startsWith('#') ? accentColor : COLORS.primary[500], 0.4);
  const coverDate = formatCoverDate(date);

  return (
    <Page size="A4" style={styles.coverPage}>
      {/* Full-width gradient accent bar at the top */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 6 }}>
        <Svg width="595" height="6" style={{ width: '100%', height: 6 }}>
          <Defs>
            <LinearGradient id="accentGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor={accentColor} />
              <Stop offset="100%" stopColor={accentLight} />
            </LinearGradient>
          </Defs>
          <Rect width="595" height="6" fill="url(#accentGradient)" />
        </Svg>
      </View>

      {/* Geometric background circle — bottom-right, very low opacity */}
      <View style={{ position: 'absolute', bottom: -40, right: -60 }}>
        <Svg width="400" height="400">
          <Circle cx="300" cy="300" r="280" fill={accentColor} opacity={0.06} />
        </Svg>
      </View>

      {/* Main cover content */}
      <View>
        <Text style={styles.coverTitle}>{title}</Text>
        <Text style={styles.coverSubtitle}>Professional Services Proposal</Text>

        {/* Professional contact card */}
        <View style={styles.coverContactBox}>
          <Text style={styles.coverContactLabel}>Details</Text>
          {contactName && (
            <Text style={styles.coverMeta}>
              Prepared for: {contactName}
              {contactEmail ? ` (${contactEmail})` : ''}
            </Text>
          )}
          {preparedBy && (
            <Text style={styles.coverMeta}>Prepared by: {preparedBy}</Text>
          )}
          {workspaceName && (
            <Text style={styles.coverMeta}>{workspaceName}</Text>
          )}
          <Text style={styles.coverMeta}>{coverDate}</Text>
        </View>
      </View>

      {/* Footer */}
      <View style={styles.footer}>
        <Text>Confidential</Text>
        <Text>Generated with Salesler</Text>
      </View>
    </Page>
  );
}
