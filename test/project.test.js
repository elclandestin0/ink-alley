// Project rules: pure core, art that knows nothing of the fight, no network.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const list = (dir) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => path.join(dir, f));

test("src/core is pure and imports only itself", () => {
  for (const file of list("src/core")) {
    const text = read(file);
    assert.ok(!/\b(document|window|performance)\b|Math\.random|Date\.now|setTimeout/.test(text), file);
    for (const [, from] of text.matchAll(/from "([^"]+)"/g)) assert.match(from, /^\.\/\w+\.js$/, file);
  }
});

test("src/art stands alone: no fight, no page", () => {
  for (const file of list("src/art")) {
    const text = read(file);
    assert.ok(!/\b(document|window)\.|Math\.random/.test(text), file);
    for (const [, from] of text.matchAll(/from "([^"]+)"/g)) assert.match(from, /^\.\/\w+\.js$/, file);
  }
});

test("no network, no environment variables, no packages", () => {
  for (const file of [...list("src"), ...list("bin"), "index.html"]) {
    assert.ok(!/(src|href)="https?:|fetch\(|process\.env|import\.meta\.env/.test(read(file)), file);
  }
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.license, "MIT");
  assert.equal(pkg.dependencies ?? pkg.devDependencies, undefined);
});

test("licence and README are in place", () => {
  assert.match(read("LICENSE.txt"), /^MIT License\n\nCopyright \(c\) 2026 elclandestin0/);
  assert.match(read("README.md"), /## License\n\nMIT\. See \[LICENSE\.txt\]\(LICENSE\.txt\)\./);
});
