#pragma once

#include "base/json.hpp"
#include "contracts/contract.hpp"
#include "contracts/v37.hpp"
#include "knowledge/knowledge.hpp"

#include <cstdint>
#include <filesystem>
#include <functional>
#include <map>
#include <memory>
#include <optional>
#include <set>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::project {

namespace v37 = kaiwu::contracts::v37;
namespace kb = kaiwu::knowledge;

// ============================================================================
// Core types & digests
// ============================================================================

enum class Actor {
    Workbench,
    Mcp,
};

std::string_view to_string(Actor a);
kaiwu::base::Json to_json(Actor a);
v37::Result<Actor> actor_from_json(const kaiwu::base::Json& j);

struct Access {
    Actor actor = Actor::Workbench;
    std::vector<v37::Action> actions;
    std::vector<v37::Id> origins;
    std::vector<v37::Id> licenses;
    std::vector<v37::Id> permissions;
    std::vector<v37::Id> decisions;
    std::vector<v37::Id> evidence;
    std::vector<v37::Id> targets;

    bool allows(v37::Purpose purpose, std::string_view id) const;
    bool operator==(const Access& other) const = default;
};

struct Policy {
    v37::Id project_id;
    v37::Nat epoch;
    std::vector<Access> access;
    std::vector<v37::Command> approved;

    v37::Result<const Access*> access_for(Actor actor) const;
    bool operator==(const Policy& other) const = default;
};

struct Event {
    Actor actor = Actor::Workbench;
    v37::Command command;
    v37::Reply reply;
    v37::Nat epoch;
    v37::Hash snapshot;
    std::vector<v37::Hash> files;

    bool operator==(const Event& other) const = default;
};

struct Audit {
    std::vector<Event> events;
    std::vector<v37::Id> outbox;
    size_t orphan_count = 0;
};

v37::Result<v37::Hash> digest_json(const kaiwu::base::Json& value);

template <typename T>
v37::Result<v37::Hash> digest(const T& value) {
    return digest_json(to_json(value));
}

v37::Result<v37::Hash> manifest_digest(const v37::KnowledgePin& pin);

kaiwu::base::Json to_json(const Access& a);
kaiwu::base::Json to_json(const Policy& p);
kaiwu::base::Json to_json(const Event& e);
v37::Result<Access> access_from_json(const kaiwu::base::Json& j);
v37::Result<Policy> policy_from_json(const kaiwu::base::Json& j);
v37::Result<Event> event_from_json(const kaiwu::base::Json& j);

// ============================================================================
// Graphic Snapshots (R03) & Scene Edits (C04)
// ============================================================================

struct SnapshotDigests {
    v37::Hash document;
    v37::Hash eu;
    v37::Hash original;
    v37::Hash catalog;
    v37::Hash bindings;

    bool operator==(const SnapshotDigests& other) const = default;
};

struct GraphicSnapshot {
    v37::GraphicProject document;
    std::vector<v37::FieldBinding> bindings;
    std::string original;
    v37::media_brief::BriefCatalog catalog;
    std::vector<v37::KnowledgeClaim> claims;
    std::map<std::string, std::vector<uint8_t>> payloads;

    v37::Result<SnapshotDigests> digests(const kaiwu::contracts::EUContractGraph& eu) const;
    v37::Result<GraphicSnapshot> upgraded(
        v37::KnowledgePin pin,
        std::vector<v37::KnowledgeClaim> claims) const;
    v37::Result<std::vector<uint8_t>> poster_png() const;

    bool operator==(const GraphicSnapshot& other) const = default;
};

struct GraphicGrant {
    Actor actor = Actor::Workbench;
    v37::Id project_id;
    v37::Rev revision;
    v37::Nat epoch;
    v37::Time expires;
    SnapshotDigests expected;
    std::string pin;
    std::vector<std::string> uses;
    std::vector<std::string> claims;
    std::vector<v37::Id> reviews;

    bool operator==(const GraphicGrant& other) const = default;
};

struct GraphicView {
    GraphicSnapshot snapshot;
    kaiwu::contracts::EUContractGraph eu;
    SnapshotDigests digests;
};

kaiwu::base::Json to_json(const SnapshotDigests& d);
kaiwu::base::Json to_json(const GraphicSnapshot& s);
kaiwu::base::Json to_json(const GraphicGrant& g);
kaiwu::base::Json to_json(const GraphicView& v);

