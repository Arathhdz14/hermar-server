/* ============================================================
   HERMAR — Red carretera troncal de México (grafo de ruteo)
   Nodos: ciudades principales con lat/lng
   Aristas: tramos con distancia (km), tiempo (min), costo de
   caseta estimado (MXN), nivel de riesgo (alto/medio/bajo)
   y, cuando aplica, el desglose de casetas del tramo.
   Este es un núcleo representativo de la red troncal (corredores
   de mayor tránsito de carga); es ampliable agregando nodos y
   aristas con el mismo formato.
   ============================================================ */
'use strict';

const HERMAR_NODES = [
  {id:'nuevo_laredo', name:'Nuevo Laredo', state:'Tamaulipas', lat:27.4761, lng:-99.5164, frontera:true},
  {id:'reynosa', name:'Reynosa', state:'Tamaulipas', lat:26.0922, lng:-98.2778, frontera:true},
  {id:'matamoros', name:'Matamoros', state:'Tamaulipas', lat:25.8697, lng:-97.5044, frontera:true},
  {id:'piedras_negras', name:'Piedras Negras', state:'Coahuila', lat:28.7024, lng:-100.5232, frontera:true},
  {id:'juarez', name:'Ciudad Juárez', state:'Chihuahua', lat:31.6904, lng:-106.4245, frontera:true},
  {id:'nogales', name:'Nogales', state:'Sonora', lat:31.3200, lng:-110.9425, frontera:true},
  {id:'mexicali', name:'Mexicali', state:'Baja California', lat:32.6245, lng:-115.4523, frontera:true},
  {id:'tijuana', name:'Tijuana', state:'Baja California', lat:32.5149, lng:-117.0382, frontera:true},

  {id:'monterrey', name:'Monterrey', state:'Nuevo León', lat:25.6866, lng:-100.3161},
  {id:'saltillo', name:'Saltillo', state:'Coahuila', lat:25.4260, lng:-101.0053},
  {id:'torreon', name:'Torreón', state:'Coahuila', lat:25.5428, lng:-103.4068},
  {id:'durango', name:'Durango', state:'Durango', lat:24.0277, lng:-104.6532},
  {id:'chihuahua', name:'Chihuahua', state:'Chihuahua', lat:28.6353, lng:-106.0889},
  {id:'tampico', name:'Tampico', state:'Tamaulipas', lat:22.2331, lng:-97.8611},
  {id:'cd_victoria', name:'Ciudad Victoria', state:'Tamaulipas', lat:23.7369, lng:-99.1411},
  {id:'matehuala', name:'Matehuala', state:'San Luis Potosí', lat:23.6534, lng:-100.6415},
  {id:'san_luis_potosi', name:'San Luis Potosí', state:'San Luis Potosí', lat:22.1565, lng:-100.9855},
  {id:'zacatecas', name:'Zacatecas', state:'Zacatecas', lat:22.7709, lng:-102.5832},
  {id:'aguascalientes', name:'Aguascalientes', state:'Aguascalientes', lat:21.8853, lng:-102.2916},
  {id:'leon', name:'León', state:'Guanajuato', lat:21.1250, lng:-101.6860},
  {id:'irapuato', name:'Irapuato', state:'Guanajuato', lat:20.6767, lng:-101.3552},
  {id:'celaya', name:'Celaya', state:'Guanajuato', lat:20.5233, lng:-100.8154},
  {id:'queretaro', name:'Querétaro', state:'Querétaro', lat:20.5888, lng:-100.3899},
  {id:'guadalajara', name:'Guadalajara', state:'Jalisco', lat:20.6597, lng:-103.3496},
  {id:'morelia', name:'Morelia', state:'Michoacán', lat:19.7008, lng:-101.1844},
  {id:'toluca', name:'Toluca', state:'Estado de México', lat:19.2926, lng:-99.6557},
  {id:'cdmx', name:'Ciudad de México', state:'CDMX', lat:19.4326, lng:-99.1332},
  {id:'pachuca', name:'Pachuca', state:'Hidalgo', lat:20.1011, lng:-98.7591},
  {id:'puebla', name:'Puebla', state:'Puebla', lat:19.0414, lng:-98.2063},
  {id:'cuernavaca', name:'Cuernavaca', state:'Morelos', lat:18.9242, lng:-99.2216},
  {id:'veracruz', name:'Veracruz', state:'Veracruz', lat:19.1738, lng:-96.1342},
  {id:'cordoba', name:'Córdoba', state:'Veracruz', lat:18.8843, lng:-96.9333},
  {id:'coatzacoalcos', name:'Coatzacoalcos', state:'Veracruz', lat:18.1361, lng:-94.4547},
  {id:'oaxaca', name:'Oaxaca', state:'Oaxaca', lat:17.0732, lng:-96.7266},
  {id:'tuxtla', name:'Tuxtla Gutiérrez', state:'Chiapas', lat:16.7516, lng:-93.1161},
  {id:'villahermosa', name:'Villahermosa', state:'Tabasco', lat:17.9895, lng:-92.9475},
  {id:'merida', name:'Mérida', state:'Yucatán', lat:20.9674, lng:-89.5926},
  {id:'cancun', name:'Cancún', state:'Quintana Roo', lat:21.1619, lng:-86.8515},
  {id:'acapulco', name:'Acapulco', state:'Guerrero', lat:16.8531, lng:-99.8237},
  {id:'colima', name:'Colima', state:'Colima', lat:19.2433, lng:-103.7247},
  {id:'manzanillo', name:'Manzanillo', state:'Colima', lat:19.1138, lng:-104.3383},
  {id:'tepic', name:'Tepic', state:'Nayarit', lat:21.5041, lng:-104.8942},
  {id:'mazatlan', name:'Mazatlán', state:'Sinaloa', lat:23.2494, lng:-106.4111},
  {id:'culiacan', name:'Culiacán', state:'Sinaloa', lat:24.8091, lng:-107.3940},
  {id:'los_mochis', name:'Los Mochis', state:'Sinaloa', lat:25.7920, lng:-108.9860},
  {id:'hermosillo', name:'Hermosillo', state:'Sonora', lat:29.0729, lng:-110.9559},
];

