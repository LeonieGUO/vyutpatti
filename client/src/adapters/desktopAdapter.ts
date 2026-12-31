import type { PhilologyDataAdapter } from '../../../shared/contracts/philologyAdapter';
import { createStaticPhilologyAdapter } from './staticAdapter';

/**
 * Desktop/Express adapter shares zero-latency webdata shard readers while advertising
 * full read-write library, local/cloud AI models, and XeLaTeX export capabilities.
 */
export function createDesktopPhilologyAdapter(): PhilologyDataAdapter {
  const base = createStaticPhilologyAdapter();
  return {
    ...base,
    mode: 'desktop',
    capabilities: {
      canWriteLibrary: true,
      canRunAiModels: true,
      canExportTex: true,
    },
  };
}

export const desktopPhilologyAdapter = createDesktopPhilologyAdapter();
