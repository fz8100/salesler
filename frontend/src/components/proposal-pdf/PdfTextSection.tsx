import { View, Text } from '@react-pdf/renderer';
import { styles } from './pdfStyles';

interface PdfTextSectionProps {
  title: string;
  content: string;
}

/**
 * Parses simple markdown (bold, italic, bullets, paragraphs) into
 * react-pdf Text/View elements.
 */
function parseMarkdownContent(content: string) {
  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let paragraphBuffer: string[] = [];
  let key = 0;

  const flushParagraph = () => {
    if (paragraphBuffer.length === 0) return;
    const text = paragraphBuffer.join(' ');
    elements.push(
      <Text key={key++} style={styles.paragraph}>
        {parseInline(text)}
      </Text>,
    );
    paragraphBuffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed === '') {
      flushParagraph();
      continue;
    }

    // Bullet items
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ')) {
      flushParagraph();
      const bulletText = trimmed.replace(/^[-*•]\s+/, '');
      elements.push(
        <View key={key++} style={styles.bulletItem}>
          <Text style={styles.bulletDot}>{'•'}</Text>
          <Text style={styles.bulletText}>{parseInline(bulletText)}</Text>
        </View>,
      );
      continue;
    }

    // Numbered items
    const numberedMatch = trimmed.match(/^\d+[.)]\s+(.*)/);
    if (numberedMatch) {
      flushParagraph();
      const num = trimmed.match(/^(\d+)/)?.[1] ?? '';
      elements.push(
        <View key={key++} style={styles.bulletItem}>
          <Text style={styles.bulletDot}>{num}.</Text>
          <Text style={styles.bulletText}>{parseInline(numberedMatch[1])}</Text>
        </View>,
      );
      continue;
    }

    paragraphBuffer.push(trimmed);
  }

  flushParagraph();
  return elements;
}

function parseInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Split on **bold** and *italic* patterns
  const regex = /(\*\*.*?\*\*|\*.*?\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const segment = match[0];
    if (segment.startsWith('**') && segment.endsWith('**')) {
      nodes.push(
        <Text key={match.index} style={styles.bold}>
          {segment.slice(2, -2)}
        </Text>,
      );
    } else if (segment.startsWith('*') && segment.endsWith('*')) {
      nodes.push(
        <Text key={match.index} style={styles.italic}>
          {segment.slice(1, -1)}
        </Text>,
      );
    }
    lastIndex = match.index + segment.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : [text];
}

export default function PdfTextSection({ title, content }: PdfTextSectionProps) {
  return (
    <View>
      <Text style={styles.sectionTitle}>{title}</Text>
      {parseMarkdownContent(content)}
    </View>
  );
}
