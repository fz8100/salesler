/* eslint-disable no-restricted-syntax */
import { View, Text } from '@react-pdf/renderer';
import { styles, colors } from '../pdfStyles';

interface TableData {
  headers: string[];
  rows: string[][];
  caption?: string;
}

interface PdfTableBlockProps {
  tableData: TableData;
}

export default function PdfTableBlock({ tableData }: PdfTableBlockProps) {
  if (!tableData || !tableData.headers || tableData.headers.length === 0) return null;

  const { headers, rows, caption } = tableData;
  const colWidth = `${Math.floor(90 / headers.length)}%`;

  return (
    <View style={styles.blockWrapper} wrap>
      {caption && <Text style={styles.tableCaption}>{caption}</Text>}

      {/* Header row */}
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: colors.bgLight,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          paddingVertical: 6,
          paddingHorizontal: 6,
        }}
      >
        {headers.map((header, i) => (
          <Text
            key={`hdr-${i}`}
            style={{
              width: colWidth,
              fontSize: 8,
              fontFamily: 'Helvetica-Bold',
              color: colors.secondary,
              textTransform: 'uppercase',
              paddingHorizontal: 4,
            }}
          >
            {header}
          </Text>
        ))}
      </View>

      {/* Data rows */}
      {(rows || []).map((row, ri) => (
        <View
          key={`row-${ri}`}
          style={{
            flexDirection: 'row',
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            paddingVertical: 5,
            paddingHorizontal: 6,
            backgroundColor: ri % 2 === 0 ? colors.white : colors.bgLight,
          }}
        >
          {headers.map((_, ci) => (
            <Text
              key={`cell-${ri}-${ci}`}
              style={{
                width: colWidth,
                fontSize: 8,
                color: colors.primary,
                paddingHorizontal: 4,
              }}
            >
              {row[ci] ?? ''}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}
