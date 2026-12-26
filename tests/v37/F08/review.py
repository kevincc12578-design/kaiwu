"""Read-only F08 review of a frozen Git baseline. No product execution."""
import argparse
import csv
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

BASE = '7089b698aa191a9935fa4163e4eebc537cb9507a'
BUILD = '94e97e1d5a3f1bd183bdf3e1d588d7b2104917e2'
SPEC = 'docs/specs/changes/kaiwu-v37/'
EV = 'docs/v37/evidence/'
OUT = Path('docs/v37/release-matrix')
STATUS = 'docs/v37/status/matrix.md'
TRIAL = 'docs/v37/status/TRIAL.md'
AUDIT = Path(EV + 'F08/local.json')
DOMAINS = {
    '视听': ('V01 V02 V03 V04', '真实原生账号、授权视听集、费用和独立盲审缺证'),
    '生成': ('V04 V05 GD04', '真实生成回执为零，缺明确模型、预算及独立对账'),
    '设计': ('V03 V06 V07 V08 V10 GD01 GD02 GD03 GD04 GD05 GD06 GD07 GD08',
           '仅供合成稿本机审阅，缺业务接手、设计、内容、交付与印刷签收'),
    '角色': ('L2D01 L2D02 L2D03 L2D04 L2D05 L2D06', '未获发布授权，实模双机 0/6'),
    '动效': ('MXT01 MXT02 MXT03 MXT04 MXT05 MXT06', '缺目标硬件、真实声画、异机播放与人工评片'),
    '知识与错题': ('KB01 KB02 KB03 KB04 KB05 KB06 KB07 KB08',
               '合成修复未取得业务签收，知识失效与撤回缺独立实证，阻断全面发布'),
    '旧工程': ('V09', '原门禁仅 3/19 通过，旧摘要匹配 0/62'),
    '架构迁移': ('AR01 AR02 AR03', '缺生产授权、全量编译对照、异机及掉电恢复'),
}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def git(*args):
    return subprocess.check_output(['git', '-c', 'core.quotePath=false', *args]).decode('utf8')


def sha(data):
    return hashlib.sha256(data).hexdigest()


def read_json(path):
    def unique(pairs):
        require(len(dict(pairs)) == len(pairs), f'duplicate JSON key in {path}')
        return dict(pairs)
    return json.loads(Path(path).read_text('utf-8-sig'), object_pairs_hook=unique)


def table(text, columns):
    rows = {}
    for line in text.splitlines():
        if re.match(r'^\|[A-Z][A-Z0-9]*\d+\|', line):
            key, *row = line.strip('|').split('|')
            require(key not in rows and len(row) == columns, line)
            rows[key] = row
    return rows


def validate_edges(tasks, checks):
    require(len(tasks) == 87 and len(checks) == 41, 'scope')
    for cid, case in checks.items():
        linked = [key for key, task in tasks.items() if cid in task['checks']]
        require(linked and sorted(linked) == sorted(case['tasks']), 'inverse ' + cid)
    require(sum(len(x['checks']) for x in tasks.values()) == 119, 'edge count')


def history():
    parents = {}
    for line in git('rev-list', '--parents', BASE).splitlines():
        rev, *par = line.split()
        parents[rev] = par
    changes = {}
    for block in git('log', '--no-merges', '--format=@@%H', '--name-only', BASE).split('@@')[1:]:
        rev, *names = block.strip().splitlines()
        changes[rev] = list(filter(bool, names))
    tree = {}
    for line in git('ls-tree', '-r', BASE).splitlines():
        meta, name = line.split('\t', 1)
        tree[name] = meta.split()[-1]
    require(git('merge-base', BASE, 'HEAD').strip() == BASE, 'wrong checkout')
    diff = set(git('diff', '--name-only', BUILD, BASE).splitlines())
    require(diff == {STATUS, TRIAL, EV+'K12/README.md', EV+'K12/recheck.json',
                     'tests/v37/C08/trial.mjs', 'tests/v37/STANDARD/host.mjs'}, 'build delta')
    return parents, changes, tree


