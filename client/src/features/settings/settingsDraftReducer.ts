import type { AiProviderId, AppLanguage, AppSettings } from '../../types';

export interface SettingsDraftState {
  appLanguage: AppLanguage;
  aiProvider: AiProviderId;
  apiKeyInput: string;
  openaiApiKeyInput: string;
  openaiBaseUrl: string;
  openaiModel: string;
  openaiTranslationModel: string;
  webdavEnabled: boolean;
  webdavUrl: string;
  webdavUsername: string;
  webdavPasswordInput: string;
  githubMirrorUrl: string;
  defaultModel: string;
  translationModel: string;
  thinkingLevel: AppSettings['defaultThinkingLevel'];
  adaptiveThinking: boolean;
  ecoTokenMode: boolean;
  localTangutEnabled: boolean;
  localTangutUrl: string;
  voxfiguraEnabled: boolean;
  voxfiguraUrl: string;
  voxfiguraTokenInput: string;
  voxfiguraSynthMode: 'neural' | 'physical';
  theme: AppSettings['theme'];
  fontSize: number;
  lineHeight: number;
  fonts: AppSettings['customFonts'];
}

export type SettingsDraftAction =
  | { type: 'RESET'; settings: AppSettings; lang: AppLanguage }
  | { type: 'PATCH'; patch: Partial<SettingsDraftState> }
  | { type: 'SET_FONT'; key: keyof AppSettings['customFonts']; value: string }
  | { type: 'CLEAR_SECRETS' };

export function buildInitialSettingsDraft(
  settings: AppSettings,
  lang: AppLanguage,
): SettingsDraftState {
  return {
    appLanguage: settings.appLanguage || lang,
    aiProvider: settings.aiProvider || 'gemini',
    apiKeyInput: '',
    openaiApiKeyInput: '',
    openaiBaseUrl: settings.openaiBaseUrl || '',
    openaiModel: settings.openaiModel || 'deepseek-flash',
    openaiTranslationModel:
      settings.openaiTranslationModel || settings.openaiModel || 'deepseek-flash',
    webdavEnabled: Boolean(settings.webdavEnabled),
    webdavUrl: settings.webdavUrl || '',
    webdavUsername: settings.webdavUsername || '',
    webdavPasswordInput: '',
    githubMirrorUrl: settings.githubMirrorUrl || '',
    defaultModel: settings.defaultModel,
    translationModel: settings.translationModel,
    thinkingLevel: settings.defaultThinkingLevel,
    adaptiveThinking: settings.adaptiveThinking !== false,
    ecoTokenMode: settings.ecoTokenMode !== false,
    localTangutEnabled: Boolean(settings.localTangutGlosserEnabled),
    localTangutUrl: settings.localTangutGlosserUrl || 'http://127.0.0.1:8765',
    voxfiguraEnabled: Boolean(settings.voxfiguraEnabled),
    voxfiguraUrl: settings.voxfiguraUrl || 'http://127.0.0.1:8766',
    voxfiguraTokenInput: '',
    voxfiguraSynthMode: settings.voxfiguraSynthMode === 'physical' ? 'physical' : 'neural',
    theme: settings.theme,
    fontSize: settings.fontSize,
    lineHeight: settings.lineHeight,
    fonts: settings.customFonts,
  };
}

export function settingsDraftReducer(
  state: SettingsDraftState,
  action: SettingsDraftAction,
): SettingsDraftState {
  switch (action.type) {
    case 'RESET':
      return buildInitialSettingsDraft(action.settings, action.lang);
    case 'PATCH':
      return { ...state, ...action.patch };
    case 'SET_FONT':
      return { ...state, fonts: { ...state.fonts, [action.key]: action.value } };
    case 'CLEAR_SECRETS':
      return {
        ...state,
        apiKeyInput: '',
        openaiApiKeyInput: '',
        webdavPasswordInput: '',
        voxfiguraTokenInput: '',
      };
  }
}
