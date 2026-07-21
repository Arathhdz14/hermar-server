/* ============================================================
   HERMAR — Motor de ruteo (Dijkstra) sobre la red carretera
   ============================================================ */
'use strict';

const RISK_WEIGHT = { bajo: 1, medio: 4, alto: 14 };

function buildAdjacency(nodes, edges){
  const adj = {};
  nodes.forEach(n => { adj[n.id] = []; });
  edges.forEach(([a,b,km,min,toll,risk,casetasNames]) => {
    const casetas = buildCasetas(casetasNames, toll);
    const edgeAB = { to:b, km, min, toll, risk, casetas };
    const edgeBA = { to:a, km, min, toll, risk, casetas };
    adj[a].push(edgeAB);
    adj[b].push(edgeBA);
  });
  return adj;
}

function buildCasetas(names, totalToll){
  if(totalToll <= 0) return [];
  if(!names || !names.length){
    return [{ nombre: 'Caseta', costo: totalToll }];
  }
  const base = Math.floor(totalToll / names.length);
  const resto = totalToll - base * names.length;
  return names.map((n, i) => ({ nombre: n, costo: base + (i === names.length - 1 ? resto : 0) }));
}

/**
 * criterio: 'costo' | 'tiempo' | 'distancia' | 'riesgo'
 */
function dijkstra(adj, origen, destino, criterio){
  const dist = {}, prev = {}, prevEdge = {}, visited = new Set();
  Object.keys(adj).forEach(id => { dist[id] = Infinity; });
  dist[origen] = 0;
  const pq = new Set(Object.keys(adj));

  function edgeWeight(edge){
    switch(criterio){
      case 'tiempo': return edge.min;
      case 'distancia': return edge.km;
      case 'riesgo': return edge.km * RISK_WEIGHT[edge.risk];
      case 'costo':
      default: return edge.toll + edge.km * 3.2; // costo de caseta + estimado de diésel por km
    }
  }

  while(pq.size){
    let u = null, best = Infinity;
    for(const id of pq){ if(dist[id] < best){ best = dist[id]; u = id; } }
    if(u === null) break;
    pq.delete(u);
    if(u === destino) break;
    if(visited.has(u)) continue;
    visited.add(u);

    (adj[u] || []).forEach(edge => {
      if(visited.has(edge.to)) return;
      const w = edgeWeight(edge);
      const nd = dist[u] + w;
      if(nd < dist[edge.to]){
        dist[edge.to] = nd;
        prev[edge.to] = u;
        prevEdge[edge.to] = edge;
      }
    });
  }

  if(dist[destino] === Infinity) return null;

  const pathNodes = [destino];
  const pathEdges = [];
  let cur = destino;
  while(cur !== origen){
    pathEdges.unshift(prevEdge[cur]);
    cur = prev[cur];
    pathNodes.unshift(cur);
  }

  return summarizeRoute(pathNodes, pathEdges);
}

function summarizeRoute(pathNodes, pathEdges){
  const totalKm = pathEdges.reduce((s,e)=>s+e.km, 0);
  const totalMin = pathEdges.reduce((s,e)=>s+e.min, 0);
  const totalToll = pathEdges.reduce((s,e)=>s+e.toll, 0);
  const riskCounts = { bajo:0, medio:0, alto:0 };
  pathEdges.forEach(e => { riskCounts[e.risk] += e.km; });
  let riskLevel = 'bajo';
  if(riskCounts.alto > 0) riskLevel = riskCounts.alto >= totalKm*0.15 ? 'alto' : 'medio';
  else if(riskCounts.medio > totalKm*0.35) riskLevel = 'medio';

  const casetas = [];
  pathEdges.forEach(e => e.casetas.forEach(c => casetas.push(c)));

  return { pathNodes, pathEdges, totalKm, totalMin, totalToll, riskCounts, riskLevel, casetas };
}