def snapshot():
    parents, changes, tree = history()
    hashes = {}

    def commit(prefix):
        matches = [rev for rev in parents if rev.startswith(prefix)]
        require(len(matches) == 1, 'unknown or ambiguous revision ' + prefix)
        return matches[0]

    def source(path):
        # The control branch owns the moving index. Always use its historical row.
        if path == STATUS:
            raw = git('show', BASE + ':' + path).encode()
        else:
            raw = Path(path).read_bytes()
        for data in (raw, raw.replace(b'\r\n', b'\n')):
            blob = hashlib.sha1(f'blob {len(data)}\0'.encode() + data).hexdigest()
            if data and tree.get(path) == blob:
                hashes[path] = sha(data)
                return data.decode('utf-8-sig')
        raise ValueError('missing or changed evidence ' + path)

    baseline = json.loads(source(SPEC+'BASELINE.json'))
    for path, digest in baseline['planByteHashes'].items():
        source(path)
        require(hashes[path] == digest, path)
    require(len(baseline['planByteHashes']) == 5, 'original materials')

    def original(suffix, count):
        path, = [p for p in hashes if p.endswith(suffix)]
        rows = list(csv.DictReader(source(path).splitlines()))
        mapped = {r['编号']: r for r in rows}
        require(len(rows) == len(mapped) == count, suffix)
        return mapped

    raw_tasks = original('87项.csv', 87)
    raw_checks = original('41项.csv', 41)
    plan = json.loads(source(SPEC+'plan.json'))
    gate = source(SPEC+'SPEC_VERIFY_GATE.md')
    matrix = source(STATUS)
    source(TRIAL)
    source('docs/v37/handbook/交接与签收.md')
    rows = table(matrix.split('## 验收')[0], 4)
    status = table(matrix.split('## 验收')[1], 3)
    decisions = table((OUT/'cases.md').read_text('utf8'), 6)
    require(len(plan['tasks']) == 87 and set(raw_tasks) == set(rows) ==
            {t['id'] for t in plan['tasks']}, 'task IDs')
    require(set(raw_checks) == set(status) == set(decisions) ==
            {i for ids, _ in DOMAINS.values() for i in ids.split()}, 'case IDs')
    require(len(re.findall('^### ', gate, re.M)) == 41, 'gate count')
    # Keep the implementation and the actual test/report paths separate.
    tasks = {}
    evidence = {}
    relevant = set(raw_tasks) | {d for r in decisions.values() for d in r[1].split()}
    for name in sorted(relevant):
        paths = sorted(p for p in tree if p.startswith(EV + name + '/') and
                       p.endswith(('.md', '.json', '.txt', '.csv', '.jsonl', '.cast')))
        if name == 'A01':
            paths = [SPEC+'BASELINE.json']
        if name == 'D03':
            paths = ['apps/workbench/src/v37/studio/redraw/README.md', STATUS]
        if name in ('K07', 'K08', 'E01', 'MX07'):
            # Integration evidence only. No separate per-card run report in this tree.
            followup = {'K07': 'KBWIRE', 'K08': 'K12', 'E01': 'E02', 'MX07': 'STAGE'}[name]
            paths = [STATUS, EV+followup+'/README.md']
        for path in paths:
            source(path)
        evidence[name] = paths or [STATUS]

    for t in plan['tasks']:
        key = t['id']
        original_row = raw_tasks[key]
        title, deps, ids, note = rows[key]
        require(title == original_row['任务'] == t['title'] and
                deps.replace(' ', '') == original_row['交付依赖'].replace('无', '') == ','.join(t['depends']) and
                ids.replace(' ', '') == original_row['关联用例'] == ','.join(t['checks']) and
                set(t['depends']) <= tasks.keys() and set(t['checks']) <= raw_checks.keys(), key)
        item = dict(title=title, depends=t['depends'], checks=t['checks'], evidence=key,
                    release='BLOCKED',
                    required=original_row['验收动作'], integrationRecord=note)
        if key == 'F08':
            require(note == '待派', 'F08 source')
            evidence[key] = [str(p.as_posix()) for p in (OUT/'cases.md', AUDIT)]
            item.update(delivery='THIS_REVIEW', integrationRecord='本单，基点索引仍为待派',
                        paths=[OUT.as_posix(), 'tests/v37/F08', EV+'F08'])
        else:
            hashes_in_row = re.findall(r'\b[0-9a-f]{7}\b', note)
            worker = commit(hashes_in_row[0])
            merge = commit(hashes_in_row[1]) if key != 'A01' else worker
            require(merge == worker or worker in parents[merge], 'merge '+key)
            if key == 'A01':
                require(worker == baseline['importCommit'] and
                        git('rev-parse', worker+'^{tree}').strip() == baseline['tree'], 'import')
                paths = ['package.json', 'pnpm-lock.yaml', 'rust/Cargo.lock']
            else:
                paths = [p for p in changes[worker] if p in tree and not p.startswith(EV)]
                if not paths:
                    paths = evidence[key]
            if key == 'MX07':
                paths.append('tests/v37/MX07/check.mjs')
            require(paths and all(p in tree for p in paths), 'locations '+key)
            item.update(delivery=worker, integration=merge, paths=paths)
        tasks[key] = item

    checks = {}
    for key, row in raw_checks.items():
        title, coverage, _ = status[key]
        names = coverage.split(',')
        body = gate.split('### '+key+' ', 1)[1].split('###')[0]
        require(title == row['测试主题'] == body.splitlines()[0] and coverage == row['覆盖任务']
                and '关联任务 '+coverage+'。' in body and
                all(row[k] in body for k in ('操作与反例', '通过条件', '要求留存的证据')), key)
        verdict, refs, code, actual, retry, command = decisions[key]
        require(verdict == ('FAIL' if key == 'V09' else 'UNKNOWN') and
                int(code) == {'V09': 1, 'V02': 2}.get(key, 0) and
                all((actual, retry, refs, command)), 'unsafe decision '+key)
        for word in command.split():
            if '/' in word:
                require(word in tree, 'entry '+word)
        refs = refs.split()
        require(all(e in relevant for e in refs) and evidence[refs[0]] != [STATUS], 'weak source '+key)
        report = next(p for p in evidence[refs[0]] if p.endswith('.md'))
        match = re.search(r'(?:基点\s*`?|在 )([0-9a-f]{7,40})\b', source(report))
        require(match, 'missing run base '+key)
        run_base = commit(match[1])
        if refs[0] == 'K12':
            run_base = commit('0bebbf9')
        if key == 'L2D01':
            run_base = commit('5b9bc46')
        checks[key] = dict(title=title, tasks=names, inputPlan=row['操作与反例'],
                           expected=row['通过条件'], required=row['要求留存的证据'],
                           observations=actual, verdict=verdict, humanReview='UNKNOWN',
                           release='BLOCKED', retry=retry, evidence=refs,
                           runBase=run_base, command=command, recordedExit=int(code))
    validate_edges(tasks, checks)
    for item in tasks.values():
        item['caseVerdicts'] = {c: checks[c]['verdict'] for c in item['checks']}
    critical = validate_records()
    audit = read_json(AUDIT)
    require(audit['build'] == BUILD and audit['files'] == 579 and len(audit['videos']) == 17
            and len(audit['exits']) == 18 and sum(audit['exits'].values()) == 6, 'trial audit')
    hashes[AUDIT.as_posix()] = sha(AUDIT.read_text('utf8').encode())
    hashes[(OUT/'cases.md').as_posix()] = sha((OUT/'cases.md').read_text('utf8').encode())
    correction = commit('a3f1c6f')
    fixes, = [line for line in matrix.splitlines() if line.startswith('- a3f1c6f 修正')]
    require(set(changes[correction]) == {'apps/workbench/src/App.tsx',
            'rust/crates/kaiwu-project/tests/snapshots/scene.rs'} and
            'server-security.test.ts` 12 项' in fixes and
            'c02_replay_and_reverse_across_reopen` 1 项均退出 0' in fixes, 'F05 targeted fixes')
    critical['F05']['correction'] = correction
    return dict(baseline=BASE, trialBuild=BUILD, release='BLOCKED',
                reviewCommand='python -B -X utf8 tests/v37/F08/review.py',
                capabilities={k: dict(checks=c.split(), release='BLOCKED', blocker=why)
                              for k, (c, why) in DOMAINS.items()},
                critical=critical, tasks=tasks, checks=checks, evidence=evidence,
                sourceSha256=hashes)


