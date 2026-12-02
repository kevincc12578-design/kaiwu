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

it('requires control credentials and a strict visual review body before checking for a witness', async () => {
  const running = await startWorkbenchServers({
    controlPort: 0,
    previewPort: 0,
    deps: createStubWorkbenchBackend(),
  });
  try {
    const endpoint = `${running.controlUrl}/api/v1/projects/kaiwu-pro-workbench/visual-review`;
    const json = { 'content-type': 'application/json' };
    const authenticated = { ...json, [SESSION_HEADER_NAME]: running.sessionToken, origin: running.controlUrl };
    const review = { expectedRevision: 'rev-0001', status: 'SIGNED_OFF', reviewer: 'Reviewer' };
    const post = (headers: Record<string, string>, body: unknown) => fetch(endpoint, {
      method: 'POST', headers, body: JSON.stringify(body),
    });

    expect((await post(json, review)).status).toBe(401);
    expect((await post({ ...authenticated, origin: 'http://untrusted.invalid' }, review)).status).toBe(403);
    expect((await post(authenticated, { ...review, status: 'PENDING' })).status).toBe(400);
    expect((await post(authenticated, { ...review, artifactHash: 'client-controlled' })).status).toBe(400);
    expect((await post(authenticated, { ...review, reviewer: 'x'.repeat(65) })).status).toBe(400);
    expect((await post(authenticated, { ...review, notes: 'x'.repeat(501) })).status).toBe(400);
    const blocked = await post(authenticated, review);
    expect(blocked.status).toBe(422);
    expect((await blocked.json()).error.code).toBe('VISUAL_REVIEW_REQUIRES_WITNESS');
  } finally {
    await running.close();
  }
});