v37::Result<SnapshotDigests> snapshot_digests_from_json(const kaiwu::base::Json& j);
v37::Result<GraphicSnapshot> graphic_snapshot_from_json(const kaiwu::base::Json& j);
v37::Result<GraphicGrant> graphic_grant_from_json(const kaiwu::base::Json& j);

enum class SceneField {
    Matrix,
    ParentId,
    Order,
    Locked,
    LayerIds,
    Group,
};

struct SceneWrite {
    v37::Id target;
    SceneField field = SceneField::Matrix;

    bool operator==(const SceneWrite& other) const = default;
    bool operator<(const SceneWrite& other) const {
        if (target != other.target) return target < other.target;
        return static_cast<int>(field) < static_cast<int>(other.field);
    }
};

std::string_view to_string(SceneField f);
kaiwu::base::Json to_json(SceneField f);
kaiwu::base::Json to_json(const SceneWrite& w);
v37::Result<SceneField> scene_field_from_json(const kaiwu::base::Json& j);
v37::Result<SceneWrite> scene_write_from_json(const kaiwu::base::Json& j);

namespace detail {
struct SceneRecord;
}

struct ScenePlan {
    GraphicSnapshot snapshot;
    v37::Hash payload_ref;
    std::vector<SceneWrite> writes_list;
    std::shared_ptr<detail::SceneRecord> record;

    const std::vector<SceneWrite>& writes() const noexcept { return writes_list; }
};

// ============================================================================
// Brand migration (E02)
// ============================================================================
namespace brand {

struct BrandVersion {
    v37::Id id;
    std::string name;
    v37::Id logo_id;
    v37::Hash logo_hash;
    double min_width_px = 0.0;
    double clear_space_px = 0.0;
    std::string primary;
    std::string font;
    v37::Id license_ref;
    std::string usage;
    v37::Time expires_at;
    v37::Nat version;
    v37::Id project_id;
    v37::Rev base_rev;
    v37::Id logo_license_ref;
    v37::Nat logo_width;
    v37::Nat logo_height;
    v37::Hash asset_digest;

    bool operator==(const BrandVersion& other) const = default;
    v37::Result<void> check(
        const v37::Scope& scope,
        const struct Adoption& adoption,
        const std::vector<uint8_t>& png,
        const v37::Time& now) const;
};

struct Selection {
    v37::Id project_id;
    v37::Rev base_rev;
    v37::Id request_id;
    v37::Asset asset;
    uint32_t width = 0;
    uint32_t height = 0;
    std::optional<v37::Id> replaces;

    bool operator==(const Selection& other) const = default;
};

struct Adoption {
    Selection selection;
    v37::Id approval_ref;

    bool operator==(const Adoption& other) const = default;
};

struct Impact {
    v37::Id board_id;
    v37::Id layer_id;
    v37::Hash before;
    v37::Hash after;
    std::string reason;

    bool operator==(const Impact& other) const = default;
};

v37::Result<std::vector<Impact>> migrate(
    v37::Project& project,
    std::map<std::string, std::vector<uint8_t>>& payloads,
    const v37::Scope& scope,
    const std::vector<v37::Id>& bindings,
    std::optional<std::pair<const BrandVersion*, const std::vector<Impact>*>> prior,
    const BrandVersion& target);

// Resolve logo adoption from a list of serialized Version JSON values (B06 Tray::list adapter).
v37::Result<std::pair<Adoption, std::vector<uint8_t>>> resolve_logo(
    const v37::Scope& scope,
    const v37::Id& id,
    const std::vector<kaiwu::base::Json>& versions,
    const std::function<v37::Result<std::vector<uint8_t>>(const v37::Id&)>& read_fn);

struct BrandChange {
    enum class Type { Install, Upgrade, Restore };
    Type type = Type::Install;
    BrandVersion kit;
    std::vector<v37::Id> fills;
    v37::Id restore_id;
    v37::Nat restore_version;

