/* ============================================================
   HERMAR DESPACHO — app.js
   ============================================================ */
'use strict';

/* ============================================================
   CONFIGURACIÓN DE LA EMPRESA — edita esto UNA SOLA VEZ al desplegar,
   antes de subir la carpeta a tu hosting. No se configura por persona:
   todo el equipo de despacho comparte el mismo portal y los mismos datos.
   ============================================================ */
const HERMAR_SERVER_URL = ''; // ej. 'https://hermar-server.onrender.com'  (sin '/' al final)
const HERMAR_GOOGLE_MAPS_API_KEY = 'AIzaSyCfBy5v4J7kSzHkdIndOv-pHfsNtE-A5b8'; // API Key de Google Cloud con Places API + Directions API habilitadas

/* -------- Directorio de teléfonos de operadores --------
   Edita este objeto agregando "Nombre exacto del operador": "10 dígitos"
   Se usa para el botón "📞 Llamar" del panel de emergencias en vivo. */
const OPERADOR_TELS = {
  'Miguel Campero': '',
  'Victor Morales': '',
  'Aaron Lopez': '',
  'Christian Padilla': '',
  'Brandon Campero': '',
  'Carlos Venegas': '',
};

function getServerUrl(){ return HERMAR_SERVER_URL.replace(/\/$/,''); }
function getGmapsKey(){ return HERMAR_GOOGLE_MAPS_API_KEY; }

/* Operadores y unidades ahora viven en el servidor (data/db.json) — se
   comparten entre todas las computadoras del equipo de despacho. Estas
   listas son solo un respaldo local por si el servidor aún no está
   configurado o no responde; en cuanto carga el servidor, se reemplazan. */
let OPERADORES = ['Miguel Campero','Victor Morales','Aaron Lopez','Christian Padilla','Brandon Campero','Carlos Venegas'];
let UNIDADES = [
  {u:'01 · Ram 4000', p:'06BF3P'},
  {u:'02 · S10 Gris', p:'PR2038B'},
  {u:'03 · S10 Blanca', p:'RA-700-1B'},
  {u:'04 · Saveiro', p:'PU-1715-B'},
  {u:'05 · Partner', p:'RK-8846-B'},
  {u:'06 · Tornado', p:'PJ-0295-B'},
];

/* ---------- Toast ---------- */
function toast(msg, kind){
  const wrap = document.getElementById('toast-wrap');
  const el = document.createElement('div');
  el.className = 'toast' + (kind?(' '+kind):'');
  el.textContent = msg;
  wrap.appendChild(el);
  requestAnimationFrame(()=>el.classList.add('show'));
  setTimeout(()=>{ el.classList.remove('show'); setTimeout(()=>el.remove(),300); }, 3200);
}

/* ---------- Nav ---------- */
function showView(name){
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.getElementById('view-'+name).classList.add('active');
  document.querySelectorAll('#sideNav button').forEach(b=>b.classList.toggle('active', b.dataset.view===name));
  document.getElementById('mobileNav').value = name;
  if(name === 'guardadas') renderRutasGuardadas();
  if(name === 'ajustes'){ renderCfgStatus(); loadOperadoresUnidades(); }
}
document.querySelectorAll('#sideNav button').forEach(b=>b.addEventListener('click', ()=>showView(b.dataset.view)));
document.getElementById('mobileNav').addEventListener('change', (e)=>showView(e.target.value));

/* ---------- Server helpers ---------- */
async function apiGet(path){
  const base = getServerUrl();
  if(!base) throw new Error('no-server');
  const res = await fetch(base + path);
  if(!res.ok) throw new Error('http-'+res.status);
  return res.json();
}
async function apiPost(path, body){
  const base = getServerUrl();
  if(!base) throw new Error('no-server');
  const res = await fetch(base + path, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body||{})});
  if(!res.ok) throw new Error('http-'+res.status);
  return res.json().catch(()=>({}));
}
async function pingServer(){
  const base = getServerUrl();
  const dots = [document.getElementById('connDot'), document.getElementById('connDotMobile')];
  if(!base){ dots.forEach(d=>d&&d.classList.add('off')); return; }
  try{ const r = await fetch(base + '/api/alertas'); dots.forEach(d=>d&&d.classList.toggle('off', !r.ok)); }
  catch(e){ dots.forEach(d=>d&&d.classList.add('off')); }
}

/* ============================================================
   PLANEADOR DE RUTAS
   ============================================================ */
function fillPlaneadorSelectors(){
  document.getElementById('p_operador').innerHTML = OPERADORES.map(o=>`<option value="${o}">${o}</option>`).join('')
    + `<option value="__externo__">➕ Externo (escribir nombre)</option>`;
  document.getElementById('p_unidad').innerHTML = UNIDADES.map(u=>`<option value="${u.u}">${u.u}</option>`).join('')
    + `<option value="__rentada__">🔁 Rentada (escribir unidad y placas)</option>`;
  updatePlacas();
  toggleOperadorExterno();
  toggleUnidadRentada();

  const cityOptions = HERMAR_NODES.slice().sort((a,b)=>a.name.localeCompare(b.name))
    .map(n=>`<option value="${n.id}">${n.name} — ${n.state}</option>`).join('');
  document.getElementById('p_origen').innerHTML = cityOptions;
  document.getElementById('p_destino').innerHTML = cityOptions;
  document.getElementById('p_destino').selectedIndex = 1;

  document.getElementById('f_perfilUnidad').innerHTML = Object.keys(HERMAR_FUEL_PROFILES)
    .map(k=>`<option>${k}</option>`).join('');
}
function updatePlacas(){
  const uName = document.getElementById('p_unidad').value;
  const found = UNIDADES.find(x=>x.u===uName);
  document.getElementById('p_placas').value = found ? found.p : '';
}
function toggleOperadorExterno(){
  const isExterno = document.getElementById('p_operador').value === '__externo__';
  document.getElementById('wrap_p_operador_externo').style.display = isExterno ? '' : 'none';
}
function toggleUnidadRentada(){
  const isRentada = document.getElementById('p_unidad').value === '__rentada__';
  document.getElementById('field_p_placas_normal').style.display = isRentada ? 'none' : '';
  document.getElementById('wrap_p_unidad_rentada').style.display = isRentada ? '' : 'none';
}
// Devuelve el operador a usar (el del select, o el escrito a mano si es externo)
function getOperadorActualDespacho(){
  const sel = document.getElementById('p_operador').value;
  if(sel === '__externo__') return document.getElementById('p_operador_externo').value.trim();
  return sel;
}
// Devuelve la unidad a usar (la del select, o la escrita a mano si es rentada)
function getUnidadActualDespacho(){
  const sel = document.getElementById('p_unidad').value;
  if(sel === '__rentada__') return document.getElementById('p_unidad_rentada_nombre').value.trim();
  return sel;
}
// Devuelve las placas a usar (las de catálogo, o las escritas a mano si es rentada)
function getPlacasActualDespacho(){
  const sel = document.getElementById('p_unidad').value;
  if(sel === '__rentada__') return document.getElementById('p_unidad_rentada_placas').value.trim();
  return document.getElementById('p_placas').value;
}
document.getElementById('p_operador').addEventListener('change', toggleOperadorExterno);
document.getElementById('p_unidad').addEventListener('change', updatePlacas);
document.getElementById('p_unidad').addEventListener('change', toggleUnidadRentada);

