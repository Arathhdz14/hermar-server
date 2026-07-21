# HERMAR — Server (Node.js + Express)

Backend del sistema de seguridad y logística de HERMAR. Persiste emergencias SOS, alertas
de ruta y pólizas de seguro en un archivo JSON local (`data/db.json`, sin base de datos), y
dispara notificaciones de WhatsApp a despacho vía **WhatsApp Cloud API de Meta**.

> ⚠️ Este servidor necesita un **proceso corriendo de forma persistente** (sondeo cada 3s/6s/60s
> desde los paneles, más el chequeo de pólizas cada 12h). **No funciona en Netlify**, que usa
> funciones sin estado (serverless). Despliégalo en Render, Railway, un VPS, Fly.io, etc.
> `operador/` y `despacho/` sí van en Netlify (o cualquier hosting estático).

---

## 1. Instalación local

```bash
cd server
npm install
cp .env.example .env
# llena las variables de .env (ver sección 3)
npm start
```

El servidor arranca en `http://localhost:3000` (o el `PORT` que definas).

## 2. Desplegar en un hosting con proceso persistente

**Render / Railway (más simple):**
1. Sube esta carpeta `server/` a un repositorio de GitHub (o conéctalo directo si tu plan lo permite).
2. Crea un nuevo "Web Service" apuntando a ese repo.
3. Build command: `npm install` — Start command: `npm start`.
4. Copia cada variable de `.env.example` al panel de "Environment Variables" del servicio, con tus valores reales.
5. Al desplegar te dan una URL pública, ej. `https://hermar-server.onrender.com` — esa es la que
   vas a pegar en la pestaña **Ajustes** de las apps `operador/` y `despacho/`.

**VPS propio:** instala Node 18+, copia la carpeta, `npm install`, y corre el proceso con
`pm2 start server.js --name hermar` (o como servicio `systemd`) para que se reinicie solo.

> Nota sobre persistencia: `data/db.json` vive en el disco del servidor. En Render/Railway con
> plan gratuito el disco puede no ser persistente entre despliegues — si necesitas que los datos
> sobrevivan reinicios a largo plazo, contrata un "persistent disk" (Render lo ofrece como add-on)
> o usa un VPS con disco propio. Para uso diario mientras el proceso sigue corriendo, funciona sin problema.

## 3. Conectar `operador/` y `despacho/` al servidor

Ambas apps tienen una pestaña **⚙️ Ajustes** donde capturas la URL pública de tu servidor
(ej. `https://hermar-server.onrender.com`, sin `/` al final) y, en el caso de `operador/`, también
el WhatsApp de despacho para el botón de reenvío manual. Esto se guarda en `localStorage` del
navegador de cada dispositivo — cada operador y cada persona de despacho lo configura una sola vez.

## 4. WhatsApp Cloud API — guía paso a paso

