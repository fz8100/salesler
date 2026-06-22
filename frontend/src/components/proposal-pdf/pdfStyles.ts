/* eslint-disable no-restricted-syntax */
import { StyleSheet } from '@react-pdf/renderer';
import { COLORS } from '@/lib/designTokens';

export const colors = {
  primary: '#1e293b',
  secondary: '#64748b',
  accent: COLORS.chart.purple,
  border: '#e2e8f0',
  bgLight: '#f8fafc',
  white: COLORS.card,
  green: COLORS.success.DEFAULT,
  muted: '#94a3b8',
};

export const styles = StyleSheet.create({
  page: {
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: colors.primary,
    paddingTop: 50,
    paddingBottom: 50,
    paddingHorizontal: 50,
  },
  // Cover
  coverPage: {
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: colors.primary,
    paddingTop: 120,
    paddingBottom: 50,
    paddingHorizontal: 60,
  },
  coverTitle: {
    fontSize: 32,
    fontFamily: 'Helvetica-Bold',
    color: colors.primary,
    marginBottom: 8,
  },
  coverSubtitle: {
    fontSize: 13,
    color: colors.secondary,
    marginBottom: 24,
    fontFamily: 'Helvetica',
  },
  coverMeta: {
    fontSize: 11,
    color: colors.secondary,
    marginBottom: 6,
  },
  coverDivider: {
    width: 60,
    height: 3,
    backgroundColor: colors.accent,
    marginTop: 24,
    marginBottom: 24,
  },
  coverContactBox: {
    backgroundColor: colors.bgLight,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 4,
    padding: 16,
    marginTop: 8,
    marginBottom: 24,
  },
  coverContactLabel: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  // Sections
  section: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: 'Helvetica-Bold',
    color: colors.primary,
    marginBottom: 10,
    marginTop: 0,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 8,
  },
  sectionTitleUnderline: {
    height: 1,
    backgroundColor: colors.accent,
    width: 40,
    marginTop: 4,
    marginBottom: 12,
  },
  sectionBody: {
    // Container for parsed markdown content within each section
  },
  paragraph: {
    fontSize: 10.5,
    lineHeight: 1.6,
    color: colors.primary,
    marginBottom: 8,
  },
  bold: {
    fontFamily: 'Helvetica-Bold',
  },
  italic: {
    fontStyle: 'italic',
  },
  bulletItem: {
    flexDirection: 'row',
    marginBottom: 4,
    paddingLeft: 8,
  },
  bulletDot: {
    width: 14,
    fontSize: 10.5,
    color: colors.secondary,
  },
  bulletText: {
    flex: 1,
    fontSize: 10.5,
    lineHeight: 1.6,
    color: colors.primary,
  },
  // Pricing table
  table: {
    marginTop: 8,
    marginBottom: 8,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: colors.bgLight,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  colDesc: { width: '45%', fontSize: 9 },
  colQty: { width: '15%', fontSize: 9, textAlign: 'center' },
  colUnit: { width: '20%', fontSize: 9, textAlign: 'right' },
  colTotal: { width: '20%', fontSize: 9, textAlign: 'right' },
  tableHeaderText: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: colors.secondary,
    textTransform: 'uppercase',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingTop: 10,
    paddingHorizontal: 8,
  },
  totalLabel: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: colors.primary,
    marginRight: 20,
  },
  totalValue: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: colors.primary,
  },
  // Signature
  signatureBlock: {
    marginTop: 30,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 16,
  },
  signatureImage: {
    width: 180,
    height: 60,
    marginBottom: 8,
  },
  signatureMeta: {
    fontSize: 9,
    color: colors.secondary,
    marginBottom: 3,
  },
  // Footer
  footer: {
    position: 'absolute',
    bottom: 25,
    left: 50,
    right: 50,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 8,
    color: colors.muted,
  },
  // Block renderer styles
  blockWrapper: {
    marginBottom: 12,
  },
  headingBlock: {
    fontSize: 14,
    fontFamily: 'Helvetica-Bold',
    color: colors.primary,
    marginTop: 16,
    marginBottom: 12,
  },
  calloutBox: {
    borderLeftWidth: 3,
    paddingLeft: 10,
    paddingVertical: 8,
    marginVertical: 8,
    borderRadius: 4,
  },
  calloutContent: {
    fontSize: 9.5,
    lineHeight: 1.5,
    color: colors.primary,
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 8,
  },
  metricCard: {
    flex: 1,
    minWidth: '45%',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    padding: 10,
    backgroundColor: colors.white,
  },
  metricLabel: {
    fontSize: 7,
    fontFamily: 'Helvetica-Bold',
    color: colors.secondary,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 16,
    fontFamily: 'Helvetica-Bold',
    color: colors.primary,
  },
  metricTrend: {
    fontSize: 8,
    marginTop: 2,
  },
  timelineContainer: {
    marginVertical: 8,
    paddingLeft: 4,
  },
  timelineItem: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.accent,
    marginTop: 4,
    marginRight: 10,
  },
  timelineContent: {
    flex: 1,
  },
  timelineDate: {
    fontSize: 8,
    color: colors.secondary,
    marginBottom: 2,
  },
  timelineTitle: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: colors.primary,
    marginBottom: 2,
  },
  timelineDesc: {
    fontSize: 9,
    color: colors.secondary,
    lineHeight: 1.4,
  },
  tableCaption: {
    fontSize: 8,
    color: colors.secondary,
    marginBottom: 4,
  },
  comparisonContainer: {
    flexDirection: 'row',
    gap: 12,
    marginVertical: 8,
  },
  comparisonColumn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    padding: 10,
    backgroundColor: colors.bgLight,
  },
  comparisonHeading: {
    fontSize: 10,
    fontFamily: 'Helvetica-Bold',
    color: colors.primary,
    marginBottom: 6,
    textAlign: 'center',
  },
  comparisonItem: {
    fontSize: 9,
    color: colors.primary,
    marginBottom: 4,
    lineHeight: 1.4,
  },
  chartTitle: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
    color: colors.primary,
    marginBottom: 6,
  },
  chartNote: {
    fontSize: 7,
    color: colors.muted,
    marginTop: 4,
  },
});
