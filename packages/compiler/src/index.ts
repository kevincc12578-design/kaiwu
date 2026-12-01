import type { EUContractGraph } from '@kaiwu/core-contracts';
import { installComponents } from './installer.js';
import { compileProjectScaffold, type ExportResult } from './scaffold.js';
import { buildSingleFileHtml } from './single-file.js';

export type { ExportResult };

export interface CompilerService {
  installComponents(input: {
    componentIds: string[];
    recipeId: 'pro-workbench' | 'tactile-editorial';
    outDir?: string;
  }): Promise<{ files: Array<{ path: string; content: string }>; npmDependencies: string[] }>;

  compileProjectScaffold(contract: EUContractGraph): Promise<ExportResult>;

  buildSingleFileHtml(input: {
    contract: EUContractGraph;
    paramOverridesByEuId?: Record<string, Record<string, number | string | boolean>>;
    mode?: 'light' | 'dark';
    lowGpu?: boolean;
  }): Promise<{ html: string; artifactHash: string }>;
}

export function createCompilerService(): CompilerService {
  return {
    installComponents,
    compileProjectScaffold,
    buildSingleFileHtml,
  };
}

export { installComponents, compileProjectScaffold, buildSingleFileHtml };
