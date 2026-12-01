import Database from "better-sqlite3";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { openDatabase } from "./connection";
import { MIGRATIONS } from "./migrations";

describe("openDatabase", () => {
  it("opens preview.sqlite in WAL mode with foreign keys on, at the last migration", () => {
    const { raw } = openDatabase(mkdtempSync(join(process.env.DATA_DIR!, "db-")));
    try {
      expect(raw.pragma("journal_mode", { simple: true })).toBe("wal");
      expect(raw.pragma("foreign_keys", { simple: true })).toBe(1);
      expect(raw.pragma("user_version", { simple: true })).toBe(MIGRATIONS.length);
      const tables = raw.prepare("select name from sqlite_master where type = 'table' order by name").pluck().all();
      expect(tables).toEqual(["customers", "drawings", "feedback", "filaments", "message_templates", "models", "slice_jobs", "version_views", "versions"]);
    } finally {
      raw.close();
    }
  });

  it("opens an existing file again without running a migration twice", () => {
    const dir = mkdtempSync(join(process.env.DATA_DIR!, "db-"));
    openDatabase(dir).raw.close();
    const { raw } = openDatabase(dir);
    expect(raw.pragma("user_version", { simple: true })).toBe(MIGRATIONS.length);
    raw.close();
  });

  it("last_version starts at the highest number a model has", () => {
    const db = new Database(":memory:");
    const at = MIGRATIONS.findIndex((m) => m.name === "last_version");
    for (const m of MIGRATIONS.slice(0, at)) db.exec(m.sql);
    db.exec(`insert into customers (id, name, created_at) values ('c', 'C', '');
      insert into models (id, customer_id, title, created_at, updated_at) values ('m', 'c', 'M', '', ''), ('empty', 'c', 'E', '', '');
      insert into versions (id, model_id, number, threemf_file, preview_file, created_at) values ('a', 'm', 1, '', '', ''), ('b', 'm', 3, '', '', '');`);
    db.exec(MIGRATIONS[at]!.sql);
    expect(db.prepare("select id, last_version from models order by id").all()).toEqual([
      { id: "empty", last_version: 0 },
      { id: "m", last_version: 3 },
    ]);
    db.close();
  });

  it("the models' places start as they were shown: newest first, each customer's on their own", () => {
    const db = new Database(":memory:");
    const at = MIGRATIONS.findIndex((m) => m.name === "categories");
    for (const m of MIGRATIONS.slice(0, at)) db.exec(m.sql);
    db.exec(`insert into customers (id, name, created_at) values ('c', 'C', ''), ('d', 'D', '');
      insert into models (id, customer_id, title, created_at, updated_at) values
        ('old', 'c', '', '1', ''), ('b', 'c', '', '2', ''), ('a', 'c', '', '2', ''), ('new', 'c', '', '3', ''), ('theirs', 'd', '', '1', '');`);
    const before = db.prepare("select id from models order by customer_id, created_at desc, id").pluck().all();
    db.exec(MIGRATIONS[at]!.sql);
    expect(db.prepare("select id from models order by customer_id, position").pluck().all()).toEqual(before);
    expect(db.prepare("select position from models order by customer_id, position").pluck().all()).toEqual([1, 2, 3, 4, 1]);
    db.close();
  });
});
