#include "compiler/scaffold.hpp"
#include "compiler/installer.hpp"
#include "compiler/shell_styles.hpp"
#include "compiler/source_collector.hpp"

#include <map>
#include <set>
#include <unordered_map>

#include "base/json.hpp"

namespace kaiwu::compiler {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

namespace {

constexpr std::string_view TSCONFIG = R"({
  "compilerOptions": {
    "target": "ES2022",
    "lib": [
      "ES2022",
      "DOM",
      "DOM.Iterable"
    ],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "isolatedModules": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": [
    "src"
  ]
}
)";

constexpr std::string_view VITE_CONFIG =
    "import { defineConfig } from 'vite';\n\n"
    "export default defineConfig({\n"
    "  base: './',\n"
    "  esbuild: {\n"
    "    jsx: 'automatic',\n"
    "  },\n"
    "  build: {\n"
    "    outDir: 'dist',\n"
    "    emptyOutDir: true,\n"
    "    sourcemap: false,\n"
    "  },\n"
    "});\n";

constexpr std::string_view APP_BRIDGE_TEMPLATE = R"(  const [paramOverrides, setParamOverrides] = useState<Record<string, Record<string, number | string | boolean>>>({});
  const [simulation, setSimulation] = useState<{ theme: 'light' | 'dark'; reducedMotion: boolean; lowGpu: boolean }>({
    theme: /* KAIWU_DEFAULT_MODE */,
    reducedMotion: false,
    lowGpu: false,
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-kw-mode', simulation.theme);
    document.documentElement.setAttribute('data-kw-reduced-motion', String(simulation.reducedMotion));
  }, [simulation.theme, simulation.reducedMotion]);

  useEffect(() => {
    const bridge = attachPreviewBridge({
      onSetParams(euId, params) {
        setParamOverrides((prev) => ({ ...prev, [euId]: { ...(prev[euId] ?? {}), ...params } }));
      },
      onSetSimulation(sim) {
        setSimulation(sim);
      },
    });
    const onClick = (evt: MouseEvent) => {
      const target = (evt.target as HTMLElement | null)?.closest<HTMLElement>('[data-eu-id]');
      if (target?.dataset.euId) {
        bridge.selectEu(target.dataset.euId);
      }
    };
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('click', onClick);
      bridge.dispose();
    };
  }, []);)";

constexpr std::string_view PREVIEW_BRIDGE_TEMPLATE = R"(export interface BridgeHandlers {
  onHighlightEu?: (euId: string | null) => void;
  onSetParams?: (euId: string, params: Record<string, number | string | boolean>) => void;
  onSetSimulation?: (sim: { theme: 'light' | 'dark'; reducedMotion: boolean; lowGpu: boolean }) => void;
}

export function findEuElement(euId: string): HTMLElement | null {
  const all = Array.from(document.querySelectorAll<HTMLElement>('[data-eu-id]'));
  return all.find((el) => el.dataset.euId === euId) ?? null;
}

