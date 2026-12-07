use std::{
    collections::{BTreeMap, BTreeSet, HashMap},
    path::Path,
};

use kaiwu_contracts::{
    DEFAULT_CONTROL_PORT, EUContractGraph, EUContractNode, KAIWU_PROTOCOL_VERSION,
    extract_semantic_content, hash_canonical,
};
use serde::Serialize;

use crate::{
    ArtifactExportOutput, CatalogLoader, CompilerError,
    catalog::js_trim,
    files::{FileMap, check_relative, sorted_files},
    installer::collect_installation,
    shell_styles::{
        contract_atom_css, contract_component_ids, contract_root, html_open_tag, html_text,
        recipe_css, resolve_shell_mode, shell_style,
    },
    source_collector::{assert_no_workspace_imports, component_name, lookup},
};

const TSCONFIG: &str = r#"{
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
"#;

const VITE_CONFIG: &str = "import { defineConfig } from 'vite';\n\nexport default defineConfig({\n  base: './',\n  esbuild: {\n    jsx: 'automatic',\n  },\n  build: {\n    outDir: 'dist',\n    emptyOutDir: true,\n    sourcemap: false,\n  },\n});\n";

#[derive(Debug, Clone, Default)]
pub struct ScaffoldOptions {
    pub scoped_patch_css: Option<String>,
    pub include_bridge: bool,
    pub control_origin: Option<String>,
}

pub fn compile_project_scaffold(
    repo_root: &Path,
    catalog: &CatalogLoader,
    contract: &EUContractGraph,
    options: ScaffoldOptions,
) -> Result<ArtifactExportOutput, CompilerError> {
    contract
        .validate()
        .map_err(|issues| CompilerError::InvalidContract(issues.join("\n")))?;
    let root = contract_root(contract)
        .ok_or_else(|| CompilerError::InvalidContract("no root EU".into()))?;
    let root_reference = root.component_ref.as_ref();
    let empty = BTreeMap::new();
    let root_params = root_reference.map_or(&empty, |reference| &reference.param_overrides);
    let root_shell =
        root_reference.and_then(|reference| shell_style(catalog, &reference.registry_id));
    let component_ids = contract_component_ids(catalog, contract);
    let shells: Vec<_> = component_ids
        .iter()
        .filter_map(|id| shell_style(catalog, id))
        .collect();
    let layered = shells.iter().any(|shell| shell.meta.layered);
    let mode = resolve_shell_mode(contract.recipe_id, root_params, root_shell.as_ref());
    let patch = options
        .scoped_patch_css
        .as_deref()
        .map(js_trim)
        .filter(|css| !css.is_empty());
    let installation = collect_installation(repo_root, catalog, &component_ids, None)?;
    let mut files = FileMap::new();
    for (path, content) in installation.files {
        files.insert(format!("src/{path}"), content);
    }

    let mut css = recipe_css(catalog.recipe(contract.recipe_id), mode, layered);
    let atom_css = contract_atom_css(contract, layered, "--kw-atom-ref-");
    if !atom_css.is_empty() {
        css.push('\n');
        if !layered {
            css.push_str("/* Contract Atom Variables */\n");
        }
        css.push_str(&atom_css);
    }
    css.push('\n');
    files.insert("src/styles/kaiwu-tokens.css".into(), css);

    let mut style_imports = Vec::new();
    for shell in shells {
        let path = format!("styles/{}", shell.meta.style_filename);
        check_relative(&path)?;
        style_imports.push(format!("import './{path}';"));
        files.insert(format!("src/{path}"), format!("{}\n", shell.css));
    }
    style_imports.push("import './styles/kaiwu-tokens.css';".into());
    if let Some(css) = patch {
        style_imports.push("import './styles/kaiwu-patch.css';".into());
        files.insert("src/styles/kaiwu-patch.css".into(), format!("{css}\n"));
    }

    let app = AppSource::new(catalog, &component_ids, contract, options.include_bridge)?;
    if app.needs_semantics() {
        let semantic = serde_json::to_string_pretty(&extract_semantic_content(contract))?;
        files.insert(
            "src/lib/semantic-content.ts".into(),
            format!("export const SEMANTIC_CONTENT = {semantic} as const;\n"),
        );
    }
    if options.include_bridge {
        let origin = control_origin(options.control_origin.as_deref());
        files.insert(
            "src/lib/preview-bridge.ts".into(),
            preview_bridge(&contract.revision, &origin),
        );
    }

    files.insert(
        "src/App.tsx".into(),
        app.render(root, mode, root_shell.is_some())?,
    );
    files.insert("src/main.tsx".into(), main_source(&style_imports));
    files.insert(
        "index.html".into(),
        index_html(
            &html_open_tag(root_shell.as_ref(), root_params, mode, false),
            &contract.title,
        ),
    );
    files.insert(
        "package.json".into(),
        package_json(&contract.project_id, &installation.npm_dependencies)?,
    );
    files.insert("tsconfig.json".into(), TSCONFIG.into());
    files.insert("vite.config.ts".into(), VITE_CONFIG.into());
    let files = sorted_files(files);
    for file in &files {
        assert_no_workspace_imports(&file.path, &file.content)?;
    }
    #[derive(Serialize)]
    #[serde(rename_all = "camelCase")]
    struct ArtifactHashInput<'a> {
        target: &'static str,
        project_id: &'a str,
        revision: &'a str,
        files: &'a [crate::ExportedFile],
    }
    let artifact_hash = hash_canonical(&ArtifactHashInput {
        target: "react-source",
        project_id: &contract.project_id,
        revision: &contract.revision,
        files: &files,
    })?;
    Ok(ArtifactExportOutput {
        target: "react-source".into(),
        files,
        artifact_hash,
    })
}

