// Compatibility entrypoint: v37 native wire contracts now run on the pure C++20 engine (cpp.mjs).
import { runCppContractsVerification } from './cpp.mjs';

try {
  runCppContractsVerification();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