def validate_records():
    def record(name):
        return read_json(EV + name + '.json')

    old = record('F05/release')
    diag = record('F05/diagnostics')
    templates = old['templates']
    files = [file for t in templates for file in t['targets']]
    require(len(templates) == len({t['id'] for t in templates}) == 31 and len(files) == 62
            and all({f['target'] for f in t['targets']} == {'single-file-html', 'react-source'}
                    for t in templates), 'F05 coverage')
    require(all(f['reopen'] and f['archivedSignature'] and not f['match']
                and f['hash'] != f['archived'] for f in files)
            and sum(bool(f.get('nativeDigest')) for f in files) == 59, 'F05 downloads')
    require(old['blocked'] and old['gates'] == [
        dict(id=f'{i:02}', status='PASS' if i in (2, 3, 4) else 'FAIL') for i in range(1, 20)]
        and old['summary']['gates'] == 3 and old['summary']['fiveStates'] == 17
        and old['summary']['reports'] == 17 and old['exits']['gate'] == 1
        and diag['exit']['retry'] == 0 and len(diag['recheck']) == 2, 'F05 gate')
    local = record('L12/results')
    require(local['mode'] == '--local' and local['releaseAuthorized'] is False and
            [c['id'] for c in local['checks']] == [f'L2D0{i}' for i in range(1, 7)] and
            all(c['verdict'] == 'UNKNOWN' and c['release'] == 'BLOCKED' and c['pending']
                for c in local['checks']), 'L12 authorization')
    red, green = record('K12/proof'), record('K12/recheck')
    require(red['blocked'] == ['TITLE_MOVE_LOCKED', 'WITHDRAWAL_MISMATCH', 'NO_POST_REPLAY_TRIAL']
            and (red['pendingAfterLoss'], red['reported']) == (1, 2)
            and red['late']['triaged']['Err'] == 'STALE_BASE', 'K12 initial')
    require(all(r['syntheticOnly'] is True and r['businessRelease'] == 'BLOCKED'
                and r['humanReview'] == 'UNKNOWN' and r['impact'] == [2, 1, 1] for r in (red, green))
            and green['revision'].startswith('0bebbf9') and green['technicalFindings'] == []
            and green['loss'] == {k: {'Err': 'CORRUPT_INDEX'} for k in ('alpha', 'metrics')}
            and green['resolvedRow']['Err'] == 'PRIVATE_ONLY', 'K12 withdrawal')
    editor = green['editor']
    require(editor['revision'] == BUILD and editor['restoration']['restored'] and
            editor['correction'] == dict(claim=green['lateTrial'], foreign='DENIED',
                                         stale='STALE_BASE', x=[-45, 54]), 'K12 correction')
    batch = record('E08/report')
    require(len(batch['rounds']) == 2 and
            {row[-1] for row in batch['batch']['denials']} ==
            {'DENIED', 'ID_REUSE', 'NEED_EVIDENCE', 'ASSET_MISMATCH'}, 'E08 rejection')
    for run in batch['rounds']:
        rows = run['rows']
        require(run['records'] == [6, 6, 57, 60, 60, 60] and
                len(rows) == len({r[0] for r in rows}) == 60 and
                len(run['retried']) == 3 and run['misedits'] == run['duplicates'] == 0 and
                [r[0] for r in rows if r[1] is None] == run['retried'] and
                all((before is None or before == after) and size > 0 and
                    re.fullmatch('[a-f0-9]{64}', after) for _, before, after, size in rows),
                'E08 recovery')
    job_log = Path(EV+'F04/green.txt').read_text('utf8')
    require(all(s in job_log for s in ('13 passed; 0 failed', 'replay=[] charge=Unknown',
            'charge=UNKNOWN account+budget switch blocked', 'RECONCILE,BUDGET_REQUIRED,DENIED')),
            'billing replay')
    backup = list(csv.reader(Path(EV+'F07/bytes.csv').read_text('utf-8-sig').splitlines()))[1:]
    require(len(backup) == len({r[0] for r in backup}) == 11 and
            all(src == copy == restored for _, _, src, copy, restored in backup), 'F07 rollback')
    recovery = record('R06/summary')
    require(recovery['before'] == recovery['after'] == recovery['rollback'] and
            recovery['before']['files'] == 28, 'R06 recovery')
    decode = record('MX09/decode')
    require(len(decode['frames']) == decode['count'] == 60 and decode['audio']['samples'] == 96000
            and record('MX09/browser')['quality']['droppedVideoFrames'] == 1, 'MX09 readback')
    return dict(F05=dict(version=old['head'], original=old['summary'], exits=diag['exit'],
                         security12Exit=0, scene1Exit=0),
                K12=dict(initial=red['revision'], initialExit=2, findings=red['blocked'],
                         synthetic=green['revision'], syntheticExit=0, loss=green['loss'],
                         editor=BUILD, editorExit=0, independent='UNKNOWN'),
                L12=dict(realModelPass=0, total=6, authorization=False),
                F07=dict(recoveredFiles=11), R06=recovery['before'],
                MX09=dict(decodedFrames=60, originalDropped=1, trialDropped=0))


