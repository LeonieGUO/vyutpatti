import {
  buildEntryCitation,
  classifyExampleProvenance,
} from './provenanceAndCitation';

const api = {
  classifyExampleProvenance,
  buildEntryCitation,
};

if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).VyutpattiCitation = api;
}

export default api;