/* riesgo: 'bajo' | 'medio' | 'alto'  — según corredores documentados de mayor incidencia de robo a
   transporte de carga (Arco Norte, Puebla–Veracruz 150D, Querétaro–Irapuato, Autopista del Sol, etc.) */
const HERMAR_EDGES = [
  ['nuevo_laredo','monterrey', 230, 150, 450, 'medio', ['Sabinas Hidalgo']],
  ['nuevo_laredo','reynosa', 140, 100, 130, 'medio', ['Camargo']],
  ['reynosa','monterrey', 200, 140, 380, 'alto', ['China','General Bravo']],
  ['reynosa','matamoros', 100, 70, 0, 'medio', []],
  ['monterrey','saltillo', 85, 60, 120, 'bajo', ['Santa Catarina']],
  ['monterrey','cd_victoria', 285, 200, 350, 'medio', ['Linares','Villagrán']],
  ['cd_victoria','tampico', 260, 190, 300, 'medio', ['Llera']],
  ['cd_victoria','san_luis_potosi', 330, 220, 320, 'medio', ['Ciudad Mante']],
  ['piedras_negras','saltillo', 260, 180, 200, 'medio', ['Nueva Rosita']],
  ['saltillo','torreon', 260, 170, 280, 'medio', ['Paila']],
  ['saltillo','san_luis_potosi', 350, 230, 420, 'medio', ['Matehuala Sur']],
  ['saltillo','matehuala', 220, 150, 180, 'medio', ['Los Muertos']],
  ['torreon','durango', 260, 180, 250, 'medio', ['Cuencamé']],
  ['torreon','chihuahua', 480, 300, 300, 'alto', ['Jiménez']],
  ['chihuahua','juarez', 360, 220, 280, 'medio', ['Sueco']],
  ['chihuahua','hermosillo', 480, 340, 0, 'alto', []],
  ['matehuala','san_luis_potosi', 130, 90, 100, 'bajo', []],
  ['san_luis_potosi','zacatecas', 190, 130, 150, 'bajo', []],
  ['san_luis_potosi','queretaro', 200, 140, 260, 'bajo', ['Bocas']],
  ['san_luis_potosi','tampico', 350, 240, 300, 'medio', ['Ciudad Valles']],
  ['zacatecas','aguascalientes', 120, 80, 90, 'bajo', []],
  ['aguascalientes','leon', 130, 90, 100, 'bajo', []],
  ['aguascalientes','guadalajara', 230, 150, 220, 'bajo', ['Ojuelos']],
  ['leon','irapuato', 45, 35, 40, 'bajo', []],
  ['irapuato','celaya', 55, 40, 45, 'bajo', []],
  ['irapuato','guadalajara', 210, 140, 240, 'medio', ['La Piedad']],
  ['celaya','queretaro', 65, 45, 60, 'bajo', []],
  ['queretaro','cdmx', 220, 150, 280, 'bajo', ['Palmillas','Tepotzotlán']],
  ['queretaro','irapuato', 110, 75, 110, 'alto', ['Apaseo']],
  ['queretaro','puebla', 280, 200, 380, 'alto', ['Arco Norte']],
  ['guadalajara','morelia', 300, 210, 280, 'medio', ['La Piedad Sur']],
  ['guadalajara','tepic', 220, 160, 190, 'medio', ['Compostela']],
  ['guadalajara','colima', 220, 160, 200, 'alto', ['Zapotiltic']],
  ['guadalajara','manzanillo', 300, 210, 260, 'medio', ['Colima Norte']],
  ['morelia','toluca', 160, 120, 150, 'medio', ['Zitácuaro']],
  ['toluca','cdmx', 65, 60, 50, 'bajo', ['La Marquesa']],
  ['cdmx','puebla', 130, 100, 140, 'bajo', ['Río Frío']],
  ['cdmx','cuernavaca', 85, 65, 90, 'bajo', ['Tlalpan']],
  ['cdmx','pachuca', 100, 75, 90, 'bajo', []],
  ['puebla','veracruz', 280, 200, 320, 'alto', ['Cuota Puebla-Córdoba','Fortín']],
  ['puebla','cordoba', 190, 140, 220, 'medio', ['Amozoc']],
  ['cordoba','veracruz', 100, 75, 110, 'medio', []],
  ['veracruz','coatzacoalcos', 300, 210, 280, 'medio', ['Cosoleacaque']],
  ['puebla','oaxaca', 300, 220, 280, 'medio', ['Tehuacán']],
  ['oaxaca','tuxtla', 280, 260, 0, 'alto', []],
  ['tuxtla','villahermosa', 290, 220, 150, 'medio', []],
  ['coatzacoalcos','villahermosa', 150, 110, 100, 'medio', []],
  ['villahermosa','merida', 470, 320, 350, 'bajo', ['Champotón']],
  ['merida','cancun', 320, 220, 250, 'bajo', ['Pisté']],
  ['cuernavaca','acapulco', 260, 200, 280, 'alto', ['Palo Blanco','Chichihualco']],
  ['colima','manzanillo', 100, 75, 60, 'medio', []],
  ['tepic','mazatlan', 220, 160, 180, 'medio', ['Villa Unión']],
  ['mazatlan','culiacan', 210, 150, 190, 'alto', ['Costa Rica']],
  ['culiacan','los_mochis', 200, 140, 150, 'alto', ['Guasave']],
  ['los_mochis','hermosillo', 400, 260, 220, 'medio', ['Ciudad Obregón']],
  ['durango','mazatlan', 300, 240, 250, 'medio', ['Espinazo del Diablo']],
  ['hermosillo','nogales', 280, 180, 180, 'bajo', []],
  ['hermosillo','mexicali', 500, 320, 0, 'medio', []],
  ['mexicali','tijuana', 180, 130, 0, 'bajo', []],
];

/* Autonomía de tanque de referencia para el planificador de combustible (litros y rendimiento km/l por unidad real de la flota) */
const HERMAR_FUEL_PROFILES = {
  '3.5 Ton (Gasolina)': { tankLiters: 115, kmPerLiter: 6.5, fuelType: 'Gasolina' },
  '1.5 Ton (Gasolina)': { tankLiters: 70, kmPerLiter: 9.5, fuelType: 'Gasolina' },
  'Partner (Diésel)': { tankLiters: 60, kmPerLiter: 15, fuelType: 'Diésel' },
  'Tornado (Gasolina)': { tankLiters: 61, kmPerLiter: 10, fuelType: 'Gasolina' },
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { HERMAR_NODES, HERMAR_EDGES, HERMAR_FUEL_PROFILES };
}