/* ============================================================
   AUTOCOMPLETADO DE DIRECCIONES (Google Maps Places — gmp-place-autocomplete)
   Se activa solo si hay una API Key configurada en Ajustes. Si no hay
   llave, o si falla la carga / la llave es inválida, los campos de
   dirección siguen siendo texto libre como antes (no rompe nada).
   ============================================================ */
let gmapsAutocompleteEls = { origen: null, destino: null };

function loadGoogleMapsAutocomplete(){
  const key = getGmapsKey();
  if(!key) return;
  if(window.google && window.google.maps){ initPlaceAutocompletes(); return; }
  const script = document.createElement('script');
  script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places&v=beta&loading=async&language=es&region=MX`;
  script.async = true;
  script.onload = () => initPlaceAutocompletes();
  script.onerror = () => toast('No se pudo cargar Google Maps — revisa la API Key en Ajustes', 'err');
  document.head.appendChild(script);
}

async function initPlaceAutocompletes(){
  try{
    await google.maps.importLibrary('places');
    setupAutocomplete('p_origen_dir', 'p_origen_dir_gmp', 'gmapsHintOrigen');
    setupAutocomplete('p_destino_dir', 'p_destino_dir_gmp', 'gmapsHintDestino');
    biasAutocompleteToCity(gmapsAutocompleteEls.origen, document.getElementById('p_origen').value);
    biasAutocompleteToCity(gmapsAutocompleteEls.destino, document.getElementById('p_destino').value);
  }catch(e){
    console.warn('No se pudo inicializar el autocompletado de direcciones de Google Maps', e);
    toast('Google Maps no pudo inicializar el autocompletado — revisa la API Key', 'err');
  }
}

function setupAutocomplete(inputId, containerId, hintId){
  const container = document.getElementById(containerId);
  const plainInput = document.getElementById(inputId);
  if(!container || container.childElementCount) return; // ya está inicializado

  const el = document.createElement('gmp-place-autocomplete');
  el.setAttribute('requested-region', 'MX');
  el.setAttribute('requested-language', 'es');
  el.setAttribute('included-region-codes', 'mx');
  el.placeholder = plainInput.placeholder;
  if(plainInput.value) el.value = plainInput.value;

  el.addEventListener('gmp-select', async (evt)=>{
    try{
      const place = evt.placePrediction.toPlace();
      await place.fetchFields({ fields: ['formattedAddress', 'location', 'displayName'] });
      plainInput.value = place.formattedAddress || place.displayName || '';
      if(place.location){
        plainInput.dataset.lat = place.location.lat();
        plainInput.dataset.lng = place.location.lng();
      }
    }catch(err){
      toast('No se pudieron obtener los detalles de esa dirección', 'err');
    }
  });
  el.addEventListener('gmp-requesterror', ()=>{
    toast('Google Maps rechazó la API Key — revisa que esté bien copiada y con la Places API habilitada', 'err');
    container.style.display = 'none';
    plainInput.style.display = '';
    document.getElementById(hintId).style.display = 'none';
  });

  container.appendChild(el);
  container.style.display = '';
  plainInput.style.display = 'none';
  document.getElementById(hintId).style.display = '';

  if(inputId === 'p_origen_dir') gmapsAutocompleteEls.origen = el;
  if(inputId === 'p_destino_dir') gmapsAutocompleteEls.destino = el;
}

function biasAutocompleteToCity(el, cityId){
  if(!el || !window.google || !window.google.maps) return;
  const city = HERMAR_NODES.find(n=>n.id===cityId);
  if(!city) return;
  try{
    el.locationBias = new google.maps.Circle({ center: { lat: city.lat, lng: city.lng }, radius: 30000 });
  }catch(e){ /* si el core de maps aún no expone Circle, se ignora silenciosamente */ }
}
document.getElementById('p_origen').addEventListener('change', (e)=> biasAutocompleteToCity(gmapsAutocompleteEls.origen, e.target.value));
document.getElementById('p_destino').addEventListener('change', (e)=> biasAutocompleteToCity(gmapsAutocompleteEls.destino, e.target.value));

let currentRoutes = null;   // resultado de computeAllRoutes
let currentCriterio = 'costo';
let currentPathDetail = null;
let currentOrigenId = null, currentDestinoId = null;
let currentAlternates = []; // rutas físicamente distintas para el criterio activo

document.querySelectorAll('#criterioGrid .route-opt').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    document.querySelectorAll('#criterioGrid .route-opt').forEach(b=>b.classList.remove('sel'));
    btn.classList.add('sel');
    currentCriterio = btn.dataset.c;
    if(currentRoutes){ selectRoute(currentCriterio); renderRutasAlternas(); }
  });
});

document.getElementById('btnCalcularRuta').addEventListener('click', ()=>{
  const origen = document.getElementById('p_origen').value;
  const destino = document.getElementById('p_destino').value;
  if(origen === destino){ toast('Origen y destino no pueden ser iguales', 'err'); return; }
  currentOrigenId = origen; currentDestinoId = destino;
  currentRoutes = computeAllRoutes(HERMAR_NODES, HERMAR_EDGES, origen, destino);
  if(!Object.values(currentRoutes).some(Boolean)){
    toast('No se encontró una ruta entre esas ciudades en la red disponible', 'err');
    document.getElementById('resultadoRuta').style.display = 'none';
    return;
  }
  renderComparativa();
  selectRoute(currentCriterio);
  renderRutasAlternas();
  document.getElementById('resultadoRuta').style.display = 'block';
  document.getElementById('resultadoRuta').scrollIntoView({behavior:'smooth', block:'start'});
});

const CRITERIO_LABELS = {
  costo:{icon:'💰', label:'Menor costo'}, tiempo:{icon:'⏱️', label:'Menor tiempo'},
  distancia:{icon:'📏', label:'Menor distancia'}, riesgo:{icon:'🛡️', label:'Evitar riesgo'},
};
function renderComparativa(){
  const wrap = document.getElementById('comparativaRutas');
  wrap.innerHTML = '';
  Object.entries(currentRoutes).forEach(([crit, r])=>{
    const div = document.createElement('div');
    div.className = 'route-opt' + (crit===currentCriterio?' sel':'');
    if(!r){
      div.innerHTML = `<div class="ro-title">${CRITERIO_LABELS[crit].icon} ${CRITERIO_LABELS[crit].label}</div><div class="ro-row">Sin ruta disponible</div>`;
    } else {
      div.innerHTML = `
        <div class="ro-title">${CRITERIO_LABELS[crit].icon} ${CRITERIO_LABELS[crit].label}</div>
        <div class="ro-row">Km<b>${Math.round(r.totalKm)}</b></div>
        <div class="ro-row">Tiempo<b>${fmtMin(r.totalMin)}</b></div>
        <div class="ro-row">Casetas<b>$${r.totalToll.toLocaleString('es-MX')}</b></div>
        <div class="ro-row">Riesgo<b style="text-transform:capitalize;">${r.riskLevel}</b></div>`;
    }
    div.addEventListener('click', ()=>{
      currentCriterio = crit;
      document.querySelectorAll('#criterioGrid .route-opt').forEach(b=>b.classList.toggle('sel', b.dataset.c===crit));
      selectRoute(crit);
    });
    wrap.appendChild(div);
  });
}
function fmtMin(min){
  const h = Math.floor(min/60), m = Math.round(min%60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

function getTripMultiplier(){
  return document.getElementById('p_tipo').value === 'Redondo' ? 2 : 1;
}
function isRedondo(){
  return document.getElementById('p_tipo').value === 'Redondo';
}

function selectRoute(criterio){
  const r = currentRoutes[criterio];
  document.querySelectorAll('#comparativaRutas .route-opt').forEach((el,i)=>{
    el.classList.toggle('sel', Object.keys(currentRoutes)[i] === criterio);
  });
  if(!r){ toast('Esa variante no tiene ruta disponible, se mantiene la anterior', 'err'); return; }
  renderRouteDetails(r);
}
document.getElementById('p_tipo').addEventListener('change', ()=>{ if(currentPathDetail) renderRouteDetails(currentPathDetail); });

function renderRouteDetails(r){
  currentPathDetail = r;

  const redondo = isRedondo();
  document.getElementById('tipoViajeBadgeInline').innerHTML = redondo
    ? '<span class="badge amber">🔁 Viaje redondo</span>' : '<span class="badge gray">➡️ Viaje sencillo</span>';

  document.getElementById('r_km').textContent = Math.round(r.totalKm);
  document.getElementById('r_tiempo').textContent = fmtMin(r.totalMin);
  document.getElementById('r_costo').textContent = '$' + r.totalToll.toLocaleString('es-MX');

  document.getElementById('rowIdaVuelta').style.display = redondo ? '' : 'none';
  if(redondo){
    document.getElementById('r_km_rv').textContent = Math.round(r.totalKm * 2);
    document.getElementById('r_tiempo_rv').textContent = fmtMin(r.totalMin * 2);
    document.getElementById('r_costo_rv').textContent = '$' + (r.totalToll * 2).toLocaleString('es-MX');
  }

  const riskCls = r.riskLevel === 'alto' ? 'red' : (r.riskLevel === 'medio' ? 'amber' : 'green');
  document.getElementById('r_riesgoBadge').innerHTML =
    `<span class="badge ${riskCls}"><span class="dot"></span>Riesgo ${r.riskLevel} — ${Math.round(r.riskCounts.alto)} km en tramos de alto riesgo</span>`;

  const tbody = document.querySelector('#tablaCasetas tbody');
  tbody.innerHTML = '';
  r.pathEdges.forEach((edge, i)=>{
    const tramoName = `${nodeName(r.pathNodes[i])} → ${nodeName(r.pathNodes[i+1])}`;
    if(!edge.casetas.length){
      tbody.innerHTML += `<tr><td>${tramoName}</td><td colspan="2" style="color:var(--text-faint);">Libre de peaje</td></tr>`;
    } else {
      edge.casetas.forEach((c,ci)=>{
        tbody.innerHTML += `<tr><td>${ci===0?tramoName:''}</td><td>${c.nombre}</td><td>$${c.costo.toLocaleString('es-MX')}</td></tr>`;
      });
    }
  });

  renderMapaSvg(r);
  renderMapaEmbed(r);
  renderFuelPlan(r);
  computeRentabilidad();
  renderTraficoCard(r);
}

/* ---------- Rutas alternas (caminos físicamente distintos para el mismo criterio) ---------- */
function renderRutasAlternas(){
  const box = document.getElementById('rutasAlternasBox');
  if(!currentOrigenId || !currentDestinoId){ return; }
  currentAlternates = findAlternateRoutes(HERMAR_NODES, HERMAR_EDGES, currentOrigenId, currentDestinoId, currentCriterio, 3);
  const extras = currentAlternates.slice(1); // el índice 0 es igual al que ya se muestra arriba

  if(!extras.length){
    box.innerHTML = `<p class="hint">Para este origen/destino no encontramos otro camino razonablemente distinto — la red disponible solo tiene esta vía principal.</p>`;
    return;
  }
  box.innerHTML = extras.map((r, i)=>{
    const riskCls = r.riskLevel === 'alto' ? 'red' : (r.riskLevel === 'medio' ? 'amber' : 'green');
    return `<div class="alert-item">
      <div class="arow">
        <div>
          <div class="atype">Vía ${r.pathNodes.slice(1,-1).map(nodeName).join(', ') || '(ruta directa)'}</div>
          <div class="ameta">${Math.round(r.totalKm)} km · ${fmtMin(r.totalMin)} · $${r.totalToll.toLocaleString('es-MX')} casetas</div>
        </div>
        <span class="badge ${riskCls}">${r.riskLevel}</span>
      </div>
      <div class="btn-row">
        <button class="btn btn-outline" onclick="usarRutaAlterna(${i})" style="width:auto;flex:0 0 auto;">Usar esta ruta</button>
      </div>
    </div>`;
  }).join('');
}
window.usarRutaAlterna = function(extraIndex){
  const r = currentAlternates.slice(1)[extraIndex];
  if(!r) return;
  renderRouteDetails(r);
  toast('Ruta alterna seleccionada', 'ok');
  document.getElementById('cardTrafico').scrollIntoView({behavior:'smooth', block:'start'});
};

function nodeName(id){ const n = HERMAR_NODES.find(x=>x.id===id); return n?n.name:id; }
function nodeById(id){ return HERMAR_NODES.find(x=>x.id===id); }

/* ---------- Mapa esquemático SVG ---------- */
function renderMapaSvg(r){
  const svg = document.getElementById('mapaSvg');
  const pts = r.pathNodes.map(id=>nodeById(id));
  const lats = pts.map(p=>p.lat), lngs = pts.map(p=>p.lng);
  const minLat=Math.min(...lats), maxLat=Math.max(...lats), minLng=Math.min(...lngs), maxLng=Math.max(...lngs);
  const padX=60, padY=40, W=600, H=400;
  function proj(p){
    const x = maxLng===minLng ? W/2 : padX + (p.lng-minLng)/(maxLng-minLng) * (W-2*padX);
    const y = maxLat===minLat ? H/2 : (H-padY) - (p.lat-minLat)/(maxLat-minLat) * (H-2*padY);
    return {x,y};
  }
  const coords = pts.map(proj);
  let path = `M ${coords[0].x} ${coords[0].y} ` + coords.slice(1).map(c=>`L ${c.x} ${c.y}`).join(' ');

  let svgContent = `
    <rect x="0" y="0" width="${W}" height="${H}" fill="#0f1013"/>
    <path d="${path}" fill="none" stroke="#FFC53D" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  `;
  r.pathEdges.forEach((edge,i)=>{
    if(edge.risk === 'alto'){
      const a = coords[i], b = coords[i+1];
      svgContent += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#E5484D" stroke-width="5" stroke-linecap="round" opacity="0.85"/>`;
    }
  });
  coords.forEach((c,i)=>{
    const isEnd = i===0 || i===coords.length-1;
    svgContent += `<circle cx="${c.x}" cy="${c.y}" r="${isEnd?7:4.5}" fill="${isEnd?'#4CAF6D':'#F2F2F0'}" stroke="#0f1013" stroke-width="2"/>`;
    svgContent += `<text x="${c.x}" y="${c.y - (isEnd?14:10)}" fill="#9A9BA3" font-size="11" font-family="Inter,sans-serif" text-anchor="middle">${pts[i].name}</text>`;
  });
  svg.innerHTML = svgContent;
}

