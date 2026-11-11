import { spawnSync } from 'node:child_process';

describe('live harness', () => {
  it('keeps realtime and edge assertions scoped to one run', () => {
    const result = spawnSync(process.execPath, ['--test', 'scripts/live-harness.test.mjs'], {
      encoding: 'utf8',
    });
    if (result.status !== 0) {
      throw new Error(`${result.stdout}\n${result.stderr}`);
    }
  });
});
