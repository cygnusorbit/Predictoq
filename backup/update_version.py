#!/usr/bin/env python3
"""
Sync version -> update readme changelog -> commit -> tag -> push.

Usage (run from the project folder):
    python3 backup/update_version.py "Predictoq is Born" 0.0.1
    python3 backup/update_version.py "Commit message"         # bumps patch
"""
import re
import subprocess
import sys
from pathlib import Path

# ----------------------------------------------------------------------
# PROJECT CONFIG (the only block that differs between projects)
# ----------------------------------------------------------------------
LABEL = "PREDICTOQ"
REPO_URL = "https://github.com/cygnusorbit/Predictoq.git"
DEFAULT_MSG = "Predictoq update"
FALLBACK_DIR = "Predictoq"        # ~/Desktop/<FALLBACK_DIR>
HEADER_FILES = []                 # Predictoq has no WordPress-style "Version:" header file
CONSTANTS = []                    # no PHP version constants
JSON_FILES = ["package.json"]     # files holding a top-level "version"
README = "readme.txt"             # changelog lives here

# ----------------------------------------------------------------------
# 1. ARGUMENTS (commit message & version)
# ----------------------------------------------------------------------
version_pattern = re.compile(r"^v?(\d+\.\d+(?:\.\d+)?)$")
args = [a.strip().strip("“”\"'") for a in sys.argv[1:] if a.strip()]

target_version = None
version_idx = next(
    (i for i in range(len(args) - 1, -1, -1) if version_pattern.match(args[i])),
    None,
)
if version_idx is not None:
    target_version = version_pattern.match(args[version_idx]).group(1)
    args.pop(version_idx)
commit_msg = " ".join(args) if args else DEFAULT_MSG

repo_dir = Path(__file__).resolve().parent.parent
if not (repo_dir / "package.json").exists():
    repo_dir = Path.home() / "Desktop" / FALLBACK_DIR

HEADER_RE = re.compile(r"(?im)^([ \t*]*Version:[ \t]*)[^\r\n]+")

if target_version is None:
    _m = None
    _pkg = repo_dir / "package.json"
    if _pkg.exists():
        _m = re.search(r'(?m)^\s*"version"\s*:\s*"(\d+\.\d+\.)(\d+)"', _pkg.read_text(encoding="utf-8"))
    target_version = f"{_m.group(1)}{int(_m.group(2)) + 1}" if _m else "0.0.1"

target_version = target_version.lstrip("v")
tag_name = f"working-stable-v{target_version}"
branch_backup = f"backup/{tag_name}"

print(f"=== [{LABEL}] SYNCHRONIZING TO VERSION {target_version} ===")
print(f"=== [{LABEL}] COMMIT MESSAGE: '{commit_msg}' ===")

# ----------------------------------------------------------------------
# 2. SYNC VERSION IN SOURCE FILES
# ----------------------------------------------------------------------
UPDATED = []


def rewrite(rel, transform):
    path = repo_dir / rel
    if not path.exists():
        print(f"[WARNING] {rel} not found, skipping.")
        return
    old = path.read_text(encoding="utf-8")
    new = transform(old)
    if new != old:
        path.write_text(new, encoding="utf-8")
    if rel not in UPDATED:
        UPDATED.append(rel)
    print(f"[UPDATED] {rel} -> {target_version}")


for rel in HEADER_FILES:
    rewrite(rel, lambda t: HEADER_RE.sub(rf"\g<1>{target_version}", t, count=1))

for rel, const in CONSTANTS:
    pat = re.compile(rf"(define\(\s*['\"]{re.escape(const)}['\"]\s*,\s*['\"])[^'\"]+(['\"]\s*\);)")
    rewrite(rel, lambda t, pat=pat: pat.sub(rf"\g<1>{target_version}\g<2>", t, count=1))

for rel in JSON_FILES:
    rewrite(rel, lambda t: re.sub(r'(^\s*"version"\s*:\s*")[^"]+(")', rf"\g<1>{target_version}\g<2>", t, count=1, flags=re.M))

if not UPDATED:
    print("[ERROR] No version files were updated.")
    sys.exit(1)