/* ---------- Google Maps embed + links ---------- */
function renderMapaEmbed(r){
  const pts = r.pathNodes.map(nodeById);
  const o = pts[0], d = pts[pts.length - 1];
  const middleStops = pts.slice(1, -1);

  // Botón "Google Maps" (abre la app/sitio real) — con las paradas intermedias de la ruta calculada
  const waypointsLatLng = middleStops.map(p => `${p.lat},${p.lng}`).join('|');
  document.getElementById('linkGmaps').href = `https://www.google.com/maps/dir/?api=1&origin=${o.lat},${o.lng}&destination=${d.lat},${d.lng}` +
    (waypointsLatLng ? `&waypoints=${encodeURIComponent(waypointsLatLng)}` : '') + `&travelmode=driving`;
  document.getElementById('linkGmapCasetas').href = `https://app.sct.gob.mx/sibuac_internet/ControllerUI?action=cmdEscogeRuta`;

  if(getGmapsKey() && window.google && window.google.maps){
    renderLiveTrafficMap(r);
  } else {
    document.getElementById('mapaEmbedJS').style.display = 'none';
    const iframe = document.getElementById('mapaEmbed');
    iframe.style.display = '';
    // Mapa de respaldo (gratis, sin API Key): también se hace pasar por las mismas ciudades
    // intermedias que calculó el planeador, encadenando paradas con "+to:".
    const oq = encodeURIComponent(o.name + ', ' + o.state);
    const dq = encodeURIComponent(d.name + ', ' + d.state);
    const middleQ = middleStops.map(p => encodeURIComponent(p.name + ', ' + p.state));
    const daddrChain = [...middleQ, dq].join('+to:');
    iframe.src = `https://maps.google.com/maps?saddr=${oq}&daddr=${daddrChain}&output=embed`;
  }
}

