/* eslint-disable no-restricted-syntax */
import { View, Text } from '@react-pdf/renderer';
import { styles, colors } from '../pdfStyles';

interface TimelineItem {
  date: string;
  title: string;
  description?: string;
}

interface PdfTimelineBlockProps {
  timelineItems: TimelineItem[];
}

const timelineLineColor = colors.border;

export default function PdfTimelineBlock({ timelineItems }: PdfTimelineBlockProps) {
  if (!timelineItems || timelineItems.length === 0) return null;

  return (
    <View style={styles.blockWrapper} wrap>
      <View style={styles.timelineContainer}>
        {timelineItems.map((item, i) => {
          const isLast = i === timelineItems.length - 1;

          return (
            <View key={`tl-${i}`} style={styles.timelineItem}>
              {/* Dot column with optional connecting line */}
              <View style={{ alignItems: 'center', marginRight: 10 }}>
                <View style={styles.timelineDot} />
                {!isLast && (
                  <View
                    style={{
                      width: 1,
                      flex: 1,
                      backgroundColor: timelineLineColor,
                      minHeight: 20,
                    }}
                  />
                )}
              </View>

              {/* Content */}
              <View style={styles.timelineContent}>
                <Text style={styles.timelineDate}>{item.date}</Text>
                <Text style={styles.timelineTitle}>{item.title}</Text>
                {item.description && (
                  <Text style={styles.timelineDesc}>{item.description}</Text>
                )}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
