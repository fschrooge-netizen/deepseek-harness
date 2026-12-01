#!/usr/bin/env python3
"""Read-only candidate catalog, distinct from Cordis mount inventory."""
import datetime as dt,json,os,pathlib,shutil,subprocess
HOME=pathlib.Path.home()
STATE=HOME/'.local/state/s2-deepseek/external-plugin-evaluation/20261130'
ROOT=pathlib.Path(__file__).resolve().parent.parent
# Source, license, category, status, native overlap, dependencies, tools, update/rollback.
CANDIDATES=[
('RTK','https://github.com/rtk-ai/rtk','Apache-2.0 OSS edition; full edition mixed BUSL','context','USABLE','Optional isolated log filter; native rg wins targeted search','Linux x64 binary','log, rg, git, test','rtk'),
('Superpowers','https://github.com/obra/superpowers','MIT','skills','RESTRICTED','Existing native skills, task board, TDD and review; adapt selected skills, no foreign hooks','Host-specific hooks / skills','planning, testing, debugging',''),
('Context Mode','https://github.com/mksglu/context-mode','Elastic-2.0 (source-available)','context','USABLE','Isolated local MCP test only; native spill/pruner/Hindsight overlap; do not host for third parties','Node >=24.15; local SQLite','ctx_index, ctx_search, ctx_batch','context-mode'),
('Context7','https://github.com/upstash/context7','MIT client','documentation','RESTRICTED','Useful version-specific docs; external query disclosure and quota/auth unverified','Node / remote API','resolve-library-id, query-docs',''),
('Serena','https://github.com/oraios/serena','GPL-3.0-or-later app; MIT SolidLSP','navigation','RESTRICTED','Native TypeScript LSP all four real operations passed; defer duplicate runtime','Python / language servers','symbol search, references, edits',''),
('Playwright MCP','https://github.com/microsoft/playwright-mcp','Apache-2.0','browser','USABLE','Existing package present; prefer native Playwright for deterministic checks; MCP handshake pending','Node / Chromium','browser navigation and accessibility','playwright-mcp'),
('Playwright','https://github.com/microsoft/playwright','Apache-2.0','browser','USABLE','Existing browser QA and isolated contexts; no second browser install','Node/Python / Chromium','desktop/mobile verification','playwright'),
('GitHub MCP','https://github.com/github/github-mcp-server','MIT','infrastructure','RESTRICTED','Native git/gh and existing connector; optional read-only toolsets only after proof','Go binary or remote MCP / auth','repo, issue, PR reads',''),
('Gitleaks','https://github.com/gitleaks/gitleaks','MIT','security','USABLE','Pinned isolated binary, synthetic secret detection and redaction tested; does not isolate credentials','Linux x64 binary','redacted dir scan','gitleaks'),
('Langfuse','https://github.com/langfuse/langfuse','MIT core; commercial features separate','telemetry','RESTRICTED','Native metadata receipts and OTEL available; avoid duplicate Postgres/ClickHouse/Redis stack','Postgres, ClickHouse, Redis, storage','tracing, evals',''),
('Docker MCP Gateway','https://github.com/docker/mcp-gateway','MIT','gateway','RESTRICTED','Native MCP manager and Captain control plane; extra container/runtime overhead not justified','Docker / Go CLI','MCP discovery and routing',''),
('Coolify MCP','https://coolify.io/docs/mcp/setup','Upstream service license; MCP terms not separately verified','infrastructure','RESTRICTED','Existing s2-deploy remains authority; read-only token scope and installed endpoint need verification','Existing Coolify / scoped token','list and inspect resources',''),
('Hindsight agent plugin','https://hindsight.vectorize.io/sdks/integrations/agent-plugin','SDK license not independently verified','memory','RESTRICTED','Reuse existing dedicated project banks; no duplicate store; fresh recall/retain pending','Existing Hindsight service','retain, recall, reflect',''),
('ripgrep','https://github.com/BurntSushi/ripgrep','MIT / Unlicense','search','USABLE','Prefer targeted native search; fixture benchmark passed','Existing binary','rg','rg'),
('fd','https://github.com/sharkdp/fd','MIT / Apache-2.0','search','USABLE','Existing fast file discovery, respects ignore rules','Existing binary','fd','fd'),
('ast-grep','https://github.com/ast-grep/ast-grep','MIT','navigation','RESTRICTED','Structural matching may supplement LSP; sg is Linux group command, not ast-grep','Rust binary','ast-grep','ast-grep'),
('ShellCheck','https://github.com/koalaman/shellcheck','GPL-3.0','quality','USABLE','Existing shell lint, selective use','Existing binary','shellcheck','shellcheck'),
('Hadolint','https://github.com/hadolint/hadolint','GPL-3.0','quality','USABLE','Existing Dockerfile lint, selective use','Existing binary','hadolint','hadolint'),
('actionlint','https://github.com/rhysd/actionlint','MIT','quality','USABLE','Existing workflow lint, selective use','Existing binary','actionlint','actionlint'),
('Hyperfine','https://github.com/sharkdp/hyperfine','MIT / Apache-2.0','benchmark','RESTRICTED','Python monotonic repeated benchmark sufficient for initial comparison','Rust binary','hyperfine','hyperfine'),
('Semgrep','https://github.com/semgrep/semgrep','LGPL-2.1 core; rules/editions vary','security','RESTRICTED','Additional SAST useful but rules, runtime and licensing need review','Python / engine / rules','semgrep','semgrep'),
('Trivy','https://github.com/aquasecurity/trivy','Apache-2.0','security','USABLE','Existing binary; actual database and offline scan acceptance pending','Existing binary / vulnerability DB','trivy','trivy'),
('jq','https://github.com/jqlang/jq','MIT','data','USABLE','Existing JSON extraction; preferable to large model-visible output','Existing binary','jq','jq'),
('yq','https://github.com/kislyuk/yq','Apache-2.0 (Python jq wrapper)','data','USABLE','Existing Python yq; do not assume Go yq syntax','Python / jq','yq','yq'),
]
def read(p):
    try:return json.loads(p.read_text())
    except (OSError,ValueError):return {}
