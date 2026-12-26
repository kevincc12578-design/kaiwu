#include "project/project_internal.hpp"

#include "contracts/hash.hpp"

#include <algorithm>

namespace kaiwu::project {

namespace incremental {

namespace {

using kaiwu::base::Json;

v37::Result<Edge> make_edge(std::string source, const Json& value) {
    auto d = digest_json(value);
    if (!d.is_ok()) return v37::Result<Edge>::err(d.error());
    return v37::Result<Edge>::ok(Edge{std::move(source), std::move(d.value())});
}

v37::Result<Edge> asset_edge(const v37::Project& p, const v37::Id& id) {
    for (const auto& a : p.assets) {
        if (a.id == id) return make_edge("asset/" + id.value, v37::to_json(a));
    }
    return v37::Result<Edge>::err("DANGLING_REF");
}

v37::Result<std::array<Edge, 2>> source_edges(const v37::Project& p, const v37::Id& id) {
    for (const auto& s : p.sources) {
        if (s.id == id) {
            auto e1 = make_edge("source/" + id.value, v37::to_json(s));
            auto e2 = asset_edge(p, s.asset_id);
            if (!e1.is_ok()) return v37::Result<std::array<Edge, 2>>::err(e1.error());
            if (!e2.is_ok()) return v37::Result<std::array<Edge, 2>>::err(e2.error());
            return v37::Result<std::array<Edge, 2>>::ok({std::move(e1.value()), std::move(e2.value())});
        }
    }
    return v37::Result<std::array<Edge, 2>>::err("DANGLING_REF");
}

v37::Result<Graph> analyze(
    const GraphicSnapshot& s,
    const kaiwu::contracts::EUContractGraph& eu,
    const brand::BrandRecord* brand_rec) {
    const auto& p = s.document.project;
    const auto& pin = s.catalog.pin;

    Graph g;
    g.project = p.identity.project_id;
    g.revision = p.identity.revision;
    g.pin = p.pin_hash;
    g.epoch = pin.epoch;
    g.uses = pin.uses;
    if (brand_rec) {
        auto bd = digest_json(brand::to_json(*brand_rec));
        if (!bd.is_ok()) return v37::Result<Graph>::err(bd.error());
        g.brand = std::move(bd.value());
    }

    Json::Array bindings_j, fields_j, receipts_j;
    for (const auto& b : s.bindings) bindings_j.push_back(v37::to_json(b));
    for (const auto& f : s.catalog.fields) fields_j.push_back(v37::media_brief::to_json(f));
    for (const auto& r : s.catalog.receipts) receipts_j.push_back(v37::media_brief::to_json(r));

    auto common_r = make_edge("runtime", Json::array({
        v37::to_json(pin.engine_hash),
        v37::to_json(pin.compiler_hash),
        v37::to_json(pin.validator_hash),
        v37::to_json(pin.rule_set_hash),
        v37::to_json(pin.input_root),
        v37::to_json(p.identity.schema_version),
        v37::to_json(p.branch),
        v37::to_json(s.document.rule_domain),
        kaiwu::contracts::to_json(eu),
        Json(std::move(bindings_j)),
        Json(std::move(fields_j)),
        Json(std::move(receipts_j)),
    }));
    if (!common_r.is_ok()) return v37::Result<Graph>::err(common_r.error());
    const Edge& common = common_r.value();

    if (detail::standard_matches(s)) {
        auto orig = kaiwu::base::try_parse_json(s.original);
        if (!orig.has_value()) return v37::Result<Graph>::err("INVALID_WIRE");
        const Json* ext = orig->get("extension");
        if (!ext || !ext->is_object() || !ext->as_object().empty()) {
            g.unknown.insert("standard/extension");
        }
    }

    std::map<Node, Step> layers_map;
    for (const auto& l : p.layers) {
        Node node = Node::layer(l.id.value);
        g.targets[l.id.value].insert(node);
        g.targets[l.eu_id.value].insert(node);
        for (const auto& b : s.bindings) {
            if (b.eu_id == l.eu_id) {
                g.targets[b.object_id.value].insert(node);
            }
        }
        const v37::Board* board = nullptr;
        for (const auto& b : p.boards) {
            if (b.id == l.board_id) {
                board = &b;
                break;
            }
        }
        if (!board) return v37::Result<Graph>::err("DANGLING_REF");

        auto frame_r = make_edge("frame", Json::array({
            Json(board->width),
            Json(board->height),
            v37::to_json(board->unit),
            Json(board->dpi),
            Json::array({Json(board->safe[0]), Json(board->safe[1]), Json(board->safe[2]), Json(board->safe[3])}),
            Json::array({Json(board->bleed[0]), Json(board->bleed[1]), Json(board->bleed[2]), Json(board->bleed[3])}),
        }));
        auto layer_r = make_edge("layer", v37::to_json(l));
        if (!frame_r.is_ok() || !layer_r.is_ok()) return v37::Result<Graph>::err("INVALID_WIRE");

        std::vector<Edge> sources;
        sources.push_back(common);
        sources.push_back(std::move(frame_r.value()));
        sources.push_back(std::move(layer_r.value()));
        sources.push_back(Edge{"payload", l.payload_ref});

        if (l.kind == v37::LayerKind::Text) {
            sources.push_back(Edge{"fontSet", pin.font_set_hash});
        }
        if (l.kind == v37::LayerKind::Mask ||
            l.kind == v37::LayerKind::Character ||
            l.kind == v37::LayerKind::Spatial) {
            g.unknown.insert("opaque/" + l.id.value);
        }
        for (const auto& aid : l.asset_ids) {
            auto ae = asset_edge(p, aid);
            if (!ae.is_ok()) return v37::Result<Graph>::err(ae.error());
            sources.push_back(std::move(ae.value()));
        }
        for (const auto& bid : l.business_refs) {
            const v37::Finding* f = nullptr;
            for (const auto& item : p.findings) {
                if (item.id == bid) {
                    f = &item;
                    break;
                }
            }
            if (!f) return v37::Result<Graph>::err("DANGLING_REF");
            bool is_unres = std::find(p.unresolved.begin(), p.unresolved.end(), f->target) != p.unresolved.end() ||
                            std::find(p.unresolved.begin(), p.unresolved.end(), f->id) != p.unresolved.end();
            auto fe = make_edge("finding/" + bid.value, Json::array({v37::to_json(*f), Json(is_unres)}));
            if (!fe.is_ok()) return v37::Result<Graph>::err(fe.error());
            sources.push_back(std::move(fe.value()));
            for (const auto& sid : f->source_ids) {
                auto se = source_edges(p, sid);
                if (!se.is_ok()) return v37::Result<Graph>::err(se.error());
                sources.push_back(std::move(se.value()[0]));
                sources.push_back(std::move(se.value()[1]));
            }
        }
        if (brand_rec) {
            bool in_fills = std::find(brand_rec->fills.begin(), brand_rec->fills.end(), l.id) !=
                            brand_rec->fills.end();
            bool primary_or_unch = std::any_of(brand_rec->impacts.begin(), brand_rec->impacts.end(),
                [&](const brand::Impact& i) {
                    return i.layer_id == l.id && (i.reason == "PRIMARY" || i.reason == "UNCHANGED");
                });
            if (in_fills && primary_or_unch) {
                auto be = make_edge("brand/fill", Json::array({
                    v37::to_json(brand_rec->kit.id), Json(brand_rec->kit.primary)}));
                if (!be.is_ok()) return v37::Result<Graph>::err(be.error());
                sources.push_back(std::move(be.value()));
            }
            bool has_logo = std::find(l.asset_ids.begin(), l.asset_ids.end(), brand_rec->kit.logo_id) !=
                            l.asset_ids.end() || l.id.value == "brand.mark";
            if (has_logo) {
                auto le = make_edge("brand/logo", Json::array({
                    v37::to_json(brand_rec->kit.logo_hash),
                    v37::to_json(brand_rec->adoption.selection.asset)}));
                if (!le.is_ok()) return v37::Result<Graph>::err(le.error());
                sources.push_back(std::move(le.value()));
            }
            if (l.kind == v37::LayerKind::Text) {
                auto fe = make_edge("brand/font", Json(brand_rec->kit.font));
                if (!fe.is_ok()) return v37::Result<Graph>::err(fe.error());
                sources.push_back(std::move(fe.value()));
            }
        }
        std::vector<Node> parents;
        if (l.parent_id.has_value()) {
            parents.push_back(Node::layer(l.parent_id->value));
        }
        layers_map.emplace(node, Step{node, std::move(sources), std::move(parents)});
    }
    if (brand_rec) {
        for (const auto& i : brand_rec->impacts) {
            if (i.before == i.after) g.exceptions.push_back(i);
        }
    }

    // Topological parent-first ordering for layers
    for (const auto& l : p.layers) {
        std::vector<Step> chain;
        std::optional<Node> cursor = Node::layer(l.id.value);
        while (cursor.has_value()) {
            auto it = layers_map.find(*cursor);
            if (it == layers_map.end()) break;
            Step step = std::move(it->second);
            layers_map.erase(it);
            cursor = step.parents.empty() ? std::nullopt : std::optional<Node>(step.parents.front());
            chain.push_back(std::move(step));
        }
        for (auto it = chain.rbegin(); it != chain.rend(); ++it) {
            g.steps.push_back(std::move(*it));
        }
    }

    for (const auto& b : p.boards) {
        Node node = Node::board(b.id.value);
        g.targets[b.id.value].insert(node);
        std::vector<Node> parents;
        for (const auto& lid : b.layer_ids) parents.push_back(Node::layer(lid.value));
        auto be = make_edge("board", v37::to_json(b));
        if (!be.is_ok()) return v37::Result<Graph>::err(be.error());
        g.steps.push_back(Step{std::move(node), {common, std::move(be.value())}, std::move(parents)});
    }

    for (const auto& t : p.timelines) {
        Json::Array markers_j;
        for (const auto& m : t.markers) markers_j.push_back(v37::to_json(m));
        auto clk = make_edge("clock", Json::array({
            v37::to_json(t.duration_us),
            v37::to_json(t.fps),
            v37::to_json(t.clock),
            Json(std::move(markers_j)),
        }));
        if (!clk.is_ok()) return v37::Result<Graph>::err(clk.error());
        std::vector<Edge> timing{common, std::move(clk.value())};
        for (const auto& m : t.markers) {
            if (m.source_ref.has_value()) {
                auto se = source_edges(p, *m.source_ref);
                if (!se.is_ok()) return v37::Result<Graph>::err(se.error());
                timing.push_back(std::move(se.value()[0]));
                timing.push_back(std::move(se.value()[1]));
            }
        }
        std::vector<Node> parents;
        for (const auto& track : t.tracks) {
            Node node = Node::segment(t.id.value, track.id.value);
            std::vector<Edge> sources = timing;
            auto te = make_edge("track", v37::to_json(track));
            if (!te.is_ok()) return v37::Result<Graph>::err(te.error());
            sources.push_back(std::move(te.value()));
            std::vector<Node> t_parents;
            if (auto tit = g.targets.find(track.target.value); tit != g.targets.end()) {
                t_parents.assign(tit->second.begin(), tit->second.end());
            }
            if (t_parents.empty()) {
                g.unknown.insert("track/" + track.id.value);
            }
            parents.push_back(node);
            g.steps.push_back(Step{std::move(node), std::move(sources), std::move(t_parents)});
        }
        for (const auto& b : p.boards) parents.push_back(Node::board(b.id.value));
        g.steps.push_back(Step{Node::timeline(t.id.value), std::move(timing), std::move(parents)});
    }

    for (const auto& u : pin.uses) {
        if (u.mode == v37::UseMode::Hint) continue;
        const v37::KnowledgeClaim* claim = nullptr;
        for (const auto& c : s.claims) {
            if (c.id == u.claim_id && c.version == u.version) {
                claim = &c;
                break;
            }
        }
        if (!claim) return v37::Result<Graph>::err("NEED_EVIDENCE");
        auto tit = g.targets.find(u.object_id.value);
        if (tit != g.targets.end()) {
            for (auto& step : g.steps) {
                if (tit->second.count(step.node) > 0) {
                    auto pe = make_edge(
                        "premise/" + u.claim_id.value + "/" + std::to_string(u.version.value),
                        Json::array({v37::to_json(u), v37::to_json(*claim)}));
                    if (!pe.is_ok()) return v37::Result<Graph>::err(pe.error());
                    step.sources.push_back(std::move(pe.value()));
                }
            }
        } else {
            g.unknown.insert("premise/" + u.object_id.value);
        }
    }
    return v37::Result<Graph>::ok(std::move(g));
}

} // namespace

Impact Graph::compute_impact(
    v37::Nat target_epoch,
    const std::vector<const v37::KnowledgeUse*>& edges) const {
    std::set<Node> affected;
    std::vector<v37::Id> hints;
    bool full = false;
    for (const auto* edge : edges) {
        if (!edge) continue;
        if (edge->mode == v37::UseMode::Hint) {
            hints.push_back(edge->object_id);
        } else if (auto it = targets.find(edge->object_id.value); it != targets.end()) {
            affected.insert(it->second.begin(), it->second.end());
            if (!unknown.empty()) full = true;
        } else {
            full = true;
        }
    }
    for (const auto& step : steps) {
        bool parent_hit = std::any_of(step.parents.begin(), step.parents.end(),
            [&](const Node& n) { return affected.count(n) > 0; });
        if (full || parent_hit) {
            affected.insert(step.node);
        }
    }
    std::set<Node> outputs;
    for (const auto& s : steps) {
        if (s.node.kind == Node::Kind::Board || s.node.kind == Node::Kind::Timeline) {
            outputs.insert(s.node);
        }
    }
    return Impact{target_epoch, std::move(affected), std::move(hints), full, std::move(outputs)};
}

v37::Result<Impact> Graph::withdrawal(
    const v37::Id& claim,
    v37::Nat version,
    v37::Nat target_epoch) const {
    if (target_epoch.value > 9'007'199'254'740'991ULL) {
        return v37::Result<Impact>::err("INVALID_WIRE");
    }
    if (target_epoch <= epoch) {
        return v37::Result<Impact>::err("STALE_BASE");
    }
    std::vector<const v37::KnowledgeUse*> matched;
    for (const auto& u : uses) {
        if (u.claim_id == claim && u.version == version) matched.push_back(&u);
    }
    return v37::Result<Impact>::ok(compute_impact(target_epoch, matched));
}

v37::Result<void> Impact::check_pending(const Node& output) const {
    if (outputs.count(output) == 0 || full || affected.count(output) > 0) {
        return v37::Result<void>::err("RECHECK_REQUIRED");
    }
    return v37::Result<void>::ok();
}

v37::Hash SceneCompiler::profile() const {
    return v37::Hash{kaiwu::contracts::sha256_hex("kaiwu.scene.records.v1")};
}

v37::Result<Product> SceneCompiler::compile(
    const Step& step,
    const GraphicSnapshot& snapshot,
    const std::vector<const Product*>& inputs) const {
    const auto& project = snapshot.document.project;
    Json record;
    switch (step.node.kind) {
        case Node::Kind::Layer: {
            const v37::Layer* l = nullptr;
            for (const auto& item : project.layers) {
                if (item.id.value == step.node.a) { l = &item; break; }
            }
            if (!l) return v37::Result<Product>::err("DANGLING_REF");
            auto pit = snapshot.payloads.find(l->payload_ref.value);
            if (pit == snapshot.payloads.end()) return v37::Result<Product>::err("NEED_EVIDENCE");
            if (kaiwu::contracts::sha256_hex(pit->second) != l->payload_ref.value) {
                return v37::Result<Product>::err("RECHECK_REQUIRED");
            }
            record = v37::to_json(*l);
            break;
        }
        case Node::Kind::Board: {
            const v37::Board* b = nullptr;
            for (const auto& item : project.boards) {
                if (item.id.value == step.node.a) { b = &item; break; }
            }
            if (!b) return v37::Result<Product>::err("DANGLING_REF");
            record = v37::to_json(*b);
            break;
        }
        case Node::Kind::Segment: {
            const v37::Timeline* t = nullptr;
            for (const auto& item : project.timelines) {
                if (item.id.value == step.node.a) { t = &item; break; }
            }
            if (!t) return v37::Result<Product>::err("DANGLING_REF");
            const v37::Track* k = nullptr;
            for (const auto& item : t->tracks) {
                if (item.id.value == step.node.b) { k = &item; break; }
            }
            if (!k) return v37::Result<Product>::err("DANGLING_REF");
            record = v37::to_json(*k);
            break;
        }
        case Node::Kind::Timeline: {
            const v37::Timeline* t = nullptr;
            for (const auto& item : project.timelines) {
                if (item.id.value == step.node.a) { t = &item; break; }
            }
            if (!t) return v37::Result<Product>::err("DANGLING_REF");
            Json::Array markers;
            for (const auto& m : t->markers) markers.push_back(v37::to_json(m));
            record = Json::object({
                {"durationUs", v37::to_json(t->duration_us)},
                {"fps", v37::to_json(t->fps)},
                {"clock", v37::to_json(t->clock)},
                {"markers", Json(std::move(markers))},
            });
            break;
        }
    }
    Json::Array links, sources_j, parents_j;
    for (const auto* p : inputs) links.push_back(Json(kaiwu::contracts::sha256_hex(p->bytes)));
    for (const auto& s : step.sources) sources_j.push_back(to_json(s));
    for (const auto& p : step.parents) parents_j.push_back(to_json(p));

    std::string raw = kaiwu::contracts::canonical_json(Json::object({
        {"node", to_json(step.node)},
        {"record", std::move(record)},
        {"sources", Json(std::move(sources_j))},
        {"parents", Json(std::move(parents_j))},
        {"links", Json(links)},
    }));
    std::vector<uint8_t> bytes(raw.begin(), raw.end());
    Json checks = Json::object({
        {"bindings", Json(static_cast<uint64_t>(step.sources.size()))},
        {"inputs", Json(static_cast<uint64_t>(links.size()))},
        {"recordHash", Json(kaiwu::contracts::sha256_hex(bytes))},
    });
    return v37::Result<Product>::ok(Product{std::move(bytes), std::move(checks)});
}

v37::Result<std::pair<Build, Cache>> Cache::run(
    Graph graph,
    const GraphicSnapshot& snapshot,
    const Compiler& compiler) const {
    using Ret = v37::Result<std::pair<Build, Cache>>;
    v37::Hash profile = compiler.profile();
    if (!compiler.dependencies_known(snapshot)) {
        graph.unknown.insert("compiler");
    }
    bool next_unknown = !graph.unknown.empty();
    if (unknown_) {
        graph.unknown.insert("previous-unknown");
    }
    std::map<Node, Entry> next;
    std::vector<Trace> trace;
    for (const auto& step : graph.steps) {
        std::vector<const Entry*> parents;
        parents.reserve(step.parents.size());
        Json::Array keys_j;
        for (const auto& p : step.parents) {
            auto pit = next.find(p);
            if (pit == next.end()) return Ret::err("DANGLING_REF");
            parents.push_back(&pit->second);
            keys_j.push_back(v37::to_json(pit->second.key));
        }
        auto key_r = digest_json(Json::array({
            Json("kaiwu.incremental.v1"),
            v37::to_json(graph.project),
            Json(compiler.type_name()),
            v37::to_json(profile),
            to_json(step),
            Json(std::move(keys_j)),
        }));
        if (!key_r.is_ok()) return Ret::err(key_r.error());
        v37::Hash key = std::move(key_r.value());

        auto old_it = entries_.find(step.node);
        bool hit = (old_it != entries_.end()) && graph.unknown.empty() && (old_it->second.key == key);
        std::shared_ptr<Product> product;
        if (hit) {
            product = old_it->second.product;
        } else {
            std::vector<const Product*> inputs;
            inputs.reserve(parents.size());
            for (const auto* e : parents) inputs.push_back(e->product.get());
            auto compiled = compiler.compile(step, snapshot, inputs);
            if (!compiled.is_ok()) return Ret::err(compiled.error());
            product = std::make_shared<Product>(std::move(compiled.value()));
        }
        auto chk_dig = digest_json(product->checks);
        if (!chk_dig.is_ok()) return Ret::err(chk_dig.error());

        trace.push_back(Trace{
            step.node,
            hit,
            old_it != entries_.end() ? std::optional<v37::Hash>(old_it->second.key) : std::nullopt,
            key,
            v37::Hash{kaiwu::contracts::sha256_hex(product->bytes)},
            std::move(chk_dig.value()),
        });
        next.emplace(step.node, Entry{std::move(key), std::move(product)});
    }

    std::vector<Node> removed;
    for (const auto& [n, _] : entries_) {
        if (next.find(n) == next.end()) removed.push_back(n);
    }
    std::map<Node, std::shared_ptr<Product>> products;
    for (const auto& [n, e] : next) products.emplace(n, e.product);

    Cache staged;
    staged.entries_ = std::move(next);
    staged.unknown_ = next_unknown;
    return Ret::ok({
        Build{std::move(graph), std::move(trace), std::move(removed), std::move(products)},
        std::move(staged),
    });
}

Json to_json(const Node& n) {
    switch (n.kind) {
        case Node::Kind::Layer: return Json::object({{"layer", Json(n.a)}});
        case Node::Kind::Segment: return Json::object({{"segment", Json::array({Json(n.a), Json(n.b)})}});
        case Node::Kind::Board: return Json::object({{"board", Json(n.a)}});
        case Node::Kind::Timeline: return Json::object({{"timeline", Json(n.a)}});
    }
    return Json::null();
}

Json to_json(const Edge& e) {
    return Json::object({{"source", Json(e.source)}, {"hash", v37::to_json(e.hash)}});
}

Json to_json(const Step& s) {
    Json::Array sources, parents;
    for (const auto& e : s.sources) sources.push_back(to_json(e));
    for (const auto& p : s.parents) parents.push_back(to_json(p));
    return Json::object({
        {"node", to_json(s.node)},
        {"sources", Json(std::move(sources))},
        {"parents", Json(std::move(parents))},
    });
}

Json to_json(const Graph& g) {
    Json::Array steps, unknown, uses, exceptions;
    for (const auto& s : g.steps) steps.push_back(to_json(s));
    for (const auto& u : g.unknown) unknown.push_back(Json(u));
    for (const auto& u : g.uses) uses.push_back(v37::to_json(u));
    for (const auto& e : g.exceptions) exceptions.push_back(brand::to_json(e));
    return Json::object({
        {"project", v37::to_json(g.project)},
        {"revision", v37::to_json(g.revision)},
        {"pin", v37::to_json(g.pin)},
        {"epoch", v37::to_json(g.epoch)},
        {"steps", Json(std::move(steps))},
        {"unknown", Json(std::move(unknown))},
        {"uses", Json(std::move(uses))},
        {"brand", g.brand.has_value() ? v37::to_json(*g.brand) : Json::null()},
        {"exceptions", Json(std::move(exceptions))},
    });
}

Json to_json(const Impact& i) {
    Json::Array aff, hints;
    for (const auto& n : i.affected) aff.push_back(to_json(n));
    for (const auto& h : i.hints) hints.push_back(v37::to_json(h));
    return Json::object({
        {"epoch", v37::to_json(i.epoch)},
        {"affected", Json(std::move(aff))},
        {"hints", Json(std::move(hints))},
        {"full", Json(i.full)},
    });
}

Json to_json(const ShadowImpact& s) {
    return Json::object({
        {"sequence", v37::to_json(s.sequence)},
        {"revision", v37::to_json(s.revision)},
        {"withdrawn", Json(s.withdrawn)},
        {"edge", v37::to_json(s.edge)},
        {"shadow", v37::to_json(s.shadow)},
        {"impact", to_json(s.impact)},
    });
}

Json to_json(const Trace& t) {
    return Json::object({
        {"node", to_json(t.node)},
        {"hit", Json(t.hit)},
        {"previous", t.previous.has_value() ? v37::to_json(*t.previous) : Json::null()},
        {"key", v37::to_json(t.key)},
        {"output", v37::to_json(t.output)},
        {"checks", v37::to_json(t.checks)},
    });
}

Json to_json(const Build& b) {
    Json::Array trace, removed;
    for (const auto& t : b.trace) trace.push_back(to_json(t));
    for (const auto& r : b.removed) removed.push_back(to_json(r));
    return Json::object({
        {"graph", to_json(b.graph)},
        {"trace", Json(std::move(trace))},
        {"removed", Json(std::move(removed))},
    });
}

} // namespace incremental

namespace detail {

v37::Result<std::pair<const GraphicSnapshot*, incremental::Graph>> incremental_checked(
    const State& state,
    Actor actor,
    v37::Rev rev,
    const v37::Time& now,
    bool history) {
    using Ret = v37::Result<std::pair<const GraphicSnapshot*, incremental::Graph>>;
    if (actor != Actor::Workbench) return Ret::err("DENIED");
    if (!state.graphic.has_value()) return Ret::err("NEED_EVIDENCE");
    const auto& h = *state.graphic;
    auto hr = h.head(state);
    if (!hr.is_ok()) return Ret::err(hr.error());
    if (!history && hr.value()->document.project.identity.revision != rev) {
        return Ret::err("STALE_BASE");
    }
    const GraphicSnapshot* s = nullptr;
    for (const auto& item : h.revisions) {
        if (item.document.project.identity.revision == rev) {
            s = &item;
            break;
        }
    }
    if (!s) return Ret::err("STALE_BASE");
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return Ret::err(acc_r.error());
    if (auto v = h.verify(state, *acc_r.value(), *s, now); !v.is_ok()) return Ret::err(v.error());

    auto brand_list = h.brands_at(state, rev);
    const brand::BrandRecord* brand_rec = brand_list.empty() ? nullptr : brand_list.front();
    auto g = incremental::analyze(*s, state.eu, brand_rec);
    if (!g.is_ok()) return Ret::err(g.error());
    return Ret::ok({s, std::move(g.value())});
}

} // namespace detail

v37::Result<incremental::Graph> Service::dependency_graph(
    Actor actor,
    std::string_view id,
    v37::Rev revision) const {
    auto opened = open(id);
    if (!opened.is_ok()) return v37::Result<incremental::Graph>::err(opened.error());
    auto t = now();
    if (!t.is_ok()) return v37::Result<incremental::Graph>::err(t.error());
    auto chk = detail::incremental_checked(opened.value().second, actor, revision, t.value(), true);
    if (!chk.is_ok()) return v37::Result<incremental::Graph>::err(chk.error());
    return v37::Result<incremental::Graph>::ok(std::move(chk.value().second));
}

v37::Result<incremental::ShadowImpact> Service::candidate_impact(
    Actor actor,
    std::string_view id,
    v37::Rev revision,
    const v37::Id& event,
    const v37::Id& request) const {
    using Ret = v37::Result<incremental::ShadowImpact>;
    auto val_r = knowledge(actor, id, kaiwu::base::Json::object({
        {"baseRev", v37::to_json(revision)},
        {"eventId", v37::to_json(event)},
        {"requestId", v37::to_json(request)},
        {"operation", kaiwu::base::Json("card")},
    }));
    if (!val_r.is_ok()) return Ret::err(val_r.error());
    const kaiwu::base::Json* card = val_r.value().get("candidate");
    if (!card || !card->is_object()) return Ret::err("NEED_EVIDENCE");
    const kaiwu::base::Json* jedge = card->get("edge");
    const kaiwu::base::Json* jshad = card->get("shadowHash");
    const kaiwu::base::Json* jwith = card->get("withdrawn");
    if (!jedge || !jshad || !jwith) return Ret::err("NEED_EVIDENCE");
    auto edge_r = v37::from_wire_json<v37::KnowledgeUse>(*jedge);
    auto shad_r = v37::from_wire_json<v37::Hash>(*jshad);
    if (!edge_r.is_ok() || !shad_r.is_ok()) return Ret::err("NEED_EVIDENCE");

    auto opened = open(id);
    if (!opened.is_ok()) return Ret::err(opened.error());
    const auto& state = opened.value().second;
    if (state.project.identity.revision != revision) return Ret::err("STALE_BASE");
    auto acc_r = state.policy.access_for(actor);
    if (!acc_r.is_ok()) return Ret::err(acc_r.error());
    const Access& access = *acc_r.value();
    for (auto a : {v37::Action::LogIncident, v37::Action::QueryKnowledge, v37::Action::Propose}) {
        if (std::find(access.actions.begin(), access.actions.end(), a) == access.actions.end()) {
            return Ret::err("DENIED");
        }
    }
    const kb::ledger::Record* row = nullptr;
    for (const auto& r : state.incidents.rows) {
        if (r.incident.event_id == event.value) { row = &r; break; }
    }
    if (!row) return Ret::err("DENIED");
    bool target_ok = std::any_of(access.targets.begin(), access.targets.end(),
        [&](const v37::Id& t) { return t.value == row->incident.object_ref; });
    if (!target_ok || !access.allows(v37::Purpose::Evidence, row->incident.evidence_ref)) {
        return Ret::err("DENIED");
    }
    v37::Nat source_rev{row->incident.project_rev};
    auto t = now();
    if (!t.is_ok()) return Ret::err(t.error());
    auto chk = detail::incremental_checked(state, actor, source_rev, t.value(), true);
    if (!chk.is_ok()) return Ret::err(chk.error());
    const auto& g = chk.value().second;
    if (g.pin.value != row->incident.pin_hash) return Ret::err("RECHECK_REQUIRED");

    const auto& flow = state.incidents.workflow;
    auto cit = flow.cards.find(event.value);
    if (cit == flow.cards.end()) return Ret::err("NEED_EVIDENCE");
    const auto& receipt = cit->second.receipt;
    if (edge_r.value().claim_id != receipt.claim_id ||
        !jwith->try_bool().has_value() ||
        *jwith->try_bool() != receipt.withdrawn) {
        return Ret::err("RECHECK_REQUIRED");
    }
    if (!flow.candidates.has_value()) return Ret::err("NEED_EVIDENCE");
    v37::Nat seq = flow.candidates->sequence;
    auto impact = g.compute_impact(g.epoch, {&edge_r.value()});
    return Ret::ok(incremental::ShadowImpact{
        seq,
        source_rev,
        receipt.withdrawn,
        std::move(edge_r.value()),
        std::move(shad_r.value()),
        std::move(impact),
    });
}

v37::Result<incremental::Build> Service::compile_incremental(
    Actor actor,
    std::string_view id,
    v37::Rev revision,
    incremental::Cache& cache,
    const incremental::Compiler& compiler) const {
    using Ret = v37::Result<incremental::Build>;
    detail::State initial_state;
    GraphicSnapshot snap_copy;
    incremental::Graph graph_copy;
    {
        auto opened = open(id);
        if (!opened.is_ok()) return Ret::err(opened.error());
        auto t = now();
        if (!t.is_ok()) return Ret::err(t.error());
        auto chk = detail::incremental_checked(opened.value().second, actor, revision, t.value(), false);
        if (!chk.is_ok()) return Ret::err(chk.error());
        snap_copy = *chk.value().first;
        graph_copy = std::move(chk.value().second);
        initial_state = std::move(opened.value().second);
        // Lock released here while compiler executes.
    }
    auto run_r = cache.run(std::move(graph_copy), snap_copy, compiler);
    if (!run_r.is_ok()) return Ret::err(run_r.error());
    auto [build, staged] = std::move(run_r.value());

    auto reopened = open(id);
    if (!reopened.is_ok()) return Ret::err(reopened.error());
    const auto& latest = reopened.value().second;
    auto t2 = now();
    if (!t2.is_ok()) return Ret::err(t2.error());
    auto chk2 = detail::incremental_checked(latest, actor, revision, t2.value(), false);
    if (!chk2.is_ok()) return Ret::err(chk2.error());
    const auto& current = chk2.value().second;
    if (current.pin != build.graph.pin ||
        current.brand != build.graph.brand ||
        latest.project != initial_state.project ||
        latest.eu != initial_state.eu ||
        current.epoch != build.graph.epoch) {
        return Ret::err("RECHECK_REQUIRED");
    }
    cache = std::move(staged);
    return Ret::ok(std::move(build));
}

} // namespace kaiwu::project