    static BrandChange make_install(BrandVersion k, std::vector<v37::Id> f) {
        BrandChange c;
        c.type = Type::Install;
        c.kit = std::move(k);
        c.fills = std::move(f);
        return c;
    }
    static BrandChange make_upgrade(BrandVersion k) {
        BrandChange c;
        c.type = Type::Upgrade;
        c.kit = std::move(k);
        return c;
    }
    static BrandChange make_restore(v37::Id id, v37::Nat ver) {
        BrandChange c;
        c.type = Type::Restore;
        c.restore_id = std::move(id);
        c.restore_version = ver;
        return c;
    }

    bool operator==(const BrandChange& other) const = default;
};

struct BrandRecord {
    v37::Rev base_rev;
    v37::Nat epoch;
    SnapshotDigests base;
    std::optional<v37::Nat> from;
    bool restored = false;
    BrandVersion kit;
    Adoption adoption;
    std::vector<v37::Id> fills;
    std::vector<Impact> impacts;

    bool operator==(const BrandRecord& other) const = default;
};

struct BrandPreview {
    BrandRecord record;
    v37::Hash payload_ref;
};

class BrandAuthority {
public:
    virtual ~BrandAuthority() = default;
    virtual v37::Result<std::pair<Adoption, std::vector<uint8_t>>> logo(
        const v37::Scope& scope,
        const v37::Id& id) const = 0;
    virtual bool permits(
        const v37::Scope& scope,
        const BrandVersion& kit,
        const Adoption& logo) const = 0;
    virtual bool approved(
        const v37::Command& command,
        const BrandPreview& preview) const = 0;
};

kaiwu::base::Json to_json(const BrandVersion& v);
kaiwu::base::Json to_json(const Selection& s);
kaiwu::base::Json to_json(const Adoption& a);
kaiwu::base::Json to_json(const Impact& i);
kaiwu::base::Json to_json(const BrandChange& c);
kaiwu::base::Json to_json(const BrandRecord& r);
kaiwu::base::Json to_json(const BrandPreview& p);

v37::Result<BrandVersion> brand_version_from_json(const kaiwu::base::Json& j);
v37::Result<Selection> selection_from_json(const kaiwu::base::Json& j);
v37::Result<Adoption> adoption_from_json(const kaiwu::base::Json& j);
v37::Result<Impact> impact_from_json(const kaiwu::base::Json& j);
v37::Result<BrandChange> brand_change_from_json(const kaiwu::base::Json& j);
v37::Result<BrandRecord> brand_record_from_json(const kaiwu::base::Json& j);

} // namespace brand

// ============================================================================
// Incremental dependency graph & compiler cache (R05)
// ============================================================================
namespace incremental {

struct Node {
    enum class Kind { Layer, Segment, Board, Timeline };
    Kind kind = Kind::Layer;
    std::string a;
    std::string b; // Only for Segment (timeline, track)

    static Node layer(std::string id) { return Node{Kind::Layer, std::move(id), {}}; }
    static Node segment(std::string tl, std::string tr) {
        return Node{Kind::Segment, std::move(tl), std::move(tr)};
    }
    static Node board(std::string id) { return Node{Kind::Board, std::move(id), {}}; }
    static Node timeline(std::string id) { return Node{Kind::Timeline, std::move(id), {}}; }

    bool operator==(const Node& other) const = default;
    bool operator<(const Node& other) const {
        if (kind != other.kind) return static_cast<int>(kind) < static_cast<int>(other.kind);
        if (a != other.a) return a < other.a;
        return b < other.b;
    }
};

struct Edge {
    std::string source;
    v37::Hash hash;
};

struct Step {
    Node node;
    std::vector<Edge> sources;
    std::vector<Node> parents;
};

struct Impact {
    v37::Nat epoch;
    std::set<Node> affected;
    std::vector<v37::Id> hints;
    bool full = false;
    std::set<Node> outputs;

    v37::Result<void> check_pending(const Node& output) const;
};

struct Graph {
    v37::Id project;
    v37::Rev revision;
    v37::Hash pin;
    v37::Nat epoch;
    std::vector<Step> steps;
    std::set<std::string> unknown;
    std::vector<v37::KnowledgeUse> uses;
    std::optional<v37::Hash> brand;
    std::vector<brand::Impact> exceptions;
    std::map<std::string, std::set<Node>> targets;

