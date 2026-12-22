"""Private hand history for the operator. Socket activation, no public reader."""
import datetime as dt
import json
import os
from pathlib import Path
import re
import socket
import sqlite3
import sys
import time

ROOT=Path(os.environ.get("STATE_DIRECTORY","/var/lib/ledger-hand-history"))
HEX=re.compile("[0-9a-f]{64}")
EVENTS={"input","attempt","result"}

def initialize(db):
    db.execute("PRAGMA secure_delete=ON")
    # Preserve old examples at capacity. Never rotate hands out silently.
    db.execute("PRAGMA max_page_count=65536")
    db.execute("CREATE TABLE IF NOT EXISTS history(hand TEXT, at INTEGER, body BLOB, turn TEXT)")
    if len(db.execute("PRAGMA table_info(history)").fetchall())==3:
        with db:
            db.execute("ALTER TABLE history ADD COLUMN turn TEXT")
            for i,raw in db.execute("SELECT rowid,body FROM history").fetchall():
                db.execute("UPDATE history SET turn=? WHERE rowid=?",(json.loads(raw)["turn"],i))
    db.execute("CREATE INDEX IF NOT EXISTS group_id ON history(hand)")
    db.execute("CREATE INDEX IF NOT EXISTS turn_id ON history(turn)")

def write(db,raw,now):
    if not 0<len(raw)<=262144:raise ValueError()
    obj=json.loads(raw)
    if not isinstance(obj,dict) or obj.get("event") not in EVENTS:raise ValueError()
    turn=obj["turn"]
    if not HEX.fullmatch(turn):raise ValueError()
    parent=obj.get("parent") if obj["event"]=="input" else turn
    if parent and not HEX.fullmatch(parent):raise ValueError()
    # This index survives restarts, unlike the model conversation pool.
    # Never join by IP, device, nickname, similar board or raw hand text.
    with db:
        prev=db.execute("SELECT hand FROM history WHERE turn=? LIMIT 1",(parent,)).fetchone()
        key=prev[0] if prev else turn
        db.execute("INSERT INTO history(hand,at,body,turn) VALUES (?,?,?,?)",(key,now,raw,turn))

def serve():
    os.umask(0o077)
    db=sqlite3.connect(ROOT/"history.db",timeout=1)
    initialize(db)
    server=socket.socket(fileno=3)
    while True:
        conn,_=server.accept()
        with conn:
            try:
                conn.settimeout(1)
                with conn.makefile("rb") as f:raw=f.read(262145)
                write(db,raw,int(time.time()))
                conn.sendall(b"1")
            except Exception:
                # Never put the exception or the submitted payload in the journal.
                print("Archive event rejected",file=sys.stderr,flush=True)

