#pragma once

#include "contracts/witness.hpp"

#include <filesystem>

namespace kaiwu::verifier {

using AstAuditResult = kaiwu::contracts::AstAudit;

// Performs static source/artifact audit without executing code:
// - collects static data-eu-id traces from HTML/JS/TS/JSX
// - detects @media (prefers-reduced-motion: reduce) (ignoring negated clauses & comments)
// - rejects __KAIWU_PROBE__ mutation/deletion, wildcard CORS headers, wildcard postMessage
AstAuditResult run_static_ast_audit(
    const std::filesystem::path& source_dir,
    const std::filesystem::path& artifact_dir);

} // namespace kaiwu::verifier