    Impact compute_impact(v37::Nat epoch, const std::vector<const v37::KnowledgeUse*>& edges) const;
    v37::Result<Impact> withdrawal(const v37::Id& claim, v37::Nat version, v37::Nat epoch) const;
};

struct ShadowImpact {
    v37::Nat sequence;
    v37::Rev revision;
    bool withdrawn = false;
    v37::KnowledgeUse edge;
    v37::Hash shadow;
    Impact impact;
};

struct Product {
    std::vector<uint8_t> bytes;
    kaiwu::base::Json checks;

    bool operator==(const Product& other) const = default;
};

class Compiler {
public:
    virtual ~Compiler() = default;
    virtual std::string type_name() const = 0;
    virtual v37::Hash profile() const = 0;
    virtual v37::Result<Product> compile(
        const Step& step,
        const GraphicSnapshot& snapshot,
        const std::vector<const Product*>& inputs) const = 0;
    virtual bool dependencies_known(const GraphicSnapshot& snapshot) const = 0;
};

class SceneCompiler final : public Compiler {
public:
    std::string type_name() const override { return "kaiwu_project::incremental::SceneCompiler"; }
    v37::Hash profile() const override;
    bool dependencies_known(const GraphicSnapshot&) const override { return true; }
    v37::Result<Product> compile(
        const Step& step,
        const GraphicSnapshot& snapshot,
        const std::vector<const Product*>& inputs) const override;
};

struct Trace {
    Node node;
    bool hit = false;
    std::optional<v37::Hash> previous;
    v37::Hash key;
    v37::Hash output;
    v37::Hash checks;
};

struct Build {
    Graph graph;
    std::vector<Trace> trace;
    std::vector<Node> removed;
    std::map<Node, std::shared_ptr<Product>> products;
};

class Cache {
public:
    struct Entry {
        v37::Hash key;
        std::shared_ptr<Product> product;
    };

    v37::Result<std::pair<Build, Cache>> run(
        Graph graph,
        const GraphicSnapshot& snapshot,
        const Compiler& compiler) const;

private:
    std::map<Node, Entry> entries_;
    bool unknown_ = false;
};

kaiwu::base::Json to_json(const Node& n);
kaiwu::base::Json to_json(const Edge& e);
kaiwu::base::Json to_json(const Step& s);
kaiwu::base::Json to_json(const Graph& g);
kaiwu::base::Json to_json(const Impact& i);
kaiwu::base::Json to_json(const ShadowImpact& s);
kaiwu::base::Json to_json(const Trace& t);
kaiwu::base::Json to_json(const Build& b);

} // namespace incremental

// ============================================================================
// Knowledge releases & metrics (K10 / K11)
// ============================================================================
namespace releases {

using Batch = kb::holdout::Batch;
using Group = kb::holdout::Group;
using Label = kb::holdout::Label;
using Lineage = kb::holdout::Lineage;
using Probe = kb::holdout::Probe;
using Sample = kb::holdout::Sample;
using Reviewer = kb::releases::Reviewer;
using Entry = kb::releases::Entry;

v37::Id roster_grant(const v37::Hash& key);
v37::Id approval_grant(const v37::Hash& key);

struct Change {
    enum class Kind { Publish, Withdraw };
    Kind kind = Kind::Publish;
    // Publish
    v37::Id event;
    std::vector<v37::Id> audience;
    // Withdraw
    v37::Id claim;
    v37::Nat version;
    v37::Id reason;

    static Change make_publish(v37::Id ev, std::vector<v37::Id> aud) {
        Change c;
        c.kind = Kind::Publish;
        c.event = std::move(ev);
        c.audience = std::move(aud);
        return c;
    }
    static Change make_withdraw(v37::Id cl, v37::Nat ver, v37::Id rsn) {
        Change c;
        c.kind = Kind::Withdraw;
        c.claim = std::move(cl);
        c.version = ver;
        c.reason = std::move(rsn);
        return c;
    }
};

struct Request {
    v37::Id project;
    v37::Rev revision;
    v37::Id request;
    v37::Nat parent;
    Reviewer reviewer;
    Change change;
};

struct Plan {
    v37::Hash binding;
    Entry entry;
    std::vector<uint8_t> report;
    kaiwu::base::Json shadow;
};

struct Receipt {
    v37::Id project;
    v37::Id request;
    v37::Rev revision;
    Reviewer reviewer;
    v37::Hash binding;
    v37::Nat sequence;
    v37::Nat epoch;
    v37::Time at;
    v37::Id claim;
    v37::Nat version;
    bool withdrawn = false;
    size_t affected_pending = 0;
    size_t delivered_advisories = 0;
    size_t historical_hints = 0;

