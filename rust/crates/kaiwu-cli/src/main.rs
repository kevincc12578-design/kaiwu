mod artifact;
mod config;
mod daemon;
mod engine;
mod error;
mod http_client;
mod mcp;
mod mcp_tools;
mod prerender;
mod project;
mod proof;
mod templates;
mod workbench;

use std::{
    io::{self, Write},
    path::PathBuf,
    process::ExitCode,
    sync::Arc,
    time::Duration,
};

use anyhow::{Context, Result, ensure};
use clap::{Parser, Subcommand};
use kaiwu_compiler::InstallOptions;
use kaiwu_contracts::{
    DEFAULT_CONTROL_PORT, DEFAULT_PREVIEW_PORT, KAIWU_VERSION, PolicyId, TemplateFormat,
    audit_contract_semantics,
};
use kaiwu_server::{WorkbenchServerConfig, start_workbench_servers};
use serde::Serialize;
use serde_json::json;
use tracing_subscriber::EnvFilter;

use crate::{
    config::{EngineConfig, Paths, env_port},
    daemon::DaemonClient,
    engine::KaiwuEngine,
    project::read_json_file,
    proof::{LocalVerifyOptions, witness_bundle_file},
};

#[derive(Parser)]
#[command(name = "kaiwu", version = KAIWU_VERSION, about = "Kaiwu workbench, artifact tools, and MCP server")]
struct Cli {
    #[command(flatten)]
    paths: Paths,
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
enum Command {
    Workbench {
        #[arg(long)]
        control_port: Option<u16>,
        #[arg(long)]
        preview_port: Option<u16>,
    },
    Daemon {
        #[arg(long)]
        port: Option<u16>,
        /// Exit after this many seconds without any authenticated requests.
        #[arg(long, value_parser = clap::value_parser!(u64).range(1..))]
        idle_timeout: Option<u64>,
    },
    Mcp {
        #[arg(long, conflicts_with = "use_daemon")]
        standalone: bool,
        #[arg(long)]
        use_daemon: bool,
    },
    Registry {
        #[command(subcommand)]
        action: List,
    },
    Templates {
        #[command(subcommand)]
        action: List,
    },
    Add {
        slug: String,
        #[arg(long)]
        out: PathBuf,
    },
    Verify {
        #[arg(long)]
        contract: PathBuf,
        #[arg(long)]
        artifact: PathBuf,
        #[arg(long)]
        source: Option<PathBuf>,
        #[arg(long, value_parser = parse_policy)]
        policy: Option<PolicyId>,
        #[arg(long)]
        shots_dir: Option<PathBuf>,
    },
    AuditSemantics {
        #[arg(long)]
        strict: bool,
    },
    VerifyWitness {
        bundle_path: PathBuf,
    },
}

#[derive(Subcommand)]
enum List {
    List,
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    match launch(cli) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("kaiwu: {error:#}");
            ExitCode::FAILURE
        }
    }
}

fn launch(cli: Cli) -> Result<()> {
    tracing_subscriber::fmt()
        .with_writer(io::stderr)
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("warn")),
        )
        .init();
    let config =
        EngineConfig::resolve(cli.paths, matches!(cli.command, Command::Workbench { .. }))?;
    let proxy = match cli.command {
        Command::Mcp {
            standalone,
            use_daemon,
        } => {
            let environment = std::env::var("KAIWU_MCP_STANDALONE").unwrap_or_default();
            !standalone
                && environment != "1"
                && !environment.eq_ignore_ascii_case("true")
                && (use_daemon || config.uses_shared_store()?)
        }
        _ => false,
    };
    let runtime = if matches!(
        cli.command,
        Command::Workbench { .. } | Command::Daemon { .. }
    ) {
        tokio::runtime::Builder::new_multi_thread()
            .worker_threads(4)
            .enable_all()
            .build()?
    } else {
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()?
    };
    runtime.block_on(run(cli.command, config, proxy))
}

