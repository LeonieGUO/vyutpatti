import { lazy, Suspense, useEffect, useState } from 'react';
import { Mic } from 'lucide-react';
import { useI18n } from '../../i18n';
import type { MainViewId } from '../../config/featureTiers';
import type {
  AppLanguage,
  AppSettings,
  AppUpdateStatus,
  BridgeTaskRecord,
  DocumentRecord,
  DocumentSummary,
  FolderRecord,
  StyleGuideRecord,
  TagRecord,
} from '../../types';

const FloatingKbAssistant = lazy(() =>
  import('../FloatingKbAssistant').then((m) => ({ default: m.FloatingKbAssistant })),
);
const ReaderSearchModal = lazy(() =>
  import('../ReaderSearchModal').then((m) => ({ default: m.ReaderSearchModal })),
);
const PhoneticGlossaryModal = lazy(() =>
  import('../PhoneticGlossaryModal').then((m) => ({ default: m.PhoneticGlossaryModal })),
);
const ImportModal = lazy(() =>
  import('../ImportModal').then((m) => ({ default: m.ImportModal })),
);
const SettingsModal = lazy(() =>
  import('../SettingsModal').then((m) => ({ default: m.SettingsModal })),
);
const StyleGuideModal = lazy(() =>
  import('../StyleGuideModal').then((m) => ({ default: m.StyleGuideModal })),
);
const TagManagerModal = lazy(() =>
  import('../TagManagerModal').then((m) => ({ default: m.TagManagerModal })),
);
const UsageModal = lazy(() =>
  import('../UsageModal').then((m) => ({ default: m.UsageModal })),
);
const AppUpdateModal = lazy(() =>
  import('../AppUpdateModal').then((m) => ({ default: m.AppUpdateModal })),
);
const ZeroTokenBridgeModal = lazy(() =>
  import('../ZeroTokenBridgeModal').then((m) => ({ default: m.ZeroTokenBridgeModal })),
);

export interface AppModalsHostProps {
  settings: AppSettings;
  documents: DocumentSummary[];
  folders: FolderRecord[];
  tags: TagRecord[];
  activeDoc: DocumentRecord | null;
  appUpdateStatus: AppUpdateStatus | null;
  notesHubStandaloneCount: number;

  importOpen: boolean;
  importDefaultFolderId: string | undefined;
  droppedFile: File | null;
  usageOpen: boolean;
  styleGuideOpen: boolean;
  bridgeOpen: boolean;
  bridgeInitialTask: BridgeTaskRecord | null;
  tagManagerOpen: boolean;
  phoneticModalOpen: boolean;
  updateModalOpen: boolean;
  settingsOpen: boolean;
  readerSearchOpen: boolean;
  readerSearchInitialQuery: string;
  readerSearchInitialScope: 'all' | 'metadata' | 'fulltext';

  onCloseImport: () => void;
  onDroppedFileConsumed: () => void;
  onSendFileToConverter: (file: File) => void;
  onDocumentImported: (doc: DocumentRecord, autoTranslateFirstBatch?: boolean) => void;
  onCloseUsage: () => void;
  onSelectDocument: (docId: string) => void;
  onCloseStyleGuide: () => void;
  onOpenBridgeWithTask: (task: BridgeTaskRecord) => void;
  onStyleGuideChanged: (sg: StyleGuideRecord) => void;
  onCloseBridge: () => void;
  onReloadLibrary: (docId?: string) => void;
  onCloseTagManager: () => void;
  onCreateTag: (payload: { name: string; starred?: boolean; color?: string }) => Promise<void>;
  onUpdateTag: (id: string, patch: { name?: string; color?: string }) => Promise<void>;
  onDeleteTag: (id: string) => Promise<void>;
  onClosePhonetic: () => void;
  onActiveDocUpdated: (doc: DocumentRecord) => void;
  onCloseUpdate: () => void;
  onUpdateStatusChange: (status: AppUpdateStatus | null) => void;
  onCloseSettings: () => void;
  onSettingsSaved: (next: AppSettings) => void;
  onStorageSwitched: () => void;
  onCloseReaderSearch: () => void;
  onJumpToDocAndParagraph: (docId: string, paragraphId?: string) => void;
  onNavigateView: (view: MainViewId) => void;
  onCycleTheme: () => void;
  onToggleFocusMode: () => void;
  onOpenSettings: () => void;
  onServerLangLoaded?: (lang: AppLanguage) => void;
}