export function attachPreviewBridge(handlers: BridgeHandlers): {
  selectEu: (euId: string) => void;
  sendTelemetry: (activeWebGLContexts: number, scrollProgress: number) => void;
  dispose: () => void;
} {
  let port: MessagePort | null = null;

  const onPortMessage = (evt: MessageEvent) => {
    const msg = evt.data;
    if (!msg || typeof msg !== 'object' || msg.proto !== PROTO) return;
    if (msg.type === 'HIGHLIGHT_EU') {
      for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-kaiwu-active]'))) {
        el.removeAttribute('data-kaiwu-active');
      }
      if (typeof msg.euId === 'string') {
        const target = findEuElement(msg.euId);
        target?.setAttribute('data-kaiwu-active', 'true');
      }
      handlers.onHighlightEu?.(msg.euId ?? null);
    } else if (msg.type === 'SET_PARAMS' && typeof msg.euId === 'string' && msg.params) {
      handlers.onSetParams?.(msg.euId, msg.params);
    } else if (msg.type === 'SET_SIMULATION') {
      handlers.onSetSimulation?.({
        theme: msg.theme === 'dark' ? 'dark' : 'light',
        reducedMotion: Boolean(msg.reducedMotion),
        lowGpu: Boolean(msg.lowGpu),
      });
    }
  };

  const onWindowMessage = (event: MessageEvent) => {
    if (event.origin !== ALLOWED_CONTROL_ORIGIN) return;
    const msg = event.data;
    if (!msg || typeof msg !== 'object' || msg.proto !== PROTO || msg.type !== 'HANDSHAKE_INIT') {
      return;
    }
    const transferredPort = event.ports[0];
    if (!transferredPort) return;
    port?.close();
    port = transferredPort;
    port.onmessage = onPortMessage;
    port.start();
    port.postMessage({ proto: PROTO, rev: CONTRACT_REV, type: 'HANDSHAKE_ACK' });
  };

  window.addEventListener('message', onWindowMessage);

  return {
    selectEu(euId: string) {
      port?.postMessage({ proto: PROTO, rev: CONTRACT_REV, type: 'SELECT_EU', euId });
    },
    sendTelemetry(activeWebGLContexts: number, scrollProgress: number) {
      port?.postMessage({
        proto: PROTO,
        rev: CONTRACT_REV,
        type: 'RUNTIME_TELEMETRY',
        activeWebGLContexts,
        scrollProgress,
      });
    },
    dispose() {
      window.removeEventListener('message', onWindowMessage);
      port?.close();
      port = null;
    },
  };
}
)";

std::string json_str(std::string_view value) {
    return kaiwu::base::escape_json_string(value);
}

std::string replace_all(std::string_view input, std::string_view from, std::string_view to) {
    std::string out;
    out.reserve(input.size());
    size_t pos = 0;
    while (pos < input.size()) {
        auto idx = input.find(from, pos);
        if (idx == std::string_view::npos) {
            out.append(input.substr(pos));
            break;
        }
        out.append(input.substr(pos, idx - pos));
        out.append(to);
        pos = idx + from.size();
    }
    return out;
}

std::string join_lines(const std::vector<std::string>& lines, std::string_view sep) {
    std::string out;
    for (size_t i = 0; i < lines.size(); ++i) {
        if (i > 0) out += sep;
        out += lines[i];
    }
    return out;
}

std::string preview_bridge_source(std::string_view revision, std::string_view origin) {
    return "// Kaiwu v3.6 Preview MessageChannel Bridge (Strict Origin + Revision Guard)\n"
           "const ALLOWED_CONTROL_ORIGIN = " + json_str(origin) + ";\n"
           "const PROTO = " + json_str(KAIWU_PROTOCOL_VERSION) + ";\n"
           "const CONTRACT_REV = " + json_str(revision) + ";\n\n" +
           std::string(PREVIEW_BRIDGE_TEMPLATE);
}

std::string main_source(const std::vector<std::string>& style_imports) {
    return "import React from 'react';\n"
           "import { createRoot } from 'react-dom/client';\n" +
           join_lines(style_imports, "\n") +
           "\nimport { App } from './App.js';\n\n"
           "const rootEl = document.getElementById('root');\n"
           "if (rootEl) {\n"
           "  createRoot(rootEl).render(<App />);\n"
           "}\n";
}

std::string index_html_source(std::string_view html_tag, std::string_view title) {
    return "<!doctype html>\n" + std::string(html_tag) + "\n"
           "  <head>\n"
           "    <meta charset=\"utf-8\" />\n"
           "    <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />\n"
           "    <title>" + detail::html_text(title) + "</title>\n"
           "  </head>\n"
           "  <body>\n"
           "    <div id=\"root\"></div>\n"
           "    <script type=\"module\" src=\"/src/main.tsx\"></script>\n"
           "  </body>\n"
           "</html>\n";
}