async fn run(command: Command, config: EngineConfig, proxy: bool) -> Result<()> {
    let engine = match command {
        Command::Mcp { .. } if proxy => {
            return mcp::serve(mcp::Runtime::Daemon(DaemonClient::connect(&config).await?)).await;
        }
        Command::Daemon { port, idle_timeout } => {
            let idle_timeout = match (idle_timeout, std::env::var("KAIWU_DAEMON_IDLE_TIMEOUT")) {
                (Some(timeout), _) => Some(timeout),
                (None, Ok(timeout)) if !timeout.is_empty() => {
                    let timeout: u64 = timeout
                        .parse()
                        .context("invalid KAIWU_DAEMON_IDLE_TIMEOUT")?;
                    ensure!(
                        timeout > 0,
                        "KAIWU_DAEMON_IDLE_TIMEOUT must be a positive number of seconds"
                    );
                    Some(timeout)
                }
                _ => None,
            };
            return daemon::serve(
                config,
                env_port(port, "KAIWU_DAEMON_PORT", 0)?,
                idle_timeout.map(Duration::from_secs),
            )
            .await;
        }
        _ => KaiwuEngine::new(config),
    };
    match command {
        Command::Mcp { .. } => mcp::serve(mcp::Runtime::Local(Box::new(engine))).await,
        Command::Workbench {
            control_port,
            preview_port,
        } => {
            let engine = Arc::new(engine);
            let config = WorkbenchServerConfig {
                control_port: env_port(control_port, "KAIWU_CONTROL_PORT", DEFAULT_CONTROL_PORT)?,
                preview_port: env_port(preview_port, "KAIWU_PREVIEW_PORT", DEFAULT_PREVIEW_PORT)?,
                dist_dir: engine.config.repo_root.join("apps/workbench/dist"),
                session_token: None,
            };
            let fonts = engine.fonts()?.clone();
            let server = start_workbench_servers(config, engine.clone(), fonts).await?;
            engine.set_control_origin(server.control_origin.clone());
            shutdown_signal().await;
            server.shutdown().await;
            Ok(())
        }
        Command::Registry { action: List::List } => print_json(&engine.registry(None, None, None)?),
        Command::Templates { action: List::List } => {
            print_json(&engine.templates().list(None, None, None, None)?)
        }
        Command::Add { slug, out } => {
            let bare = slug.strip_prefix("@kaiwu/").unwrap_or(&slug);
            ensure!(
                bare.split('-').all(|part| !part.is_empty()
                    && part
                        .bytes()
                        .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit())),
                "invalid component slug: {slug}"
            );
            print_json(&engine.install(InstallOptions {
                component_ids: vec![format!("@kaiwu/{bare}")],
                out_dir: Some(out),
                ..Default::default()
            })?)
        }
        Command::Verify {
            contract,
            artifact,
            source,
            policy,
            shots_dir,
        } => {
            let contract = serde_json::from_value(read_json_file(&contract)?)
                .context("invalid EU contract")?;
            print_json(
                &engine
                    .verify_local(LocalVerifyOptions {
                        contract,
                        artifact_dir: artifact,
                        artifact_hash: None,
                        source_dir: source,
                        policy_id: policy,
                        timeout_ms: None,
                        include_kit_slider_extremes: false,
                        shots_dir,
                    })
                    .await?,
            )
        }
        Command::AuditSemantics { strict } => {
            let mut projects = Vec::new();
            let mut passed = 0;
            for entry in engine
                .templates()
                .entries()?
                .into_iter()
                .filter(|entry| entry.format == TemplateFormat::V36Dual)
            {
                let (contract, _) = engine.templates().contract(&entry)?;
                let audit = audit_contract_semantics(&contract, strict);
                if audit.ok && audit.score == 100 {
                    passed += 1;
                }
                let mut result = serde_json::to_value(audit)?;
                result["projectId"] = json!(entry.project_id);
                projects.push(result);
            }
            let ok = !projects.is_empty() && projects.len() == passed;
            print_json(
                &json!({"version": KAIWU_VERSION, "strict": strict, "totalCount": projects.len(), "passedCount": passed, "projects": projects, "ok": ok}),
            )?;
            ensure!(
                ok,
                "strict semantic health did not reach 100/100 on all templates"
            );
            Ok(())
        }
        Command::VerifyWitness { bundle_path } => {
            let bundle = witness_bundle_file(&bundle_path)?;
            let primary = engine.verify_bundle(&bundle)?;
            let alternate = engine.verify_react_bundle(&bundle)?;
            let ok = primary.ok && alternate.as_ref().is_none_or(|report| report.ok);
            let mut result = serde_json::to_value(primary)?;
            if let Some(alternate) = alternate {
                result["react"] = json!(alternate);
            }
            result["ok"] = json!(ok);
            print_json(&result)?;
            ensure!(ok, "offline Witness verification failed");
            Ok(())
        }
        Command::Daemon { .. } => unreachable!("daemon handled before local engine creation"),
    }
}

fn parse_policy(text: &str) -> std::result::Result<PolicyId, String> {
    match text {
        "standard_v36" => Ok(PolicyId::StandardV36),
        "flagship_strict_v36" => Ok(PolicyId::FlagshipStrictV36),
        _ => Err("expected standard_v36 or flagship_strict_v36".into()),
    }
}

fn print_json(value: &impl Serialize) -> Result<()> {
    let mut output = io::BufWriter::new(io::stdout().lock());
    serde_json::to_writer_pretty(&mut output, value)?;
    writeln!(output)?;
    output.flush()?;
    Ok(())
}

pub async fn shutdown_signal() {
    #[cfg(unix)]
    if let Ok(mut terminate) =
        tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
    {
        tokio::select! { _ = terminate.recv() => {}, _ = tokio::signal::ctrl_c() => {} }
        return;
    }
    if let Err(error) = tokio::signal::ctrl_c().await {
        tracing::error!(%error, "could not listen for Ctrl+C");
    }
}
