import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  Copy,
  Database,
  ExternalLink,
  Globe,
  Loader2,
  Maximize2,
  MessageSquareText,
  Mic,
  MicOff,
  Minimize2,
  PictureInPicture2,
  Plus,
  Send,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  askKnowledgeBase,
  deleteKbSession,
  fetchKbSessions,
  polishVoiceTextApi,
  transcribeVoiceAudioApi,
} from '../api';
import { useI18n } from '../i18n';
import type {
  AppSettings,
  CitationItem,
  DocumentRecord,
  DocumentSummary,
  KbSession,
} from '../types';
import { resolveViewModelOptions } from '../utils/aiProviderModels';
import { MarkdownRenderer } from './MarkdownRenderer';

interface FloatingKbAssistantProps {
  documents: DocumentSummary[];
  activeDoc: DocumentRecord | null;
  settings: AppSettings;
  standaloneNotesCount: number;
  onJumpToDoc: (docId: string, paragraphId?: string) => void;
  onOpenNotesHub: () => void;
  onOpenKnowledgeBase: () => void;
  onOpenSettings: () => void;
}

type AssistantTab = 'chat' | 'dictate';
type VoiceEngine = 'gemini' | 'browser';
type ScopePreset = 'all' | 'current' | 'custom';

interface DictationEntry {
  id: string;
  text: string;
  engine: VoiceEngine;
  modelUsed?: string;
  createdAt: string;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface DocumentPiPWindowLike extends Window {
  document: Document;
}

interface DocumentPiPApiLike {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<DocumentPiPWindowLike>;
  window?: DocumentPiPWindowLike | null;
}

function getDocumentPiP(): DocumentPiPApiLike | null {
  if (typeof window === 'undefined') return null;
  const pip = (window as unknown as { documentPictureInPicture?: DocumentPiPApiLike })
    .documentPictureInPicture;
  return pip && typeof pip.requestWindow === 'function' ? pip : null;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function pickSupportedAudioMime(): string {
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

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function copyStylesToPipDocument(targetDoc: Document) {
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

function syncRootThemeToPip(targetDoc: Document) {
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

const VOICE_PREFS_KEY = 'vyutpatti.floating_kb_prefs.v1';

interface SavedPrefs {
  voiceEngine: VoiceEngine;
  speechLang: string;
  autoSendVoice: boolean;
  autoCopyDictation: boolean;
}

function loadPrefs(): SavedPrefs {
  try {
    const raw = localStorage.getItem(VOICE_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedPrefs>;
      return {
        voiceEngine: parsed.voiceEngine === 'browser' ? 'browser' : 'gemini',
        speechLang: typeof parsed.speechLang === 'string' ? parsed.speechLang : 'zh-TW',
        autoSendVoice: Boolean(parsed.autoSendVoice),
        autoCopyDictation: parsed.autoCopyDictation !== false,
      };
    }
  } catch {
    // ignore
  }
  return {
    voiceEngine: 'gemini',
    speechLang: 'zh-TW',
    autoSendVoice: false,
    autoCopyDictation: true,
  };
}

export function FloatingKbAssistant({
  documents,
  activeDoc,
  settings,
  standaloneNotesCount,
  onJumpToDoc,
  onOpenNotesHub,
  onOpenKnowledgeBase,
  onOpenSettings,
}: FloatingKbAssistantProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<AssistantTab>('chat');

  // Document Picture-in-Picture state
  const [pipWindow, setPipWindow] = useState<DocumentPiPWindowLike | null>(null);
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const pipSupported = useMemo(() => Boolean(getDocumentPiP()), []);
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  // Voice preferences
  const [prefs, setPrefs] = useState<SavedPrefs>(() => loadPrefs());
  const updatePrefs = useCallback((patch: Partial<SavedPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(VOICE_PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Knowledge Base scope & sessions
  const [scopePreset, setScopePreset] = useState<ScopePreset>('all');
  const [customDocIds, setCustomDocIds] = useState<string[]>([]);
  const [scopePickerOpen, setScopePickerOpen] = useState(false);
  const [sessionMenuOpen, setSessionMenuOpen] = useState(false);
  const [sessions, setSessions] = useState<KbSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);

  const modelConfig = resolveViewModelOptions(
    settings,
    (settings.models || []).map((m) => ({ id: m.id, label: m.label })),
    settings.defaultModel || 'gemini-4-neon',
  );
  const [model, setModel] = useState(modelConfig.defaultModel);
  useEffect(() => {
    setModel((prev) =>
      modelConfig.options.some((o) => o.id === prev) ? prev : modelConfig.defaultModel,
    );
  }, [modelConfig.providerId, modelConfig.defaultModel]);

  const [useGoogleSearch, setUseGoogleSearch] = useState(false);
  const [useCloudStore, setUseCloudStore] = useState(Boolean(settings.cloudFileSearchStoreName));
  useEffect(() => {
    if (!settings.cloudFileSearchStoreName) setUseCloudStore(false);
  }, [settings.cloudFileSearchStoreName]);

  // Chat streaming state
  const [chatInput, setChatInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamQuestion, setStreamQuestion] = useState('');
  const [streamText, setStreamText] = useState('');
  const [streamThought, setStreamThought] = useState('');
  const [streamCitations, setStreamCitations] = useState<CitationItem[]>([]);
  const [chatError, setChatError] = useState('');
  const [openThoughts, setOpenThoughts] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Dictation (Typeless) state
  const [dictationDraft, setDictationDraft] = useState('');
  const [dictationHistory, setDictationHistory] = useState<DictationEntry[]>([]);
  const [polishing, setPolishing] = useState(false);

  // Shared Voice Recording state
  const [recording, setRecording] = useState(false);
  const [recordingTarget, setRecordingTarget] = useState<AssistantTab>('chat');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [voiceStatusToast, setVoiceStatusToast] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const chatTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const speechPrefixRef = useRef<string>('');
  const speechFinalRef = useRef<string>('');

  const allQueryableDocIds = useMemo(
    () => [
      ...(standaloneNotesCount > 0 ? ['__standalone_notes__'] : []),
      ...documents.filter((d) => d.paragraphCount > 0).map((d) => d.id),
    ],
    [documents, standaloneNotesCount],
  );

  // Keep custom selection valid if library changes
  useEffect(() => {
    const valid = new Set(['__standalone_notes__', ...documents.map((d) => d.id)]);
    setCustomDocIds((prev) => {
      const kept = prev.filter((id) => valid.has(id));
      return kept.length > 0 ? kept : allQueryableDocIds;
    });
  }, [documents, allQueryableDocIds]);

  // If user closes activeDoc while on 'current' scope, fall back to 'all'
  useEffect(() => {
    if (scopePreset === 'current' && !activeDoc) {
      setScopePreset('all');
    }
  }, [scopePreset, activeDoc]);

  const effectiveDocIds = useMemo(() => {
    if (scopePreset === 'current' && activeDoc) {
      return [activeDoc.id];
    }
    if (scopePreset === 'custom' && customDocIds.length > 0) {
      return customDocIds;
    }
    return allQueryableDocIds;
  }, [scopePreset, activeDoc, customDocIds, allQueryableDocIds]);

  const contextHint = useMemo(() => {
    const parts: string[] = [];
    if (activeDoc?.title) parts.push(`目前閱讀文獻：${activeDoc.title}`);
    if (activeDoc?.authors) parts.push(`作者：${activeDoc.authors}`);
    if (typeof window !== 'undefined') {
      const sel = window.getSelection()?.toString().trim();
      if (sel && sel.length > 1 && sel.length < 400) {
        parts.push(`使用者選取詞句：${sel}`);
      }
    }
    return parts.join('\n');
  }, [activeDoc?.title, activeDoc?.authors, open]);

  // Load KB sessions when opened for the first time
  useEffect(() => {
    if ((!open && !pipWindow) || sessionsLoaded) return;
    setSessionsLoaded(true);
    void fetchKbSessions()
      .then((list) => {
        setSessions(list);
        if (list[0]) setActiveSessionId(list[0].id);
      })
      .catch(() => {});
  }, [open, pipWindow, sessionsLoaded]);

  // Auto-scroll chat to bottom
  useEffect(() => {
    if (tab !== 'chat') return;
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [streamText, streamThought, activeSessionId, sessions.length, tab, open, pipWindow]);

  // Global Alt+Space shortcut to toggle floating assistant (and Esc to collapse)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        if (pipWindow) {
          pipWindow.focus();
          return;
        }
        setOpen((prev) => {
          const next = !prev;
          if (next) {
            setTimeout(() => chatTextareaRef.current?.focus(), 60);
          }
          return next;
        });
      } else if (e.key === 'Escape' && open && !pipWindow && !recording) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, pipWindow, recording]);

  const showToast = useCallback((msg: string) => {
    setVoiceStatusToast(msg);
    window.setTimeout(() => {
      setVoiceStatusToast((curr) => (curr === msg ? '' : curr));
    }, 2600);
  }, []);

  const writeClipboard = useCallback(
    async (text: string, badgeId?: string) => {
      try {
        if (pipWindow?.navigator?.clipboard?.writeText) {
          await pipWindow.navigator.clipboard.writeText(text);
        } else {
          await navigator.clipboard.writeText(text);
        }
        if (badgeId) {
          setCopiedId(badgeId);
          window.setTimeout(() => setCopiedId((c) => (c === badgeId ? null : c)), 1800);
        }
        return true;
      } catch {
        return false;
      }
    },
    [pipWindow],
  );

  // Knowledge Base Ask
  const handleSendChat = useCallback(
    async (rawQuestion: string) => {
      const q = rawQuestion.trim();
      if (!q || streaming) return;
      if (effectiveDocIds.length === 0 && !useCloudStore) {
        setChatError(
          t(
            '知識庫目前尚無可檢索的文獻或筆記，請先匯入文獻或新增筆記。',
            'No documents or notes in the knowledge base yet.',
          ),
        );
        return;
      }

      setTab('chat');
      setChatError('');
      setChatInput('');
      setStreaming(true);
      setStreamQuestion(q);
      setStreamText('');
      setStreamThought('');
      setStreamCitations([]);

      const ctrl = new AbortController();
      abortRef.current = ctrl;

      try {
        await askKnowledgeBase(
          {
            sessionId: activeSessionId || undefined,
            question: q,
            selectedDocIds: effectiveDocIds,
            model,
            thinkingLevel: settings.defaultThinkingLevel || 'medium',
            useCloudStore,
            useGoogleSearch,
          },
          (event, data) => {
            const payload = data as Record<string, unknown>;
            if (event === 'delta' && typeof payload.text === 'string') {
              setStreamText((prev) => prev + payload.text);
            } else if (event === 'thought' && typeof payload.text === 'string') {
              setStreamThought((prev) => prev + payload.text);
            } else if (event === 'citations' && Array.isArray(payload.citations)) {
              setStreamCitations(payload.citations as CitationItem[]);
            } else if (event === 'done') {
              const sess = payload.session as KbSession | undefined;
              const list = payload.sessions as KbSession[] | undefined;
              if (Array.isArray(list)) setSessions(list);
              if (sess) setActiveSessionId(sess.id);
            } else if (event === 'error' && typeof payload.error === 'string') {
              setChatError(payload.error);
            }
          },
          ctrl.signal,
        );
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          setChatError(err instanceof Error ? err.message : t('知識庫問答失敗。', 'KB query failed.'));
        }
      } finally {
        setStreaming(false);
        setStreamQuestion('');
        setStreamText('');
        setStreamThought('');
        setStreamCitations([]);
        abortRef.current = null;
      }
    },
    [
      streaming,
      effectiveDocIds,
      useCloudStore,
      activeSessionId,
      model,
      settings.defaultThinkingLevel,
      useGoogleSearch,
      t,
    ],
  );

  // Stop audio level monitor & media tracks
  const cleanupAudioHardware = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (levelRafRef.current !== null) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupAudioHardware();
      try {
        speechRecRef.current?.abort();
      } catch {
        // ignore
      }
    };
  }, [cleanupAudioHardware]);

