/* ============================================================
   HERMAR SERVER — Node.js + Express
   Persistencia simple en archivo JSON (data/db.json), sin BD.
   Corre en un hosting con proceso persistente (Render, Railway,
   VPS, etc.) — NO en Netlify, que usa funciones sin estado.
   ============================================================ */
'use strict';

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, 'data', 'db.json');

// Datos iniciales de la flota — solo se usan la primera vez que arranca el servidor
// (para sembrar data/db.json). Después de eso, se administran desde la pestaña
// "Operadores y unidades" del portal de despacho, y viven en data/db.json.
const DEFAULT_OPERADORES = ['Miguel Campero','Victor Morales','Aaron Lopez','Christian Padilla','Brandon Campero','Carlos Venegas'];
const DEFAULT_UNIDADES = [
  {u:'01 · Ram 4000', p:'06BF3P'},
  {u:'02 · S10 Gris', p:'PR2038B'},
  {u:'03 · S10 Blanca', p:'RA-700-1B'},
  {u:'04 · Saveiro', p:'PU-1715-B'},
  {u:'05 · Partner', p:'RK-8846-B'},
  {u:'06 · Tornado', p:'PJ-0295-B'},
];

/* ---------------------------------------------------------
   Persistencia
--------------------------------------------------------- */
function readDB(){
  try{
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const db = JSON.parse(raw);
    // Compatibilidad hacia adelante: si el db.json es de una versión anterior sin estos campos, los agrega.
    if(!db.rutas) db.rutas = [];
    if(!db.operadores) db.operadores = DEFAULT_OPERADORES.slice();
    if(!db.unidades) db.unidades = DEFAULT_UNIDADES.slice();
    return db;
  }catch(e){
    const initial = {
      sos: [], alertas: [], polizas: {}, rutas: [],
      operadores: DEFAULT_OPERADORES.slice(),
      unidades: DEFAULT_UNIDADES.slice(),
      seq: 1,
    };
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2));
    return initial;
  }
}
function writeDB(db){
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}
function nextId(db, prefix){
  const id = `${prefix}_${db.seq}`;
  db.seq += 1;
  return id;
}

/* ---------------------------------------------------------
   WhatsApp Cloud API (Meta) — plantillas aprobadas
--------------------------------------------------------- */
const WA_TOKEN = process.env.WHATSAPP_TOKEN;
const WA_PHONE_ID = process.env.PHONE_NUMBER_ID;
const WA_LANG = process.env.TEMPLATE_LANG || 'es_MX';
const TEMPLATE_SALIDA = process.env.TEMPLATE_NAME || 'salida_ruta_hermar';
const TEMPLATE_SOS = process.env.SOS_TEMPLATE_NAME || 'sos_hermar';
const TEMPLATE_POLIZA = process.env.POLIZA_TEMPLATE_NAME || 'poliza_hermar';
const DESPACHO_WHATSAPP = process.env.DESPACHO_WHATSAPP;
const DESPACHO_WHATSAPP_BACKUP = process.env.DESPACHO_WHATSAPP_BACKUP || null; // número secundario para escalamiento (opcional)
const ESCALATION_MINUTES = parseInt(process.env.ESCALATION_MINUTES || '10', 10); // reenvía SOS no atendidos cada X minutos
const MASCOT_MEDIA_ID = process.env.MASCOT_MEDIA_ID;

const WA_CONFIGURED = !!(WA_TOKEN && WA_PHONE_ID && DESPACHO_WHATSAPP);
if(!WA_CONFIGURED){
  console.warn('[WhatsApp] Variables de entorno incompletas — los envíos de WhatsApp se registrarán en consola pero no se enviarán. Revisa .env (ver .env.example).');
}

/**
 * Envía un mensaje de plantilla de WhatsApp Cloud API.
 * @param {string} to - número destino con lada de país, sin '+' (ej. 5218112345678)
 * @param {string} templateName
 * @param {string[]} bodyParams - valores de las variables {{1}}, {{2}}, ... del body de la plantilla
 * @param {boolean} withHeaderImage - si la plantilla lleva encabezado de imagen (mascota)
 */