/* Estilo oscuro para el mapa en vivo, acorde al tema de la app */
const MAP_DARK_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#1D1E23' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1D1E23' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#9A9BA3' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ color: '#33343B' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#25262C' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3a3b42' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#FFC53D' }, { weight: 0.6 }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0f1013' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
];

/* Mapa en vivo con capa de tráfico real de Google (google.maps.TrafficLayer) —
   se activa solo si hay API Key configurada; si no, se usa el iframe de respaldo. */
let liveMapInstance = null, liveMapTrafficLayer = null, liveMapDirectionsRenderer = null;
async function renderLiveTrafficMap(route){
  try{
    await google.maps.importLibrary('maps');
    await google.maps.importLibrary('routes');
    document.getElementById('mapaEmbed').style.display = 'none';
    const container = document.getElementById('mapaEmbedJS');
    container.style.display = '';

    if(!liveMapInstance){
      liveMapInstance = new google.maps.Map(container, {
        center: { lat: 23.6, lng: -102.5 }, zoom: 5,
        disableDefaultUI: true, zoomControl: true, styles: MAP_DARK_STYLE,
      });
      liveMapTrafficLayer = new google.maps.TrafficLayer();
      liveMapTrafficLayer.setMap(liveMapInstance);
      liveMapDirectionsRenderer = new google.maps.DirectionsRenderer({
        suppressMarkers: false, polylineOptions: { strokeColor: '#FFC53D', strokeWeight: 4 },
      });
      liveMapDirectionsRenderer.setMap(liveMapInstance);
    }

    const pts = route.pathNodes.map(nodeById);
    const origin = { lat: pts[0].lat, lng: pts[0].lng };
    const destination = { lat: pts[pts.length-1].lat, lng: pts[pts.length-1].lng };
    const waypoints = pts.slice(1, -1).map(p => ({ location: { lat: p.lat, lng: p.lng }, stopover: false }));
    const directionsService = new google.maps.DirectionsService();
    const result = await directionsService.route({ origin, destination, waypoints, travelMode: google.maps.TravelMode.DRIVING });
    liveMapDirectionsRenderer.setDirections(result);
  }catch(e){
    console.warn('No se pudo cargar el mapa en vivo con tráfico — usando el mapa de respaldo', e);
    document.getElementById('mapaEmbedJS').style.display = 'none';
    document.getElementById('mapaEmbed').style.display = '';
  }
}

/* ============================================================
   TRÁFICO EN TIEMPO REAL Y CONFIABILIDAD DE LA RUTA
   - ETA con tráfico actual: Google Directions API (dato real, en vivo).
   - Reportes cercanos: cruza los reportes de operadores (Alertas de ruta)
     de las últimas 24h contra el trazo de la ruta calculada.
   No existe una fuente pública/gratuita de accidentes y cierres a nivel
   nacional para México — esta combinación (tráfico real de Google +
   reportes de tu propia flota) es la señal "en vivo" más honesta y
   confiable que se puede construir sin contratar un proveedor de datos
   de tráfico especializado (ej. HERE o TomTom, de paga).
   ============================================================ */
async function fetchTrafficETA(route){
  if(!getGmapsKey() || !window.google || !window.google.maps) return null;
  try{
    await google.maps.importLibrary('routes');
    const pts = route.pathNodes.map(nodeById);
    const origin = { lat: pts[0].lat, lng: pts[0].lng };
    const destination = { lat: pts[pts.length-1].lat, lng: pts[pts.length-1].lng };
    const waypoints = pts.slice(1, -1).map(p => ({ location: { lat: p.lat, lng: p.lng }, stopover: false }));
    const directionsService = new google.maps.DirectionsService();
    const result = await directionsService.route({
      origin, destination, waypoints, travelMode: google.maps.TravelMode.DRIVING,
      drivingOptions: { departureTime: new Date(), trafficModel: google.maps.TrafficModel.BEST_GUESS },
    });
    const legs = result.routes[0].legs;
    const trafficSec = legs.reduce((s,l)=> s + (l.duration_in_traffic ? l.duration_in_traffic.value : l.duration.value), 0);
    const normalSec = legs.reduce((s,l)=> s + l.duration.value, 0);
    const distM = legs.reduce((s,l)=> s + l.distance.value, 0);
    return { trafficMin: trafficSec/60, normalMin: normalSec/60, km: distM/1000 };
  }catch(e){
    console.warn('No se pudo obtener el tráfico en tiempo real de Google Maps', e);
    return null;
  }
}
function haversineKmDespacho(lat1,lng1,lat2,lng2){
  const R = 6371;
  const dLat = (lat2-lat1)*Math.PI/180, dLng = (lng2-lng1)*Math.PI/180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}
