const test = require("node:test");
const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const path = require("node:path");
const { createEngine } = require("./web/engine.js");
const example = path.join(__dirname, "dist", "graph.json");
const pilot = path.join(__dirname, "graph.json");
if (!existsSync(example) && !existsSync(pilot)) throw new Error("Build the examples first with python build.py examples --out dist");

test("example aliases, categories and ranking", {skip: !existsSync(example)}, () => {
  const engine = createEngine(require(example));
  for(const name of ["Stars", "ＳＴＡＲＳ", "星空", "Starry sky"])
    assert.equal(engine.search(name,"concept")[0].id,"concept.stars");
  assert.deepEqual(engine.bindings("concept.stars").map(e=>e.weight),[.98,.86]);
  assert.deepEqual(engine.related("signal-002").map(r=>r.shared.length),[2,1]);
  assert.equal(engine.rank(engine.preset("session:signal-001:1"))[0].id,"signal-001");
  assert.equal(engine.rank(engine.preset("session:signal-002:1"))[0].id,"signal-002");
});

if (existsSync(pilot)) {
const graph = require(pilot);
const engine = createEngine(graph);
const sharedId = engine.related("signal-003")[0].shared[0].edge.target;

test("aliases and different labels resolve to single concept IDs", () => {
  for (const edge of engine.bindings(sharedId)) {
    for (const name of [edge.keyword,...edge.aliases])
      assert.equal(engine.search(name,"concept")[0].id,sharedId);
  }
  assert.deepEqual(engine.bindings(sharedId).map(e=>e.weight),[.97,.82]);
});

test("related signals separate concept matches and category links", () => {
  const [other] = engine.related("signal-003");
  assert.equal(other.id,"signal-006");
  assert.equal(other.concepts,3);
  assert.equal(other.shared.length,6);
  assert.equal(engine.related("signal-009").length,0);
  assert.equal(engine.related("signal-001").filter(n=>!n.concepts).length,2);
});

test("each preset resolves its source, using names or IDs", () => {
  const matches=engine.sessions.map(n=>{
    const session=engine.preset(n.id);
    const results=engine.rank(session);
    assert.equal(results[0].id,session.source);
    assert.equal(results[0].parts.length,session.interests.size);
    assert.ok(results.every(r=>r.score>=0 && r.score<=1));
    return results.length;
  });
  assert.equal(matches.length,30);
  assert.equal(matches.filter(n=>n>1).length,3);
});

test("rankings reverse across sessions without altering source weights", () => {
  const before=JSON.stringify(graph);
  const first = engine.rank(engine.preset("session:signal-004:1"));
  const second = engine.rank(engine.preset("session:signal-005:3"));
  assert.deepEqual(first.map(r=>r.id),["signal-004","signal-005"]);
  assert.deepEqual(second.map(r=>r.id),["signal-005","signal-004"]);
  assert.equal(JSON.stringify(graph),before);
});

test("missing interests contribute zero and category choice changes the score", () => {
  const session=engine.preset("session:signal-001:2");
  const term = engine.terms("signal-001").find(e=>e.weight===.88).target;
  session.interests=new Map([[term,1],[sharedId,1]]);
  session.categories=new Map([["category:photography",1]]);
  const score=()=>engine.rank(session).find(r=>r.id==="signal-001").score;
  const expected=(.35*.88+.20*.87+.30+.15*.55)/2;
  assert.ok(Math.abs(score()-expected)<1e-10);
  session.categories=new Map([["category:other",1]]);
  assert.ok(Math.abs(score()-(expected-.20*.87/2))<1e-10);
  session.interests.set(sharedId,0);
  assert.deepEqual(engine.rank(session).map(r=>r.id),["signal-001"]);
  session.interests.set(term,0);
  assert.deepEqual(engine.rank(session),[]);
});
}