async function sendWhatsAppTemplate(to, templateName, bodyParams, withHeaderImage){
  if(!WA_CONFIGURED){
    console.log(`[WhatsApp:SIMULADO] to=${to} template=${templateName} params=${JSON.stringify(bodyParams)}`);
    return { simulated: true };
  }
  const components = [];
  if(withHeaderImage && MASCOT_MEDIA_ID){
    components.push({ type: 'header', parameters: [{ type: 'image', image: { id: MASCOT_MEDIA_ID } }] });
  }
  components.push({
    type: 'body',
    parameters: bodyParams.map(v => ({ type: 'text', text: String(v) })),
  });

  const body = {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: { name: templateName, language: { code: WA_LANG }, components },
  };

  try{
    const res = await fetch(`https://graph.facebook.com/v19.0/${WA_PHONE_ID}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${WA_TOKEN}` },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if(!res.ok){
      console.error('[WhatsApp] Error al enviar:', JSON.stringify(data));
    }
    return data;
  }catch(err){
    console.error('[WhatsApp] Fallo de red al enviar plantilla:', err.message);
    return { error: err.message };
  }
}

/* ---------------------------------------------------------
   App
--------------------------------------------------------- */
const app = express();
app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.json({ ok: true, service: 'HERMAR server', whatsappConfigured: WA_CONFIGURED });
});

/* ---------- Notificación de salida ---------- */
app.post('/api/notificar-salida', async (req, res) => {
  const { operador, unidad, placas, origen, destino, hora, folio } = req.body || {};
  if(!operador || !unidad){
    return res.status(400).json({ error: 'operador y unidad son requeridos' });
  }
  await sendWhatsAppTemplate(DESPACHO_WHATSAPP, TEMPLATE_SALIDA,
    [operador, unidad, origen || '—', destino || '—', hora || new Date().toLocaleTimeString('es-MX'), folio || '—'],
    true);
  res.json({ ok: true });
});

/* ---------- SOS ---------- */
function normalizePhone(num){
  if(!num) return null;
  const digits = String(num).replace(/\D/g, '');
  if(!digits) return null;
  return digits.length === 10 ? '52' + digits : digits;
}

app.post('/api/sos', async (req, res) => {
  const { operador, unidad, tipo, geo, nota, silencioso, fecha, contactoPersonal } = req.body || {};
  if(!operador || !unidad || !tipo){
    return res.status(400).json({ error: 'operador, unidad y tipo son requeridos' });
  }
  const db = readDB();
  const record = {
    id: nextId(db, 'sos'),
    operador, unidad, tipo, geo: geo || null, nota: nota || '',
    silencioso: !!silencioso,
    fecha: fecha || new Date().toISOString(),
    atendida: false,
    vecesEscalada: 0,
  };
  db.sos.push(record);
  writeDB(db);

  const ubicacionTxt = geo ? `https://maps.google.com/?q=${geo.lat},${geo.lng}` : 'Sin ubicación GPS';
  const tipoTxt = silencioso ? 'Emergencia silenciosa' : tipo;
  await sendWhatsAppTemplate(DESPACHO_WHATSAPP, TEMPLATE_SOS,
    [operador, unidad, tipoTxt, ubicacionTxt, new Date(record.fecha).toLocaleString('es-MX')],
    true);

  // Si el operador tiene registrado un contacto de emergencia personal, también se le avisa.
  const contactoNorm = normalizePhone(contactoPersonal);
  if(contactoNorm){
    await sendWhatsAppTemplate(contactoNorm, TEMPLATE_SOS,
      [operador, unidad, tipoTxt, ubicacionTxt, new Date(record.fecha).toLocaleString('es-MX')],
      true);
  }

  res.status(201).json(record);
});

app.get('/api/sos', (req, res) => {
  const db = readDB();
  const activeOnly = req.query.activeOnly === 'true';
  const list = activeOnly ? db.sos.filter(x => !x.atendida) : db.sos;
  res.json(list.slice().sort((a,b) => new Date(b.fecha) - new Date(a.fecha)));
});

app.post('/api/sos/:id/atender', (req, res) => {
  const db = readDB();
  const item = db.sos.find(x => x.id === req.params.id);
  if(!item) return res.status(404).json({ error: 'no encontrada' });
  item.atendida = true;
  item.atendidaEn = new Date().toISOString();
  writeDB(db);
  res.json(item);
});