function timeAgoDespacho(iso){
  const diffMin = Math.round((Date.now()-new Date(iso).getTime())/60000);
  if(diffMin < 1) return 'hace un momento';
  if(diffMin < 60) return `hace ${diffMin} min`;
  return `hace ${Math.round(diffMin/60)} h`;
}
function findAlertasCercaDeRuta(route, alertas, radiusKm=40, hoursWindow=24){
  const now = Date.now();
  const pts = route.pathNodes.map(nodeById);
  const result = [];
  alertas.forEach(a=>{
    if(!a.geo) return;
    if((now - new Date(a.fecha).getTime()) > hoursWindow*3600000) return;
    let minDist = Infinity;
    pts.forEach(p=>{ const d = haversineKmDespacho(p.lat, p.lng, a.geo.lat, a.geo.lng); if(d < minDist) minDist = d; });
    if(minDist <= radiusKm) result.push({ ...a, dist: minDist });
  });
  return result.sort((a,b)=>a.dist-b.dist);
}
async function renderTraficoCard(route){
  const statusEl = document.getElementById('traficoStatus');
  const contentEl = document.getElementById('traficoContent');
  const alertBox = document.getElementById('alertasEnRutaBox');

  if(!getGmapsKey()){
    statusEl.textContent = '';
    contentEl.innerHTML = `<p class="hint">Configura <code>HERMAR_GOOGLE_MAPS_API_KEY</code> en <code>js/app.js</code> (con la <b>Directions API</b> habilitada, además de Places) para ver aquí el tiempo real con tráfico actual de Google Maps.</p>`;
  } else {
    statusEl.textContent = 'consultando...';
    contentEl.innerHTML = `<p class="hint">Consultando tráfico en tiempo real con Google Maps...</p>`;
    const eta = await fetchTrafficETA(route);
    if(!eta){
      statusEl.textContent = '';
      contentEl.innerHTML = `<p class="hint" style="color:var(--red);">No se pudo consultar el tráfico en tiempo real. Revisa que la <b>Directions API</b> esté habilitada en tu proyecto de Google Cloud (es distinta a la Places API).</p>`;
    } else {
      const delayMin = eta.trafficMin - eta.normalMin;
      const delayTxt = delayMin > 8
        ? `<span style="color:var(--red);font-weight:700;">+${fmtMin(Math.round(delayMin))} de retraso por el tráfico de ahora</span>`
        : `<span style="color:var(--green);font-weight:700;">circulación fluida, sin retrasos relevantes</span>`;
      statusEl.textContent = 'actualizado ahora mismo';
      contentEl.innerHTML = `
        <div class="grid cols-3">
          <div class="stat-box"><div class="num">${fmtMin(Math.round(eta.trafficMin))}</div><div class="lbl">Con tráfico actual</div></div>
          <div class="stat-box"><div class="num">${fmtMin(Math.round(eta.normalMin))}</div><div class="lbl">Sin tráfico</div></div>
          <div class="stat-box"><div class="num">${Math.round(eta.km)}</div><div class="lbl">Km (ruta de Google)</div></div>
        </div>
        <p class="hint" style="margin-top:8px;">${delayTxt} — dato en vivo de Google Maps.</p>`;
    }
  }

  try{
    const alertas = await apiGet('/api/alertas');
    const list = Array.isArray(alertas) ? alertas : (alertas.items || []);
    const cercanas = findAlertasCercaDeRuta(route, list);
    alertBox.style.display = '';
    if(cercanas.length){
      alertBox.innerHTML = `<div class="badge amber" style="margin-bottom:8px;">⚠️ ${cercanas.length} reporte(s) de tus operadores cerca de esta ruta (24h)</div>` +
        cercanas.map(a=>`<div class="alert-item"><div class="arow"><span class="atype">${a.tipo}</span><span class="ameta">${timeAgoDespacho(a.fecha)} · a ~${a.dist.toFixed(0)} km de la ruta</span></div>${a.nota?`<div style="font-size:12px;color:var(--text-dim);margin-top:4px;">${a.nota}</div>`:''}</div>`).join('');
    } else {
      alertBox.innerHTML = `<div class="badge green">✅ Sin reportes de tus operadores en las últimas 24h cerca de esta ruta</div>`;
    }
  }catch(e){ alertBox.style.display = 'none'; }
}

/* ---------- Plan de combustible ---------- */
function renderFuelPlan(r){
  const perfilName = document.getElementById('f_perfilUnidad').value || Object.keys(HERMAR_FUEL_PROFILES)[0];
  const profile = HERMAR_FUEL_PROFILES[perfilName];
  const plan = planCombustible(r.pathNodes, r.pathEdges, profile);
  document.getElementById('f_litros').textContent = Math.round(plan.litrosTotales).toLocaleString('es-MX') + ' L';
  const redondo = isRedondo();
  document.getElementById('f_litros_rv_box').style.display = redondo ? '' : 'none';
  if(redondo){
    document.getElementById('f_litros_rv').textContent = Math.round(plan.litrosTotales * 2).toLocaleString('es-MX') + ' L';
  }
  document.getElementById('f_vueltaHint').style.display = redondo ? '' : 'none';
  const wrap = document.getElementById('f_paradas');
  if(!plan.paradas.length){
    wrap.innerHTML = `<p class="hint">La autonomía del tanque (~${plan.autonomiaKm} km) alcanza para todo el trayecto sin paradas obligatorias.</p>`;
  } else {
    wrap.innerHTML = plan.paradas.map((p,i)=>
      `<div class="alert-item"><div class="arow"><span class="atype">Parada ${i+1}: ${nodeName(p.enNodo)}</span><span class="ameta">km ${p.kmRecorrido}</span></div></div>`
    ).join('');
  }
  computeRentabilidad(); // combustible depende del perfil también
}
document.getElementById('f_perfilUnidad').addEventListener('change', ()=>{ if(currentPathDetail) renderFuelPlan(currentPathDetail); });

/* ---------- Rentabilidad ---------- */
function computeRentabilidad(){
  if(!currentPathDetail) return;
  const perfilName = document.getElementById('f_perfilUnidad').value || Object.keys(HERMAR_FUEL_PROFILES)[0];
  const profile = HERMAR_FUEL_PROFILES[perfilName];
  const multiplier = getTripMultiplier();
  const litros = (currentPathDetail.totalKm / profile.kmPerLiter) * multiplier;
  const precioLitro = parseFloat(document.getElementById('rt_preciolitro').value) || 0;
  const costoCombustible = litros * precioLitro;
  const casetas = currentPathDetail.totalToll * multiplier;
  const viaticos = parseFloat(document.getElementById('rt_viaticos').value) || 0;
  const hotel = parseFloat(document.getElementById('rt_hotel').value) || 0;
  const permisos = parseFloat(document.getElementById('rt_permisos').value) || 0;
  const maniobras = parseFloat(document.getElementById('rt_maniobras').value) || 0;
  const talachas = parseFloat(document.getElementById('rt_talachas').value) || 0;
  const otros = parseFloat(document.getElementById('rt_otros').value) || 0;
  const ingreso = parseFloat(document.getElementById('rt_ingreso').value) || 0;

  const gastos = costoCombustible + casetas + viaticos + hotel + permisos + maniobras + talachas + otros;
  const utilidad = ingreso - gastos;
  const margen = ingreso > 0 ? (utilidad/ingreso*100) : 0;

  document.getElementById('rt_tipoLabel').innerHTML = multiplier === 2
    ? '<span class="badge amber">ida y vuelta</span>' : '<span class="badge gray">solo ida</span>';
  document.getElementById('rt_casetasCalc').textContent = '$' + Math.round(casetas).toLocaleString('es-MX');
  document.getElementById('rt_combustibleCalc').textContent = '$' + Math.round(costoCombustible).toLocaleString('es-MX');
  document.getElementById('rt_gastos').textContent = '$' + Math.round(gastos).toLocaleString('es-MX');
  const utilEl = document.getElementById('rt_utilidad');
  utilEl.textContent = '$' + Math.round(utilidad).toLocaleString('es-MX');
  utilEl.style.color = utilidad >= 0 ? 'var(--green)' : 'var(--red)';
  document.getElementById('rt_margen').textContent = margen.toFixed(1) + '%';
}
['rt_ingreso','rt_preciolitro','rt_viaticos','rt_hotel','rt_permisos','rt_maniobras','rt_talachas','rt_otros']
  .forEach(id => document.getElementById(id).addEventListener('input', computeRentabilidad));