  const handleTranscribedResult = useCallback(
    async (text: string, target: AssistantTab, engine: VoiceEngine, modelUsed?: string) => {
      const cleaned = text.trim();
      if (!cleaned) {
        showToast(t('未偵測到有效語音內容', 'No speech detected'));
        return;
      }
      if (target === 'dictate') {
        setDictationDraft(cleaned);
        const entry: DictationEntry = {
          id: `dict-${Date.now()}`,
          text: cleaned,
          engine,
          modelUsed,
          createdAt: new Date().toISOString(),
        };
        setDictationHistory((prev) => [entry, ...prev].slice(0, 12));
        if (prefs.autoCopyDictation) {
          const ok = await writeClipboard(cleaned, entry.id);
          if (ok) showToast(t('已潤飾並自動複製到剪貼簿', 'Polished & copied to clipboard'));
        }
      } else {
        const merged = chatInput.trim() ? `${chatInput.trim()} ${cleaned}` : cleaned;
        if (prefs.autoSendVoice) {
          void handleSendChat(merged);
        } else {
          setChatInput(merged);
          setTimeout(() => chatTextareaRef.current?.focus(), 40);
        }
      }
    },
    [chatInput, handleSendChat, prefs.autoCopyDictation, prefs.autoSendVoice, showToast, t, writeClipboard],
  );

