import type { CitationItem } from './types.js';

export interface StreamCallbacks {
  onTextDelta?: (text: string) => void;
  onThoughtDelta?: (thought: string) => void;
  onCitations?: (citations: CitationItem[]) => void;
  signal?: AbortSignal;
}

export interface InteractionUsage {
  total_input_tokens?: number;
  total_output_tokens?: number;
  total_thought_tokens?: number;
  total_cached_tokens?: number;
  total_tokens?: number;
}

interface RawInteractionStreamEvent {
  event_type?: string;
  delta?: {
    type?: string;
    text?: string;
    content?: { text?: string };
    annotations?: unknown;
  };
  interaction?: {
    id?: string;
    output_text?: string;
    usage?: InteractionUsage;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; annotations?: unknown }>;
    }>;
  };
}

function dedupeCitations(list: CitationItem[]): CitationItem[] {
  const seen = new Set<string>();
  const out: CitationItem[] = [];
  for (const item of list) {
    if (!item.url || seen.has(item.url)) continue;
    seen.add(item.url);
    out.push(item);
  }
  return out;
}

function extractCitationsFromAnnotations(annotations: unknown): CitationItem[] {
  if (!Array.isArray(annotations)) return [];
  const results: CitationItem[] = [];
  for (const ann of annotations) {
    if (ann && typeof ann === 'object' && 'type' in ann && (ann as { type: string }).type === 'url_citation') {
      const urlCit = ann as { title?: string; url?: string };
      if (urlCit.url) {
        results.push({ title: urlCit.title, url: urlCit.url });
      }
    }
  }
  return results;
}

export async function consumeInteractionStream(
  stream: AsyncIterable<unknown>,
  callbacks: StreamCallbacks = {},
): Promise<{
  fullText: string;
  thoughtSummary: string;
  citations: CitationItem[];
  interactionId?: string;
  usage?: InteractionUsage;
}> {
  let fullText = '';
  let thoughtSummary = '';
  const rawCitations: CitationItem[] = [];
  let interactionId: string | undefined;
  let usage: InteractionUsage | undefined;

  for await (const rawEvent of stream) {
    if (callbacks.signal?.aborted) {
      throw new Error('使用者已中止處理。');
    }
    const event = (rawEvent ?? {}) as RawInteractionStreamEvent;
    if (event.event_type === 'interaction.created' && event.interaction?.id) {
      interactionId = event.interaction.id;
    } else if (event.event_type === 'step.delta' && event.delta) {
      const delta = event.delta;
      if (delta.type === 'text' && typeof delta.text === 'string') {
        fullText += delta.text;
        callbacks.onTextDelta?.(delta.text);
      } else if (delta.type === 'thought_summary') {
        const thoughtText =
          typeof delta.content?.text === 'string'
            ? delta.content.text
            : typeof delta.text === 'string'
              ? delta.text
              : '';
        if (thoughtText) {
          thoughtSummary += thoughtText;
          callbacks.onThoughtDelta?.(thoughtText);
        }
      } else if (delta.type === 'text_annotation_delta') {
        const extracted = extractCitationsFromAnnotations(delta.annotations);
        if (extracted.length > 0) {
          rawCitations.push(...extracted);
          callbacks.onCitations?.(dedupeCitations(rawCitations));
        }
      }
    } else if (event.event_type === 'interaction.completed' && event.interaction) {
      if (event.interaction.id) {
        interactionId = event.interaction.id;
      }
      if (event.interaction.usage) {
        usage = event.interaction.usage;
      }
      if (!fullText && typeof event.interaction.output_text === 'string' && event.interaction.output_text) {
        fullText = event.interaction.output_text;
        callbacks.onTextDelta?.(fullText);
      }
      const steps = event.interaction.steps;
      if (Array.isArray(steps)) {
        for (const step of steps) {
          if (step?.type === 'model_output' && Array.isArray(step.content)) {
            for (const part of step.content) {
              if (part?.type === 'text' && Array.isArray(part.annotations)) {
                rawCitations.push(...extractCitationsFromAnnotations(part.annotations));
              }
            }
          }
        }
      }
    }
  }

  const citations = dedupeCitations(rawCitations);
  if (citations.length > 0) {
    callbacks.onCitations?.(citations);
  }

  return {
    fullText: fullText.trim(),
    thoughtSummary: thoughtSummary.trim(),
    citations,
    interactionId,
    usage,
  };
}
