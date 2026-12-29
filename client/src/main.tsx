import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const IS_STATIC_MODE =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_STATIC_MODE ===
  '1';

const RootApp = IS_STATIC_MODE
  ? lazy(() => import('./staticMode/StaticWorkbenchApp'))
  : lazy(() => import('./App'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={null}>
      <RootApp />
    </Suspense>
  </StrictMode>,
);