/* ---------- Guardar ruta / enviar WhatsApp ---------- */
async function buildRouteSummary(r, extra){
  const o = nodeById(r.pathNodes[0]), d = nodeById(r.pathNodes[r.pathNodes.length-1]);
  const redondo = extra.tipo === 'Redondo';
  let txt = `*HERMAR — Ruta planeada*\n`;
  txt += `Folio: ${extra.folio || '—'}\nOperador: ${extra.operador}\nUnidad: ${extra.unidad} (${extra.placas})\n`;
  txt += `Tipo de viaje: ${redondo ? '🔁 Redondo (ida y vuelta)' : '➡️ Sencillo (solo ida)'}\n`;
  txt += `Origen: ${o.name}, ${o.state}${extra.origenDir?(' — '+extra.origenDir):''}\n`;
  txt += `Destino: ${d.name}, ${d.state}${extra.destinoDir?(' — '+extra.destinoDir):''}\n`;
  txt += `Distancia (ida): ${Math.round(r.totalKm)} km — Tiempo (ida): ${fmtMin(r.totalMin)}\n`;
  txt += `Casetas (ida): $${r.totalToll.toLocaleString('es-MX')}\n`;
  if(redondo){
    txt += `Distancia (ida y vuelta): ${Math.round(r.totalKm*2)} km — Tiempo (ida y vuelta): ${fmtMin(r.totalMin*2)}\n`;
    txt += `Casetas (ida y vuelta): $${(r.totalToll*2).toLocaleString('es-MX')}\n`;
  }
  txt += `Riesgo: ${r.riskLevel}\n\n`;

  // Confiabilidad para el operador: tráfico real ahora mismo + reportes recientes de la flota
  const eta = await fetchTrafficETA(r);
  if(eta){
    const delayMin = eta.trafficMin - eta.normalMin;
    txt += delayMin > 8
      ? `🚦 Tráfico ahora mismo: +${fmtMin(Math.round(delayMin))} de retraso (dato en vivo de Google Maps)\n`
      : `🚦 Tráfico ahora mismo: circulación fluida (dato en vivo de Google Maps)\n`;
  }
  try{
    const alertas = await apiGet('/api/alertas');
    const list = Array.isArray(alertas) ? alertas : (alertas.items || []);
    const cercanas = findAlertasCercaDeRuta(r, list);
    txt += cercanas.length
      ? `⚠️ ${cercanas.length} reporte(s) de la flota cerca de tu ruta en las últimas 24h — pregúntale a despacho el detalle.\n`
      : `✅ Sin reportes de la flota en tu ruta en las últimas 24h.\n`;
  }catch(e){ /* servidor no disponible, se omite esta línea */ }

  txt += `\nRuta:\n` + r.pathNodes.map(nodeName).join(' → ') + `\n\n`;
  txt += `Google Maps: https://www.google.com/maps/dir/?api=1&origin=${o.lat},${o.lng}&destination=${d.lat},${d.lng}&travelmode=driving`;
  return txt;
}

document.getElementById('btnGuardarRuta').addEventListener('click', async ()=>{
  if(!currentPathDetail){ toast('Calcula una ruta primero', 'err'); return; }
  if(document.getElementById('p_operador').value === '__externo__' && !document.getElementById('p_operador_externo').value.trim()){
    toast('Escribe el nombre del operador externo', 'err'); return;
  }
  if(document.getElementById('p_unidad').value === '__rentada__' && !document.getElementById('p_unidad_rentada_nombre').value.trim()){
    toast('Escribe los datos de la unidad rentada', 'err'); return;
  }
  const extra = gatherFormExtra();
  const payload = {
    criterio: currentCriterio, route: currentPathDetail, extra,
    checklist: { c1: document.getElementById('qc1').checked, c2: document.getElementById('qc2').checked, c3: document.getElementById('qc3').checked },
  };
  try{
    await apiPost('/api/rutas', payload);
    toast('Ruta guardada — visible para todo el equipo', 'ok');
    renderRutasGuardadas();
  }catch(e){
    toast('No se pudo guardar — revisa que el servidor esté configurado y en línea', 'err');
  }
});
function gatherFormExtra(){
  return {
    operador: getOperadorActualDespacho(),
    unidad: getUnidadActualDespacho(),
    placas: getPlacasActualDespacho(),
    folio: document.getElementById('p_folio').value,
    telefono: document.getElementById('p_telefono').value,
    tipo: document.getElementById('p_tipo').value,
    origenDir: document.getElementById('p_origen_dir').value,
    destinoDir: document.getElementById('p_destino_dir').value,
  };
}
document.getElementById('btnEnviarWA').addEventListener('click', async ()=>{
  if(!currentPathDetail){ toast('Calcula una ruta primero', 'err'); return; }
  if(document.getElementById('p_operador').value === '__externo__' && !document.getElementById('p_operador_externo').value.trim()){
    toast('Escribe el nombre del operador externo', 'err'); return;
  }
  if(document.getElementById('p_unidad').value === '__rentada__' && !document.getElementById('p_unidad_rentada_nombre').value.trim()){
    toast('Escribe los datos de la unidad rentada', 'err'); return;
  }
  const winRef = window.open('', '_blank'); // se abre de inmediato (gesto del usuario) para no ser bloqueado
  const extra = gatherFormExtra();
  const txt = await buildRouteSummary(currentPathDetail, extra);
  const tel = (extra.telefono||'').replace(/\D/g,'');
  const link = tel ? `https://wa.me/${tel.startsWith('52')?tel:'52'+tel}?text=${encodeURIComponent(txt)}` : `https://wa.me/?text=${encodeURIComponent(txt)}`;
  if(winRef) winRef.location.href = link; else window.open(link, '_blank');
});

