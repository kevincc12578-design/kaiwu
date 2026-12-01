export * from './runtime.js';

import { getComponentManifest } from './runtime.js';

export async function getComponentSourceFiles(
  idOrSlug: string,
): Promise<Array<{ path: string; content: string }>> {
  const manifest = getComponentManifest(idOrSlug);
  if (!manifest) {
    throw new Error(`Unknown registry component: ${idOrSlug}`);
  }

  const [{ readFile }, path, url] = await Promise.all([
    import('node:fs/promises'),
    import('node:path'),
    import('node:url'),
  ]);

  const srcDir = path.dirname(url.fileURLToPath(import.meta.url));
  const compDir = path.join(srcDir, 'components', manifest.slug);
  const sharedDir = path.join(srcDir, 'shared');

  const [entryContent, manifestContent, hooksContent] = await Promise.all([
    readFile(path.join(compDir, manifest.entryFile), 'utf8'),
    readFile(path.join(compDir, 'manifest.ts'), 'utf8'),
    readFile(path.join(sharedDir, 'hooks.ts'), 'utf8'),
  ]);

  const files: Array<{ path: string; content: string }> = [
    { path: `components/${manifest.slug}/manifest.ts`, content: manifestContent },
    { path: `components/${manifest.slug}/${manifest.entryFile}`, content: entryContent },
    { path: 'shared/hooks.ts', content: hooksContent },
  ];

  if (entryContent.includes('webgl-singleton')) {
    const webglContent = await readFile(path.join(sharedDir, 'webgl-singleton.ts'), 'utf8');
    files.push({ path: 'shared/webgl-singleton.ts', content: webglContent });
  }

  return files;
}