  const stopRecording = useCallback(() => {
    if (!recording) return;
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
      setRecording(false);
      cleanupAudioHardware();
      return;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      setRecording(false);
      cleanupAudioHardware();
    }
  }, [recording, cleanupAudioHardware]);

  const startRecording = useCallback(
    async (target: AssistantTab) => {
      if (recording || transcribing) return;
      setVoiceError('');
      setRecordingTarget(target);
      setRecordingSeconds(0);

      // Engine 1: Free Browser SpeechRecognition
      if (prefs.voiceEngine === 'browser') {
        const Ctor = getSpeechRecognitionCtor();
        if (!Ctor) {
          setVoiceError(
            t(
              '目前瀏覽器不支援 Web Speech 聽寫，請切換為「Gemini 語音」模式。',
              'Web Speech API is not supported in this browser. Switch to Gemini Voice.',
            ),
          );
          return;
        }
        try {
          const rec = new Ctor();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = prefs.speechLang || 'zh-TW';
          speechPrefixRef.current = target === 'dictate' ? dictationDraft.trim() : chatInput.trim();
          speechFinalRef.current = '';

          rec.onresult = (ev) => {
            let interim = '';
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              const chunk = ev.results[i][0]?.transcript || '';
              if (ev.results[i].isFinal) {
                speechFinalRef.current += chunk;
              } else {
                interim += chunk;
              }
            }
            const combined = [speechPrefixRef.current, `${speechFinalRef.current}${interim}`.trim()]
              .filter(Boolean)
              .join(' ');
            if (target === 'dictate') {
              setDictationDraft(combined);
            } else {
              setChatInput(combined);
            }
          };

          rec.onerror = (ev) => {
            if (ev.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
              setVoiceError(
                t(`瀏覽器聽寫錯誤：${ev.error}`, `Speech recognition error: ${ev.error}`),
              );
            }
          };

          rec.onend = () => {
            speechRecRef.current = null;
            setRecording(false);
            cleanupAudioHardware();
            const spoken = speechFinalRef.current.trim();
            if (spoken && target === 'dictate') {
              const full = [speechPrefixRef.current, spoken].filter(Boolean).join(' ');
              const entry: DictationEntry = {
                id: `dict-${Date.now()}`,
                text: full,
                engine: 'browser',
                createdAt: new Date().toISOString(),
              };
              setDictationHistory((prev) => [entry, ...prev].slice(0, 12));
              if (prefs.autoCopyDictation) {
                void writeClipboard(full, entry.id);
              }
            } else if (spoken && target === 'chat' && prefs.autoSendVoice) {
              const full = [speechPrefixRef.current, spoken].filter(Boolean).join(' ');
              void handleSendChat(full);
            }
          };

          speechRecRef.current = rec;
          rec.start();
          setRecording(true);
          recordTimerRef.current = window.setInterval(() => {
            setRecordingSeconds((s) => s + 1);
          }, 1000);
        } catch (err) {
          setVoiceError(
            err instanceof Error ? err.message : t('無法啟動瀏覽器語音聽寫。', 'Failed to start dictation.'),
          );
        }
        return;
      }

      // Engine 2: Gemini Multimodal Audio Transcription + Typeless Academic Polishing
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        setVoiceError(
          t('目前環境不支援麥克風錄音（MediaRecorder）。', 'Microphone recording is not available.'),
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;

        // Live audio level visual feedback
        try {
          const AudioCtx =
            window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            analyser.getByteTimeDomainData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const v = (dataArray[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / dataArray.length);
            setAudioLevel(Math.min(1, rms * 5.5));
            levelRafRef.current = requestAnimationFrame(tick);
          };
          tick();
        } catch {
          // AudioContext meter is optional
        }

        const mime = pickSupportedAudioMime();
        const recorder = mime
          ? new MediaRecorder(stream, { mimeType: mime })
          : new MediaRecorder(stream);
        audioChunksRef.current = [];

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = () => {
          setRecording(false);
          cleanupAudioHardware();
          const chunks = audioChunksRef.current;
          audioChunksRef.current = [];
          const blob = new Blob(chunks, { type: recorder.mimeType || mime || 'audio/webm' });
          if (blob.size < 400) {
            showToast(t('錄音時間過短，已取消', 'Recording too short'));
            return;
          }
          setTranscribing(true);
          setVoiceError('');
          void transcribeVoiceAudioApi(blob, {
            mode: target === 'dictate' ? 'dictate' : 'ask',
            contextHint,
          })
            .then((res) => handleTranscribedResult(res.text, target, 'gemini', res.modelUsed))
            .catch((err) => {
              setVoiceError(
                err instanceof Error
                  ? err.message
                  : t('Gemini 語音辨識失敗，請確認已設定 Gemini API Key。', 'Gemini voice transcription failed.'),
              );
            })
            .finally(() => setTranscribing(false));
        };

        mediaRecorderRef.current = recorder;
        recorder.start(200);
        setRecording(true);
        recordTimerRef.current = window.setInterval(() => {
          setRecordingSeconds((s) => s + 1);
        }, 1000);
      } catch (err) {
        cleanupAudioHardware();
        setVoiceError(
          err instanceof Error
            ? t(`麥克風授權失敗：${err.message}`, `Microphone permission denied: ${err.message}`)
            : t('無法存取麥克風，請在瀏覽器允許麥克風權限。', 'Unable to access microphone.'),
        );
      }
    },
    [
      recording,
      transcribing,
      prefs.voiceEngine,
      prefs.speechLang,
      prefs.autoCopyDictation,
      prefs.autoSendVoice,
      dictationDraft,
      chatInput,
      cleanupAudioHardware,
      contextHint,
      handleTranscribedResult,
      handleSendChat,
      showToast,
      t,
      writeClipboard,
    ],
  );

  const handleToggleRecord = useCallback(
    (target: AssistantTab) => {
      if (recording) {
        stopRecording();
      } else {
        void startRecording(target);
      }
    },
    [recording, stopRecording, startRecording],
  );

  const handlePolishText = useCallback(
    async (target: AssistantTab) => {
      const raw = target === 'dictate' ? dictationDraft.trim() : chatInput.trim();
      if (!raw || polishing) return;
      setPolishing(true);
      setVoiceError('');
      try {
        const res = await polishVoiceTextApi({
          text: raw,
          mode: target === 'dictate' ? 'dictate' : 'ask',
          contextHint,
        });
        if (target === 'dictate') {
          setDictationDraft(res.text);
          const entry: DictationEntry = {
            id: `dict-${Date.now()}`,
            text: res.text,
            engine: 'gemini',
            modelUsed: res.modelUsed,
            createdAt: new Date().toISOString(),
          };
          setDictationHistory((prev) => [entry, ...prev].slice(0, 12));
          if (prefs.autoCopyDictation) {
            const ok = await writeClipboard(res.text, entry.id);
            if (ok) showToast(t('已 AI 潤飾並複製', 'Polished & copied'));
          } else {
            showToast(t('已完成 Typeless 學術潤飾', 'Academic polish complete'));
          }
        } else {
          setChatInput(res.text);
          showToast(t('提問已精煉整理', 'Question polished'));
        }
      } catch (err) {
        setVoiceError(
          err instanceof Error ? err.message : t('文字潤飾失敗。', 'Text polishing failed.'),
        );
      } finally {
        setPolishing(false);
      }
    },
    [dictationDraft, chatInput, polishing, contextHint, prefs.autoCopyDictation, showToast, t, writeClipboard],
  );

  // Document Picture-in-Picture pop-out / dock-back
  const handleTogglePiP = useCallback(async () => {
    if (pipWindow) {
      pipWindow.close();
      setPipWindow(null);
      setPipContainer(null);
      setOpen(true);
      return;
    }
    const pip = getDocumentPiP();
    if (!pip) {
      showToast(
        t(
          '系統置頂懸浮窗需要 Chrome / Edge / Arc 桌面瀏覽器支援 Document PiP',
          'Always-on-top PiP requires Chrome, Edge, or Arc desktop browser.',
        ),
      );
      return;
    }
    try {
      const win = await pip.requestWindow({ width: 430, height: 640 });
      copyStylesToPipDocument(win.document);
      syncRootThemeToPip(win.document);
      win.document.title = 'Vyutpatti · AI 知識庫懸浮窗';

      const mount = win.document.createElement('div');
      mount.id = 'vyutpatti-pip-root';
      mount.style.width = '100vw';
      mount.style.height = '100vh';
      mount.style.display = 'flex';
      mount.style.flexDirection = 'column';
      mount.style.overflow = 'hidden';
      win.document.body.appendChild(mount);

      const observer = new MutationObserver(() => {
        syncRootThemeToPip(win.document);
      });
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'data-theme', 'style'],
      });

      win.addEventListener('pagehide', () => {
        observer.disconnect();
        setPipWindow(null);
        setPipContainer(null);
      });

      setPipWindow(win);
      setPipContainer(mount);
      setOpen(false);
    } catch (err) {
      setVoiceError(
        err instanceof Error ? err.message : t('無法開啟系統置頂懸浮窗。', 'Failed to open PiP window.'),
      );
    }
  }, [pipWindow, showToast, t]);

  const handleJumpSource = useCallback(
    (docId: string) => {
      if (pipWindow) {
        window.focus();
      }
      if (docId === '__standalone_notes__') {
        onOpenNotesHub();
      } else {
        onJumpToDoc(docId);
      }
    },
    [pipWindow, onJumpToDoc, onOpenNotesHub],
  );

  const handleDeleteSession = useCallback(
    async (id: string) => {
      try {
        const next = await deleteKbSession(id);
        setSessions(next);
        if (activeSessionId === id) {
          setActiveSessionId(next[0]?.id || null);
        }
      } catch {
        // ignore
      }
    },
    [activeSessionId],
  );

  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;
  const isPoppedOut = Boolean(pipWindow && pipContainer);

  const scopeLabel = useMemo(() => {
    if (scopePreset === 'current' && activeDoc) {
      return t('僅目前文獻', 'Current Doc');
    }
    if (scopePreset === 'custom') {
      return t(`自選 ${effectiveDocIds.length} 份`, `${effectiveDocIds.length} Selected`);
    }
    return t(`全知識庫 (${effectiveDocIds.length})`, `All KB (${effectiveDocIds.length})`);
  }, [scopePreset, activeDoc, effectiveDocIds.length, t]);

  const panelBody = (
    <div
      className={
        isPoppedOut
          ? 'w-full h-full flex flex-col overflow-hidden'
          : `fixed right-4 bottom-14 z-50 flex flex-col overflow-hidden rounded-2xl border shadow-2xl transition-all duration-200 ${
              expanded
                ? 'w-[min(92vw,580px)] h-[min(82vh,760px)]'
                : 'w-[min(92vw,420px)] h-[min(76vh,610px)]'
            }`
      }
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-strong)',
        color: 'var(--text-primary)',
        boxShadow: isPoppedOut ? undefined : '0 22px 60px -15px rgba(0,0,0,0.42)',
      }}
    >
      {/* Header */}
      <div
        className="px-3 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-elevated)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate flex items-center gap-1.5">
              <span>{t('Vyutpatti 知識庫助手', 'Vyutpatti KB Assistant')}</span>
              {isPoppedOut && (
                <span
                  className="text-[10px] px-1.5 py-0.5 rounded-full font-normal"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  {t('置頂中', 'Pinned')}
                </span>
              )}
            </div>
            <div className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
              {tab === 'chat'
                ? `${scopeLabel} · ${model}`
                : prefs.voiceEngine === 'gemini'
                  ? t('Typeless 學術語音潤飾 · Gemini', 'Typeless Voice Polish · Gemini')
                  : t('免費即時語音聽寫 · 瀏覽器', 'Free Live Dictation · Browser')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Pop-out always-on-top PiP button */}
          <button
            type="button"
            onClick={() => void handleTogglePiP()}
            className="p-1.5 rounded-lg hover:opacity-85 cursor-pointer"
            style={{
              backgroundColor: isPoppedOut ? 'var(--accent-soft)' : 'transparent',
              color: isPoppedOut
                ? 'var(--accent)'
                : pipSupported
                  ? 'var(--text-secondary)'
                  : 'var(--text-muted)',
            }}
            title={
              isPoppedOut
                ? t('收回至 Vyutpatti 主視窗', 'Dock back into Vyutpatti')
                : pipSupported
                  ? t(
                      '彈出成系統置頂懸浮窗（可浮在 Word / Obsidian 上方）',
                      'Pop out as always-on-top floating window (Document PiP)',
                    )
                  : t(
                      '需使用 Chrome / Edge / Arc 以啟用系統置頂懸浮窗',
                      'Requires Chrome / Edge / Arc for system PiP',
                    )
            }
          >
            <PictureInPicture2 className="w-3.5 h-3.5" />
          </button>

          {!isPoppedOut && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="p-1.5 rounded-lg hover:opacity-85 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
              title={expanded ? t('縮小視窗', 'Compact size') : t('放大視窗', 'Expand size')}
            >
              {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}

          {!isPoppedOut && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg hover:opacity-85 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
              title={t('收合懸浮窗 (Esc / ⌥Space)', 'Collapse (Esc / ⌥Space)')}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher Tabs + Quick Engine Toggle */}
      <div
        className="px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
      >
        <div
          className="inline-flex rounded-xl p-0.5 border text-[11.5px]"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setTab('chat')}
            className="px-2.5 py-1 rounded-lg font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{
              backgroundColor: tab === 'chat' ? 'var(--bg-elevated)' : 'transparent',
              color: tab === 'chat' ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <Database className="w-3.5 h-3.5" />
            <span>{t('知識庫對話', 'KB Chat')}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('dictate')}
            className="px-2.5 py-1 rounded-lg font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{
              backgroundColor: tab === 'dictate' ? 'var(--bg-elevated)' : 'transparent',
              color: tab === 'dictate' ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{t('Typeless 聽寫', 'Voice Dictate')}</span>
          </button>
        </div>

        {/* Voice engine switcher pill */}
        <div className="flex items-center gap-1">
          <select
            value={prefs.voiceEngine}
            onChange={(e) => updatePrefs({ voiceEngine: e.target.value as VoiceEngine })}
            className="text-[11px] rounded-lg px-2 py-1 border bg-transparent cursor-pointer focus:outline-none"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            title={t('選擇語音識別引擎', 'Choose voice recognition engine')}
          >
            <option value="gemini">{t('Gemini 語音（推薦）', 'Gemini Voice')}</option>
            <option value="browser" disabled={!speechSupported}>
              {speechSupported
                ? t('瀏覽器免費聽寫', 'Browser Free STT')
                : t('瀏覽器不支援聽寫', 'Browser STT N/A')}
            </option>
          </select>
        </div>
      </div>

      {/* Toast / Error Banner */}
      {(voiceStatusToast || voiceError) && (
        <div
          className="px-3 py-1.5 text-[11px] border-b flex items-center justify-between gap-2 shrink-0"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: voiceError ? 'rgba(220, 38, 38, 0.10)' : 'var(--accent-soft)',
            color: voiceError ? '#dc2626' : 'var(--accent)',
          }}
        >
          <span className="truncate">{voiceError || voiceStatusToast}</span>
          <button
            type="button"
            onClick={() => {
              setVoiceError('');
              setVoiceStatusToast('');
            }}
            className="opacity-75 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* ==================== TAB 1: KNOWLEDGE BASE CHAT ==================== */}
      {tab === 'chat' && (
        <>
          {/* Scope & Session Mini Bar */}
          <div
            className="px-3 py-1.5 border-b flex items-center justify-between gap-1.5 text-[11px] shrink-0 relative"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
          >
            <div className="flex items-center gap-1 flex-wrap min-w-0">
              <button
                type="button"
                onClick={() => {
                  setScopePreset('all');
                  setScopePickerOpen(false);
                }}
                className="px-2 py-0.5 rounded-full border cursor-pointer transition-colors"
                style={{
                  borderColor: scopePreset === 'all' ? 'var(--accent)' : 'var(--border-subtle)',
                  backgroundColor: scopePreset === 'all' ? 'var(--accent-soft)' : 'transparent',
                  color: scopePreset === 'all' ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {t(`全書庫 (${allQueryableDocIds.length})`, `All (${allQueryableDocIds.length})`)}
              </button>

              {activeDoc && (
                <button
                  type="button"
                  onClick={() => {
                    setScopePreset('current');
                    setScopePickerOpen(false);
                  }}
                  className="px-2 py-0.5 rounded-full border cursor-pointer transition-colors max-w-[130px] truncate"
                  style={{
                    borderColor: scopePreset === 'current' ? 'var(--accent)' : 'var(--border-subtle)',
                    backgroundColor: scopePreset === 'current' ? 'var(--accent-soft)' : 'transparent',
                    color: scopePreset === 'current' ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                  title={activeDoc.title}
                >
                  {t('僅目前文獻', 'Current Doc')}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setScopePickerOpen((v) => !v);
                  setSessionMenuOpen(false);
                }}
                className="px-2 py-0.5 rounded-full border cursor-pointer inline-flex items-center gap-0.5"
                style={{
                  borderColor: scopePreset === 'custom' ? 'var(--accent)' : 'var(--border-subtle)',
                  backgroundColor: scopePreset === 'custom' ? 'var(--accent-soft)' : 'transparent',
                  color: scopePreset === 'custom' ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <span>{t('自選', 'Pick')}</span>
                <ChevronDown className="w-3 h-3" />
              </button>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setUseGoogleSearch((v) => !v)}
                className="p-1 rounded-md border cursor-pointer"
                style={{
                  borderColor: useGoogleSearch ? 'var(--gold)' : 'transparent',
                  backgroundColor: useGoogleSearch ? 'rgba(212, 175, 55, 0.14)' : 'transparent',
                  color: useGoogleSearch ? 'var(--gold)' : 'var(--text-muted)',
                }}
                title={t('切換聯網學術檢索 (Google Search)', 'Toggle Google Search Grounding')}
              >
                <Globe className="w-3.5 h-3.5" />
              </button>

              {settings.cloudFileSearchStoreName && (
                <button
                  type="button"
                  onClick={() => setUseCloudStore((v) => !v)}
                  className="p-1 rounded-md border cursor-pointer"
                  style={{
                    borderColor: useCloudStore ? 'var(--accent)' : 'transparent',
                    backgroundColor: useCloudStore ? 'var(--accent-soft)' : 'transparent',
                    color: useCloudStore ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                  title={t('切換 Google 雲端語義索引', 'Toggle Cloud File Search')}
                >
                  <Cloud className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSessionMenuOpen((v) => !v);
                  setScopePickerOpen(false);
                }}
                className="p-1 rounded-md hover:opacity-85 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
                title={t('切換歷史對話', 'Switch chat history')}
              >
                <MessageSquareText className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveSessionId(null);
                  setChatError('');
                  setSessionMenuOpen(false);
                }}
                className="p-1 rounded-md hover:opacity-85 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
                title={t('開啟新知識庫對話', 'New KB chat')}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Custom Document Picker Popover */}
            {scopePickerOpen && (
              <div
                className="absolute left-2 right-2 top-full mt-1 z-30 rounded-xl border shadow-xl p-2 max-h-56 overflow-y-auto space-y-1"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <div className="flex items-center justify-between px-1 pb-1 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span className="font-medium text-[11px]" style={{ color: 'var(--text-primary)' }}>
                    {t('勾選欲檢索的知識庫文獻', 'Select KB Sources')}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomDocIds(allQueryableDocIds);
                        setScopePreset('custom');
                      }}
                      className="text-[10.5px] cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      {t('全選', 'All')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setScopePickerOpen(false)}
                      className="text-[10.5px] cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {t('完成', 'Done')}
                    </button>
                  </div>
                </div>
                {standaloneNotesCount > 0 && (
                  <label className="flex items-center gap-2 px-1.5 py-1 rounded-lg cursor-pointer hover:opacity-85">
                    <input
                      type="checkbox"
                      checked={customDocIds.includes('__standalone_notes__')}
                      onChange={(e) => {
                        setScopePreset('custom');
                        setCustomDocIds((prev) =>
                          e.target.checked
                            ? [...new Set([...prev, '__standalone_notes__'])]
                            : prev.filter((id) => id !== '__standalone_notes__'),
                        );
                      }}
                    />
                    <StickyNote className="w-3 h-3 shrink-0" style={{ color: 'var(--gold)' }} />
                    <span className="truncate">
                      {t(`獨立研究筆記 (${standaloneNotesCount})`, `Standalone Notes (${standaloneNotesCount})`)}
                    </span>
                  </label>
                )}
                {documents
                  .filter((d) => d.paragraphCount > 0)
                  .map((doc) => (
                    <label
                      key={doc.id}
                      className="flex items-center gap-2 px-1.5 py-1 rounded-lg cursor-pointer hover:opacity-85"
                    >
                      <input
                        type="checkbox"
                        checked={customDocIds.includes(doc.id)}
                        onChange={(e) => {
                          setScopePreset('custom');
                          setCustomDocIds((prev) =>
                            e.target.checked
                              ? [...new Set([...prev, doc.id])]
                              : prev.filter((id) => id !== doc.id),
                          );
                        }}
                      />
                      <BookOpen className="w-3 h-3 shrink-0 opacity-65" />
                      <span className="truncate">{doc.title}</span>
                    </label>
                  ))}
              </div>
            )}

            {/* Session History Popover */}
            {sessionMenuOpen && (
              <div
                className="absolute left-2 right-2 top-full mt-1 z-30 rounded-xl border shadow-xl p-2 max-h-56 overflow-y-auto space-y-1"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <div className="flex items-center justify-between px-1 pb-1 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span className="font-medium text-[11px]">{t('歷史知識庫對話', 'KB Chat Sessions')}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSessionMenuOpen(false);
                      if (pipWindow) window.focus();
                      onOpenKnowledgeBase();
                    }}
                    className="text-[10.5px] cursor-pointer inline-flex items-center gap-1"
                    style={{ color: 'var(--accent)' }}
                  >
                    <span>{t('開啟完整知識庫', 'Full KB View')}</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </button>
                </div>
                {sessions.length === 0 ? (
                  <div className="py-3 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {t('尚無歷史對話', 'No sessions yet')}
                  </div>
                ) : (
                  sessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-1 px-2 py-1.5 rounded-lg cursor-pointer"
                      style={{
                        backgroundColor: s.id === activeSessionId ? 'var(--accent-soft)' : 'transparent',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSessionId(s.id);
                          setSessionMenuOpen(false);
                        }}
                        className="flex-1 text-left truncate cursor-pointer"
                        style={{
                          color: s.id === activeSessionId ? 'var(--accent)' : 'var(--text-primary)',
                        }}
                      >
                        {s.title}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteSession(s.id);
                        }}
                        className="p-1 opacity-55 hover:opacity-100 cursor-pointer"
                        title={t('刪除此對話', 'Delete session')}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
            {(!activeSession || activeSession.messages.length === 0) && !streaming && (
              <div className="space-y-3 py-2">
                <div
                  className="rounded-xl border p-3 text-xs space-y-1.5"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="font-medium flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                    <Mic className="w-3.5 h-3.5" />
                    <span>{t('直接開口問你的知識庫', 'Talk Directly to Your Knowledge Base')}</span>
                  </div>
                  <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {t(
                      '按下下方麥克風說話或打字，即可跨文獻檢索解答並一鍵跳轉出處；點右上角小窗圖示可彈出為系統永遠置頂懸浮窗。',
                      'Speak or type below to search across your library with clickable citations. Pop out via the top-right PiP button to keep it floating over other apps.',
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    {
                      label: t('梳理核心論點', 'Core Arguments'),
                      prompt:
                        '請根據目前知識庫文獻，梳理核心論點與論證結構，每項標註來源 [S# §#]。',
                    },
                    {
                      label: t('查詢梵藏／西夏術語', 'Philology Terms'),
                      prompt:
                        '請從目前知識庫中整理關鍵梵文、藏文或西夏文專有名詞與各篇文獻的詮釋出處 [S# §#]。',
                    },
                    {
                      label: t('比對文獻觀點分歧', 'Compare Views'),
                      prompt:
                        '請對比目前知識庫各篇文獻之間的主要觀點異同與研究張力，並附來源標註 [S# §#]。',
                    },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => void handleSendChat(preset.prompt)}
                      className="px-2.5 py-1.5 rounded-xl border text-[11px] hover:opacity-85 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeSession?.messages.map((msg) => {
              const isUser = msg.role === 'user';
              const thoughtOpen = Boolean(openThoughts[msg.id]);
              return (
                <div key={msg.id} className={isUser ? 'flex justify-end' : 'space-y-1.5'}>
                  {isUser ? (
                    <div
                      className="max-w-[88%] rounded-2xl rounded-tr-sm px-3 py-2 text-xs leading-relaxed border"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'rgba(231, 201, 138, 0.28)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {msg.content}
                    </div>
                  ) : (
                    <div
                      className="rounded-2xl rounded-tl-sm border p-3 space-y-2 text-xs"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        <span className="truncate">{msg.model || model}</span>
                        <button
                          type="button"
                          onClick={() => void writeClipboard(msg.content, msg.id)}
                          className="inline-flex items-center gap-1 hover:opacity-85 cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedId === msg.id ? t('已複製', 'Copied') : t('複製', 'Copy')}</span>
                        </button>
                      </div>

                      {msg.thoughtSummary && (
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenThoughts((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                            }
                            className="inline-flex items-center gap-1 text-[11px] cursor-pointer"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {thoughtOpen ? (
                              <ChevronDown className="w-3 h-3" />
                            ) : (
                              <ChevronRight className="w-3 h-3" />
                            )}
                            <Brain className="w-3 h-3" />
                            <span>{t('思考摘要', 'Thought Summary')}</span>
                          </button>
                          {thoughtOpen && (
                            <div
                              className="mt-1.5 rounded-lg p-2 text-[11px] whitespace-pre-wrap"
                              style={{
                                backgroundColor: 'var(--bg-subtle)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {msg.thoughtSummary}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="leading-relaxed">
                        <MarkdownRenderer content={msg.content} />
                      </div>

                      {msg.sources && msg.sources.length > 0 && (
                        <div
                          className="pt-2 border-t space-y-1"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="text-[10.5px] font-medium" style={{ color: 'var(--accent)' }}>
                            {t('參考來源（點擊跳轉閱讀）：', 'Sources (click to jump):')}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {msg.sources.map((src) => (
                              <button
                                key={src.docId}
                                type="button"
                                onClick={() => handleJumpSource(src.docId)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] hover:opacity-85 cursor-pointer max-w-[230px]"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-strong)',
                                  color: 'var(--text-secondary)',
                                }}
                                title={src.docTitle}
                              >
                                <span className="font-mono font-semibold" style={{ color: 'var(--accent)' }}>
                                  S{src.sourceIndex}
                                </span>
                                <BookOpen className="w-2.5 h-2.5 shrink-0 opacity-70" />
                                <span className="truncate">{src.docTitle}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {msg.citations && msg.citations.length > 0 && (
                        <div className="pt-1.5 border-t flex flex-wrap gap-1" style={{ borderColor: 'var(--border-subtle)' }}>
                          {msg.citations.map((c, idx) => (
                            <a
                              key={idx}
                              href={c.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] no-underline"
                              style={{ borderColor: 'var(--border-strong)', color: 'var(--gold)' }}
                            >
                              <Globe className="w-2.5 h-2.5" />
                              <span className="truncate max-w-[160px]">{c.title || c.url}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {streaming && (
              <div className="space-y-2.5">
                {streamQuestion && (
                  <div className="flex justify-end">
                    <div
                      className="max-w-[88%] rounded-2xl rounded-tr-sm px-3 py-2 text-xs border"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'rgba(231, 201, 138, 0.28)',
                      }}
                    >
                      {streamQuestion}
                    </div>
                  </div>
                )}
                <div
                  className="rounded-2xl rounded-tl-sm border p-3 space-y-2 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--accent)',
                  }}
                >
                  <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--accent)' }}>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t('正在檢索知識庫並整合解答…', 'Searching knowledge base…')}</span>
                  </div>
                  {streamThought && (
                    <div
                      className="rounded-lg p-2 text-[11px] whitespace-pre-wrap"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                    >
                      {streamThought}
                    </div>
                  )}
                  {streamText && <MarkdownRenderer content={streamText} />}
                  {streamCitations.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {streamCitations.map((c, idx) => (
                        <span key={idx} className="text-[10.5px]" style={{ color: 'var(--gold)' }}>
                          • {c.title || c.url}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {chatError && (
              <div
                className="rounded-xl border px-3 py-2 text-[11.5px] flex items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent)',
                  color: 'var(--accent)',
                }}
              >
                <span>{chatError}</span>
                {chatError.includes('API Key') && (
                  <button
                    type="button"
                    onClick={() => {
                      if (pipWindow) window.focus();
                      onOpenSettings();
                    }}
                    className="underline shrink-0 cursor-pointer"
                  >
                    {t('前往設定', 'Settings')}
                  </button>
                )}
              </div>
            )}
            <div ref={chatBottomRef} />
          </div>

          {/* Chat Composer with Voice Button */}
          <div
            className="p-2.5 border-t space-y-1.5 shrink-0"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
          >
            {/* Recording / Transcribing Live Strip */}
            {((recording && recordingTarget === 'chat') || transcribing) && (
              <div
                className="px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-[11px]"
                style={{
                  backgroundColor: recording ? 'rgba(220, 38, 38, 0.12)' : 'var(--accent-soft)',
                  color: recording ? '#dc2626' : 'var(--accent)',
                }}
              >
                <div className="flex items-center gap-2">
                  {recording ? (
                    <>
                      <span
                        className="w-2 h-2 rounded-full bg-red-500 animate-pulse"
                        style={{ transform: `scale(${1 + audioLevel * 0.6})` }}
                      />
                      <span>
                        {t('錄音中', 'Recording')} {formatDuration(recordingSeconds)}
                      </span>
                    </>
                  ) : (
                    <>
                      <Loader2 className="w-3 h-3 animate-spin" />
                      <span>{t('Gemini 正在轉寫並去口癖潤飾…', 'Transcribing & polishing…')}</span>
                    </>
                  )}
                </div>
                {recording && (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="px-2 py-0.5 rounded-full text-[10.5px] font-medium cursor-pointer"
                    style={{ backgroundColor: '#dc2626', color: '#fff' }}
                  >
                    {t('完成說話', 'Done')}
                  </button>
                )}
              </div>
            )}

            <div
              className="flex items-end gap-1.5 rounded-2xl border px-2.5 py-1.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: recording && recordingTarget === 'chat' ? '#dc2626' : 'var(--border-strong)',
              }}
            >
              <button
                type="button"
                disabled={transcribing}
                onClick={() => handleToggleRecord('chat')}
                className="p-2 rounded-full shrink-0 cursor-pointer transition-all disabled:opacity-50"
                style={{
                  backgroundColor:
                    recording && recordingTarget === 'chat' ? '#dc2626' : 'var(--bg-subtle)',
                  color:
                    recording && recordingTarget === 'chat' ? '#ffffff' : 'var(--text-primary)',
                }}
                title={
                  recording && recordingTarget === 'chat'
                    ? t('停止錄音並轉寫', 'Stop & transcribe')
                    : t('點擊開始語音提問（再點一次完成）', 'Click to speak question')
                }
              >
                {recording && recordingTarget === 'chat' ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </button>

              <textarea
                ref={chatTextareaRef}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendChat(chatInput);
                  }
                }}
                rows={2}
                placeholder={t(
                  '語音或打字向知識庫提問（Enter 送出）…',
                  'Speak or type to ask your knowledge base…',
                )}
                className="flex-1 resize-none bg-transparent text-xs leading-relaxed py-1 focus:outline-none"
                style={{ color: 'var(--text-primary)' }}
              />

              {chatInput.trim() && !streaming && !recording && (
                <button
                  type="button"
                  disabled={polishing}
                  onClick={() => void handlePolishText('chat')}
                  className="p-2 rounded-full shrink-0 cursor-pointer hover:opacity-85 disabled:opacity-50"
                  style={{ color: 'var(--accent)' }}
                  title={t('Typeless AI 潤飾提問（去口癖、補標點）', 'Polish question')}
                >
                  {polishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                </button>
              )}

              {streaming ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="p-2 rounded-full shrink-0 cursor-pointer"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                  title={t('停止生成', 'Stop')}
                >
                  <Square className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSendChat(chatInput)}
                  disabled={!chatInput.trim()}
                  className="p-2 rounded-full shrink-0 cursor-pointer hover:opacity-90 disabled:opacity-40"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                  title={t('送出提問 (Enter)', 'Send (Enter)')}
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between px-1 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={prefs.autoSendVoice}
                  onChange={(e) => updatePrefs({ autoSendVoice: e.target.checked })}
                  className="rounded"
                />
                <span>{t('說完自動送出提問', 'Auto-send after speaking')}</span>
              </label>
              <span className="font-mono opacity-75">⌥Space</span>
            </div>
          </div>
        </>
      )}

      {/* ==================== TAB 2: TYPELESS DICTATION & POLISH ==================== */}
      {tab === 'dictate' && (
        <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
          {/* Big Typeless Mic Trigger Card */}
          <div
            className="rounded-2xl border p-4 flex flex-col items-center gap-2.5 text-center"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor:
                recording && recordingTarget === 'dictate' ? '#dc2626' : 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              disabled={transcribing}
              onClick={() => handleToggleRecord('dictate')}
              className="w-16 h-16 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95 shadow-lg disabled:opacity-50"
              style={{
                backgroundColor:
                  recording && recordingTarget === 'dictate' ? '#dc2626' : 'var(--cta-bg)',
                color: recording && recordingTarget === 'dictate' ? '#ffffff' : 'var(--cta-fg)',
                transform:
                  recording && recordingTarget === 'dictate'
                    ? `scale(${1 + audioLevel * 0.16})`
                    : undefined,
              }}
              title={
                recording && recordingTarget === 'dictate'
                  ? t('點擊停止並進行 AI 去口癖潤飾', 'Stop & polish')
                  : t('點擊開始口述', 'Click to start dictating')
              }
            >
              {transcribing ? (
                <Loader2 className="w-7 h-7 animate-spin" />
              ) : recording && recordingTarget === 'dictate' ? (
                <Square className="w-6 h-6" />
              ) : (
                <Mic className="w-7 h-7" />
              )}
            </button>

            <div className="space-y-0.5">
              <div className="text-xs font-semibold">
                {transcribing
                  ? t('Gemini 正在轉寫與學術潤飾…', 'Transcribing & polishing…')
                  : recording && recordingTarget === 'dictate'
                    ? `${t('正在聆聽中…', 'Listening…')} ${formatDuration(recordingSeconds)}`
                    : t('點擊開始語音輸入（去口癖・自動標點）', 'Click to Dictate (Auto-Clean & Punctuate)')}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {t(
                  '支援中英混說、梵文 IAST／藏文／西夏學術詞彙；彈出置頂小窗即可邊寫 Word / Obsidian 邊用。',
                  'Supports bilingual speech & philological terms. Pop out PiP to dictate while writing in any app.',
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 text-[11px] pt-0.5" style={{ color: 'var(--text-secondary)' }}>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={prefs.autoCopyDictation}
                  onChange={(e) => updatePrefs({ autoCopyDictation: e.target.checked })}
                />
                <span>{t('完成後自動複製', 'Auto-copy result')}</span>
              </label>
              {prefs.voiceEngine === 'browser' && (
                <select
                  value={prefs.speechLang}
                  onChange={(e) => updatePrefs({ speechLang: e.target.value })}
                  className="text-[11px] rounded-md px-1.5 py-0.5 border bg-transparent"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  <option value="zh-TW">繁體中文 (zh-TW)</option>
                  <option value="zh-CN">簡體中文 (zh-CN)</option>
                  <option value="en-US">English (en-US)</option>
                </select>
              )}
            </div>
          </div>

          {/* Editable Output / Polish Box */}
          <div
            className="rounded-xl border p-2.5 space-y-2"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <textarea
              value={dictationDraft}
              onChange={(e) => setDictationDraft(e.target.value)}
              rows={4}
              placeholder={t(
                '潤飾後的文字會出現在這裡，也可直接貼入雜亂口述稿按「AI 潤飾」…',
                'Polished dictation appears here, or paste rough notes to polish…',
              )}
              className="w-full resize-none bg-transparent text-xs leading-relaxed focus:outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
            <div className="flex items-center justify-between gap-1.5 pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!dictationDraft.trim() || polishing}
                  onClick={() => void handlePolishText('dictate')}
                  className="px-2.5 py-1 rounded-lg border text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  style={{
                    borderColor: 'var(--border-strong)',
                    color: 'var(--accent)',
                    backgroundColor: 'var(--accent-soft)',
                  }}
                >
                  {polishing ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Wand2 className="w-3 h-3" />
                  )}
                  <span>{t('AI 去口癖潤飾', 'AI Polish')}</span>
                </button>
                <button
                  type="button"
                  disabled={!dictationDraft.trim()}
                  onClick={() => {
                    const text = dictationDraft.trim();
                    if (!text) return;
                    setTab('chat');
                    void handleSendChat(text);
                  }}
                  className="px-2.5 py-1 rounded-lg border text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Database className="w-3 h-3" />
                  <span>{t('轉問知識庫', 'Ask KB')}</span>
                </button>
              </div>

              <div className="flex items-center gap-1">
                {dictationDraft && (
                  <button
                    type="button"
                    onClick={() => setDictationDraft('')}
                    className="px-2 py-1 rounded-lg text-[11px] cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {t('清空', 'Clear')}
                  </button>
                )}
                <button
                  type="button"
                  disabled={!dictationDraft.trim()}
                  onClick={() => void writeClipboard(dictationDraft.trim(), 'draft')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                  style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                >
                  {copiedId === 'draft' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedId === 'draft' ? t('已複製', 'Copied') : t('複製', 'Copy')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Recent Dictations */}
          {dictationHistory.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium px-0.5" style={{ color: 'var(--text-muted)' }}>
                {t('本次聽寫紀錄', 'Recent Dictations')}
              </div>
              {dictationHistory.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border p-2.5 text-xs space-y-1.5"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="leading-relaxed whitespace-pre-wrap">{item.text}</div>
                  <div className="flex items-center justify-between text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    <span>
                      {item.engine === 'gemini' ? 'Gemini' : t('瀏覽器', 'Browser')} ·{' '}
                      {new Date(item.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTab('chat');
                          void handleSendChat(item.text);
                        }}
                        className="hover:opacity-85 cursor-pointer"
                        style={{ color: 'var(--accent)' }}
                      >
                        {t('問知識庫', 'Ask KB')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void writeClipboard(item.text, item.id)}
                        className="inline-flex items-center gap-1 hover:opacity-85 cursor-pointer"
                      >
                        {copiedId === item.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedId === item.id ? t('已複製', 'Copied') : t('複製', 'Copy')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Collapsed Floating Launcher Pill (hidden while panel is open in-page) */}
      {!open && (
        <button
          type="button"
          onClick={() => {
            if (pipWindow) {
              pipWindow.focus();
            } else {
              setOpen(true);
              setTimeout(() => chatTextareaRef.current?.focus(), 60);
            }
          }}
          className="fixed right-4 bottom-14 z-40 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full border shadow-xl cursor-pointer transition-all hover:scale-[1.03] active:scale-[0.98]"
          style={{
            backgroundColor: isPoppedOut ? 'var(--accent-soft)' : 'var(--bg-elevated)',
            borderColor: recording || streaming ? 'var(--accent)' : 'var(--border-strong)',
            color: 'var(--text-primary)',
            boxShadow: '0 10px 30px -8px rgba(0,0,0,0.35)',
          }}
          title={t(
            '開啟 Vyutpatti 語音＋知識庫懸浮窗（快捷鍵 ⌥Space）',
            'Open Vyutpatti Voice & KB Floating Assistant (⌥Space)',
          )}
        >
          <span
            className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
            style={{
              backgroundColor: recording ? '#dc2626' : 'var(--cta-bg)',
              color: recording ? '#ffffff' : 'var(--cta-fg)',
            }}
          >
            {streaming ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isPoppedOut ? (
              <PictureInPicture2 className="w-3.5 h-3.5" />
            ) : (
              <Mic className="w-3.5 h-3.5" />
            )}
          </span>
          <span className="text-xs font-medium hidden sm:inline">
            {isPoppedOut
              ? t('置頂懸浮窗進行中', 'Floating Window Active')
              : t('知識庫助手', 'KB Assistant')}
          </span>
          <kbd
            className="hidden md:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded border opacity-70"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
          >
            ⌥Space
          </kbd>
        </button>
      )}

      {/* In-Page Floating Panel */}
      {open && !isPoppedOut && panelBody}

      {/* Popped-Out System Always-on-Top PiP Portal */}
      {isPoppedOut && pipContainer && createPortal(panelBody, pipContainer)}
    </>
  );
}
