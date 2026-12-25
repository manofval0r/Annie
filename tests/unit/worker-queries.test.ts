import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";

// Many queries end in .catch(() => {}), so a wrong column fails silently in production. Catch it here.
it("every fixed query in the Worker matches the database schema", () => {
  const db = new DatabaseSync(":memory:");
  for (const f of readdirSync("migrations").sort()) db.exec(readFileSync(`migrations/${f}`, "utf8"));
  const src = readFileSync("src/worker.ts", "utf8");
  db.exec(/`(CREATE TABLE IF NOT EXISTS chat_messages[^`]*)`/.exec(src)![1]);

  const broken: string[] = [];
  let checked = 0;
  for (const m of src.matchAll(/prepare\(\s*("(?:[^"\\]|\\.)*"|`[^`]*`)/g)) {
    const query = m[1].slice(1, -1);
    if (query.includes("${") || query.startsWith("ALTER TABLE")) continue;
    checked++;
    try {
      db.prepare(query);
    } catch (err) {
      broken.push(`line ${src.slice(0, m.index).split("\n").length}: ${(err as Error).message}`);
    }
  }
  expect(broken).toEqual([]);
  expect(checked).toBeGreaterThan(200);
});
