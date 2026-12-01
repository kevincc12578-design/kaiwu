import { SESSION_HEADER_NAME } from '@kaiwu/core-contracts';
import { expect, it } from 'vitest';
import { createStubWorkbenchBackend, startWorkbenchServers } from './index.js';

it('passes rebuild and policy options from the HTTP verify route to the backend', async () => {
  const fixture = createStubWorkbenchBackend();
  let received: unknown;
  const running = await startWorkbenchServers({
    controlPort: 0,
    previewPort: 0,
    deps: {
      ...fixture,
      async verifyProject(projectId, options?: unknown) {
        received = options;
        return fixture.verifyProject(projectId);
      },
    },
  });
  try {
    const request = { forceRebuild: true, policyId: 'flagship_strict_v36' };
    const response = await fetch(`${running.controlUrl}/api/v1/projects/kaiwu-pro-workbench/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [SESSION_HEADER_NAME]: running.sessionToken,
        origin: running.controlUrl,
      },
      body: JSON.stringify(request),
    });
    expect(response.status).toBe(200);
    expect(received).toEqual(request);
    const payload = await response.json();
    expect(payload.data.witnessVerifiedOffline).toBe(false);
  } finally {
    await running.close();
  }
});