struct AppSource<'a> {
    catalog: &'a CatalogLoader,
    imports: Vec<String>,
    shell_bindings: Vec<String>,
    nodes: HashMap<&'a str, &'a EUContractNode>,
    bridge: bool,
}

impl<'a> AppSource<'a> {
    fn new(
        catalog: &'a CatalogLoader,
        ids: &[String],
        contract: &'a EUContractGraph,
        bridge: bool,
    ) -> Result<Self, CompilerError> {
        let mut imports = Vec::new();
        let mut shell_bindings = Vec::new();
        for id in ids {
            let manifest = lookup(catalog, id)?;
            let name = component_name(&manifest.slug);
            let path = format!("'./components/{}/index.js'", manifest.slug);
            if catalog.is_self_contained_shell(id) {
                imports.push(format!("import {{ {name} as {name}Source }} from {path};"));
                shell_bindings.push(format!(
                    "const {name}: React.ComponentType<\n  React.ComponentProps<typeof {name}Source> & {{ semanticContent: typeof SEMANTIC_CONTENT }}\n> = {name}Source;"
                ));
            } else {
                imports.push(format!("import {{ {name} }} from {path};"));
            }
        }
        if !shell_bindings.is_empty() {
            imports.push("import { SEMANTIC_CONTENT } from './lib/semantic-content.js';".into());
        }
        let nodes = contract
            .nodes
            .iter()
            .map(|node| (node.id.as_str(), node))
            .collect();
        Ok(Self {
            catalog,
            imports,
            shell_bindings,
            nodes,
            bridge,
        })
    }

    fn needs_semantics(&self) -> bool {
        !self.shell_bindings.is_empty()
    }

    fn render(
        &self,
        root: &EUContractNode,
        mode: &str,
        full_bleed: bool,
    ) -> Result<String, CompilerError> {
        let component = self.node_jsx(root, "      ")?;
        let mut imports = self.imports.join("\n");
        let react = if self.bridge {
            "React, { useEffect, useState }"
        } else {
            "React"
        };
        if self.bridge {
            imports.push_str("\nimport { attachPreviewBridge } from './lib/preview-bridge.js';");
        }
        let bindings = if self.needs_semantics() {
            format!("{}\n\n", self.shell_bindings.join("\n\n"))
        } else {
            String::new()
        };
        let bridge = if self.bridge {
            format!(
                "{}\n\n",
                include_str!("app_bridge.tsx.in")
                    .trim_end()
                    .replace("\r\n", "\n")
                    .replace("/* KAIWU_DEFAULT_MODE */", &json_string(mode))
            )
        } else {
            String::new()
        };
        let padding = if full_bleed { 0 } else { 16 };
        let attrs = if self.bridge {
            format!(
                "data-kw-mode={{simulation.theme}} data-kw-reduced-motion={{String(simulation.reducedMotion)}} style={{{{ minHeight: '100vh', padding: {padding} }}}}"
            )
        } else if full_bleed {
            "style={{ minHeight: '100vh', width: '100%', padding: 0 }}".into()
        } else {
            format!(
                "data-kw-mode=\"{mode}\" style={{{{ minHeight: '100vh', padding: {padding} }}}}"
            )
        };
        Ok(format!(
            "import {react} from 'react';\n{imports}\n\n{bindings}export function App(): React.ReactElement {{\n{bridge}  return (\n    <div className=\"kw-root kw-contract-stage\" {attrs}>\n{component}\n    </div>\n  );\n}}\n\nexport default App;\n"
        ))
    }

