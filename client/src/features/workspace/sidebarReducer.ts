import {
  applyFieldReducerAction,
  type FieldReducerAction,
} from '../../hooks/useReducerSetters';

export type ParagraphFilter = 'all' | 'notes' | 'bookmarks';

export interface SidebarDropState {
  targetId: string;
  position: 'before' | 'after';
}

export interface SidebarState {
  tab: 'library' | 'outline';
  libraryQuery: string;
  selectedFolderFilter: string;
  selectedTagFilter: string | null;
  expandedFolders: Record<string, boolean>;
  creatingFolder: boolean;
  newFolderName: string;
  renamingFolderId: string | null;
  renameDraft: string;
  renamingDocId: string | null;
  docRenameDraft: string;
  addingLinkFolderId: string | null;
  newLinkTitle: string;
  newLinkUrl: string;
  draggingFolderId: string | null;
  folderDropState: SidebarDropState | null;
  draggingDocId: string | null;
  docDropState: SidebarDropState | null;
  folderDocTargetId: string | null;
}

export const INITIAL_SIDEBAR_STATE: SidebarState = {
  tab: 'library',
  libraryQuery: '',
  selectedFolderFilter: 'all',
  selectedTagFilter: null,
  expandedFolders: {},
  creatingFolder: false,
  newFolderName: '',
  renamingFolderId: null,
  renameDraft: '',
  renamingDocId: null,
  docRenameDraft: '',
  addingLinkFolderId: null,
  newLinkTitle: '',
  newLinkUrl: '',
  draggingFolderId: null,
  folderDropState: null,
  draggingDocId: null,
  docDropState: null,
  folderDocTargetId: null,
};

export const SIDEBAR_STATE_KEYS = Object.keys(
  INITIAL_SIDEBAR_STATE,
) as ReadonlyArray<keyof SidebarState & string>;

export function sidebarReducer(
  state: SidebarState,
  action: FieldReducerAction<SidebarState>,
): SidebarState {
  return applyFieldReducerAction(state, action);
}