/**
 * Calcula las 4 variantes de ruta (menor costo, menor tiempo, menor distancia, evitar riesgo)
 * entre origen y destino, usando el mismo grafo.
 */
function computeAllRoutes(nodes, edges, origenId, destinoId){
  const adj = buildAdjacency(nodes, edges);
  const criterios = ['costo','tiempo','distancia','riesgo'];
  const out = {};
  criterios.forEach(c => { out[c] = dijkstra(adj, origenId, destinoId, c); });
  return out;
}

function scoreRoute(route, criterio){
  switch(criterio){
    case 'tiempo': return route.totalMin;
    case 'distancia': return route.totalKm;
    case 'riesgo': return route.riskCounts.alto * 1000 + route.riskCounts.medio * 50 + route.totalKm;
    case 'costo':
    default: return route.totalToll + route.totalKm * 3.2;
  }
}

/**
 * Encuentra hasta k caminos físicamente DISTINTOS (no solo el mismo recalculado)
 * entre origen y destino para un criterio dado. Usa una técnica de "remoción de
 * arista": toma la mejor ruta, y por cada tramo de esa ruta prueba a quitarlo del
 * grafo y recalcula Dijkstra — cualquier resultado que sea un camino distinto se
 * guarda como candidato. Al final se ordenan los candidatos por el mismo criterio
 * y se devuelven los mejores k (incluyendo la ruta óptima original en la posición 0).
 */
function findAlternateRoutes(nodes, edges, origenId, destinoId, criterio, k){
  k = k || 3;
  const adjBase = buildAdjacency(nodes, edges);
  const best = dijkstra(adjBase, origenId, destinoId, criterio);
  if(!best) return [];

  const results = [best];
  const seenKeys = new Set([best.pathNodes.join('>')]);
  const candidates = [];

  for(let i=0; i<best.pathEdges.length; i++){
    const a = best.pathNodes[i], b = best.pathNodes[i+1];
    const adjClone = buildAdjacency(nodes, edges);
    adjClone[a] = adjClone[a].filter(e => e.to !== b);
    adjClone[b] = adjClone[b].filter(e => e.to !== a);
    const alt = dijkstra(adjClone, origenId, destinoId, criterio);
    if(alt){
      const key = alt.pathNodes.join('>');
      if(!seenKeys.has(key)){
        seenKeys.add(key);
        candidates.push(alt);
      }
    }
  }

  candidates.sort((a,b) => scoreRoute(a, criterio) - scoreRoute(b, criterio));
  results.push(...candidates.slice(0, k - 1));
  return results;
}

/**
 * Plan de combustible: dado el km total y el perfil de la unidad, sugiere
 * paradas de reabastecimiento según autonomía de tanque (con margen de seguridad del 15%).
 */
function planCombustible(pathNodes, pathEdges, profile){
  const autonomiaKm = profile.tankLiters * profile.kmPerLiter * 0.85; // margen de seguridad
  const paradas = [];
  let acumulado = 0;
  let acumuladoDesdeParada = 0;
  for(let i=0;i<pathEdges.length;i++){
    acumulado += pathEdges[i].km;
    acumuladoDesdeParada += pathEdges[i].km;
    if(acumuladoDesdeParada >= autonomiaKm * 0.75 && i < pathEdges.length - 1){
      const nodeName = pathNodes[i+1];
      paradas.push({ enNodo: nodeName, kmRecorrido: Math.round(acumulado) });
      acumuladoDesdeParada = 0;
    }
  }
  const litrosTotales = Math.round((pathEdges.reduce((s,e)=>s+e.km,0)) / profile.kmPerLiter);
  return { autonomiaKm: Math.round(autonomiaKm), paradas, litrosTotales, fuelType: profile.fuelType };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { buildAdjacency, dijkstra, computeAllRoutes, findAlternateRoutes, scoreRoute, planCombustible, RISK_WEIGHT };
}