# ----------------------------------------------------------------------
# 3. readme.txt  (Stable tag + changelog entry)
# ----------------------------------------------------------------------
readme_path = repo_dir / README
if readme_path.exists():
    r = readme_path.read_text(encoding="utf-8")
    r = re.sub(r"(?im)^(Stable tag:[ \t]*)[^\r\n]+", rf"\g<1>{target_version}", r, count=1)
    if not re.search(rf"(?m)^= {re.escape(target_version)} =\s*$", r):
        entry = f"= {target_version} =\n* {commit_msg}\n\n"
        if re.search(r"(?m)^== Changelog ==\s*$", r):
            r = re.sub(r"(?m)^(== Changelog ==[ \t]*\r?\n)\s*", lambda m: m.group(1) + "\n" + entry, r, count=1)
        else:
            r = r.rstrip() + f"\n\n== Changelog ==\n\n{entry}"
    readme_path.write_text(r.rstrip() + "\n", encoding="utf-8")
    UPDATED.append(README)
    print(f"[UPDATED] {README} -> {target_version}")
else:
    readme_path.write_text(
        f"=== Predictoq ===\n\nStable tag: {target_version}\n\n== Changelog ==\n\n= {target_version} =\n* {commit_msg}\n",
        encoding="utf-8",
    )
    UPDATED.append(README)
    print(f"[CREATED] {README} -> {target_version}")

# ----------------------------------------------------------------------
# 4. GIT PIPELINE
# ----------------------------------------------------------------------
def run_git(cmd_args, allow_fail=False):
    res = subprocess.run(["git"] + cmd_args, cwd=repo_dir, capture_output=True, text=True)
    if res.returncode != 0 and not allow_fail:
        print(f"[GIT ERROR] 'git {' '.join(cmd_args)}' failed:\n{res.stderr.strip() or res.stdout.strip()}")
        sys.exit(1)
    return res


print(f"\n=== [{LABEL}] RUNNING REPOSITORY PIPELINE ===")

gi = repo_dir / ".gitignore"
existing = gi.read_text(encoding="utf-8") if gi.exists() else ""
have = {l.strip().strip("/") for l in existing.splitlines()}
missing = [e for e in (".DS_Store", ".patch-backups", "node_modules", "__pycache__", "*.zip", ".env", ".env.test", ".next", "test-output.txt") if e not in have]
if missing:
    gi.write_text(existing.rstrip("\n") + ("\n" if existing else "") + "\n".join(
        (e + "/" if e in (".patch-backups", "node_modules") else e) for e in missing) + "\n", encoding="utf-8")
    print(f"[OK] .gitignore += {', '.join(missing)}")

run_git(["init"])
print("[OK] git init")

current = run_git(["remote", "get-url", "origin"], allow_fail=True)
if current.returncode != 0:
    run_git(["remote", "add", "origin", REPO_URL])
    print(f"[OK] Added origin -> {REPO_URL}")
elif current.stdout.strip() != REPO_URL:
    run_git(["remote", "set-url", "origin", REPO_URL])
    print(f"[OK] origin updated -> {REPO_URL}")

run_git(["branch", "-M", "main"])
run_git(["add", "-A"])
print("[OK] git add -A")

staged = [l for l in run_git(["diff", "--cached", "--name-status"], allow_fail=True).stdout.splitlines() if l.strip()]
kinds = {"M": 0, "A": 0, "D": 0, "R": 0}
for l in staged:
    if l[0] in kinds:
        kinds[l[0]] += 1
print(f"[FILES] {len(staged)} changed (modified {kinds['M']}, added {kinds['A']}, deleted {kinds['D']}, renamed {kinds['R']})")
for l in staged[:50]:
    print("   " + l.replace("\t", "  "))
if len(staged) > 50:
    print(f"   ... and {len(staged) - 50} more")

commit_res = run_git(["commit", "-m", commit_msg], allow_fail=True)
if commit_res.returncode == 0:
    print(f"[OK] git commit -m '{commit_msg}'")
elif "nothing to commit" in (commit_res.stdout + commit_res.stderr):
    print(f"[INFO] Working tree clean; commit skipped.")
else:
    print(f"[GIT ERROR] commit failed:\n{commit_res.stderr.strip() or commit_res.stdout.strip()}")
    sys.exit(1)

run_git(["tag", "-a", "-f", tag_name, "-m", "Backup"])
print(f"[OK] git tag -a {tag_name}")
run_git(["branch", "-f", branch_backup])
print(f"[OK] git branch {branch_backup}")

print("[PUSHING] git push -u origin main --force-with-lease ...")
run_git(["push", "-u", "origin", "main", "--force-with-lease"])
print("[SUCCESS] Pushed to origin/main.")

print(f"[SUMMARY] version-synced files: {len(UPDATED)} ({', '.join(UPDATED)}) | files in commit: {len(staged)}")
print(f"\n[COMPLETE] Version {target_version} updated, committed as '{commit_msg}', and pushed.")
