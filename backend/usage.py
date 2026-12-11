"""Local-only request accounting and hard request-count limits."""

import json
from datetime import datetime, timezone
from uuid import uuid4

from pydantic import Field

from .knowledge import Input
from .store import db, now


class Budget(Input):
    daily: int = Field(default=0,ge=0,le=100000)
    monthly: int = Field(default=0,ge=0,le=1000000)
    project: int = Field(default=0,ge=0,le=100000)
    max_chars: int = Field(default=0,ge=0,le=500000)
    concurrent: int = Field(default=2,ge=1,le=6)


def migrate(connection):
    connection.execute("""CREATE TABLE IF NOT EXISTS usage_requests (
      id TEXT PRIMARY KEY, created TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
      task TEXT NOT NULL, project TEXT, state TEXT NOT NULL, sent_chars INTEGER NOT NULL,
      input INTEGER, output INTEGER, cost REAL, currency TEXT
    )""")
    connection.execute("CREATE INDEX IF NOT EXISTS usage_date ON usage_requests(created,project)")
    connection.execute("CREATE TABLE IF NOT EXISTS usage_budget (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)")


def read_budget(connection):
    row=connection.execute("SELECT data FROM usage_budget WHERE id=1").fetchone()
    return Budget.model_validate_json(row[0]) if row else Budget()


def reserve(settings,task,project,chars,cached=False):
    with db() as connection:
        connection.execute("BEGIN IMMEDIATE")
        stamp=now()
        day,month=stamp[:10],stamp[:7]
        budget=read_budget(connection)
        if not cached:
            if budget.max_chars and chars>budget.max_chars:
                return None
            for limit, filter_sql, parameters in (
                (budget.daily,"created>=?",(day,)),
                (budget.monthly,"created>=?",(month,)),
                (budget.project if project else 0,"project=? AND created>=?",(project,month)),
                (budget.concurrent,"state='pending' AND datetime(created)>=datetime('now','-1 hour')",
                 ()),
            ):
                if limit and connection.execute(
                    f"SELECT count(*) FROM usage_requests WHERE state!='cache' AND {filter_sql}",parameters
                ).fetchone()[0]>=limit:
                    return None
        key=str(uuid4())
        connection.execute("INSERT INTO usage_requests VALUES (?,?,?,?,?,?,?,?,NULL,NULL,NULL,NULL)",
                           (key,stamp,settings["provider"],settings["model"],task,project,"cache" if cached else "pending",chars))
        return key


def complete(key,usage,finished):
    if not key:
        return
    usage=usage or {}
    with db() as connection:
        connection.execute("""UPDATE usage_requests SET state=?,input=?,output=?,cost=?,currency=? WHERE id=?""",
                           ("completed" if finished else "stopped",usage.get("prompt_tokens"),usage.get("completion_tokens"),
                            usage.get("cost"),usage.get("currency"),key))


def dashboard(project):
    with db() as connection:
        stamp=datetime.now(timezone.utc).isoformat()
        rows=connection.execute("""SELECT provider,model,task,currency,
            sum(CASE WHEN state!='cache' THEN 1 ELSE 0 END) requests,
            sum(CASE WHEN state='cache' THEN 1 ELSE 0 END) cached,
            sum(input) input,sum(output) output,sum(cost) cost,
            sum(CASE WHEN substr(created,1,10)=? AND state!='cache' THEN 1 ELSE 0 END) today
            FROM usage_requests WHERE created>=? AND (? IS NULL OR project=?)
            GROUP BY provider,model,task,currency ORDER BY requests DESC""",(stamp[:10],stamp[:7],project,project))
        return {"budget":read_budget(connection),"rows":[dict(row) for row in rows]}


def save_budget(budget):
    with db() as connection:
        connection.execute("INSERT OR REPLACE INTO usage_budget VALUES (1,?)",(json.dumps(budget.model_dump()),))
    return budget
