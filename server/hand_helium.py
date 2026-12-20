"""Single-use Helium transcription worker. Run via an isolated systemd socket."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from hand_service import PROMPT, SCHEMA, checked, compact

PROFILE = "ledger-transcribe"
MODEL = os.environ.get("HAND_MODEL", "gemini-helium-high")
POLICY = """---
name: ledger-transcribe
description: Structured transcription of one poker hand. Text to JSON only.
tools:
  - finish
mainAgent: true
inheritCustomizations: false
---
"""


def transcribe(conversation, home):
    base = home / ".gemini/antigravity-cli"
    base.mkdir(parents=True)
    # Fresh, read-only systemd credential. Never import another workspace's
    # settings, history, plugins, tool servers, or writable login directory.
    (base / "antigravity-oauth-token").symlink_to(Path(os.environ["CREDENTIALS_DIRECTORY"]) / "login")
    denied = ("command", "mcp", "read_file", "write_file", "read_url", "execute_url")
    (base / "settings.json").write_text(compact(dict(permissionMode="request-review",
        permissions=dict(allow=[], deny=[k+"(*)" for k in denied]))))
    profile = home / ".gemini/config/agents" / PROFILE
    profile.mkdir(parents=True)
    (profile / "agent.md").write_text(POLICY + PROMPT, encoding="utf-8")
    schema = home / "schema.json"
    schema.write_text(compact(SCHEMA))
    work = home / "work"
    work.mkdir()
    args = ["/opt/ledger-hand/agy", "--input-format", "stream-json", "--output-format", "stream-json",
            "--model", MODEL, "--agent", PROFILE, "--print-timeout", "120s", "--sandbox",
            "--disable-slash-commands", "--json-schema", str(schema)]
    env = dict(HOME=str(home), PATH="/usr/bin:/bin", LANG="C.UTF-8", AGY_CLI_DISABLE_AUTO_UPDATE="true")
    p = subprocess.Popen(args, cwd=work, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                         stderr=subprocess.DEVNULL, encoding="utf-8")
    try:
        init = json.loads(p.stdout.readline(262144))["init"]
        if (init.get("model") != MODEL or init.get("agent") != PROFILE or init.get("cwd") != str(work)
                or init.get("permission_mode") != "request-review" or init.get("json_schema") != SCHEMA):
            raise ValueError("profile")
        p.stdin.write(compact(dict(event="user", message=dict(content=conversation)))+"\n")
        p.stdin.flush()
        for _ in range(2048):
            event = json.loads(p.stdout.readline(524288))
            if event.get("event") == "result":
                r = event["result"]
                if r["status"] != "SUCCESS":
                    raise ValueError("provider")
                data = r.get("structured_output")
                if not isinstance(data, dict):
                    data = json.loads(r.get("response") or "{}")
                return checked(data, SCHEMA)
            if event.get("event") in ("permission_request", "tool_call", "tool_use"):
                raise ValueError("unexpected tool")
        raise ValueError("oversize")
    finally:
        p.stdin.close()
        try:
            p.wait(timeout=3)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()


if __name__ == "__main__":
    try:
        request = json.loads(sys.stdin.buffer.readline(196608))
        if request["model"] != MODEL or not isinstance(request["conversation"], str):
            raise ValueError("request")
        with tempfile.TemporaryDirectory(dir="/tmp") as temp:
            result = transcribe(request["conversation"], Path(temp))
        print(compact(result), flush=True)
    except Exception as exc:
        # Keep only the failure class. No provider replies or request details.
        known = ("profile", "provider", "oversize", "request", "unexpected tool", "invalid hand field")
        print("Transcription failed", str(exc) if str(exc) in known else type(exc).__name__, file=sys.stderr)
        sys.exit(1)
