"""One isolated, short-lived Helium conversation per hand, over a local socket."""
import json
import os
import re
import select
from pathlib import Path
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from hand_service import PROMPT, MODEL_SCHEMA as SCHEMA, checked, compact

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


def transcribe(request, home):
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
        previous=None
        while True:
            if request["model"]!=MODEL or not isinstance(request["conversation"],str):
                raise ValueError("request")
            result=turn(p,request["conversation"])
            current=result.get("conversation_id")
            if previous and current!=previous:raise ValueError("profile")
            if request.get("stats"):
                usage=result.get("usage") or {}
                counts={k:usage[k] for k in ("input_tokens","output_tokens","thinking_tokens","cache_read_tokens","total_tokens") if type(usage.get(k)) is int}
                print(compact(dict(same=bool(previous and current==previous),usage=counts)),file=sys.stderr,flush=True)
            previous=current
            data=result.get("structured_output")
            if not isinstance(data,dict):data=json.loads(result.get("response") or "{}")
            print(compact(checked(data,SCHEMA)),flush=True)
            if not request.get("keep") or not select.select([sys.stdin],[],[],600)[0]:break
            line=sys.stdin.buffer.readline(196608)
            if not line:break
            request=json.loads(line)
    finally:
        p.stdin.close()
        try:
            p.wait(timeout=3)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()


def turn(p,conversation):
    p.stdin.write(compact(dict(event="user",message=dict(content=conversation)))+"\n")
    p.stdin.flush()
    for _ in range(2048):
        line=p.stdout.readline(524288)
        if not line:raise ConnectionError()
        event=json.loads(line)
        if event.get("event")=="result":
            r=event["result"]
            if r["status"]=="SUCCESS":return r
            detail=str([r.get(k) for k in ("status","error","message","errors","subtype")])
            if re.search(r"\b429\b|rate.?limit|quota.exceeded|resource.exhausted",detail,re.I):
                raise BlockingIOError()
            if re.search(r"unavailable|timed? ?out|deadline.exceeded|ECONN|ENETUNREACH|EAI_AGAIN|network|connection (?:reset|refused)|\b50[234]\b|no such host|temporary failure",detail,re.I):
                raise ConnectionError()
            raise ValueError("provider")
        if event.get("event") in ("permission_request","tool_call","tool_use"):
            raise ValueError("unexpected tool")
    raise ValueError("oversize")


if __name__ == "__main__":
    try:
        request = json.loads(sys.stdin.buffer.readline(196608))
        with tempfile.TemporaryDirectory(dir="/tmp") as temp:
            transcribe(request, Path(temp))
    except Exception as exc:
        if isinstance(exc,BlockingIOError):
            print('{"limited":true}',flush=True)
        elif isinstance(exc,(ConnectionError,TimeoutError)):
            print('{"retry":true}',flush=True)
        # Keep only the failure class. No provider replies or request details.
        known = ("profile", "provider", "oversize", "request", "unexpected tool", "invalid hand field")
        print("Transcription failed", str(exc) if str(exc) in known else type(exc).__name__, file=sys.stderr)
        sys.exit(1)
