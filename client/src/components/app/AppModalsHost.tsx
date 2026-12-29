import { lazy, Suspense } from 'react';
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

      <FloatingKbAssistant
        documents={props.documents}
        activeDoc={props.activeDoc}
        settings={props.settings}
        standaloneNotesCount={props.notesHubStandaloneCount}
        onJumpToDoc={props.onJumpToDocAndParagraph}
        onOpenNotesHub={() => props.onNavigateView('notes')}
        onOpenKnowledgeBase={() => props.onNavigateView('kb')}
        onOpenSettings={props.onOpenSettings}
      />
    </Suspense>
  );
}