std::string package_json_source(std::string_view name, const std::set<std::string>& dependencies) {
    Json::Object dep_obj;
    for (const auto& npm : dependencies) {
        std::string_view version = "latest";
        if (npm == "react" || npm == "react-dom") version = "^19.0.0";
        else if (npm == "lucide-react") version = "^0.483.0";
        else if (npm == "motion") version = "^12.5.0";
        else if (npm == "three") version = "^0.174.0";
        else if (npm == "@react-three/fiber") version = "^9.1.0";
        dep_obj.insert_or_assign(npm, std::string(version));
    }
    std::string dev_three =
        dependencies.count("three") > 0 ? ",\n    \"@types/three\": \"^0.174.0\"" : "";
    std::string deps_pretty = replace_all(
        kaiwu::base::dump_json(Json(std::move(dep_obj)), 2), "\n", "\n  ");
    return "{\n"
           "  \"name\": " + json_str(name) + ",\n"
           "  \"version\": \"0.1.0\",\n"
           "  \"private\": true,\n"
           "  \"type\": \"module\",\n"
           "  \"scripts\": {\n"
           "    \"dev\": \"vite\",\n"
           "    \"build\": \"vite build\",\n"
           "    \"typecheck\": \"tsc --noEmit\"\n"
           "  },\n"
           "  \"dependencies\": " + deps_pretty + ",\n"
           "  \"devDependencies\": {\n"
           "    \"@types/react\": \"^19.0.10\",\n"
           "    \"@types/react-dom\": \"^19.0.4\",\n"
           "    \"@vitejs/plugin-react\": \"^4.3.4\",\n"
           "    \"typescript\": \"^5.8.2\",\n"
           "    \"vite\": \"^6.2.2\"" + dev_three + "\n"
           "  }\n"
           "}\n";
}

struct AppSource {
    const CatalogLoader& catalog;
    std::vector<std::string> imports;
    std::vector<std::string> shell_bindings;
    std::unordered_map<std::string_view, const EUContractNode*> nodes;
    bool bridge = false;

    AppSource(
        const CatalogLoader& cat,
        const std::vector<std::string>& ids,
        const EUContractGraph& contract,
        bool include_bridge)
        : catalog(cat), bridge(include_bridge) {
        for (const auto& id : ids) {
            const auto& manifest = detail::lookup_component(catalog, id);
            std::string name = detail::component_name(manifest.slug);
            std::string path = "'./components/" + manifest.slug + "/index.js'";
            if (catalog.is_self_contained_shell(id)) {
                imports.push_back("import { " + name + " as " + name + "Source } from " + path + ";");
                shell_bindings.push_back(
                    "const " + name + ": React.ComponentType<\n"
                    "  React.ComponentProps<typeof " + name + "Source> & { semanticContent: typeof SEMANTIC_CONTENT }\n"
                    "> = " + name + "Source;");
            } else {
                imports.push_back("import { " + name + " } from " + path + ";");
            }
        }
        if (!shell_bindings.empty()) {
            imports.push_back("import { SEMANTIC_CONTENT } from './lib/semantic-content.js';");
        }
        for (const auto& node : contract.nodes) {
            nodes[node.id] = &node;
        }
    }

    bool needs_semantics() const noexcept { return !shell_bindings.empty(); }

    std::string render(const EUContractNode& root, std::string_view mode, bool full_bleed) const {
        std::string component = node_jsx(root, "      ");
        std::string imports_str = join_lines(imports, "\n");
        std::string_view react = bridge ? "React, { useEffect, useState }" : "React";
        if (bridge) {
            imports_str += "\nimport { attachPreviewBridge } from './lib/preview-bridge.js';";
        }
        std::string bindings =
            needs_semantics() ? (join_lines(shell_bindings, "\n\n") + "\n\n") : std::string();
        std::string bridge_code =
            bridge ? (replace_all(APP_BRIDGE_TEMPLATE, "/* KAIWU_DEFAULT_MODE */", json_str(mode)) + "\n\n")
                   : std::string();
        int padding = full_bleed ? 0 : 16;
        std::string attrs;
        if (bridge) {
            attrs = "data-kw-mode={simulation.theme} data-kw-reduced-motion={String(simulation.reducedMotion)} "
                    "style={{ minHeight: '100vh', padding: " + std::to_string(padding) + " }}";
        } else if (full_bleed) {
            attrs = "style={{ minHeight: '100vh', width: '100%', padding: 0 }}";
        } else {
            attrs = "data-kw-mode=\"" + std::string(mode) +
                    "\" style={{ minHeight: '100vh', padding: " + std::to_string(padding) + " }}";
        }
        return "import " + std::string(react) + " from 'react';\n" +
               imports_str + "\n\n" + bindings +
               "export function App(): React.ReactElement {\n" +
               bridge_code +
               "  return (\n"
               "    <div className=\"kw-root kw-contract-stage\" " + attrs + ">\n" +
               component + "\n"
               "    </div>\n"
               "  );\n"
               "}\n\n"
               "export default App;\n";
    }

