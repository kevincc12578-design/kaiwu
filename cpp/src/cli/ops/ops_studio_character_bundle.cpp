#include "cli/ops/ops_studio_character_bundle.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "contracts/hash.hpp"

#include <cstdio>
#include <cstring>
#include <map>
#include <set>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::base::Json;
namespace cb = kaiwu::compiler::character_bundle;

namespace {

struct ScoreTrack {
    std::string source_id;
    std::string asset_sha256;
};

struct ScoreCue {
    std::string finding_id;
    uint64_t start_us = 0;
    uint64_t end_us = 0;
    std::string text;
    std::string motion;
    std::string expression;
};

struct Score {
    std::string scene_id;
    uint64_t start_us = 0;
    uint64_t end_us = 0;
    std::vector<ScoreCue> cues;
    std::optional<ScoreTrack> track;
};

Json to_json_score(const Score& s) {
    Json::Array cues;
    for (const auto& c : s.cues) {
        cues.push_back(Json::object({
            {"findingId", Json(c.finding_id)},
            {"startUs", Json(c.start_us)},
            {"endUs", Json(c.end_us)},
            {"text", Json(c.text)},
            {"motion", Json(c.motion)},
            {"expression", Json(c.expression)},
        }));
    }
    Json::Object obj;
    obj.insert_or_assign("sceneId", Json(s.scene_id));
    obj.insert_or_assign("startUs", Json(s.start_us));
    obj.insert_or_assign("endUs", Json(s.end_us));
    obj.insert_or_assign("cues", Json(std::move(cues)));
    if (s.track.has_value()) {
        obj.insert_or_assign(
            "track",
            Json::object({
                {"sourceId", Json(s.track->source_id)},
                {"assetSha256", Json(s.track->asset_sha256)},
            }));
    }
    return Json(std::move(obj));
}

Score parse_score(const std::vector<uint8_t>& bytes) {
    auto parsed = kaiwu::base::try_parse_json(
        std::string_view(reinterpret_cast<const char*>(bytes.data()), bytes.size()));
    ensure_op(parsed.has_value() && parsed->is_object(), "INVALID_WIRE");
    const auto& obj = parsed->as_object();
    for (const auto& [k, _] : obj) {
        ensure_op(k == "sceneId" || k == "startUs" || k == "endUs" || k == "cues" || k == "track", "INVALID_WIRE");
    }
    auto req = [&](std::string_view k) -> const Json& {
        const Json* p = obj.get(k);
        ensure_op(p != nullptr, "INVALID_WIRE");
        return *p;
    };
    const Json& sc = req("sceneId");
    auto st = req("startUs").try_uint64();
    auto en = req("endUs").try_uint64();
    const Json& cs = req("cues");
    ensure_op(sc.is_string() && st && en && cs.is_array(), "INVALID_WIRE");

    Score out;
    out.scene_id = sc.as_string();
    out.start_us = *st;
    out.end_us = *en;

    for (const auto& cj : cs.as_array()) {
        ensure_op(cj.is_object() && cj.size() == 6, "INVALID_WIRE");
        const auto& co = cj.as_object();
        auto creq = [&](std::string_view k) -> const Json& {
            const Json* p = co.get(k);
            ensure_op(p != nullptr, "INVALID_WIRE");
            return *p;
        };
        auto cst = creq("startUs").try_uint64();
        auto cen = creq("endUs").try_uint64();
        ensure_op(
            creq("findingId").is_string() && cst && cen &&
                creq("text").is_string() && creq("motion").is_string() && creq("expression").is_string(),
            "INVALID_WIRE");
        out.cues.push_back(ScoreCue{
            creq("findingId").as_string(),
            *cst,
            *cen,
            creq("text").as_string(),
            creq("motion").as_string(),
            creq("expression").as_string(),
        });
    }

    if (const Json* tr = obj.get("track"); tr && !tr->is_null()) {
        ensure_op(tr->is_object() && tr->size() == 2 && tr->contains("sourceId") && tr->contains("assetSha256"), "INVALID_WIRE");
        ensure_op(tr->at("sourceId").is_string() && tr->at("assetSha256").is_string(), "INVALID_WIRE");
        out.track = ScoreTrack{tr->at("sourceId").as_string(), tr->at("assetSha256").as_string()};
    }
    return out;
}

std::string html_escape(std::string_view s) {
    std::string out;
    out.reserve(s.size());
    for (char c : s) {
        if (c == '&') out += "&amp;";
        else if (c == '<') out += "&lt;";
        else if (c == '>') out += "&gt;";
        else out.push_back(c);
    }
    return out;
}

std::string format_vtt_stamp(uint64_t t_us) {
    uint64_t ms = t_us / 1000u;
    char buf[32];
    std::snprintf(
        buf,
        sizeof(buf),
        "%02llu:%02llu:%02llu.%03llu",
        static_cast<unsigned long long>(ms / 3600000u),
        static_cast<unsigned long long>((ms / 60000u) % 60u),
        static_cast<unsigned long long>((ms / 1000u) % 60u),
        static_cast<unsigned long long>(ms % 1000u));
    return std::string(buf);
}

uint32_t read_le32(const uint8_t* p) noexcept {
    return static_cast<uint32_t>(p[0]) |
           (static_cast<uint32_t>(p[1]) << 8) |
           (static_cast<uint32_t>(p[2]) << 16) |
           (static_cast<uint32_t>(p[3]) << 24);
}

void check_wav_replay(const std::vector<uint8_t>& wav, const Score& s) {
    ensure_op(wav.size() > 44 && wav.size() <= (256ull << 20) + 44u, "INVALID_REPLAY");
    uint64_t stride = 2ull * static_cast<uint64_t>(wav[22]);
    uint64_t rate = read_le32(wav.data() + 24);
    auto div_ceil = [](uint64_t a, uint64_t b) -> uint64_t {
        return (a + b - 1u) / b;
    };
    bool ok = std::memcmp(wav.data(), "RIFF", 4) == 0 &&
              static_cast<uint64_t>(read_le32(wav.data() + 4)) + 8u == wav.size() &&
              std::memcmp(wav.data() + 8, "WAVEfmt ", 8) == 0 &&
              read_le32(wav.data() + 16) == 16u &&
              wav[20] == 1 && wav[21] == 0 &&
              (stride == 2u || stride == 4u) &&
              wav[23] == 0 &&
              rate >= 8000u && rate <= 192000u &&
              read_le32(wav.data() + 28) == rate * stride &&
              read_le32(wav.data() + 32) == stride + (16u << 16) &&
              std::memcmp(wav.data() + 36, "data", 4) == 0 &&
              static_cast<uint64_t>(read_le32(wav.data() + 40)) + 44u == wav.size() &&
              s.end_us <= 9007199254740991ull / rate &&
              (div_ceil(s.end_us * rate, 1000000u) - div_ceil(s.start_us * rate, 1000000u)) * stride ==
                  static_cast<uint64_t>(read_le32(wav.data() + 40));
    ensure_op(ok, "INVALID_REPLAY");
}

std::string build_fallback_html(const std::map<std::string, const std::vector<uint8_t>*>& files) {
    auto get_file = [&](const char* name) -> const std::vector<uint8_t>& {
        auto it = files.find(name);
        ensure_op(it != files.end() && it->second != nullptr, "NEED_EVIDENCE");
        return *it->second;
    };

    const auto& standby = get_file("standby.png");
    PngDecodeOptions opts;
    opts.reject_apng = true;
    opts.verify_checksums = false;
    opts.max_output_bytes = 64ull << 20;
    try {
        (void)decode_png_strict(standby.data(), standby.size(), opts);
    } catch (const StudioOpError& e) {
        if (e.code == "SIZE_LIMIT") throw_op("MEDIA_LIMIT");
        throw_op("INVALID_IMAGE");
    }

    const auto& prod_bytes = get_file("product.txt");
    std::string copy(reinterpret_cast<const char*>(prod_bytes.data()), prod_bytes.size());
    const auto& perf_bytes = get_file("performance.json");
    Score score = parse_score(perf_bytes);

    std::string canon_perf = kaiwu::contracts::canonical_json(to_json_score(score));
    ensure_op(
        !is_blank_utf8(copy) &&
            !is_blank_utf8(score.scene_id) &&
            !score.cues.empty() &&
            score.start_us < score.end_us &&
            score.end_us <= 9007199254740991ull &&
            canon_perf.size() == perf_bytes.size() &&
            std::memcmp(canon_perf.data(), perf_bytes.data(), perf_bytes.size()) == 0,
        "INVALID_WIRE");

    uint64_t last = score.start_us;
    std::set<std::string> ids;
    std::string vtt = "WEBVTT\n\n";
    std::string lines;
    for (const auto& cue : score.cues) {
        bool combo_ok =
            ((cue.motion == "greet" || cue.motion == "idle") && cue.expression == "smile") ||
            (cue.motion == "explain" && (cue.expression == "natural" || cue.expression == "emphasis"));
        ensure_op(
            cue.start_us >= last &&
                cue.end_us > cue.start_us &&
                cue.end_us <= score.end_us &&
                !is_blank_utf8(cue.text) &&
                !is_blank_utf8(cue.finding_id) &&
                ids.insert(cue.finding_id).second &&
                combo_ok,
            "INVALID_CUE");
        last = cue.end_us;
        std::string st = format_vtt_stamp(cue.start_us - score.start_us);
        std::string en = format_vtt_stamp(cue.end_us - score.start_us);
        ensure_op(st != en, "INVALID_SPAN");

        // Trim and collapse CR/LF split segments joined by " ".
        std::string trimmed = trim_utf8_whitespace(cue.text);
        std::string joined;
        size_t p = 0;
        bool first_part = true;
        while (p < trimmed.size()) {
            size_t next = trimmed.find_first_of("\r\n", p);
            std::string_view part = (next == std::string::npos)
                ? std::string_view(trimmed).substr(p)
                : std::string_view(trimmed).substr(p, next - p);
            if (!part.empty()) {
                if (!first_part) joined.push_back(' ');
                joined.append(part);
                first_part = false;
            }
            if (next == std::string::npos) break;
            p = next + 1;
        }
        std::string escaped = html_escape(joined);
        vtt += st + " --> " + en + "\n" + escaped + "\n\n";
        lines += "<li><time>" + st + "</time> " + escaped + "</li>";
    }

    const auto& vtt_file = get_file("guide.vtt");
    ensure_op(
        vtt.size() == vtt_file.size() &&
            std::memcmp(vtt.data(), vtt_file.data(), vtt_file.size()) == 0,
        "NEED_EVIDENCE");

    auto wav_it = files.find("guide.wav");
    std::string audio_html;
    if (score.track.has_value() && wav_it != files.end() && wav_it->second != nullptr) {
        ensure_op(
            !is_blank_utf8(score.track->source_id) && is_lower_sha256_hex(score.track->asset_sha256),
            "NEED_EVIDENCE");
        check_wav_replay(*wav_it->second, score);
        audio_html =
            "<audio controls preload=\"metadata\" src=\"guide.wav\">"
            "<track default kind=\"captions\" srclang=\"zh\" src=\"guide.vtt\">"
            "</audio><p hidden role=\"status\">音轨不可用，请阅读下方字幕。</p>";
    } else if (!score.track.has_value() && (wav_it == files.end() || wav_it->second == nullptr)) {
        audio_html.clear();
    } else {
        throw_op("NEED_EVIDENCE");
    }

    static constexpr std::string_view kFallbackScript =
        "document.addEventListener('error',e=>{if(e.target instanceof HTMLAudioElement)"
        "{e.target.hidden=true;e.target.nextElementSibling.hidden=false}},true)";
    std::string listener;
    std::string policy;
    if (!audio_html.empty()) {
        listener = "<script>" + std::string(kFallbackScript) + "</script>";
        auto digest = kaiwu::base::sha256(kFallbackScript);
        policy = "script-src 'sha256-" + kaiwu::base::base64_encode(digest.data(), digest.size()) + "'; ";
    }
    std::string product = html_escape(copy);

    return "<!doctype html><html lang=\"zh-CN\"><meta charset=\"utf-8\">\n"
           "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src 'self'; "
           "media-src 'self'; style-src 'unsafe-inline'; " +
           policy + "base-uri 'none'\">" + listener + "\n"
           "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>产品讲解 · 静态版</title>\n"
           "<style>body{font:18px/1.6 system-ui;color:#172338;background:#f6f7f9;margin:0}\n"
           "main{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:2rem;align-items:center;"
           "max-width:54rem;margin:5vh auto;padding:1.5rem}\n"
           "img,audio{width:100%}section{overflow-wrap:anywhere}h1{white-space:pre-line;font-size:1.6rem}"
           "h2{font-size:1.1rem}\n"
           "ol{list-style:none;padding:0}li{margin:.7rem 0}time,a{color:#1358b3}time{font-size:.84rem}\n"
           "@media(max-width:640px){main{display:block;margin:auto}img{max-height:32vh;object-fit:contain}}</style>\n"
           "<main><img src=\"standby.png\" alt=\"讲解角色静态立绘\"><section>静态讲解<h1>" +
           product + "</h1>" + audio_html + "\n<h2>讲解字幕</h2><ol>" + lines +
           "</ol>\n<a href=\"product.txt\" download>产品文案</a> · <a href=\"guide.vtt\" download>字幕文件</a>"
           "</section></main></html>";
}

void write_and_readback(const fs::path& root, std::string_view rel, const uint8_t* data, size_t len) {
    fs::path path = root / kaiwu::base::path_from_utf8(rel);
    std::error_code ec;
    fs::create_directories(path.parent_path(), ec);
    ensure_op(!ec, "STORE_IO");
    create_new_and_sync(path, data, len, "STORE_IO");
    std::string err;
    auto back = kaiwu::base::read_file_bytes(path, &err);
    ensure_op(back.has_value() && back->size() == len &&
                  (len == 0 || std::memcmp(back->data(), data, len) == 0),
              "STORE_IO");
}

} // namespace

