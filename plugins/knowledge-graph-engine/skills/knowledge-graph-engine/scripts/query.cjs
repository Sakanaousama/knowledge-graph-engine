#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const {createEngine} = require("./web/engine.js");

function query(graph, action, term, limit = 20) {
  if (graph.graphVersion !== "1.0") throw new Error("Unsupported graph version");
  const engine = createEngine(graph);
  const kind = {search:null, mentions:"concept", related:"signal", rank:"session", members:"category"};
  if (!Object.hasOwn(kind, action) || !term?.trim() || !Number.isInteger(limit) || limit < 1 || limit > 100)
    throw new Error("Expected search, mentions, related, members or rank, a term and a limit from 1 to 100");
  const describe = ({id, label, kind, warnings}) => ({id, label, kind, ...(warnings?.length ? {warnings} : {})});
  const signal = id => describe(engine.get(id));
  const result = (status, rows, match) => ({
    status, match:match && describe(match), total:rows.length, results:rows.slice(0,limit)
  });
  const matches = engine.search(term, kind[action]);
  const direct = engine.get(term);
  if (direct && (!kind[action] || direct.kind === kind[action]) && !matches.includes(direct)) matches.unshift(direct);
  if (!matches.length) return result("missing", []);
  if (action === "search") return result("ok", matches.map(describe));
  const fold = s => s.normalize("NFKC").toLowerCase().trim();
  const exact = matches.filter(n => [n.label,...(n.aliases || [])].some(v => fold(v) === fold(term)));
  const candidates = matches.includes(direct) ? [direct] : exact.length ? exact : matches;
  if (candidates.length !== 1) return result("ambiguous", candidates.map(describe));
  const [match] = candidates;
  const rows = [];
  if (action === "rank") {
    for (const row of engine.rank(engine.preset(match.id))) {
      rows.push({...signal(row.id), score:row.score, reasons:row.parts.map(p => ({
        conceptId:p.edge.target, keyword:p.edge.keyword, weight:p.edge.weight, interest:p.interest,
        categoryAffinity:p.category, distinctiveness:p.edge.globalDistinctiveness, contribution:p.contribution
      }))});
    }
  } else if (action === "related") {
    for (const row of engine.related(match.id)) {
      rows.push({...signal(row.id), concepts:row.concepts, shared:row.shared.map(({edge,other}) => ({
        ...signal(edge.target), weight:edge.weight, relatedWeight:other.weight
      }))});
    }
  } else {
    for (const edge of engine.bindings(match.id)) {
      rows.push({...signal(edge.source), keyword:edge.keyword, weight:edge.weight,
        evidence:edge.evidence, primary:edge.primary});
    }
  }
  return result("ok", rows, match);
}

if (require.main === module) {
  try {
    const [file, action, term, ...flags] = process.argv.slice(2);
    if (!file || !action || !term) throw new Error("Usage: node query.cjs graph.json ACTION TERM [--limit=N] [--share]");
    const graph = JSON.parse(fs.readFileSync(file,"utf8").replace(/^\uFEFF/,""));
    if (graph.private && !flags.includes("--share")) throw new Error("Private graph. Use the offline viewer or authorize sharing selected results with --share.");
    if (flags.some(f => f !== "--share" && !/^--limit=\d+$/.test(f))) throw new Error("Unknown option");
    const limit = flags.find(f=>f.startsWith("--limit="));
    console.log(JSON.stringify(query(graph,action,term,limit ? Number(limit.slice(8)) : 20),null,2));
  } catch (error) {
    console.error(error instanceof SyntaxError ? "Invalid graph JSON" : error.message);
    process.exitCode = 1;
  }
}
module.exports = {query};