    std::string node_jsx(const EUContractNode& node, const std::string& indent) const {
        if (!node.rendered) return {};
        std::string id = json_str(node.id);
        if (node.component_ref.has_value()) {
            const auto& ref = *node.component_ref;
            if (const auto* manifest = catalog.get_component(ref.registry_id)) {
                std::string name = detail::component_name(manifest->slug);
                Json::Object po;
                for (const auto& [k, v] : ref.param_overrides) {
                    po.insert_or_assign(k, to_json(v));
                }
                std::string base = kaiwu::base::dump_json(Json(std::move(po)));
                std::string props =
                    bridge ? ("{...(" + base + ")} {...(paramOverrides[" + id + "] ?? {})} euId={" + id +
                              "} reducedMotion={simulation.reducedMotion} lowGpu={simulation.lowGpu}")
                           : ("{...(" + base + ")} euId={" + id + "}");
                if (catalog.is_self_contained_shell(manifest->id)) {
                    return indent + "<" + name + " " + props + " semanticContent={SEMANTIC_CONTENT} />";
                }
                if (manifest->slug == "adaptive-workbench-shell") {
                    std::string children = children_jsx(node, indent);
                    if (!children.empty()) {
                        return indent + "<" + name + " " + props + ">\n" + children +
                               "\n" + indent + "</" + name + ">";
                    }
                }
                return indent + "<" + name + " " + props + " />";
            }
        }
        std::string children = children_jsx(node, indent);
        std::string role = json_str(node.role);
        std::string mutable_str = json_str(to_string(node.mutable_policy));
        std::string attrs = "data-eu-id={" + id + "} data-eu-role={" + role +
                            "} data-eu-mutable={" + mutable_str + "}";
        if (children.empty()) {
            std::string name = json_str(node.name);
            return indent + "<section " + attrs +
                   " style={{ padding: 12, borderRadius: 'var(--kw-radius-md)', border: '1px solid var(--kw-border)', background: 'var(--kw-surface)' }}>{" +
                   name + "}</section>";
        }
        return indent + "<div " + attrs +
               " style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%', maxWidth: '100%' }}>\n" +
               children + "\n" + indent + "</div>";
    }

    std::string children_jsx(const EUContractNode& node, const std::string& indent) const {
        std::string child_indent = indent + "  ";
        std::vector<std::string> rendered;
        for (const auto& cid : node.children_ids) {
            auto it = nodes.find(cid);
            if (it != nodes.end() && it->second->rendered) {
                rendered.push_back(node_jsx(*it->second, child_indent));
            }
        }
        return join_lines(rendered, "\n");
    }
};

} // namespace

namespace detail {

std::string resolve_control_origin(std::optional<std::string_view> origin) {
    if (origin.has_value()) {
        std::string_view trimmed = js_trim(*origin);
        if (!trimmed.empty() && trimmed != "*" && trimmed != "null") {
            while (!trimmed.empty() && trimmed.back() == '/') {
                trimmed.remove_suffix(1);
            }
            return std::string(trimmed);
        }
    }
    return "http://127.0.0.1:" + std::to_string(DEFAULT_CONTROL_PORT);
}

} // namespace detail