StagedCharacterBundle rebuild_character_bundle(
    const fs::path& parent,
    const uint8_t* raw,
    size_t raw_len,
    const cb::Review& review,
    const cb::Store& store) {
    auto m_res = cb::Manifest::verify(raw, raw_len, review, store);
    if (!m_res.is_ok()) throw_op(m_res.error());
    const cb::Manifest& manifest = m_res.value();

    std::map<std::string, const std::vector<uint8_t>*> files;
    for (const auto& f : manifest.files) {
        auto it = store.find(f.sha256.value);
        ensure_op(it != store.end(), "NEED_EVIDENCE");
        files.emplace(f.path, &it->second);
    }

    std::optional<std::string> index_html;
    if (manifest.route != cb::Route::Source) {
        index_html = build_fallback_html(files);
    }

    ScopedTempDir dir = ScopedTempDir::create_in(parent, "character-", "STORE_IO");
    const fs::path& root = dir.path();

    for (const auto& [path, data_ptr] : files) {
        write_and_readback(root, path, data_ptr->data(), data_ptr->size());
    }

    std::optional<CubismPackage> package;
    if (manifest.route == cb::Route::Cubism) {
        std::map<std::string, std::pair<std::string, std::string>> expected;
        for (const auto& f : manifest.files) {
            auto ck = cb::role_cubism_kind(f.role);
            if (ck.has_value()) {
                expected.emplace(f.path, std::make_pair(std::string(*ck), f.sha256.value));
            }
        }
        try {
            CubismPackage pkg = cubism_preflight(
                root,
                manifest.entry,
                [&](const std::string& p, const std::string& k, const std::string& h) -> bool {
                    auto it = expected.find(p);
                    return it != expected.end() && it->second.first == k && it->second.second == h;
                });
            for (const auto& [ep, _] : expected) {
                bool found = std::any_of(pkg.files.begin(), pkg.files.end(), [&](const CubismCheckedFile& cf) {
                    return cf.path == ep;
                });
                ensure_op(found, "NEED_EVIDENCE");
            }
            package = std::move(pkg);
        } catch (const CubismProblem& prob) {
            throw_op(prob.code);
        }
    }

    if (index_html.has_value()) {
        write_and_readback(
            root,
            "index.html",
            reinterpret_cast<const uint8_t*>(index_html->data()),
            index_html->size());
    }

    for (const auto& f : manifest.files) {
        auto pr = review.permit(f);
        if (!pr.is_ok()) throw_op(pr.error());
    }

    write_and_readback(root, "manifest.json", raw, raw_len);

    StagedCharacterBundle staged;
    staged.directory = std::move(dir);
    staged.package = std::move(package);
    if (index_html.has_value()) {
        staged.index_sha256 = kaiwu::base::sha256_hex(*index_html);
    }
    return staged;
}

} // namespace kaiwu::cli::ops
