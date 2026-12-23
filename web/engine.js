"use strict";

// Pure read-only indexes over graph.json. Also usable by Node without a DOM.
function createEngine(graph) {
  const nodes = new Map(graph.nodes.map(n => [n.id,n]));
  const outgoing = new Map(), incoming = new Map();
  const byKind = kind => graph.nodes.filter(n => n.kind === kind);
  const signals = byKind("signal"), sessions = byKind("session"), concepts = byKind("concept");
  const categories = byKind("category");
  const add = (map, id, item) => {
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(item);
  };
  for (const edge of graph.edges) {
    add(outgoing,edge.source,edge);
    add(incoming,edge.target,edge);
  }
  const get = id => nodes.get(id);
  const edges = (index,id,kind) => (index.get(id) || []).filter(e=>!kind || e.kind===kind);
  const from = (id,kind) => edges(outgoing,id,kind);
  const to = (id,kind) => edges(incoming,id,kind);
  const mentions = id => to(id, "contains");
  const members = id => to(id, "belongs_to");
  const bindings = id => get(id).kind === "concept" ? mentions(id) : members(id);
  const terms = id => from(id,"contains").sort((a,b)=>b.weight-a.weight);
  const fields = id => from(id,"belongs_to");
  const affinity = (sid,cid) => from(cid,"relevant_to").filter(e=>e.signalId===sid);

  function related(id) {
    const matches = new Map();
    for (const edge of [...terms(id), ...fields(id)]) {
      for (const other of bindings(edge.target)) {
        if (id === other.source) continue;
        if (!matches.has(other.source)) matches.set(other.source,{id:other.source,shared:[],concepts:0});
        const result = matches.get(other.source);
        result.shared.push({edge,other});
        if (edge.kind === "contains") result.concepts++;
      }
    }
    return Array.from(matches.values()).sort((a,b)=> b.concepts-a.concepts || b.shared.length-a.shared.length ||
      b.shared[0].other.weight-a.shared[0].other.weight);
  }

  const fold = text => text.normalize("NFKC").toLowerCase().trim();
  const index = graph.nodes.map(n => ({
    node:n, names:[n.label,...(n.aliases||[])].map(fold),
    more:fold([n.id,n.summary,...(n.types||[])].join(" ").replaceAll("_"," "))
  }));
  function search(query,kind) {
    const q = fold(query);
    const rows = [];
    for (const {node,names,more} of index) {
      if (kind && node.kind!==kind) continue;
      const score = names.includes(q) || node.id===q ? 4 : names.some(v=>v.startsWith(q)) ? 3 :
        names.some(v=>v.includes(q)) ? 2 : more.includes(q) ? 1 : 0;
      if (score) rows.push({node,score});
    }
    return rows.sort((a,b)=>b.score-a.score).map(r=>r.node);
  }

  // The input gives a session-level estimate and an unweighted set of concepts.
  // Treat each distinct match as explicit interest, independent of the estimate.
  function preset(id) {
    const suggestion = to(id,"suggests")[0];
    return {
      id, source:suggestion.source, estimate:suggestion.weight,
      interests:new Map(from(id,"interested_in").map(e=>[e.target,e.weight])),
      categories:new Map(fields(suggestion.source).map(e=>[e.target,e.weight]))
    };
  }
  const coefficients = {signal:0.35,category:0.20,session:0.30,distinctiveness:0.15};
  function rank({interests,categories}, config=coefficients) {
    const total = map => [...map.values()].reduce((a,b)=>a+b,0);
    const mass = total(interests), context = total(categories);
    if (!mass) return [];
    const matches = new Map();
    for (const [cid,interest] of interests) {
      if (!interest) continue;
      for (const edge of mentions(cid)) {
        const a = affinity(edge.source,cid);
        const category = context ? a.reduce((sum,e)=>sum+(categories.get(e.target)||0)*e.weight,0)/context : 0;
        const score = config.signal*edge.weight + config.category*category +
          config.session*interest + config.distinctiveness*edge.globalDistinctiveness;
        add(matches,edge.source,{edge,interest,category,score,contribution:score*interest/mass});
      }
    }
    return [...matches].map(([id,parts])=>({
      id,parts,score:parts.reduce((sum,p)=>sum+p.contribution,0)
    })).sort((a,b)=>b.score-a.score || a.id.localeCompare(b.id));
  }
  return {get,from,to,signals,concepts,categories,sessions,terms,fields,bindings,affinity,
    related,search,preset,rank,coefficients};
}
if (typeof module !== "undefined") module.exports = {createEngine};