ArtifactExportOutput compile_project_scaffold(
    const std::filesystem::path& repo_root,
    const CatalogLoader& catalog,
    const EUContractGraph& contract,
    const ScaffoldOptions& options) {
    auto issues = contract.validate();
    if (!issues.empty()) {
        throw CompilerError::invalid_contract(join_lines(issues, "\n"));
    }
    const auto* root = detail::contract_root(contract);
    if (!root) {
        throw CompilerError::invalid_contract("no root EU");
    }
    static const std::map<std::string, ParamValue> kEmptyParams;
    const auto& root_params =
        root->component_ref.has_value() ? root->component_ref->param_overrides : kEmptyParams;
    auto root_shell =
        root->component_ref.has_value()
            ? detail::shell_style(catalog, root->component_ref->registry_id)
            : std::nullopt;
    const detail::ShellStyle* root_shell_ptr = root_shell.has_value() ? &(*root_shell) : nullptr;

    auto component_ids = detail::contract_component_ids(catalog, contract);
    std::vector<detail::ShellStyle> shells;
    bool layered = false;
    for (const auto& id : component_ids) {
        if (auto sh = detail::shell_style(catalog, id); sh.has_value()) {
            layered = layered || sh->meta->layered;
            shells.push_back(*sh);
        }
    }
    std::string_view mode = detail::resolve_shell_mode(contract.recipe_id, root_params, root_shell_ptr);

    std::optional<std::string_view> patch;
    if (options.scoped_patch_css.has_value()) {
        std::string_view trimmed = detail::js_trim(*options.scoped_patch_css);
        if (!trimmed.empty()) patch = trimmed;
    }

    auto installation = detail::collect_installation(repo_root, catalog, component_ids, nullptr);
    detail::FileMap files;
    for (auto& [path, content] : installation.files) {
        files["src/" + path] = std::move(content);
    }

    std::string css = detail::recipe_css(catalog.recipe(contract.recipe_id), mode, layered);
    std::string atom_css = detail::contract_atom_css(contract, layered, "--kw-atom-ref-");
    if (!atom_css.empty()) {
        css.push_back('\n');
        if (!layered) css += "/* Contract Atom Variables */\n";
        css += atom_css;
    }
    css.push_back('\n');
    files["src/styles/kaiwu-tokens.css"] = std::move(css);

    std::vector<std::string> style_imports;
    for (const auto& shell : shells) {
        std::string path = "styles/" + shell.meta->style_filename;
        detail::check_relative_path(path);
        style_imports.push_back("import './" + path + "';");
        files["src/" + path] = std::string(shell.css) + "\n";
    }
    style_imports.push_back("import './styles/kaiwu-tokens.css';");
    if (patch.has_value()) {
        style_imports.push_back("import './styles/kaiwu-patch.css';");
        files["src/styles/kaiwu-patch.css"] = std::string(*patch) + "\n";
    }

    AppSource app(catalog, component_ids, contract, options.include_bridge);
    if (app.needs_semantics()) {
        auto semantic_payload = extract_semantic_content(contract);
        std::string semantic = kaiwu::base::dump_json(to_json(semantic_payload), 2);
        files["src/lib/semantic-content.ts"] =
            "export const SEMANTIC_CONTENT = " + semantic + " as const;\n";
    }
    if (options.include_bridge) {
        std::optional<std::string_view> origin_sv =
            options.control_origin.has_value()
                ? std::optional<std::string_view>(*options.control_origin)
                : std::nullopt;
        std::string origin = detail::resolve_control_origin(origin_sv);
        files["src/lib/preview-bridge.ts"] = preview_bridge_source(contract.revision, origin);
    }

    files["src/App.tsx"] = app.render(*root, mode, root_shell.has_value());
    files["src/main.tsx"] = main_source(style_imports);
    files["index.html"] = index_html_source(
        detail::html_open_tag(root_shell_ptr, root_params, mode, false),
        contract.title);
    files["package.json"] = package_json_source(contract.project_id, installation.npm_dependencies);
    files["tsconfig.json"] = std::string(TSCONFIG);
    files["vite.config.ts"] = std::string(VITE_CONFIG);

    auto sorted = detail::sorted_files(std::move(files));
    for (const auto& f : sorted) {
        detail::assert_no_workspace_imports(f.path, f.content);
    }

    Json::Array files_arr;
    files_arr.reserve(sorted.size());
    for (const auto& f : sorted) files_arr.push_back(f.to_json());
    std::string artifact_hash = hash_canonical_value(Json::object({
        {"target", "react-source"},
        {"projectId", contract.project_id},
        {"revision", contract.revision},
        {"files", Json(std::move(files_arr))},
    }));

    return ArtifactExportOutput{
        "react-source",
        std::move(sorted),
        std::move(artifact_hash),
    };
}

} // namespace kaiwu::compiler