def file_hash(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def trial(root):
    review = root / 'Review-94e97e1d'
    logs = root / 'verify2'
    sums = review/'SHA256SUMS.txt'
    digest = file_hash(sums)
    require(digest == 'e6afe0346f6376a81e8c001eeb6ad2edb5b74574c6224cf10740a6df13b92398'
            and digest in Path(TRIAL).read_text('utf8'), 'trial manifest')
    inventory = {}
    for line in sums.read_text('utf-8-sig').splitlines():
        expected, path = line.split('  ', 1)
        entry = review/path
        require(entry.resolve().is_relative_to(review.resolve()) and path not in inventory and
                file_hash(entry) == expected, 'trial item '+path)
        inventory[path] = expected
    require(len(inventory) == 579 and set(inventory) == {
        p.relative_to(review).as_posix() for p in review.rglob('*') if p.is_file() and p != sums
    }, 'trial inventory')
    hashes = {}

    def read(name):
        raw = (logs/name).read_bytes()
        hashes[name] = sha(raw)
        return raw.decode('utf16' if raw.startswith(b'\xff\xfe') else 'utf-8-sig').strip()

    failures = {'lamp-initial', 'lamp-second', 'lamp-third', 'lamp-fourth', 'std-initial', 'std-second'}
    passed = 'lamp lamp-resume resumecheck lampverify std stdverify batch play kb movie title correction'
    exits, texts = {}, {}
    for key in sorted(failures | set(passed.split())):
        result = read(key+'.result')
        code = int(key in failures)
        require(result == f"{key.split('-')[0]}={code}", 'trial exit '+key)
        exits[key] = code
        texts[key] = read(key+'.log')
        require(texts[key], 'empty log '+key)
    for suffix in ('initial', 'second'):
        require('actual: null' in texts['lamp-'+suffix] and
                'Timeout 5000ms exceeded' in texts['std-'+suffix], 'cold start')
    for suffix, ext in [('third', 'svg'), ('fourth', 'png')]:
        log = texts['lamp-'+suffix]
        require('CAPABILITY_GAP' in log and '已请求下载 开物-c08-lamp-r7-poster.'+ext in log,
                'trial download '+ext)
    nav = list(map(int, re.findall(r'navigation (\d+) ms', texts['std'])))
    times = list(map(int, re.findall(r'readback .*? (\d+) ms', texts['lamp'])))
    require(nav == [71, 6823, 5101, 288] and times == [471, 424, 516, 468], 'timing')
    require('read back 60 frames' in texts['movie'] and 'droppedVideoFrames: 0' in texts['movie']
            and '9 preserved + 3 resumed' in texts['batch'] and 'KBWIRE OK' in texts['kb']
            and texts['play'].count('playing → reduced') == 3 and
            'C08 trial passed' in texts['lamp'] and 'C08 trial passed' in texts['lamp-resume']
            and 'PASS two archives' in texts['stdverify'], 'trial output')
    independent = read('independent.log')
    for name, project, revision in [('Lamp', 'c08-lamp', 7), ('Channels', 'std-test', 3),
                                    ('Edited', 'std-test', 9), ('Notebook', 'kbwire-demo', 4)]:
        require(read('launch-'+name+'.log') == f'{project} r{revision}' and
                f'{name} {project} {revision} PASS' in independent, 'reopen '+name)
    channels = re.findall(r'(开物-\S+) ([0-9a-f]{64})', texts['stdverify'])
    require(len(set(channels)) == 13 and all(inventory['outputs/Channels/'+p] == h
                                             for p, h in channels), 'standard verification')
    videos = {}
    for key, folder in [('lampverify', 'c08-Q2YRQE'), ('resumecheck', 'c08-7yhjge')]:
        found = re.findall(r"'([\w.-]+\.webm)': '([0-9a-f]{64})'", texts[key])
        require(len(found) == 5, key)
        for name, h in found:
            require(file_hash(logs/folder/name) == h, key+' '+name)
            videos['verify2/'+folder+'/'+name] = h
    green = read_json(EV+'K12/recheck.json')
    for group, folder, count in [(green, root/'k12/tmp/k12-lpdfks6n', 5),
                                 (green['editor'], logs/'title', 2)]:
        require(len(group['replays']) == count, 'K12 recordings')
        for name, h in group['replays'].items():
            require(file_hash(folder/name) == h, 'K12 '+name)
            videos[(folder/name).relative_to(root).as_posix()] = h
    return dict(build=BUILD, manifestSha256=digest, files=len(inventory), standardFiles=len(channels),
                verify2Sha256=hashes, exits=exits, navigationMs=nav, readbackMs=times, videos=videos)


def verify(report, expected):
    # Never interpret exit zero from a collector as authority to change a verdict.
    require(json.dumps(report, sort_keys=True) == json.dumps(expected, sort_keys=True),
            'matrix differs from original sources, artifacts or adjudication')
    require(report['release'] == 'BLOCKED' and all(
        c['release'] == 'BLOCKED' and c['verdict'] in ('FAIL', 'UNKNOWN') and
        c['humanReview'] == 'UNKNOWN' for c in report['checks'].values()
    ), 'unsubstantiated release')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--trial', type=Path, help='read existing trial and verify2 evidence under this root')
    parser.add_argument('--require-release', action='store_true', help='exit 2 when blocked')
    args = parser.parse_args()
    try:
        report = read_json(OUT/'review.json')
        verify(report, snapshot())
        if args.trial:
            require(trial(args.trial) == read_json(AUDIT), 'local evidence changed')
            print('Read-only trial: 579 entries, 13 channel outputs, 17 recordings, 18 exits')
        else:
            print('Repository evidence only. Local trial files not rechecked.')
        print('F08: 87 tasks, 119 links, 41 checks (1 FAIL, 40 UNKNOWN), 8/8 domains BLOCKED')
        print('V09 3/19, L12 0/6, K12 2 -> 0 synthetic only. Release BLOCKED.')
        return 2 if args.require_release else 0
    except (ValueError, OSError, KeyError, TypeError, IndexError, subprocess.CalledProcessError) as err:
        print(f'INVALID: {err}. Release BLOCKED.', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