### 4.1 Crear cuenta de WhatsApp Business
1. Entra a [business.facebook.com](https://business.facebook.com) y crea (o usa) tu **Meta Business Account**.
2. Dentro de "Todas las herramientas" busca **WhatsApp Manager** y crea una **App de WhatsApp Business**
   en [developers.facebook.com](https://developers.facebook.com/apps) (tipo de app: "Business").
3. Agrega el producto **WhatsApp** a la app. Meta te asigna un número de prueba gratuito, o puedes
   conectar tu propio número de WhatsApp Business.

### 4.2 Crear un Usuario del Sistema (System User) con permisos
1. En **Configuración del negocio** → **Usuarios** → **Usuarios del sistema** → **Añadir**.
2. Nómbralo, por ejemplo, `hermar-bot`, con rol **Administrador**.
3. En **Añadir activos**, selecciona tu app de WhatsApp Business y dale permiso de **Control total**.

### 4.3 Generar un token permanente
1. Con el Usuario del Sistema seleccionado, click en **Generar nuevo token**.
2. Elige la app, selecciona el permiso **`whatsapp_business_messaging`** (y `whatsapp_business_management`
   si vas a subir medios/plantillas desde ahí también).
3. Copia el token generado — **es permanente y no se vuelve a mostrar**. Va en `WHATSAPP_TOKEN` del `.env`.
4. El **Phone Number ID** lo encuentras en WhatsApp Manager → tu número → va en `PHONE_NUMBER_ID`.

### 4.4 Crear y aprobar las tres plantillas
En **WhatsApp Manager → Plantillas de mensajes → Crear plantilla**, categoría **Utilidad**, crea:

**1. `salida_ruta_hermar`** — encabezado tipo **Imagen** (sube ahí mismo la mascota, o usa la que ya
subiste como medio reutilizable), cuerpo con 6 variables:
```
🚚 Salida registrada — HERMAR
Operador: {{1}}
Unidad: {{2}}
Origen: {{3}}
Destino: {{4}}
Hora de salida: {{5}}
Folio: {{6}}
```

**2. `sos_hermar`** — encabezado tipo **Imagen**, 5 variables:
```
🆘 EMERGENCIA — HERMAR
Operador: {{1}}
Unidad: {{2}}
Tipo: {{3}}
Ubicación: {{4}}
Hora: {{5}}
```

**3. `poliza_hermar`** — encabezado tipo **Imagen**, 3 variables:
```
🛡️ Aviso de póliza — HERMAR
Unidad: {{1}}
Vencimiento: {{2}}
Estado: {{3}}
```

Envía las tres a revisión — Meta suele aprobarlas en minutos u horas. El idioma que elijas al crearlas
debe coincidir con `TEMPLATE_LANG` en tu `.env` (ej. `es_MX`).

### 4.5 Subir la mascota como medio reutilizable
Para no subir la imagen cada vez, súbela una vez y reutiliza su `media_id`:
```bash
curl -X POST "https://graph.facebook.com/v19.0/<PHONE_NUMBER_ID>/media" \
  -H "Authorization: Bearer <WHATSAPP_TOKEN>" \
  -F "messaging_product=whatsapp" \
  -F "file=@mascota.png;type=image/png"
```
La respuesta trae un `id` — cópialo en `MASCOT_MEDIA_ID` del `.env`. (La mascota SVG está en
`operador/assets/mascota.svg`; expórtala a PNG antes de subirla, ya que la Cloud API de Meta pide
JPEG/PNG para encabezados de imagen, no SVG.)

### 4.6 Llenar el `.env` final
```
WHATSAPP_TOKEN=EAAxxxxxxxxxxxxxxxxxxxxxxxxxxxx
PHONE_NUMBER_ID=123456789012345
TEMPLATE_NAME=salida_ruta_hermar
SOS_TEMPLATE_NAME=sos_hermar
POLIZA_TEMPLATE_NAME=poliza_hermar
TEMPLATE_LANG=es_MX
DESPACHO_WHATSAPP=5218112345678
MASCOT_MEDIA_ID=1234567890123456
MASCOT_IMAGE_URL=https://tu-dominio.com/mascota.png
PORT=3000
```

> Mientras `WHATSAPP_TOKEN`, `PHONE_NUMBER_ID` o `DESPACHO_WHATSAPP` falten, el servidor sigue
> funcionando normalmente (guarda todo en `db.json` y las apps siguen operando) pero **simula**
> el envío de WhatsApp y solo lo imprime en consola — así puedes probar todo el flujo sin tener
> las plantillas aprobadas todavía.

## 5. Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/notificar-salida` | Dispara la plantilla de "salida registrada" |
| POST | `/api/sos` | Guarda una emergencia y dispara WhatsApp inmediato |
| GET | `/api/sos?activeOnly=true` | Lista emergencias (todas o solo no atendidas) |
| POST | `/api/sos/:id/atender` | Marca una emergencia como atendida |
| POST | `/api/alertas` | Guarda una alerta de ruta |
| GET | `/api/alertas` | Lista alertas recientes (últimas 200) |
| POST | `/api/unidades/poliza` | Guarda/actualiza el vencimiento de póliza de una unidad |
| GET | `/api/unidades/polizas` | Lista todas las unidades con su vencimiento y días restantes |
| GET / POST | `/api/rutas` | Lista / guarda rutas planeadas desde `despacho/` (compartidas por todo el equipo) |
| DELETE | `/api/rutas/:id` | Borra una ruta guardada |
| GET / POST | `/api/operadores` | Lista / agrega operadores (compartido por todo el equipo) |
| DELETE | `/api/operadores/:nombre` | Quita un operador de la lista |
| GET / POST | `/api/unidades` | Lista / agrega unidades y placas (compartido por todo el equipo) |
| DELETE | `/api/unidades/:u` | Quita una unidad de la lista |

Cada 12 horas el servidor revisa automáticamente todas las pólizas guardadas: si a alguna le quedan
≤30 días para vencer (o ya venció), manda WhatsApp a despacho — sin repetir el aviso antes de 7 días.

Cada 5 minutos el servidor también revisa las emergencias SOS que sigan sin marcarse como **"atendida"**
y reenvía el aviso por WhatsApp (a despacho y, si configuraste `DESPACHO_WHATSAPP_BACKUP`, también a un
número de respaldo) cada `ESCALATION_MINUTES` (10 por defecto) hasta que alguien la marque como atendida
desde el panel de despacho. Si el operador registró un contacto de emergencia personal en su app, ese
contacto también recibe el primer aviso de WhatsApp en cuanto se dispara el SOS.

## 6. `despacho/` como portal compartido

A partir de esta versión, `despacho/` ya no guarda nada importante en el navegador de cada computadora
(`localStorage`). Rutas guardadas, operadores y unidades viven en este servidor (`data/db.json`), así que
cualquier persona de tu equipo que abra el mismo link de `despacho/` ve exactamente la misma información,
siempre — se comporta como un portal, no como un archivo local de cada quien.

Para que esto funcione, hay que configurar **una sola vez** dos constantes al inicio de
`despacho/js/app.js`, antes de subir la carpeta a tu hosting (Netlify, etc.):

```js
const HERMAR_SERVER_URL = 'https://tu-servidor.onrender.com'; // sin '/' al final
const HERMAR_GOOGLE_MAPS_API_KEY = ''; // opcional
```

Ya no hace falta que cada dispatcher configure nada en la pestaña Ajustes — esa pestaña ahora solo
muestra el estado (si el servidor y la API Key ya quedaron configurados o no).

### Tráfico en tiempo real (opcional)

Si ya configuraste `HERMAR_GOOGLE_MAPS_API_KEY` para el autocompletado de direcciones, el planeador de
rutas también muestra, para la ruta calculada: el tiempo real con el tráfico de ahora mismo (comparado
contra el tiempo sin tráfico), un mapa en vivo con la capa de tráfico de Google, y los reportes que tu
propia flota haya hecho (Retén, Accidente, etc.) cerca de esa ruta en las últimas 24 horas — todo esto
se incluye también en el mensaje de WhatsApp que le llega al operador.

Para esto necesitas habilitar, además de la Places API, la **Directions API** en el mismo proyecto de
Google Cloud (Google Cloud Console → APIs y servicios → Biblioteca → busca "Directions API" → Habilitar).
Usa la misma API Key, no necesitas una segunda.

Una aclaración honesta: no existe hoy una fuente pública y gratuita de accidentes o cierres de carretera
a nivel nacional para México con la que se pueda "conectar" directamente. Lo que sí es real y en vivo es
el tráfico de Google (que refleja congestionamiento, sea por accidente, obra, o volumen normal) y los
reportes que tu propia flota va generando. Juntos son la señal más confiable que se puede construir sin
contratar un proveedor de datos de tráfico especializado (por ejemplo HERE o TomTom, que sí tienen feeds
de incidentes pero son de paga y requerirían una integración aparte).

## 6. Notas sobre la red carretera del planeador de rutas

El grafo de ruteo (`despacho/data/highway-graph.js`) incluye un núcleo representativo de las
ciudades y corredores troncales de mayor tránsito de carga en México (fronteras, corredores del
Bajío, Golfo, Pacífico y Sureste), con distancia, tiempo, costo de caseta estimado y nivel de
riesgo por tramo. Es ampliable: agrega nodos y aristas al mismo archivo siguiendo el formato
existente para cubrir más ciudades o corredores específicos de tus rutas frecuentes.