def readable(rows):
    # Treat all user/model text as untrusted data, including terminal escapes.
    def clean(value):
        return "".join(c if c.isprintable() or c=="\n" else " " for c in str(value))
    def cards(xs):
        return " ".join("23456789TJQKA"[i//4]+"shdc"[i%4] if 0<=i<52 else "?" for i in xs)
    def label(i):
        return labels.get(i,str(i))
    for row in rows:
        kind=row["event"]
        if kind=="input":
            print("\n",row["time"],clean(row["model"]),"· 提示词",row["prompt"][:12])
            print("输入",clean(row["messages"][-1]))
        elif kind=="attempt":
            print("第",row["number"],"次 ·",row["ms"],"毫秒",clean(row.get("error","")))
            data=row.get("structured",{})
            if not data:continue
            h=data["hand"]
            print("模型回复 · 盲注",h["sb"],h["bb"],"前注",h["ante"])
            active=[i for i,s in enumerate(h["seats"]) if s["type"]!="out"]
            n=len(active)
            early=["UTG"]+["UTG+"+str(i) for i in range(1,n-6)] if n>=5 else []
            late=(["LJ"] if n>=7 else [])+(["HJ"] if n>=6 else [])+(["CO"] if n>=4 else [])
            positions=["BTN","BB"] if n==2 else ["BTN","SB","BB"]+early+late
            labels=dict(zip(active,positions)) if h["sb"] else {}
            for i,p in enumerate(h["seats"]):
                if p["type"]=="out":continue
                print(label(i),"本人" if p["type"]=="me" else clean(p["name"]) or "—",p["stack"] or "—",cards(p["cards"]))
            print("公共牌",cards(h["board"]))
            for key in ("questions","assumptions","pendingSizes"):
                if data[key]:print({"questions":"追问","assumptions":"推算","pendingSizes":"待换算"}[key],clean(data[key]))
            if h["note"]:print("备注",clean(h["note"]))
            if "delivered" in row:print("回传结果经过过滤，详见 JSON 的 delivered 字段。")
        elif kind!="result":continue
        else:
            print("解析状态",row["status"])
            continue
        if kind=="attempt":
            for street,line in zip(("翻前","翻牌","转牌","河牌"),h["lines"]):
                if line:print(street,clean(" · ".join(label(a["seat"])+" "+str(a["move"])+" "+str(a["amount"] or "") for a in line)))

def stats(db):
    # Count submitted hands once even across retries and follow-up answers.
    # A 200 means the server produced a reply, not that the phone saved it.
    return db.execute("""WITH totals AS (
        SELECT hand,
            count(DISTINCT CASE WHEN json_extract(CAST(body AS TEXT),'$.event')='input' THEN turn END) AS turns,
            max(CASE WHEN json_extract(CAST(body AS TEXT),'$.event')='result'
                AND json_extract(CAST(body AS TEXT),'$.status')=200 THEN 1 ELSE 0 END) AS replied
        FROM history GROUP BY hand)
        SELECT count(*),coalesce(sum(turns),0),coalesce(sum(replied),0)
        FROM totals WHERE turns>0""").fetchone()

def local(args):
    mode="rw" if args[:1]==["delete"] else "ro"
    db=sqlite3.connect((ROOT/"history.db").as_uri()+"?mode="+mode,uri=True,timeout=2)
    if args==["stats"]:
        print("转写 {} 手，共 {} 轮，其中 {} 手至少生成过一次回复".format(*stats(db)))
        return
    if args==["list"]:
        for k,t,n,questions,status in db.execute("""SELECT hand,max(at),
                sum(json_extract(CAST(body AS TEXT),'$.event')='input'),
                sum(coalesce(json_array_length(CAST(body AS TEXT),'$.structured.questions'),0)),
                max(json_extract(CAST(body AS TEXT),'$.status'))
                FROM history GROUP BY hand ORDER BY max(rowid) DESC LIMIT 100"""):
            print(stamp(t),k[:16],n,"轮",questions,"个问题",status or "进行中")
        return
    if len(args)!=2 or args[0] not in ("show","json","delete") or not re.fullmatch("[0-9a-f]{16,64}",args[1]):
        sys.exit("stats | list | show 记录编号 | json 记录编号 | delete 记录编号")
    keys=db.execute("SELECT DISTINCT hand FROM history WHERE hand LIKE ?",(args[1]+"%",)).fetchall()
    if len(keys)!=1:sys.exit("没有唯一匹配的记录")
    if args[0]=="delete":
        with db:
            db.execute("PRAGMA secure_delete=ON")
            db.execute("DELETE FROM history WHERE hand=?",keys[0])
        return
    rows=[dict(json.loads(raw),time=stamp(t)) for t,raw in db.execute(
        "SELECT at,body FROM history WHERE hand=? ORDER BY rowid",keys[0])]
    if args[0]=="show":return readable(rows)
    print(json.dumps(rows,ensure_ascii=False,indent=2))

def stamp(ts):
    return dt.datetime.fromtimestamp(ts,dt.timezone(dt.timedelta(hours=8))).isoformat()

if __name__=="__main__":
    if sys.argv[1:]==["serve"]:serve()
    else:local(sys.argv[1:])