    bool operator==(const Receipt& other) const = default;
};

struct Output {
    v37::Id project;
    v37::Rev revision;
    v37::Hash pin;
    v37::Id job;
    v37::Id member;
    bool timeline = false;

    bool operator==(const Output& other) const = default;
};

struct Manifest {
    v37::Nat sequence;
    v37::Nat epoch;
    std::vector<v37::KnowledgeClaim> claims;
};

kaiwu::base::Json to_json(const Change& c);
kaiwu::base::Json to_json(const Request& r);
kaiwu::base::Json to_json(const Plan& p);
kaiwu::base::Json to_json(const Receipt& r);
kaiwu::base::Json to_json(const Output& o);
kaiwu::base::Json to_json(const Manifest& m);

v37::Result<Receipt> receipt_from_json(const kaiwu::base::Json& j);
v37::Result<Output> output_from_json(const kaiwu::base::Json& j);

namespace metrics {

v37::Result<v37::Id> version_grant(const Receipt& published, const Receipt* stopped);
v37::Id cohort_grant(std::string_view bytes);
v37::Result<v37::Id> archive_grant(
    std::string_view project,
    const v37::Hash& backup,
    const v37::Hash& index);

} // namespace metrics

} // namespace releases

// ============================================================================
// Single-writer Service
// ============================================================================

using ClockFn = std::function<v37::Time()>;

namespace detail {
struct State;
class Transaction;
struct ServiceAccess;
}

class Service {
public:
    explicit Service(const std::filesystem::path& private_root);

    Service with_clock(ClockFn clock) const;
    const std::filesystem::path& root() const noexcept { return root_; }

    // --- R01 / R02 Core project lifecycle ---
    v37::Result<void> provision(
        v37::Project project,
        kaiwu::contracts::EUContractGraph eu,
        Policy policy) const;

    v37::Result<void> set_policy(Policy policy) const;

    v37::Result<v37::Hash> stage(
        v37::Draft draft,
        std::vector<kaiwu::base::Json> objects) const;

    v37::Result<v37::Project> snapshot(Actor actor, std::string_view id) const;

    template <typename T>
    v37::Result<T> with_provider(
        Actor actor,
        std::string_view id,
        v37::Nat base,
        std::function<v37::Result<T>(
            const v37::Scope&,
            const Access&,
            v37::Nat,
            const std::filesystem::path&)> run) const {
        v37::Result<T> out = v37::Result<T>::err("DENIED");
        auto res = with_provider_impl(
            actor, id, base,
            [&](const v37::Scope& sc, const Access& ac, v37::Nat ep, const std::filesystem::path& p) {
                out = run(sc, ac, ep, p);
                return out.is_ok() ? v37::Result<void>::ok() : v37::Result<void>::err(out.error());
            });
        if (!res.is_ok()) return v37::Result<T>::err(res.error());
        return out;
    }

    v37::Result<Audit> audit(std::string_view id) const;

    v37::Result<v37::Reply> command(
        Actor actor,
        std::string_view id,
        const kaiwu::base::Json& body) const;

    v37::Result<v37::Reply> command_with_jobs(
        Actor actor,
        std::string_view id,
        const kaiwu::base::Json& body,
        const std::function<v37::Result<v37::Id>(
            const v37::Scope&,
            const v37::Command&,
            bool)>& gate) const;

    template <typename T>
    v37::Result<T> inspect_job(
        Actor actor,
        std::string_view id,
        const v37::Id& job,
        std::function<v37::Result<T>(const v37::Scope&, const v37::Command&)> read_fn) const {
        v37::Result<T> out = v37::Result<T>::err("DENIED");
        auto res = inspect_job_impl(
            actor, id, job,
            [&](const v37::Scope& sc, const v37::Command& cmd) {
                out = read_fn(sc, cmd);
                return out.is_ok() ? v37::Result<void>::ok() : v37::Result<void>::err(out.error());
            });
        if (!res.is_ok()) return v37::Result<T>::err(res.error());
        return out;
    }

