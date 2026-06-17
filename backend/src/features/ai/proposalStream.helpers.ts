/**
 * Helpers for parsing partially-streamed JSON from Anthropic's input_json_delta events.
 * As the model generates tool-use JSON incrementally, we detect when complete
 * section objects appear in the accumulating buffer.
 */

interface PartialBlock {
  id: string;
  type: string;
  content?: string;
  chartData?: unknown;
  tableData?: unknown;
  metrics?: unknown[];
  timelineItems?: unknown[];
  calloutVariant?: string;
  comparisonColumns?: unknown[];
  layout?: string;
}

interface PartialSection {
  id: string;
  type: string;
  title: string;
  content?: string;
  blocks?: PartialBlock[];
  order: number;
}

/**
 * Attempts to extract completed section objects from a partially-streamed JSON string.
 * The JSON is expected to be the `sections` array inside `{ "sections": [...] }`.
 *
 * Strategy: We look for complete JSON objects within the accumulated string by
 * attempting to parse progressively. Each time we find a new complete object
 * beyond what we've already parsed, we return it.
 *
 * @param accumulated - The full accumulated JSON string so far
 * @param alreadyParsedCount - How many sections have already been extracted
 * @returns Array of newly completed sections (may be empty)
 */
export function tryParseCompletedSections(
  accumulated: string,
  alreadyParsedCount: number,
): PartialSection[] {
  const newSections: PartialSection[] = [];

  // Try to extract the sections array from the partial JSON
  // The format is: {"sections":[{...},{...},...
  const sectionsMatch = accumulated.match(/"sections"\s*:\s*\[/);
  if (!sectionsMatch) return newSections;

  const arrayStart = accumulated.indexOf('[', sectionsMatch.index!);
  if (arrayStart === -1) return newSections;

  // Walk through the string finding complete JSON objects
  let depth = 0;
  let inString = false;
  let escaped = false;
  let objectStart = -1;
  let objectCount = 0;

  for (let i = arrayStart + 1; i < accumulated.length; i++) {
    const char = accumulated[i];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (char === '\\') {
      escaped = true;
      continue;
    }

    if (char === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (char === '{') {
      if (depth === 0) {
        objectStart = i;
      }
      depth++;
    } else if (char === '}') {
      depth--;
      if (depth === 0 && objectStart !== -1) {
        objectCount++;
        // Only process newly completed objects
        if (objectCount > alreadyParsedCount) {
          const objectStr = accumulated.slice(objectStart, i + 1);
          try {
            const parsed = JSON.parse(objectStr) as PartialSection;
            if (parsed.id && parsed.type && parsed.title && (parsed.content !== undefined || parsed.blocks !== undefined)) {
              newSections.push(parsed);
            }
          } catch {
            // Incomplete JSON — will try again on next delta
          }
        }
        objectStart = -1;
      }
    }
  }

  return newSections;
}
