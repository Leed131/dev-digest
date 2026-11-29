import { describe, it, expect } from 'vitest';
import { SmartDiffRole } from '@devdigest/shared';
import { classifyFile } from '../src/modules/smart-diff/classify.js';
import { ROLE_ORDER } from '../src/modules/smart-diff/constants.js';

describe('classifyFile', () => {
  it.each<[string, SmartDiffRole]>([
    // tricky cases (first match wins)
    ['__tests__/__snapshots__/x.snap', 'boilerplate'],
    ['.claude/skills/security/SKILL.md', 'wiring'],
    ['e2e/README.md', 'tests'],
    // boilerplate
    ['pnpm-lock.yaml', 'boilerplate'],
    ['client/package-lock.json', 'boilerplate'],
    // manifests: pinned decision, package.json is boilerplate (design)
    ['package.json', 'boilerplate'],
    ['server/package.json', 'boilerplate'],
    ['src/package.json.ts', 'core'],
    ['yarn.lock', 'boilerplate'],
    ['Cargo.lock', 'boilerplate'],
    ['client/dist/a.js', 'boilerplate'],
    ['src/build/x.ts', 'boilerplate'],
    ['src/__snapshots__/a.tsx.snap', 'boilerplate'],
    ['public/x.min.js', 'boilerplate'],
    ['src/a.generated.ts', 'boilerplate'],
    // tests
    ['src/a.test.tsx', 'tests'],
    ['src/a.spec.ts', 'tests'],
    ['server/test/x.it.test.ts', 'tests'],
    ['server/test/helpers/pg.ts', 'tests'],
    ['src/__tests__/util.ts', 'tests'],
    ['e2e/flows/01.ts', 'tests'],
    // wiring
    ['src/index.ts', 'wiring'],
    ['src/api/index.js', 'wiring'],
    ['vite.config.ts', 'wiring'],
    ['tsconfig.build.json', 'wiring'],
    ['.eslintrc.json', 'wiring'],
    ['.env.example', 'wiring'],
    ['docker-compose.yml', 'wiring'],
    ['docker-compose.override.yaml', 'wiring'],
    ['.github/workflows/ci.yml', 'wiring'],
    // docs
    ['docs/x.txt', 'docs'],
    ['README', 'docs'],
    ['README.md', 'docs'],
    ['CHANGELOG.txt', 'docs'],
    ['LICENSE', 'docs'],
    ['notes/design.md', 'docs'],
    // core
    ['src/config.ts', 'core'],
    ['server/src/modules/pulls/service.ts', 'core'],
    ['src/reindex.ts', 'core'],
    // normalisation
    ['./src/config.ts', 'core'],
    ['client\\dist\\a.js', 'boilerplate'],
    ['server\\test\\x.it.test.ts', 'tests'],
  ])('%s -> %s', (path, role) => {
    expect(classifyFile(path)).toBe(role);
  });

  it('ROLE_ORDER matches the SmartDiffRole contract order', () => {
    expect([...ROLE_ORDER]).toEqual(SmartDiffRole.options);
  });
});