export function AppModalsHost(props: AppModalsHostProps) {
  const { t } = useI18n();
  const [kbMounted, setKbMounted] = useState(false);

  useEffect(() => {
    if (kbMounted) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.code === 'Space') {
        e.preventDefault();
        setKbMounted(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [kbMounted]);

  return (
    <Suspense fallback={null}>
      {props.importOpen && (
        <ImportModal
          open={props.importOpen}
          settings={props.settings}
          folders={props.folders}
          defaultFolderId={props.importDefaultFolderId}
          droppedFile={props.droppedFile}
          onDroppedFileConsumed={props.onDroppedFileConsumed}
          onSendFileToConverter={props.onSendFileToConverter}
          onClose={props.onCloseImport}
          onDocumentImported={props.onDocumentImported}
        />
      )}

      {props.usageOpen && (
        <UsageModal
          open={props.usageOpen}
          onClose={props.onCloseUsage}
          onOpenDocument={(docId) => {
            props.onCloseUsage();
            props.onSelectDocument(docId);
          }}
        />
      )}

      {props.styleGuideOpen && (
        <StyleGuideModal
          open={props.styleGuideOpen}
          onClose={props.onCloseStyleGuide}
          documents={props.documents}
          onOpenDocument={props.onSelectDocument}
          onOpenBridgeWithTask={props.onOpenBridgeWithTask}
          onStyleGuideChanged={props.onStyleGuideChanged}
        />
      )}

      {props.bridgeOpen && (
        <ZeroTokenBridgeModal
          open={props.bridgeOpen}
          onClose={props.onCloseBridge}
          documents={props.documents}
          activeDocId={props.activeDoc?.id}
          initialTask={props.bridgeInitialTask}
          onDocumentUpdated={props.onReloadLibrary}
        />
      )}

      {props.tagManagerOpen && (
        <TagManagerModal
          open={props.tagManagerOpen}
          tags={props.tags}
          documents={props.documents}
          onClose={props.onCloseTagManager}
          onCreateTag={props.onCreateTag}
          onUpdateTag={props.onUpdateTag}
          onDeleteTag={props.onDeleteTag}
        />
      )}

      {props.phoneticModalOpen && props.activeDoc && (
        <PhoneticGlossaryModal
          open={props.phoneticModalOpen}
          document={props.activeDoc}
          defaultModel={props.settings.translationModel || 'gemini-4-hydrogen'}
          onClose={props.onClosePhonetic}
          onDocumentUpdated={props.onActiveDocUpdated}
        />
      )}

      {props.updateModalOpen && (
        <AppUpdateModal
          open={props.updateModalOpen}
          status={props.appUpdateStatus}
          onStatusChange={props.onUpdateStatusChange}
          onClose={props.onCloseUpdate}
        />
      )}

      {props.settingsOpen && (
        <SettingsModal
          open={props.settingsOpen}
          settings={props.settings}
          onClose={props.onCloseSettings}
          onSaved={props.onSettingsSaved}
          onStorageSwitched={props.onStorageSwitched}
        />
      )}

      {props.readerSearchOpen && (
        <ReaderSearchModal
          open={props.readerSearchOpen}
          initialQuery={props.readerSearchInitialQuery}
          initialScope={props.readerSearchInitialScope}
          folders={props.folders}
          onClose={props.onCloseReaderSearch}
          onJumpToDoc={props.onJumpToDocAndParagraph}
          onNavigateView={(viewId) => props.onNavigateView(viewId as MainViewId)}
          onCycleTheme={props.onCycleTheme}
          onToggleFocusMode={props.onToggleFocusMode}
        />
      )}

      {kbMounted ? (
        <FloatingKbAssistant
          initialOpen
          documents={props.documents}
          activeDoc={props.activeDoc}
          settings={props.settings}
          standaloneNotesCount={props.notesHubStandaloneCount}
          onJumpToDoc={props.onJumpToDocAndParagraph}
          onOpenNotesHub={() => props.onNavigateView('notes')}
          onOpenKnowledgeBase={() => props.onNavigateView('kb')}
          onOpenSettings={props.onOpenSettings}
        />
      ) : (
        <button
          type="button"
          onClick={() => setKbMounted(true)}
          className="fixed right-4 bottom-14 z-40 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full border shadow-xl cursor-pointer transition-all hover:scale-[1.03] active:scale-[0.98]"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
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
            style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
          >
            <Mic className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-medium hidden sm:inline">
            {t('知識庫助手', 'KB Assistant')}
          </span>
          <kbd
            className="hidden md:inline-block px-1.5 py-0.5 rounded text-[10px] font-mono border"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            ⌥Space
          </kbd>
        </button>
      )}
    </Suspense>
  );
}