/* ---------- Alertas de ruta ---------- */
app.post('/api/alertas', (req, res) => {
  const { tipo, quien, ubicacion, geo, nota, fecha } = req.body || {};
  if(!tipo){ return res.status(400).json({ error: 'tipo es requerido' }); }
  const db = readDB();
  const record = {
    id: nextId(db, 'al'),
    tipo, quien: quien || '', ubicacion: ubicacion || '', geo: geo || null,
    nota: nota || '', fecha: fecha || new Date().toISOString(),
  };
  db.alertas.push(record);
  writeDB(db);
  res.status(201).json(record);
});

app.get('/api/alertas', (req, res) => {
  const db = readDB();
  const list = db.alertas.slice().sort((a,b) => new Date(b.fecha) - new Date(a.fecha)).slice(0, 200);
  res.json(list);
});

/* ---------- Pólizas de seguro por unidad ---------- */
app.post('/api/unidades/poliza', (req, res) => {
  const { unidad, vencimiento } = req.body || {};
  if(!unidad || !vencimiento){ return res.status(400).json({ error: 'unidad y vencimiento son requeridos' }); }
  const db = readDB();
  const prev = db.polizas[unidad];
  const changed = !prev || prev.vencimiento !== vencimiento;
  db.polizas[unidad] = {
    unidad, vencimiento,
    ultimoAviso: changed ? null : (prev ? prev.ultimoAviso : null), // si cambió la fecha, resetea el aviso
  };
  writeDB(db);
  res.json(db.polizas[unidad]);
});

app.get('/api/unidades/polizas', (req, res) => {
  const db = readDB();
  const list = Object.values(db.polizas).map(u => ({
    unidad: u.unidad,
    vencimiento: u.vencimiento,
    diasRestantes: Math.round((new Date(u.vencimiento + 'T00:00:00') - new Date()) / 86400000),
  }));
  res.json(list);
});

/* ---------- Rutas guardadas (planeador de despacho) ---------- */
app.get('/api/rutas', (req, res) => {
  const db = readDB();
  res.json(db.rutas.slice().sort((a,b) => new Date(b.creado) - new Date(a.creado)));
});

app.post('/api/rutas', (req, res) => {
  const { criterio, route, extra, checklist } = req.body || {};
  if(!route || !extra){ return res.status(400).json({ error: 'route y extra son requeridos' }); }
  const db = readDB();
  const record = {
    id: nextId(db, 'rt'),
    criterio, route, extra, checklist: checklist || {},
    creado: new Date().toISOString(),
  };
  db.rutas.push(record);
  writeDB(db);
  res.status(201).json(record);
});

app.delete('/api/rutas/:id', (req, res) => {
  const db = readDB();
  const before = db.rutas.length;
  db.rutas = db.rutas.filter(r => r.id !== req.params.id);
  if(db.rutas.length === before) return res.status(404).json({ error: 'no encontrada' });
  writeDB(db);
  res.json({ ok: true });
});

/* ---------- Operadores (compartidos por todo el equipo de despacho) ---------- */
app.get('/api/operadores', (req, res) => {
  const db = readDB();
  res.json(db.operadores);
});

app.post('/api/operadores', (req, res) => {
  const { nombre } = req.body || {};
  if(!nombre || !nombre.trim()){ return res.status(400).json({ error: 'nombre es requerido' }); }
  const db = readDB();
  if(!db.operadores.includes(nombre.trim())){
    db.operadores.push(nombre.trim());
    writeDB(db);
  }
  res.status(201).json(db.operadores);
});

app.delete('/api/operadores/:nombre', (req, res) => {
  const db = readDB();
  db.operadores = db.operadores.filter(o => o !== decodeURIComponent(req.params.nombre));
  writeDB(db);
  res.json(db.operadores);
});

/* ---------- Unidades y placas (compartidas por todo el equipo de despacho) ---------- */
app.get('/api/unidades', (req, res) => {
  const db = readDB();
  res.json(db.unidades);
});