    // --- I17 Incidents ---
    v37::Result<v37::Hash> stage_report(
        Actor actor,
        std::string_view id,
        kb::ledger::Record record) const;

    v37::Result<v37::Hash> stage_triage(
        Actor actor,
        std::string_view id,
        const kb::triage::Request& request) const;

    v37::Result<kb::triage::Status> incident_status(
        Actor actor,
        std::string_view id,
        std::string_view issue) const;

    v37::Result<size_t> project_incidents(std::string_view id) const;

    // --- R03 Graphic snapshots ---
    v37::Result<void> provision_graphic(
        GraphicSnapshot snapshot,
        kaiwu::contracts::EUContractGraph eu,
        Policy policy,
        std::vector<GraphicGrant> grants) const;

    v37::Result<void> set_graphic_grants(
        std::string_view id,
        std::vector<GraphicGrant> grants) const;

    v37::Result<GraphicView> graphic_snapshot(
        Actor actor,
        std::string_view id,
        uint64_t revision) const;

    v37::Result<kaiwu::base::Json> snapshot_value(
        Actor actor,
        std::string_view id) const;

    v37::Result<v37::Hash> stage_upgrade(
        std::string_view id,
        v37::KnowledgePin pin,
        std::vector<v37::KnowledgeClaim> claims) const;

    // --- K04 Knowledge query ---
    v37::Result<kaiwu::base::Json> query_knowledge(
        Actor actor,
        std::string_view id,
        const kaiwu::base::Json& body) const;

    // --- C04 Scene edits ---
    v37::Result<void> approve_scene_edit(
        v37::Nat epoch,
        v37::Command commit,
        v37::Id board,
        const kaiwu::base::Json& operation,
        std::vector<SceneWrite> allowed) const;

    v37::Result<void> set_scene_fields(
        Actor actor,
        std::string_view id,
        v37::Nat epoch,
        v37::Hash payload,
        std::vector<SceneWrite> allowed) const;

    v37::Result<v37::Hash> stage_reviewed_scene(
        Actor actor,
        std::string_view id,
        const kaiwu::base::Json& body,
        const v37::Hash& expected) const;

    v37::Result<ScenePlan> preview_scene(
        Actor actor,
        std::string_view id,
        const kaiwu::base::Json& body) const;

    v37::Result<v37::Hash> stage_scene(
        Actor actor,
        std::string_view id,
        const kaiwu::base::Json& body,
        const std::vector<SceneWrite>& allowed) const;

    // --- E02 Brand migration ---
    v37::Result<std::optional<brand::BrandRecord>> brand_at(
        Actor actor,
        std::string_view id,
        v37::Rev revision) const;

    v37::Result<brand::BrandPreview> preview_brand(
        Actor actor,
        std::string_view id,
        v37::Rev base,
        const brand::BrandChange& change,
        const brand::BrandAuthority& authority) const;

    v37::Result<v37::Reply> install_brand(
        Actor actor,
        v37::Command cmd,
        const brand::BrandChange& change,
        const brand::BrandAuthority& authority) const;

    // --- R05 Incremental dependency graph & cache ---
    v37::Result<incremental::Graph> dependency_graph(
        Actor actor,
        std::string_view id,
        v37::Rev revision) const;

    v37::Result<incremental::ShadowImpact> candidate_impact(
        Actor actor,
        std::string_view id,
        v37::Rev revision,
        const v37::Id& event,
        const v37::Id& request) const;

    v37::Result<incremental::Build> compile_incremental(
        Actor actor,
        std::string_view id,
        v37::Rev revision,
        incremental::Cache& cache,
        const incremental::Compiler& compiler) const;

    // --- Manual Poster Authoring & Notebook ---
    v37::Result<void> create_poster(
        std::string_view project,
        const kaiwu::base::Json& input,
        std::vector<uint8_t> png,
        v37::Time expires) const;

    v37::Result<std::pair<kaiwu::base::Json, std::vector<uint8_t>>> poster_view(
        std::string_view project,
        v37::Rev base) const;