def version(cmd):
    try:
        p=subprocess.run([cmd,'--version'],capture_output=True,text=True,timeout=5)
        lines=(p.stdout or p.stderr).splitlines()
        return next((s.strip()[:120] for s in lines if s.strip()),None)
    except (OSError,subprocess.TimeoutExpired):return None
def catalog():
    bench=read(STATE/'benchmark.json');summary=bench.get('summary',{})
    rows=[]
    for name,source,license,category,status,overlap,deps,tools,exe in CANDIDATES:
        binary=shutil.which(exe) if exe else None
        v=version(binary) if binary else None
        installed=bool(binary)
        size=None
        if binary:
            try:size=pathlib.Path(binary).resolve().stat().st_size
            except OSError:pass
        result=None
        if exe=='rtk':installed=(STATE/'rtk/rtk').is_file();v='1.3.0 OSS' if installed else None;result=summary.get('rtk')
        elif exe=='context-mode':installed=(STATE/'context-mode/cli.mjs').is_file();v='2.2.4' if installed else None;result=summary.get('context-mode')
        elif exe=='gitleaks':installed=(STATE/'gitleaks/gitleaks').is_file();v='8.30.1' if installed else None;result=bench.get('gitleaks')
        elif exe=='rg':result=summary.get('native-rg')
        elif exe=='playwright-mcp':
            installed=(ROOT/'node_modules/.pnpm/@playwright+mcp@0.0.80').is_dir();v='0.0.80' if installed else None
        rows.append(dict(name=name,source=source,license=license,category=category,origin='external',version=v,installed=installed,
          compatibility=status if installed or name in ('Coolify MCP','Hindsight agent plugin') else 'RESTRICTED',
          activation='isolated-evaluation' if exe in ('rtk','context-mode','gitleaks') and installed else 'available-on-demand' if installed else 'disabled',
          dependencies=deps,tools=tools,configuration=overlap,resourceBytes=size,benchmark=result,
          lastVerification=bench.get('at') if result else None,
          update='Review pinned release, license, checksum and fixture acceptance before replacing',
          rollback='Remove only isolated candidate or disable optional adapter; preserve native profiles and shared tools'))
    return {'schema':1,'at':dt.datetime.now(dt.timezone.utc).isoformat(),'rows':rows,'baseline':{'raw':summary.get('raw'),'combined':summary.get('rtk+context-mode')},'limitations':'Installed CLI is not an enabled Cordis plugin. Candidate license notes are research metadata; no full upstream audit.'}
if __name__=='__main__':
    result=catalog();STATE.mkdir(parents=True,exist_ok=True,mode=0o700)
    p=STATE/'catalog.json';tmp=p.with_suffix('.tmp');tmp.write_text(json.dumps(result,indent=2)+'\n');tmp.chmod(0o600);tmp.replace(p)
    print(json.dumps({'rows':len(result['rows']),'installed':sum(r['installed'] for r in result['rows']),'path':str(p)}))