app.post('/api/unidades', (req, res) => {
  const { u, p } = req.body || {};
  if(!u || !u.trim()){ return res.status(400).json({ error: 'u (nombre de unidad) es requerido' }); }
  const db = readDB();
  if(!db.unidades.some(x => x.u === u.trim())){
    db.unidades.push({ u: u.trim(), p: (p||'').trim() });
    writeDB(db);
  }
  res.status(201).json(db.unidades);
});

app.delete('/api/unidades/:u', (req, res) => {
  const db = readDB();
  db.unidades = db.unidades.filter(x => x.u !== decodeURIComponent(req.params.u));
  writeDB(db);
  res.json(db.unidades);
});

/* ---------------------------------------------------------
   Chequeo automático de vencimiento de pólizas (cada 12h)
   No repite el aviso antes de 7 días.
--------------------------------------------------------- */
async function checkPolizas(){
  const db = readDB();
  const now = new Date();
  let changed = false;
  for(const unidad of Object.keys(db.polizas)){
    const u = db.polizas[unidad];
    if(!u.vencimiento) continue;
    const dias = Math.round((new Date(u.vencimiento + 'T00:00:00') - now) / 86400000);
    if(dias <= 30){
      const lastAviso = u.ultimoAviso ? new Date(u.ultimoAviso) : null;
      const diasDesdeAviso = lastAviso ? (now - lastAviso) / 86400000 : Infinity;
      if(diasDesdeAviso >= 7){
        const estado = dias < 0 ? 'Vencida' : `Vence en ${dias} día(s)`;
        await sendWhatsAppTemplate(DESPACHO_WHATSAPP, TEMPLATE_POLIZA, [unidad, u.vencimiento, estado], true);
        u.ultimoAviso = now.toISOString();
        changed = true;
      }
    }
  }
  if(changed) writeDB(db);
}
setInterval(checkPolizas, 12 * 60 * 60 * 1000);
// primer chequeo poco después de arrancar (no inmediato, para dejar terminar el boot)
setTimeout(checkPolizas, 30 * 1000);

/* ---------------------------------------------------------
   Escalamiento automático de emergencias SOS no atendidas
   Reenvía el aviso cada ESCALATION_MINUTES mientras siga sin
   marcarse como "atendida" — a despacho y, si está configurado,
   también a un número de respaldo.
--------------------------------------------------------- */
async function checkEscalaciones(){
  const db = readDB();
  const now = new Date();
  let changed = false;
  for(const item of db.sos){
    if(item.atendida) continue;
    const base = item.ultimaEscalacion ? new Date(item.ultimaEscalacion) : new Date(item.fecha);
    const minsSince = (now - base) / 60000;
    if(minsSince >= ESCALATION_MINUTES){
      const ubicacionTxt = item.geo ? `https://maps.google.com/?q=${item.geo.lat},${item.geo.lng}` : 'Sin ubicación GPS';
      const vecesTxt = (item.vecesEscalada || 0) + 1;
      const tipoTxt = `[REENVÍO ${vecesTxt}] ${item.silencioso ? 'Emergencia silenciosa' : item.tipo}`;
      await sendWhatsAppTemplate(DESPACHO_WHATSAPP, TEMPLATE_SOS,
        [item.operador, item.unidad, tipoTxt, ubicacionTxt, new Date(item.fecha).toLocaleString('es-MX')], true);
      if(DESPACHO_WHATSAPP_BACKUP){
        await sendWhatsAppTemplate(DESPACHO_WHATSAPP_BACKUP, TEMPLATE_SOS,
          [item.operador, item.unidad, tipoTxt, ubicacionTxt, new Date(item.fecha).toLocaleString('es-MX')], true);
      }
      item.ultimaEscalacion = now.toISOString();
      item.vecesEscalada = vecesTxt;
      changed = true;
    }
  }
  if(changed) writeDB(db);
}
setInterval(checkEscalaciones, 5 * 60 * 1000); // revisa cada 5 minutos
setTimeout(checkEscalaciones, 45 * 1000);

app.listen(PORT, () => {
  console.log(`HERMAR server escuchando en puerto ${PORT}`);
  console.log(`WhatsApp Cloud API ${WA_CONFIGURED ? 'configurado' : 'NO configurado (modo simulado — ver .env.example)'}`);
});