    fn node_jsx(&self, node: &EUContractNode, indent: &str) -> Result<String, CompilerError> {
        if !node.rendered {
            return Ok(String::new());
        }
        let id = json_string(&node.id);
        if let Some(reference) = &node.component_ref {
            if let Some(manifest) = self.catalog.get_component(&reference.registry_id) {
                let name = component_name(&manifest.slug);
                let base = serde_json::to_string(&reference.param_overrides)?;
                let props = if self.bridge {
                    format!(
                        "{{...({base})}} {{...(paramOverrides[{id}] ?? {{}})}} euId={{{id}}} reducedMotion={{simulation.reducedMotion}} lowGpu={{simulation.lowGpu}}"
                    )
                } else {
                    format!("{{...({base})}} euId={{{id}}}")
                };
                if self.catalog.is_self_contained_shell(&manifest.id) {
                    return Ok(format!(
                        "{indent}<{name} {props} semanticContent={{SEMANTIC_CONTENT}} />"
                    ));
                }
                if manifest.slug == "adaptive-workbench-shell" {
                    let children = self.children_jsx(node, indent)?;
                    if !children.is_empty() {
                        return Ok(format!(
                            "{indent}<{name} {props}>\n{children}\n{indent}</{name}>"
                        ));
                    }
                }
                return Ok(format!("{indent}<{name} {props} />"));
            }
        }
        let children = self.children_jsx(node, indent)?;
        let role = json_string(&node.role);
        let mutable = serde_json::to_string(&node.mutable)?;
        let attrs =
            format!("data-eu-id={{{id}}} data-eu-role={{{role}}} data-eu-mutable={{{mutable}}}");
        if children.is_empty() {
            let name = json_string(&node.name);
            return Ok(format!(
                "{indent}<section {attrs} style={{{{ padding: 12, borderRadius: 'var(--kw-radius-md)', border: '1px solid var(--kw-border)', background: 'var(--kw-surface)' }}}}>{{{name}}}</section>"
            ));
        }
        Ok(format!(
            "{indent}<div {attrs} style={{{{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%', maxWidth: '100%' }}}}>\n{children}\n{indent}</div>"
        ))
    }

    fn children_jsx(&self, node: &EUContractNode, indent: &str) -> Result<String, CompilerError> {
        let child_indent = format!("{indent}  ");
        let children = node
            .children_ids
            .iter()
            .filter_map(|id| self.nodes.get(id.as_str()))
            .filter(|child| child.rendered)
            .map(|child| self.node_jsx(child, &child_indent))
            .collect::<Result<Vec<_>, _>>()?;
        Ok(children.join("\n"))
    }
}

fn json_string(value: &str) -> String {
    serde_json::to_string(value).expect("serialize a string")
}

pub(crate) fn control_origin(origin: Option<&str>) -> String {
    origin
        .map(js_trim)
        .filter(|origin| !matches!(*origin, "" | "*" | "null"))
        .map(|origin| origin.trim_end_matches('/').to_owned())
        .unwrap_or_else(|| format!("http://127.0.0.1:{DEFAULT_CONTROL_PORT}"))
}

fn preview_bridge(revision: &str, control_origin: &str) -> String {
    format!(
        "// Kaiwu v3.6 Preview MessageChannel Bridge (Strict Origin + Revision Guard)\nconst ALLOWED_CONTROL_ORIGIN = {};\nconst PROTO = {};\nconst CONTRACT_REV = {};\n\n{}",
        json_string(control_origin),
        json_string(KAIWU_PROTOCOL_VERSION),
        json_string(revision),
        include_str!("preview_bridge.ts.in").replace("\r\n", "\n"),
    )
}

fn main_source(style_imports: &[String]) -> String {
    format!(
        "import React from 'react';\nimport {{ createRoot }} from 'react-dom/client';\n{}\nimport {{ App }} from './App.js';\n\nconst rootEl = document.getElementById('root');\nif (rootEl) {{\n  createRoot(rootEl).render(<App />);\n}}\n",
        style_imports.join("\n")
    )
}

fn index_html(html_tag: &str, title: &str) -> String {
    format!(
        r#"<!doctype html>
{html_tag}
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>{}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
"#,
        html_text(title)
    )
}

fn package_json(name: &str, dependencies: &BTreeSet<String>) -> Result<String, CompilerError> {
    let dependencies: BTreeMap<_, _> = dependencies
        .iter()
        .map(|npm| {
            let version = match npm.as_str() {
                "react" | "react-dom" => "^19.0.0",
                "lucide-react" => "^0.483.0",
                "motion" => "^12.5.0",
                "three" => "^0.174.0",
                "@react-three/fiber" => "^9.1.0",
                _ => "latest",
            };
            (npm.as_str(), version)
        })
        .collect();
    let dev_three = if dependencies.contains_key("three") {
        ",\n    \"@types/three\": \"^0.174.0\""
    } else {
        ""
    };
    let dependencies = serde_json::to_string_pretty(&dependencies)?.replace('\n', "\n  ");
    Ok(format!(
        r#"{{
  "name": {},
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {{
    "dev": "vite",
    "build": "vite build",
    "typecheck": "tsc --noEmit"
  }},
  "dependencies": {dependencies},
  "devDependencies": {{
    "@types/react": "^19.0.10",
    "@types/react-dom": "^19.0.4",
    "@vitejs/plugin-react": "^4.3.4",
    "typescript": "^5.8.2",
    "vite": "^6.2.2"{dev_three}
  }}
}}
"#,
        json_string(name)
    ))
}
