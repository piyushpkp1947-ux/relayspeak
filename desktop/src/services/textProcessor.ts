import type { CleanupIntensity, DictionaryEntry, Snippet, StyleTone } from '../types/domain';

const FILLERS_STANDARD = /\b(uh+|um+|er+|ah+|like,?\s+you know|you know,?|i mean,?)\b/gi;
const FILLERS_POLISHED = /\b(uh+|um+|er+|ah+|like,?\s+you know|you know,?|i mean,?|actually,?|basically,?|literally,?)\b/gi;

export interface ProcessDictationInput {
  rawText: string;
  intensity: CleanupIntensity;
  tone: StyleTone;
  dictionary: DictionaryEntry[];
  snippets: Snippet[];
  preserveMathAndCode?: boolean;
}

const PROTECTED_TOKEN_RX =
  /(\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$[A-Za-z_][A-Za-z0-9_]*|`[^`]+`|--[a-z0-9][a-z0-9-]*(?:=[^\s]+)?|[A-Za-z_][A-Za-z0-9_]*(?:\([^)]*\)|\.[A-Za-z0-9_]+|_[A-Za-z0-9_]+)+|(?:<=|>=|!=|==|=>|\^\d+)|[A-Za-z]\s*(?:[+\-*/=^]|<=|>=|<|>)\s*[A-Za-z0-9(][^\s,.!?]*)/g;

export function cleanDictatedText({
  rawText,
  intensity,
  tone,
  dictionary,
  snippets,
  preserveMathAndCode = true,
}: ProcessDictationInput): string {
  let text = rawText.trim();
  if (!text) return '';

  // 1. Snippet match (exact spoken trigger phrase)
  const normalized = text.toLowerCase().replace(/[.!?]+$/, '').trim();
  const matchedSnippet = snippets.find(
    (s) => s.triggerPhrase.trim().toLowerCase() === normalized
  );
  if (matchedSnippet) {
    return matchedSnippet.expansionText;
  }

  // Mask equations, CLI flags, env vars, and code symbols before filler/grammar cleanup
  const preservedSpans: string[] = [];
  if (preserveMathAndCode) {
    text = text.replace(PROTECTED_TOKEN_RX, (match) => {
      const idx = preservedSpans.push(match) - 1;
      return `@@KEEP_${idx}@@`;
    });
  }

  // 2. Remove fillers and false starts ("wait no" / "scratch that")
  if (intensity === 'light') {
    text = text.replace(/\b(uh+|um+)\b/gi, '');
  } else if (intensity === 'standard') {
    text = text.replace(FILLERS_STANDARD, '');
  } else {
    text = text.replace(FILLERS_POLISHED, '');
  }

  // Handle simple spoken self-correction cue ("no wait", "actually make that")
  text = text.replace(/^.*?\b(?:scratch that|no wait|make that)\b[,:\s]*/i, '');

  // Normalize extra spaces and comma gaps
  text = text
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.!?])/g, '$1')
    .trim();

  // 3. Apply custom Dictionary casing/spelling
  for (const entry of dictionary) {
    const escaped = entry.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`\\b${escaped}\\b`, 'gi');
    text = text.replace(rx, entry.term);
    if (entry.phoneticHint.trim()) {
      const hintEscaped = entry.phoneticHint
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      text = text.replace(new RegExp(`\\b${hintEscaped}\\b`, 'gi'), entry.term);
    }
  }

  // Restore protected math & code tokens verbatim
  if (preserveMathAndCode && preservedSpans.length > 0) {
    text = text.replace(/@@KEEP_(\d+)@@/g, (_m, idx) => preservedSpans[Number(idx)] ?? '');
  }

  // 4. Tone formatting (avoid altering literal leading expressions or formulas)
  const startsWithLiteral = preserveMathAndCode && PROTECTED_TOKEN_RX.test(text);
  PROTECTED_TOKEN_RX.lastIndex = 0;

  if (text.length > 0 && !startsWithLiteral && /^[a-z]/.test(text)) {
    text = text[0].toUpperCase() + text.slice(1);
  }

  const containsFormula = preserveMathAndCode && /[=+\-*/^<>]|\\frac|\\sum/.test(text);
  if (tone === 'very_casual') {
    text = text.replace(/\.$/, '');
  } else if (tone === 'excited' && !containsFormula) {
    text = text.replace(/[.!?]*$/, '!');
  } else if (!/[.!?]$/.test(text) && tone !== 'technical' && !containsFormula) {
    text = `${text}.`;
  }

  return text;
}

/** Yields progressive word chunks for low-latency incremental streaming preview. */
export function buildStreamingChunks(cleanedText: string, wordsPerChunk = 3): string[] {
  const tokens = cleanedText.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const chunks: string[] = [];
  for (let i = 0; i < tokens.length; i += wordsPerChunk) {
    chunks.push(tokens.slice(0, i + wordsPerChunk).join(' '));
  }
  return chunks;
}

export function transformWithCommand(selectedText: string, instruction: string): string {
  const cleanInstruction = instruction.trim().toLowerCase();
  const base = selectedText.trim();

  if (!base) {
    return `Draft from voice command ("${instruction.trim()}"): Ready to share the updated timeline and next steps today.`;
  }
  if (cleanInstruction.includes('short') || cleanInstruction.includes('concise')) {
    const words = base.split(/\s+/);
    const trimmed = words.slice(0, Math.max(6, Math.ceil(words.length * 0.55))).join(' ');
    return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
  }
  if (cleanInstruction.includes('formal') || cleanInstruction.includes('polite')) {
    return `Hello — ${base.charAt(0).toLowerCase() + base.slice(1)} Please let me know if you have any questions.`;
  }
  if (cleanInstruction.includes('bullet') || cleanInstruction.includes('list')) {
    return base
      .split(/(?<=[.!?])\s+/)
      .filter(Boolean)
      .map((s) => `- ${s}`)
      .join('\n');
  }
  return `${base} (Updated per command: "${instruction.trim()}")`;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}