/* ---------- Rutas guardadas + estadísticas ---------- */
async function renderRutasGuardadas(){
  let list = [];
  try{ list = await apiGet('/api/rutas'); if(!Array.isArray(list)) list = list.items || []; }
  catch(e){ /* servidor no configurado o sin conexión */ }

  document.getElementById('st_total').textContent = list.length;
  const altoCount = list.filter(r=>r.route.riskLevel==='alto').length;
  document.getElementById('st_riesgo').textContent = list.length ? Math.round(altoCount/list.length*100)+'%' : '0%';
  const checklistAvg = list.length
    ? Math.round(list.reduce((s,r)=>{const c=r.checklist; return s + (( (c.c1?1:0)+(c.c2?1:0)+(c.c3?1:0) )/3*100);},0)/list.length)
    : 0;
  document.getElementById('st_checklist').textContent = checklistAvg + '%';
  document.getElementById('st_km').textContent = Math.round(list.reduce((s,r)=>s+r.route.totalKm,0)).toLocaleString('es-MX');

  const wrap = document.getElementById('rutasGuardadasList');
  if(!list.length){ wrap.innerHTML = '<div class="empty">Aún no hay rutas guardadas. Si ya guardaste alguna y no aparece, revisa que el servidor esté configurado.</div>'; return; }
  wrap.innerHTML = list.map(r=>{
    const riskCls = r.route.riskLevel==='alto'?'red':(r.route.riskLevel==='medio'?'amber':'green');
    const o = nodeById(r.route.pathNodes[0]), d = nodeById(r.route.pathNodes[r.route.pathNodes.length-1]);
    const redondo = r.extra.tipo === 'Redondo';
    return `<div class="alert-item">
      <div class="arow">
        <div>
          <div class="atype">${o.name} → ${d.name} ${redondo ? '<span class="badge amber" style="margin-left:6px;">🔁 redondo</span>' : ''}</div>
          <div class="ameta">${r.extra.unidad} · ${r.extra.operador} · Folio ${r.extra.folio||'—'} · ${new Date(r.creado).toLocaleString('es-MX')}</div>
        </div>
        <span class="badge ${riskCls}">${r.route.riskLevel}</span>
      </div>
      <div class="btn-row">
        <button class="btn btn-outline" onclick="borrarRuta('${r.id}')" style="width:auto;flex:0 0 auto;color:var(--red);border-color:rgba(229,72,77,.4);">🗑️ Borrar</button>
      </div>
    </div>`;
  }).join('');
}
window.borrarRuta = async function(id){
  if(!confirm('¿Seguro que quieres borrar esta ruta guardada? Esta acción no se puede deshacer.')) return;
  try{
    const base = getServerUrl();
    await fetch(base + '/api/rutas/' + id, { method:'DELETE' });
    toast('Ruta borrada', 'ok');
    renderRutasGuardadas();
  }catch(e){ toast('No se pudo borrar — revisa el servidor', 'err'); }
};

/* ============================================================
   PANEL DE EMERGENCIAS EN VIVO (POLL 3s)
   ============================================================ */