    template <typename T>
    v37::Result<T> with_reviewed_graphic(
        Actor actor,
        std::string_view project,
        v37::Rev base,
        std::function<v37::Result<T>(const v37::Scope&, const GraphicSnapshot&, v37::Nat)> run) const {
        v37::Result<T> out = v37::Result<T>::err("DENIED");
        auto res = with_reviewed_graphic_impl(
            actor, project, base,
            [&](const v37::Scope& sc, const GraphicSnapshot& snap, v37::Nat ep) {
                out = run(sc, snap, ep);
                return out.is_ok() ? v37::Result<void>::ok() : v37::Result<void>::err(out.error());
            });
        if (!res.is_ok()) return v37::Result<T>::err(res.error());
        return out;
    }

    v37::Result<kaiwu::base::Json> poster_download(
        std::string_view project,
        v37::Rev base,
        const v37::Hash& pin,
        std::string_view format,
        const v37::Hash& output) const;

    v37::Result<kaiwu::base::Json> preview_poster(
        std::string_view project,
        v37::Rev base,
        const kaiwu::base::Json& op,
        const v37::Id& review) const;

    v37::Result<void> approve_poster(
        v37::Nat epoch,
        v37::Command commit,
        const kaiwu::base::Json& op) const;

    v37::Result<v37::Nat> poster_scene_epoch(
        std::string_view project,
        v37::Rev base,
        const kaiwu::base::Json& change) const;

    v37::Result<std::pair<v37::Nat, v37::Id>> poster_scene_target(
        std::string_view project,
        v37::Rev base,
        const kaiwu::base::Json& change) const;

    v37::Result<kaiwu::base::Json> discard_poster_review(
        std::string_view project,
        v37::Rev base,
        std::optional<std::pair<v37::Nat, v37::Hash>> approve) const;

    v37::Result<kaiwu::base::Json> poster_notebook(
        Actor actor,
        std::string_view project,
        const kaiwu::base::Json& body) const;

    v37::Result<kaiwu::base::Json> knowledge(
        Actor actor,
        std::string_view project,
        const kaiwu::base::Json& body) const;

    v37::Result<kaiwu::base::Json> knowledge_with_reviewer(
        Actor actor,
        std::string_view project,
        const kaiwu::base::Json& body,
        const std::function<v37::Result<std::pair<v37::Id, v37::Id>>(const v37::Hash&)>& verify) const;

    // --- Manual Standard Graphics ---
    template <typename T>
    v37::Result<T> standard_export(
        std::string_view project,
        v37::Nat rev,
        const v37::Hash& pin,
        v37::Nat epoch,
        std::function<v37::Result<T>(const kaiwu::base::Json&)> decide) const {
        v37::Result<T> out = v37::Result<T>::err("DENIED");
        auto res = standard_export_impl(
            project, rev, pin, epoch,
            [&](const kaiwu::base::Json& view) {
                out = decide(view);
                return out.is_ok() ? v37::Result<void>::ok() : v37::Result<void>::err(out.error());
            });
        if (!res.is_ok()) return v37::Result<T>::err(res.error());
        return out;
    }

    v37::Result<kaiwu::base::Json> standard_view(std::string_view project) const;

    v37::Result<kaiwu::base::Json> standard_plan(
        std::string_view project,
        v37::Nat base,
        const kaiwu::base::Json& draft,
        v37::Time expires,
        std::optional<std::pair<v37::Hash, std::string>> approval) const;

    // --- K10 / K11 Knowledge Releases & Metrics ---
    v37::Result<void> provision_release_book() const;

    v37::Result<v37::Hash> release_roster(
        Actor actor,
        const releases::Request& r,
        const releases::Batch& batch) const;

    v37::Result<releases::Plan> prepare_release(
        Actor actor,
        const releases::Request& r,
        const releases::Batch* batch) const;

    v37::Result<releases::Receipt> commit_release(
        Actor actor,
        const releases::Request& r,
        const releases::Batch* batch,
        std::string_view saved) const;

    v37::Result<kaiwu::base::Json> release_history(
        Actor actor,
        std::string_view project) const;

    v37::Result<releases::Manifest> release_manifest(
        Actor actor,
        std::string_view project) const;

    v37::Result<void> begin_output(Actor actor, const releases::Output& out) const;
    v37::Result<void> finish_output(
        Actor actor,
        const releases::Output& out,
        std::string_view bytes) const;

