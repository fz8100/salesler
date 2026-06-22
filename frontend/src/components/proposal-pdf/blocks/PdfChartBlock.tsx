/* eslint-disable no-restricted-syntax */
import { View, Text } from '@react-pdf/renderer';
import { styles, colors } from '../pdfStyles';
import { COLORS } from '@/lib/designTokens';

interface ChartDataset {
  name: string;
  values: number[];
  color?: string;
}

interface ChartData {
  labels: string[];
  datasets: ChartDataset[];
  title?: string;
  note?: string;
}

const CHART_COLORS = [COLORS.primary[500], COLORS.primary[400], COLORS.primary[300], COLORS.primary[200], COLORS.primary[500], COLORS.primary[400]];

type ChartBlockSubType = 'chart/bar' | 'chart/donut' | 'chart/funnel';

interface PdfChartBlockProps {
  chartData: ChartData;
  type?: ChartBlockSubType;
}

/* ------------------------------------------------------------------ */
/*  Bar chart                                                          */
/* ------------------------------------------------------------------ */
function BarChart({ data }: { data: ChartData }) {
  const { labels, datasets } = data;
  if (!labels || labels.length === 0 || !datasets || datasets.length === 0) return null;

  const maxVal = Math.max(
    ...datasets.map((ds) => Math.max(...ds.values, 0)),
    1,
  );

  const barHeight = 16;
  const groupGap = 14;

  const groups = labels.map((label, li) => {
    const bars = datasets.map((ds, di) => {
      const val = ds.values[li] ?? 0;
      const pct = Math.max(0, (val / maxVal) * 100);
      const barColor = ds.color ?? CHART_COLORS[di % CHART_COLORS.length];
      return (
        <View
          key={`bar-${li}-${di}`}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            marginBottom: 2,
          }}
        >
          <Text
            style={{
              width: '30%',
              fontSize: 7,
              color: colors.secondary,
              paddingRight: 4,
            }}
          >
            {ds.name}
          </Text>
          <View
            style={{
              width: '70%',
              height: barHeight,
              backgroundColor: colors.bgLight,
              borderRadius: 3,
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: `${pct}%` as unknown as number,
                height: '100%',
                backgroundColor: barColor,
                borderRadius: 3,
              }}
            />
          </View>
          <Text
            style={{
              width: 28,
              fontSize: 7,
              textAlign: 'right',
              paddingLeft: 4,
              color: colors.primary,
            }}
          >
            {val}
          </Text>
        </View>
      );
    });

    return (
      <View key={`group-${li}`} style={{ marginBottom: groupGap }}>
        <Text
          style={{
            fontSize: 8,
            fontFamily: 'Helvetica-Bold',
            color: colors.primary,
            marginBottom: 4,
          }}
        >
          {label}
        </Text>
        {bars}
      </View>
    );
  });

  return <View style={{ marginVertical: 6 }}>{groups}</View>;
}

/* ------------------------------------------------------------------ */
/*  Donut chart  (simplified — horizontal stacked segments)           */
/* ------------------------------------------------------------------ */
function DonutChart({ data }: { data: ChartData }) {
  const { labels, datasets } = data;
  if (!labels || labels.length === 0) return null;

  // Flatten: one row per label showing dataset contributions as coloured blocks
  const groups = labels.map((label, li) => {
    const total = datasets.reduce((sum, ds) => sum + (ds.values[li] ?? 0), 0) || 1;
    return (
      <View key={`donut-row-${li}`} style={{ marginBottom: 10 }}>
        <Text
          style={{
            fontSize: 8,
            fontFamily: 'Helvetica-Bold',
            color: colors.primary,
            marginBottom: 4,
          }}
        >
          {label} {total > 0 ? `(${total})` : ''}
        </Text>
        <View style={{ flexDirection: 'row', height: 14, borderRadius: 3, overflow: 'hidden' }}>
          {datasets.map((ds, di) => {
            const val = ds.values[li] ?? 0;
            const pct = (val / total) * 100;
            if (pct <= 0) return null;
            return (
              <View
                key={`seg-${li}-${di}`}
                style={{
                  width: `${pct}%` as unknown as number,
                  height: '100%',
                  backgroundColor: ds.color ?? CHART_COLORS[di % CHART_COLORS.length],
                }}
              />
            );
          })}
        </View>
        {/* Legend */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4, gap: 6 }}>
          {datasets.map((ds, di) => {
            const barColor = ds.color ?? CHART_COLORS[di % CHART_COLORS.length];
            return (
              <View key={`legend-${li}-${di}`} style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View
                  style={{
                    width: 7,
                    height: 7,
                    backgroundColor: barColor,
                    borderRadius: 1,
                    marginRight: 3,
                  }}
                />
                <Text style={{ fontSize: 7, color: colors.secondary }}>{ds.name}</Text>
              </View>
            );
          })}
        </View>
      </View>
    );
  });

  return <View style={{ marginVertical: 6 }}>{groups}</View>;
}

/* ------------------------------------------------------------------ */
/*  Funnel chart  — horizontal bars with decreasing widths             */
/* ------------------------------------------------------------------ */
function FunnelChart({ data }: { data: ChartData }) {
  const { labels, datasets } = data;
  if (!labels || labels.length === 0) return null;

  const values = datasets.length > 0 ? datasets[0].values : [];
  const maxVal = Math.max(...values, 1);
  // Use the first dataset color or a default
  const funnelColor = datasets[0]?.color ?? CHART_COLORS[0];

  const rows = labels.map((label, i) => {
    const val = values[i] ?? 0;
    const pct = Math.max(5, (val / maxVal) * 100);

    return (
      <View key={`funnel-${i}`} style={{ marginBottom: 6 }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: `${pct}%` as unknown as number,
              height: 22,
              backgroundColor: funnelColor,
              borderRadius: 3,
              justifyContent: 'center',
              alignItems: 'center',
              opacity: 1 - i * 0.12,
            }}
          >
            <Text
              style={{
                fontSize: 7,
                fontFamily: 'Helvetica-Bold',
                color: colors.white,
              }}
            >
              {label}: {val}
            </Text>
          </View>
        </View>
      </View>
    );
  });

  return <View style={{ marginVertical: 6 }}>{rows}</View>;
}

/* ------------------------------------------------------------------ */
/*  Entry point                                                        */
/* ------------------------------------------------------------------ */
export default function PdfChartBlock({ chartData, type }: PdfChartBlockProps) {
  if (!chartData || !chartData.labels || chartData.labels.length === 0) return null;

  // If an explicit type is provided, use it; otherwise auto-detect
  let chartType: 'bar' | 'donut' | 'funnel';
  if (type === 'chart/funnel') {
    chartType = 'funnel';
  } else if (type === 'chart/donut') {
    chartType = 'donut';
  } else if (type === 'chart/bar') {
    chartType = 'bar';
  } else {
    chartType = chartData.datasets && chartData.datasets.length > 1 ? 'donut' : 'bar';
  }

  return (
    <View style={styles.blockWrapper} wrap>
      {chartData.title && <Text style={styles.chartTitle}>{chartData.title}</Text>}

      {chartType === 'bar' && <BarChart data={chartData} />}
      {chartType === 'donut' && <DonutChart data={chartData} />}
      {chartType === 'funnel' && <FunnelChart data={chartData} />}

      {chartData.note && <Text style={styles.chartNote}>{chartData.note}</Text>}
    </View>
  );
}
