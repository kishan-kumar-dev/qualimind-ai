export function chunkText(
  text: string,
  chunkSize = 1200,
  overlap = 150,
): string[] {
  if (!Number.isInteger(chunkSize) || chunkSize < 100) {
    throw new Error("Chunk size must be an integer of at least 100.");
  }

  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= chunkSize) {
    throw new Error(
      "Overlap must be a non-negative integer smaller than chunk size.",
    );
  }

  const normalized = text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!normalized) return [];

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    let end = Math.min(start + chunkSize, normalized.length);

    if (end < normalized.length) {
      // Prefer ending at a paragraph or sentence boundary.
      const minimumEnd = start + Math.floor(chunkSize * 0.7);

      const paragraphBreak = normalized.lastIndexOf("\n\n", end);
      const sentenceBreak = Math.max(
        normalized.lastIndexOf(". ", end),
        normalized.lastIndexOf("? ", end),
        normalized.lastIndexOf("! ", end),
      );
      const wordBreak = normalized.lastIndexOf(" ", end);

      if (paragraphBreak >= minimumEnd) {
        end = paragraphBreak;
      } else if (sentenceBreak >= minimumEnd) {
        end = sentenceBreak + 1;
      } else if (wordBreak >= minimumEnd) {
        end = wordBreak;
      }
    }

    const chunk = normalized.slice(start, end).trim();

    if (chunk.length >= 20) {
      chunks.push(chunk);
    }

    if (end >= normalized.length) break;

    const nextStart = Math.max(0, end - overlap);

    if (nextStart <= start) {
      throw new Error("Unable to advance knowledge chunk position.");
    }

    start = nextStart;
  }

  return chunks;
}
