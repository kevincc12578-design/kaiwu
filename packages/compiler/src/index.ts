import type { EUContractGraph } from '@kaiwu/core-contracts';
export { componentContract, validWorkControls } from './component-contract.js';
import type { EuAssemblyDocument } from '@kaiwu/core-contracts/eu3';
import {
  assertNoWorkspaceImports,
  buildEuAssemblySingleFileHtml,
  compileEuAssemblyProject,
  EuAssemblyCompileError,
  isEuAssemblyCompileError,
  type CompileEuAssemblyProjectOptions,
  type EuAssemblyBuildSingleFileOptions,
  type EuAssemblyCompileResult,
  type EuAssemblyCompileTarget,
  type EuAssemblyFontMode,
  type EuAssemblyReactSourceOutput,
  type EuAssemblyRenderMode,
  type EuAssemblySingleFileOutput,
} from './eu-assembly.js';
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
  EuAssemblyCompileTarget,
  EuAssemblyFontMode,
  EuAssemblyRenderMode,
  EuAssemblyBuildSingleFileOptions,
  CompileEuAssemblyProjectOptions,
  EuAssemblyReactSourceOutput,
  EuAssemblySingleFileOutput,
  EuAssemblyCompileResult,
};

export interface CompilerService {
  installComponents(input: InstallComponentsInput): Promise<InstallComponentsOutput>;

  compileProjectScaffold(
    contract: EUContractGraph,
    options?: CompileProjectScaffoldOptions,
  ): Promise<ExportResult>;

  buildSingleFileHtml(input: BuildSingleFileOptions): Promise<BuildSingleFileHtmlOutput>;

  compileEuAssemblyProject(
    doc: EuAssemblyDocument,
    options?: CompileEuAssemblyProjectOptions,
  ): Promise<EuAssemblyCompileResult>;

  buildEuAssemblySingleFileHtml(
    doc: EuAssemblyDocument,
    options?: EuAssemblyBuildSingleFileOptions,
  ): Promise<EuAssemblySingleFileOutput>;
}

export function createCompilerService(): CompilerService {
  return {
    installComponents,
    compileProjectScaffold,
    buildSingleFileHtml,
    compileEuAssemblyProject,
    buildEuAssemblySingleFileHtml,
  };
}

export {
  installComponents,
  compileProjectScaffold,
  buildSingleFileHtml,
  compileEuAssemblyProject,
  buildEuAssemblySingleFileHtml,
  assertNoWorkspaceImports,
  EuAssemblyCompileError,
  isEuAssemblyCompileError,
};