    template <typename T>
    v37::Result<T> with_batch_provider(
        Actor actor,
        std::string_view project,
        v37::Rev base,
        std::function<v37::Result<T>(
            const v37::Scope&,
            const Access&,
            v37::Nat,
            const std::filesystem::path&,
            const std::function<v37::Result<void>(const v37::Id&, const v37::Hash*)>&)> run) const {
        v37::Result<T> out = v37::Result<T>::err("DENIED");
        auto res = with_batch_provider_impl(
            actor, project, base,
            [&](const v37::Scope& sc,
                const Access& ac,
                v37::Nat ep,
                const std::filesystem::path& p,
                const std::function<v37::Result<void>(const v37::Id&, const v37::Hash*)>& reg) {
                out = run(sc, ac, ep, p, reg);
                return out.is_ok() ? v37::Result<void>::ok() : v37::Result<void>::err(out.error());
            });
        if (!res.is_ok()) return v37::Result<T>::err(res.error());
        return out;
    }

    v37::Result<kaiwu::base::Json> knowledge_metrics(
        Actor actor,
        std::string_view project,
        v37::Rev rev) const;

    v37::Result<kaiwu::base::Json> check_metric_recovery(
        Actor actor,
        std::string_view project,
        v37::Rev rev,
        const v37::Hash& backup,
        const v37::Hash& index,
        std::string_view bytes) const;

private:
    friend struct detail::State;
    friend class detail::Transaction;
    friend struct detail::ServiceAccess;

    std::filesystem::path root_;
    ClockFn clock_;

    v37::Result<v37::Time> now() const;
    v37::Result<std::pair<std::unique_ptr<detail::Transaction>, detail::State>> open(
        std::string_view id) const;
    v37::Result<void> validate_head(const detail::State& state, const Access& access) const;

    v37::Result<void> with_provider_impl(
        Actor actor,
        std::string_view id,
        v37::Nat base,
        const std::function<v37::Result<void>(
            const v37::Scope&,
            const Access&,
            v37::Nat,
            const std::filesystem::path&)>& run) const;

    v37::Result<void> inspect_job_impl(
        Actor actor,
        std::string_view id,
        const v37::Id& job,
        const std::function<v37::Result<void>(const v37::Scope&, const v37::Command&)>& read_fn) const;

    v37::Result<void> with_reviewed_graphic_impl(
        Actor actor,
        std::string_view project,
        v37::Rev base,
        const std::function<v37::Result<void>(
            const v37::Scope&,
            const GraphicSnapshot&,
            v37::Nat)>& run) const;

    v37::Result<void> standard_export_impl(
        std::string_view project,
        v37::Nat rev,
        const v37::Hash& pin,
        v37::Nat epoch,
        const std::function<v37::Result<void>(const kaiwu::base::Json&)>& decide) const;

    v37::Result<void> with_batch_provider_impl(
        Actor actor,
        std::string_view project,
        v37::Rev base,
        const std::function<v37::Result<void>(
            const v37::Scope&,
            const Access&,
            v37::Nat,
            const std::filesystem::path&,
            const std::function<v37::Result<void>(const v37::Id&, const v37::Hash*)>&)>& run) const;

    v37::Result<v37::Hash> stage_checked(
        Actor actor,
        std::string_view id,
        const kaiwu::base::Json& body,
        const std::vector<SceneWrite>* allowed,
        const v37::Hash* expected) const;

    v37::Result<std::tuple<brand::BrandPreview, GraphicSnapshot, GraphicGrant>> brand_plan(
        const detail::State& state,
        v37::Rev base,
        const brand::BrandChange& change,
        const brand::BrandAuthority& authority) const;

    v37::Result<std::pair<releases::Plan, std::optional<releases::Receipt>>> release_operation(
        Actor actor,
        const releases::Request& r,
        const releases::Batch* batch,
        std::optional<std::string_view> saved) const;

    v37::Result<kaiwu::base::Json> read_metrics(
        Actor actor,
        std::string_view project,
        v37::Rev rev,
        std::optional<std::pair<v37::Id, kaiwu::base::Json>> archive) const;
};

// ============================================================================
// Offline AR03 Recovery (kaiwu-recover)
// ============================================================================
namespace recovery {

v37::Result<kaiwu::base::Json> index(
    const std::filesystem::path& run,
    std::string_view pin,
    std::string_view project,
    const std::filesystem::path& out,
    ClockFn clock,
    bool interrupt = false);

} // namespace recovery

} // namespace kaiwu::project