let sosSeenIds = new Set();
let audioCtx = null;
function playAlarm(){
  try{
    if(!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const now = audioCtx.currentTime;
    for(let i=0;i<3;i++){
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i%2===0?880:660, now + i*0.35);
      gain.gain.setValueAtTime(0.0001, now + i*0.35);
      gain.gain.exponentialRampToValueAtTime(0.25, now + i*0.35 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i*0.35 + 0.3);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(now + i*0.35);
      osc.stop(now + i*0.35 + 0.32);
    }
  }catch(e){ /* Web Audio no disponible */ }
}
function requestNotifPermission(){
  if('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
}
requestNotifPermission();

async function pollSOS(){
  try{
    const data = await apiGet('/api/sos?activeOnly=false');
    const list = Array.isArray(data) ? data : (data.items || []);
    renderSOS(list);
    const activos = list.filter(x=>!x.atendida);
    document.getElementById('sosCount').textContent = activos.length;
    document.getElementById('sosCount').classList.toggle('show', activos.length>0);

    const nuevos = activos.filter(x => !sosSeenIds.has(x.id));
    if(nuevos.length){
      playAlarm();
      if('Notification' in window && Notification.permission === 'granted'){
        nuevos.forEach(n => new Notification('🆘 Emergencia HERMAR', {
          body: `${n.tipo} — ${n.operador} — ${n.unidad}`, tag: n.id,
        }));
      }
    }
    list.forEach(x => sosSeenIds.add(x.id));
  }catch(e){ /* servidor no configurado o sin conexión */ }
}
function renderSOS(list){
  const wrap = document.getElementById('sosList');
  if(!list.length){ wrap.innerHTML = '<div class="empty">Sin emergencias registradas. El panel se actualiza automáticamente.</div>'; return; }
  const ordered = list.slice().sort((a,b)=> (a.atendida===b.atendida?0:(a.atendida?1:-1)) || new Date(b.fecha)-new Date(a.fecha));
  wrap.innerHTML = ordered.map(x=>{
    const cls = x.atendida ? 'atendida' : (x.silencioso ? 'silencioso' : '');
    const tel = OPERADOR_TELS[x.operador];
    const mapsLink = x.geo ? `https://www.google.com/maps?q=${x.geo.lat},${x.geo.lng}` : null;
    return `<div class="sos-card ${cls}">
      <div class="sos-top">
        <div>
          <div class="sos-type">${x.silencioso ? '🔕 SOS silencioso' : '🆘 '+x.tipo}</div>
          <div class="sos-meta">${x.operador} · ${x.unidad} · ${new Date(x.fecha).toLocaleString('es-MX')}</div>
          ${x.nota ? `<div class="sos-meta" style="margin-top:4px;">${x.nota}</div>` : ''}
        </div>
        <div style="display:flex; flex-direction:column; gap:6px; align-items:flex-end;">
          ${x.atendida ? '<span class="badge gray">Atendida</span>' : '<span class="badge red">Activa</span>'}
          ${(!x.atendida && x.vecesEscalada>0) ? `<span class="badge amber">Reenviada ${x.vecesEscalada}x</span>` : ''}
        </div>
      </div>
      <div class="btn-row">
        ${mapsLink ? `<a class="btn btn-ghost" href="${mapsLink}" target="_blank" rel="noopener">🗺️ Ver ubicación</a>` : ''}
        ${tel ? `<a class="btn btn-green" href="tel:${tel}">📞 Llamar</a>` : ''}
        ${!x.atendida ? `<button class="btn btn-outline" onclick="marcarAtendida('${x.id}')">✅ Marcar atendida</button>` : ''}
      </div>
    </div>`;
  }).join('');
}
window.marcarAtendida = async function(id){
  try{ await apiPost(`/api/sos/${id}/atender`, {}); toast('Emergencia marcada como atendida', 'ok'); pollSOS(); }
  catch(e){ toast('No se pudo actualizar en el servidor', 'err'); }
};

/* ============================================================
   FEED DE ALERTAS DE RUTA (POLL 6s)
   ============================================================ */
async function pollAlertas(){
  try{
    const data = await apiGet('/api/alertas');
    const list = Array.isArray(data) ? data : (data.items || []);
    renderAlertas(list);
  }catch(e){ /* noop */ }
}
function renderAlertas(list){
  const wrap = document.getElementById('alertasList');
  if(!list.length){ wrap.innerHTML = '<div class="empty">Sin alertas de ruta reportadas.</div>'; return; }
  wrap.innerHTML = list.slice().sort((a,b)=>new Date(b.fecha)-new Date(a.fecha)).map(a=>{
    const mapsLink = a.geo ? `https://www.google.com/maps?q=${a.geo.lat},${a.geo.lng}` : null;
    return `<div class="alert-item">
      <div class="arow"><span class="atype">${a.tipo}</span><span class="ameta">${new Date(a.fecha).toLocaleString('es-MX')}</span></div>
      <div class="ameta">${a.quien||'—'} ${a.ubicacion?(' · '+a.ubicacion):''}</div>
      ${a.nota ? `<div style="font-size:12.5px;color:var(--text-dim);margin-top:6px;">${a.nota}</div>` : ''}
      ${mapsLink ? `<div class="btn-row"><a class="btn btn-ghost" href="${mapsLink}" target="_blank" rel="noopener">🗺️ Ver ubicación</a></div>` : ''}
    </div>`;
  }).join('');
}

/* ============================================================
   PÓLIZAS DE SEGURO (POLL 60s)
   ============================================================ */
function computePolizaBadge(dateStr){
  if(!dateStr) return {cls:'gray', txt:'Sin fecha capturada'};
  const today = new Date(); today.setHours(0,0,0,0);
  const target = new Date(dateStr+'T00:00:00');
  const days = Math.round((target - today) / 86400000);
  if(days < 0) return {cls:'red', txt:`Vencida hace ${Math.abs(days)} día(s)`};
  if(days <= 7) return {cls:'red', txt:`Vence en ${days} día(s)`};
  if(days <= 30) return {cls:'amber', txt:`Vence en ${days} día(s)`};
  return {cls:'green', txt:`Vigente (${days} días)`};
}
async function pollPolizas(){
  try{
    const data = await apiGet('/api/unidades/polizas');
    const list = Array.isArray(data) ? data : (data.items || []);
    renderPolizas(list);
  }catch(e){ /* noop */ }
}
function renderPolizas(list){
  const tbody = document.querySelector('#tablaPolizas tbody');
  const alertCount = list.filter(u => { const b = computePolizaBadge(u.vencimiento); return b.cls==='red' || b.cls==='amber'; }).length;
  document.getElementById('polizaCount').textContent = alertCount;
  document.getElementById('polizaCount').classList.toggle('show', alertCount>0);
  if(!list.length){ tbody.innerHTML = '<tr><td colspan="3" class="empty">Sin unidades registradas todavía.</td></tr>'; return; }
  tbody.innerHTML = list.map(u=>{
    const b = computePolizaBadge(u.vencimiento);
    return `<tr><td>${u.unidad}</td><td>${u.vencimiento||'—'}</td><td><span class="badge ${b.cls}"><span class="dot"></span>${b.txt}</span></td></tr>`;
  }).join('');
}

/* ============================================================
   AJUSTES
   ============================================================ */
function renderCfgStatus(){
  const serverEl = document.getElementById('cfg_server_status');
  const gmapsEl = document.getElementById('cfg_gmaps_status');
  if(serverEl){
    serverEl.textContent = getServerUrl() || 'No configurado todavía';
    serverEl.className = getServerUrl() ? 'badge green' : 'badge red';
  }
  if(gmapsEl){
    gmapsEl.textContent = getGmapsKey() ? 'Configurada ✓' : 'No configurada (opcional)';
    gmapsEl.className = getGmapsKey() ? 'badge green' : 'badge gray';
  }
}
document.getElementById('btnAddOperador').addEventListener('click', async ()=>{
  const v = document.getElementById('newOperador').value.trim();
  if(!v) return;
  try{
    await apiPost('/api/operadores', { nombre: v });
    document.getElementById('newOperador').value = '';
    toast('Operador agregado', 'ok');
    await loadOperadoresUnidades();
  }catch(e){
    toast('No se pudo agregar — revisa que el servidor esté configurado y en línea', 'err');
  }
});
document.getElementById('btnAddUnidad').addEventListener('click', async ()=>{
  const v = document.getElementById('newUnidad').value.trim();
  if(!v) return;
  const [u,p] = v.split('/').map(s=>s.trim());
  try{
    await apiPost('/api/unidades', { u: u||v, p: p||'' });
    document.getElementById('newUnidad').value = '';
    toast('Unidad agregada', 'ok');
    await loadOperadoresUnidades();
  }catch(e){
    toast('No se pudo agregar — revisa que el servidor esté configurado y en línea', 'err');
  }
});
window.borrarOperador = async function(nombre){
  if(!confirm(`¿Quitar a "${nombre}" de la lista de operadores?`)) return;
  try{
    const base = getServerUrl();
    await fetch(base + '/api/operadores/' + encodeURIComponent(nombre), { method:'DELETE' });
    toast('Operador quitado', 'ok');
    await loadOperadoresUnidades();
  }catch(e){ toast('No se pudo quitar — revisa el servidor', 'err'); }
};
window.borrarUnidad = async function(u){
  if(!confirm(`¿Quitar la unidad "${u}" de la lista?`)) return;
  try{
    const base = getServerUrl();
    await fetch(base + '/api/unidades/' + encodeURIComponent(u), { method:'DELETE' });
    toast('Unidad quitada', 'ok');
    await loadOperadoresUnidades();
  }catch(e){ toast('No se pudo quitar — revisa el servidor', 'err'); }
};
function renderOperadoresUnidadesLists(){
  const opWrap = document.getElementById('listaOperadores');
  const unWrap = document.getElementById('listaUnidades');
  if(opWrap){
    opWrap.innerHTML = OPERADORES.map(o=>
      `<span class="badge gray" style="margin:3px 4px 3px 0;">${o} <a href="#" onclick="borrarOperador('${o.replace(/'/g,"\\'")}');return false;" style="color:var(--red);margin-left:4px;">✕</a></span>`
    ).join('') || '<span class="hint">Sin operadores registrados.</span>';
  }
  if(unWrap){
    unWrap.innerHTML = UNIDADES.map(u=>
      `<span class="badge gray" style="margin:3px 4px 3px 0;">${u.u} (${u.p}) <a href="#" onclick="borrarUnidad('${u.u.replace(/'/g,"\\'")}');return false;" style="color:var(--red);margin-left:4px;">✕</a></span>`
    ).join('') || '<span class="hint">Sin unidades registradas.</span>';
  }
}
async function loadOperadoresUnidades(){
  try{
    const [ops, uns] = await Promise.all([apiGet('/api/operadores'), apiGet('/api/unidades')]);
    OPERADORES = Array.isArray(ops) ? ops : (ops.items || OPERADORES);
    UNIDADES = Array.isArray(uns) ? uns : (uns.items || UNIDADES);
  }catch(e){
    // sin servidor configurado o sin conexión: se mantiene la lista de respaldo local
  }
  fillPlaneadorSelectors();
  renderOperadoresUnidadesLists();
}

/* ---------- Init ---------- */
function init(){
  fillPlaneadorSelectors();
  renderCfgStatus();
  loadOperadoresUnidades();
  renderRutasGuardadas();
  pingServer();
  setInterval(pingServer, 20000);
  loadGoogleMapsAutocomplete();

  pollSOS(); setInterval(pollSOS, 3000);
  pollAlertas(); setInterval(pollAlertas, 6000);
  pollPolizas(); setInterval(pollPolizas, 60000);

  if('serviceWorker' in navigator){ navigator.serviceWorker.register('sw.js').catch(()=>{}); }
}
init();
