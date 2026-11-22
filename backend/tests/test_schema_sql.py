"""sql/schema.sql (what Supabase runs) must not drift away from the ORM models (what the code uses)."""
from __future__ import annotations

import re
from pathlib import Path

import pytest
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateIndex, CreateTable

from app.database import Base
from app import models  # noqa: F401  (registers the tables)

SQL = (Path(__file__).resolve().parent.parent / "sql" / "schema.sql").read_text(encoding="utf-8")


def sql_tables() -> dict[str, set[str]]:
    """table name -> column names, read from the `create table` blocks."""
    out: dict[str, set[str]] = {}
    for m in re.finditer(r"create table if not exists public\.(\w+) \((.*?)\n\);", SQL, re.S | re.I):
        cols = set()
        for line in m.group(2).splitlines():
            line = line.strip()
            if not line or line.startswith(("--", "constraint", "unique", "check", "primary", "foreign")):
                continue
            cols.add(line.split()[0])
        out[m.group(1)] = cols
    return out


def test_every_model_table_exists_in_the_sql_with_the_same_columns():
    in_sql = sql_tables()
    assert set(in_sql) == set(Base.metadata.tables), "tables differ between schema.sql and models.py"
    for name, table in Base.metadata.tables.items():
        assert in_sql[name] == {c.name for c in table.columns}, f"columns of {name!r} differ"


def test_every_table_has_row_level_security_enabled():
    for name in Base.metadata.tables:
        assert re.search(rf"alter table public\.{name}\s+enable row level security", SQL, re.I), name


def test_sql_is_idempotent_and_closes_the_data_api():
    creates = re.findall(r"create (?:unique )?(?:table|index)(?! if not exists)", SQL, re.I)
    assert creates == [], "every create statement must use IF NOT EXISTS"
    assert "revoke all on all tables" in SQL and "from anon" in SQL and "from authenticated" in SQL
    assert "create policy" not in SQL.lower()  # no policies on purpose: the browser never talks to Supabase


@pytest.mark.parametrize("table", sorted(Base.metadata.tables))
def test_models_compile_to_postgres_ddl(table):
    """The ORM can emit valid PostgreSQL DDL (types, identity, JSONB, uuid) for every table."""
    t = Base.metadata.tables[table]
    ddl = str(CreateTable(t).compile(dialect=postgresql.dialect()))
    assert "CREATE TABLE" in ddl
    for index in t.indexes:
        str(CreateIndex(index).compile(dialect=postgresql.dialect()))
    if table == "files":
        assert "UUID" in ddl and "BYTEA" in ddl and "TIMESTAMP WITH TIME ZONE" in ddl
    if table == "users":
        assert "JSONB" in ddl and "BIGSERIAL" in ddl or "BIGINT" in ddl
