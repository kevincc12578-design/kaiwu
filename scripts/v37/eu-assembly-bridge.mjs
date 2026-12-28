// Internal UTF-8 JSON bridge. Only workbench reads share the compiler process.
// No listener or long-lived project state. The active revision is read on each request.
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { KaiwuRuntimeError } from '../../packages/mcp-server/src/runtime.ts';

console.log = (...args) => console.error(...args);

async function dispatch({ tool, input = {}, context = {} }) {
  if (tool.startsWith('workbench:')) {
    const { runNativeEuWorkbench } = await import('../../apps/workbench/server/native-eu-bridge.ts');
    return runNativeEuWorkbench(tool, input, context);
  }
  if (tool.startsWith('kaiwu_eu_')) {
    const eu = await import('../../packages/mcp-server/src/eu-assembly-tools.ts');
    if (tool === 'kaiwu_eu_archetypes_list') return eu.runEuArchetypesList(input);
    if (tool === 'kaiwu_eu_assembly_verify') return eu.runEuAssemblyVerify(input);
    if (tool === 'kaiwu_eu_assembly_compile') return eu.runEuAssemblyCompile(input, context);
    throw new KaiwuRuntimeError('UNKNOWN_TOOL', 'Unknown EU action.');
  }
  const { runNativeEuProjectTool } = await import('../../packages/mcp-server/src/native-eu-bridge.ts');
  return runNativeEuProjectTool(tool, input, context);
}

function failure(error) {
  if (error instanceof KaiwuRuntimeError || error?.name === 'WorkbenchHttpError') {
    return { code: error.code, message: error.message, status: error.statusCode, details: error.details };
  }
  if (error?.name === 'ZodError') {
    return { code: 'INVALID_ARGUMENT', message: error.message, details: error.issues };
  }
  return { code: 'EU_ASSEMBLY_BRIDGE_FAILED', message: error instanceof Error ? error.message : String(error) };
}

const persistent = process.argv.includes('--workbench-reader');
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
let idle;
for await (const line of lines) {
  clearTimeout(idle);
  let result;
  try {
    result = { ok: true, data: await dispatch(JSON.parse(line)) };
  } catch (error) {
    result = { ok: false, error: failure(error) };
  }
  if (!process.stdout.write(JSON.stringify(result) + '\n')) await once(process.stdout, 'drain');
  if (!persistent) {
    if (!result.ok) process.exitCode = 1;
    break;
  }
  idle = setTimeout(() => process.exit(0), 90_000).unref();
}
clearTimeout(idle);
