import type { EUContractGraph } from '@kaiwu/core-contracts';
import {
  installComponents,
  type InstallComponentsInput,
  type InstallComponentsOutput,
} from './installer.js';
import {
  compileProjectScaffold,
  type CompileProjectScaffoldOptions,
  type ExportResult,
} from './scaffold.js';
import {
  buildSingleFileHtml,
  type BuildSingleFileHtmlInput,
  type BuildSingleFileHtmlOutput,
  type BuildSingleFileOptions,
} from './single-file.js';

export type {
  InstallComponentsInput,
  InstallComponentsOutput,
  CompileProjectScaffoldOptions,
  ExportResult,
  BuildSingleFileOptions,
  BuildSingleFileHtmlInput,
  BuildSingleFileHtmlOutput,
};

export interface CompilerService {
  installComponents(input: InstallComponentsInput): Promise<InstallComponentsOutput>;

  compileProjectScaffold(
    contract: EUContractGraph,
    options?: CompileProjectScaffoldOptions,
  ): Promise<ExportResult>;

  buildSingleFileHtml(input: BuildSingleFileOptions): Promise<BuildSingleFileHtmlOutput>;
}

export function createCompilerService(): CompilerService {
  return {
    installComponents,
    compileProjectScaffold,
    buildSingleFileHtml,
  };
}

export { installComponents, compileProjectScaffold, buildSingleFileHtml };
