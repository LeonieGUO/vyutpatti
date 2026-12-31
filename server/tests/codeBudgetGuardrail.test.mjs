import assert from 'node:assert/strict';
import test from 'node:test';
import {
  countUseStateCalls,
  DEFAULT_LIMITS,
  evaluateBudget,
} from '../../scripts/check_code_budget.mjs';

test('countUseStateCalls counts typed and untyped React useState hooks', () => {
  const sample = `
    const [a, setA] = useState(0);
    const [b, setB] = useState<string | null>(null);
    const helper = notUseState(1);
  `;
  assert.equal(countUseStateCalls(sample), 2);
});

test('evaluateBudget enforces strict limits on new files and ratchet-only shrinking on legacy files', () => {
  const existing = {
    'client/src/Legacy.tsx': { lines: 800, useStates: 12 },
  };

  // Shrinking legacy file passes and ratchets ceiling downward
  const shrunk = evaluateBudget(
    {
      'client/src/Legacy.tsx': { lines: 620, useStates: 8 },
      'client/src/NewClean.tsx': { lines: 180, useStates: 3 },
    },
    existing,
    DEFAULT_LIMITS,
  );
  assert.equal(shrunk.violations.length, 0);
  assert.deepEqual(shrunk.nextBudget['client/src/Legacy.tsx'], { lines: 620, useStates: 8 });
  assert.equal(shrunk.nextBudget['client/src/NewClean.tsx'], undefined);

  // Growing legacy file or oversized new file fails
  const regressed = evaluateBudget(
    {
      'client/src/Legacy.tsx': { lines: 805, useStates: 12 },
      'client/src/NewBloated.tsx': { lines: 420, useStates: 7 },
    },
    existing,
    DEFAULT_LIMITS,
  );
  assert.equal(regressed.violations.length, 2);
  assert.equal(regressed.violations[0].file, 'client/src/Legacy.tsx');
  assert.equal(regressed.violations[1].file, 'client/src/NewBloated.tsx');
});
