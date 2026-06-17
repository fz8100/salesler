/* eslint-disable no-restricted-syntax */
import { View, Text } from '@react-pdf/renderer';
import { styles, colors } from '../pdfStyles';

interface MetricItem {
  label: string;
  value: string;
  trend?: 'up' | 'down' | 'neutral';
  trendValue?: string;
}

interface PdfMetricGridBlockProps {
  metrics: MetricItem[];
}

const trendColors: Record<string, string> = {
  up: '#16a34a',
  down: '#dc2626',
  neutral: colors.secondary,
};

const trendSymbols: Record<string, string> = {
  up: '\u25B2',
  down: '\u25BC',
  neutral: '\u25C6',
};

export default function PdfMetricGridBlock({ metrics }: PdfMetricGridBlockProps) {
  if (!metrics || metrics.length === 0) return null;

  return (
    <View style={styles.blockWrapper} wrap>
      <View style={styles.metricGrid}>
        {metrics.map((metric, i) => {
          const trendColor = trendColors[metric.trend ?? 'neutral'];
          const trendSymbol = trendSymbols[metric.trend ?? 'neutral'];

          return (
            <View key={`metric-${i}`} style={styles.metricCard}>
              <Text style={styles.metricLabel}>{metric.label}</Text>
              <Text style={styles.metricValue}>{metric.value}</Text>
              {metric.trend && (
                <Text
                  style={[
                    styles.metricTrend,
                    { color: trendColor },
                  ]}
                >
                  {trendSymbol} {metric.trendValue ?? metric.trend}
                </Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}
