export type AssistantTab = 'chat' | 'dictate' | 'search';
export type VoiceEngine = 'browser' | 'gemini';
export type AiBackendMode = 'local_ollama' | 'cloud';
export type ScopePreset = 'all' | 'current' | 'custom';

export interface DictationEntry {
  id: string;
  text: string;
  engine: string;
  createdAt: string;
}

export interface LocalOllamaStatus {
  running: boolean;
  baseUrl: string;
  models: string[];
  recommendedModel: string | null;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

export interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  addEventListener: (type: 'error', listener: (e: { error?: string }) => void) => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface DocumentPiPWindowLike extends Window {
  document: Document;
}

export interface DocumentPiPApiLike {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<DocumentPiPWindowLike>;
  window?: DocumentPiPWindowLike | null;
}

export const VOICE_PREFS_KEY = 'vyutpatti.floating_kb_prefs.v2';

export interface SavedPrefs {
  voiceEngine: VoiceEngine;
  aiBackend: AiBackendMode;
  localOllamaModel: string;
  speechLang: string;
  autoPolishBrowserVoice: boolean;
  autoSendVoice: boolean;
  autoCopyDictation: boolean;
  userExplicitBackend?: boolean;
}

export function getDocumentPiP(): DocumentPiPApiLike | null {
  if (typeof window === 'undefined') return null;
  const pip = (window as unknown as { documentPictureInPicture?: DocumentPiPApiLike })
    .documentPictureInPicture;
  return pip && typeof pip.requestWindow === 'function' ? pip : null;
}

export function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

export function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function copyStylesToPipDocument(targetDoc: Document): void {
  targetDoc.head.innerHTML = '';
  for (const node of Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))) {
    if (node.tagName === 'LINK') {
      const link = node as HTMLLinkElement;
      const cloned = targetDoc.createElement('link');
      cloned.rel = 'stylesheet';
      cloned.href = link.href;
      targetDoc.head.appendChild(cloned);
    } else if (node.tagName === 'STYLE') {
      const cloned = targetDoc.createElement('style');
      cloned.textContent = node.textContent;
      targetDoc.head.appendChild(cloned);
    }
  }
}

export function syncRootThemeToPip(targetDoc: Document): void {
  const srcRoot = document.documentElement;
  const dstRoot = targetDoc.documentElement;
  dstRoot.className = srcRoot.className;
  for (const attr of Array.from(srcRoot.attributes)) {
    if (attr.name.startsWith('data-') || attr.name === 'style') {
      dstRoot.setAttribute(attr.name, attr.value);
    }
  }
  targetDoc.body.className = document.body.className;
  targetDoc.body.style.margin = '0';
  targetDoc.body.style.overflow = 'hidden';
  targetDoc.body.style.backgroundColor = 'var(--bg-surface)';
  targetDoc.body.style.color = 'var(--text-primary)';
}

export function loadPrefs(speechSupported: boolean): SavedPrefs {
  try {
    const raw = localStorage.getItem(VOICE_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
      return {
        voiceEngine:
          parsed.voiceEngine === 'gemini' || !speechSupported ? 'gemini' : 'browser',
        aiBackend: parsed.aiBackend === 'cloud' ? 'cloud' : 'local_ollama',
        localOllamaModel: typeof parsed.localOllamaModel === 'string' ? parsed.localOllamaModel : '',
        speechLang: typeof parsed.speechLang === 'string' ? parsed.speechLang : 'zh-TW',
        autoPolishBrowserVoice: parsed.autoPolishBrowserVoice !== false,
        autoSendVoice: Boolean(parsed.autoSendVoice),
        autoCopyDictation: parsed.autoCopyDictation !== false,
        userExplicitBackend: Boolean(parsed.userExplicitBackend),
      };
    }
  } catch {
    // ignore
  }
  return {
    voiceEngine: speechSupported ? 'browser' : 'gemini',
    aiBackend: 'local_ollama',
    localOllamaModel: '',
    speechLang: 'zh-TW',
    autoPolishBrowserVoice: true,
    autoSendVoice: false,
    autoCopyDictation: true,
    userExplicitBackend: false,
  };
}

export function savePrefs(next: SavedPrefs): void {
  try {
    localStorage.setItem(VOICE_PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}
