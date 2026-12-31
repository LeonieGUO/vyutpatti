import type { FlagrainModelStatus, StorageInfo, VoxFiguraStatus } from '../../types';

export interface LocalGlosserStatus {
  ok: boolean;
  engine?: string;
  model?: string;
  error?: string;
}

export interface SettingsUiState {
  restoringBackup: boolean;
  exportingBackup: boolean;
  testingProvider: boolean;
  providerTestMsg: { ok: boolean; text: string } | null;
  testingLocalGlosser: boolean;
  localGlosserStatus: LocalGlosserStatus | null;
  testingVoxfigura: boolean;
  voxfiguraStatus: VoxFiguraStatus | null;
  flagrainStatus: FlagrainModelStatus | null;
  updatingFlagrain: boolean;
  flagrainMsg: string;
  saving: boolean;
  savedToast: boolean;
  storageInfo: StorageInfo | null;
  purging: boolean;
  purgeMsg: string;
  customDataDir: string;
  cleanOldLocal: boolean;
  switchingDir: boolean;
  scanningDrives: boolean;
  dirError: string;
  copiedUrl: string | null;
}

export type SettingsUiAction =
  | { type: 'PATCH'; patch: Partial<SettingsUiState> }
  | { type: 'RESET_ON_OPEN' };

export const INITIAL_SETTINGS_UI_STATE: SettingsUiState = {
  restoringBackup: false,
  exportingBackup: false,
  testingProvider: false,
  providerTestMsg: null,
  testingLocalGlosser: false,
  localGlosserStatus: null,
  testingVoxfigura: false,
  voxfiguraStatus: null,
  flagrainStatus: null,
  updatingFlagrain: false,
  flagrainMsg: '',
  saving: false,
  savedToast: false,
  storageInfo: null,
  purging: false,
  purgeMsg: '',
  customDataDir: '',
  cleanOldLocal: false,
  switchingDir: false,
  scanningDrives: false,
  dirError: '',
  copiedUrl: null,
};

export function settingsUiReducer(state: SettingsUiState, action: SettingsUiAction): SettingsUiState {
  switch (action.type) {
    case 'PATCH':
      return { ...state, ...action.patch };
    case 'RESET_ON_OPEN':
      return {
        ...state,
        providerTestMsg: null,
        voxfiguraStatus: null,
        localGlosserStatus: null,
        flagrainMsg: '',
        savedToast: false,
        purgeMsg: '',
        dirError: '',
        customDataDir: '',
      };
  }
}
