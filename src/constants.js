export const USERS = [
  { id:"mika",      name:"Mika",           role:"gerente",        avatar:"MI" },
  { id:"sebastian", name:"Sebastian",       role:"vendedor",       avatar:"SE" },
  { id:"juanba",    name:"Juanba",          role:"vendedor",       avatar:"JB" }, // dado de baja el 2026-11-25, reactivado el 2026-12-17
  { id:"paty",      name:"Paty",            role:"vendedor",       avatar:"PA" },
  { id:"stefano",   name:"Stefano",         role:"inactivo",       avatar:"ST" }, // dado de baja (2026-11-25)
  { id:"mateo",     name:"Mateo",           role:"marketing",      avatar:"MA" },
  { id:"admin",     name:"Administración",  role:"admin",          avatar:"AD" },
  { id:"lucas",     name:"Lucas",           role:"inactivo",       avatar:"LU" },
  { id:"gonzalo",   name:"Gonzalo",         role:"gerente_general",avatar:"GO" },
];

export const SELLERS = ["sebastian","juanba","paty","stefano","lucas"];
export const SELLERS_ACTIVE = ["sebastian","juanba","paty"];

// El login usa Firebase Auth: las cuentas se crean con scripts/crear-usuarios.mjs (sin contraseñas en el código).

// ── PROSPECTOS (agente de prospección: veocasas-prospector/, colección prospeccion_leads) ──
// La gerente asigna prospectos a vendedores; el agente nunca asigna por su cuenta.
export const ASIGNABLES = ["sebastian","juanba","paty","mika"];
// Vendedores dados de baja: no entran al CRM ni se les asigna nada, pero sus ventas y su historial quedan.
// Para dar de baja a alguien: role "inactivo" en USERS y el paso baja_usuarios del panel del agente.
export const DADOS_DE_BAJA = USERS.filter(u => u.role === "inactivo").map(u => u.id);

export const ESTADOS_PROSPECTO = {
  nuevo:{label:"Buscando email",color:"gray"},
  listo:{label:"En cola del agente",color:"gray"},
  en_secuencia:{label:"El agente le escribe",color:"blue"},
  conversando:{label:"Conversando con el agente",color:"blue"},
  derivado:{label:"Interesada",color:"red"},
  manual:{label:"Asignada a vendedor",color:"amber"},
  sin_respuesta:{label:"No respondió",color:"gray"},
  no_interesado:{label:"No interesada",color:"gray"},
  sin_email:{label:"Sin email",color:"gray"},
  cliente:{label:"Cliente",color:"green"},
  ex_cliente:{label:"Ex cliente",color:"amber"},
  rebotado:{label:"Email rebotado",color:"gray"},
  baja:{label:"Pidió no recibir correos",color:"gray"},
};

// Resultados que registra el vendedor al contactar un prospecto
export const RESULTADOS_GESTION = [
  {id:"sin_respuesta",label:"Sin respuesta"},
  {id:"contactado",label:"Contactado, en conversación"},
  {id:"volver",label:"Volver a contactar"},
  {id:"reunion_agendada",label:"Reunión agendada"},
  {id:"reunion_realizada",label:"Reunión realizada"},
  {id:"interesada",label:"Interesada, pidió propuesta"},
  {id:"no_interesada",label:"No interesada"},
];
export const CANALES_GESTION = ["WhatsApp","Llamada","Email","Visita","Instagram"];

// EDITAR: primer mensaje de WhatsApp que se abre ya escrito ({nombre}, {vendedor})
export const MENSAJE_WHATSAPP = "Hola, ¿cómo están? Soy {vendedor}, de Veocasas, el portal inmobiliario. Les escribo para invitar a {nombre} a publicar sus propiedades con nosotros. ¿Les puedo contar en 5 minutos cómo funciona?";

// EDITAR: mensaje de WhatsApp para renovar ({nombre}, {vendedor}, {fecha} = fecha de vencimiento)
export const MENSAJE_RENOVACION = "Hola, ¿cómo están? Soy {vendedor}, de Veocasas. Les escribo porque el plan de {nombre} en Veocasas vence el {fecha}. ¿Coordinamos la renovación para que sus propiedades sigan publicadas?";

export const CRMS = ["Tera","NAI","Casasweb","Tokko","Xintel","2clics","Otro CRM","SIN CRM"];

export const PRODUCTS = [
  "Propiedades","Destacadas","Superdestacadas",
  "Super destacada Home Venta","Destacada Home Venta",
  "Super destacada Home Alquiler","Destacada Home Alquiler",
  "Índice","Producción","Banner","Desarrollos"
];

// Cantidad de cada producto de una venta. Propiedades, Destacadas, Superdestacadas y Producción tienen su
// campo propio (los usan reportes y producciones); el resto va en venta.cantidades[producto].
export const CAMPO_CANTIDAD = { Propiedades:"propiedades", Destacadas:"destacadas_q", Superdestacadas:"superdestacadas_q", "Producción":"produccion_q" };
export const cantidadDe = (v, p) => (CAMPO_CANTIDAD[p] ? v[CAMPO_CANTIDAD[p]] : v.cantidades?.[p]) || "";
export const conCantidad = (v, p, n) => CAMPO_CANTIDAD[p] ? { ...v, [CAMPO_CANTIDAD[p]]: n } : { ...v, cantidades: { ...(v.cantidades || {}), [p]: n } };
// Productos de una venta con su cantidad (incluye ventas viejas con cantidad cargada sin el producto marcado)
export const productosDe = v => {
  const sel = v.productos_seleccionados || [];
  const viejos = Object.keys(CAMPO_CANTIDAD).filter(p => p !== "Propiedades" && !sel.includes(p) && Number(cantidadDe(v, p)) > 0);
  return [...sel, ...viejos].map(p => ({ producto: p, cantidad: Number(cantidadDe(v, p)) || 0 }));
};

export const PLANES = ["50","Standard","Premium","Elite","Unique","A medida"];
export const PLANS = PLANES; // backward compat

export const PLATFORMS = ["Instagram","Facebook","LinkedIn","TikTok","Twitter/X"];

export const CIUDADES = ["Montevideo","Punta del Este","Otro"];

export const C = {
  red:"#F20000", redDark:"#cc0000", redLight:"#fff0f0",
  black:"#212121", white:"#FFFFFF",
  gray50:"#f5f5f5", gray100:"#f5f5f5", gray200:"#e0e0e0",
  gray300:"#e0e0e0", gray400:"#6b6b6b", gray500:"#6b6b6b",
  gray600:"#3a3a3a", gray700:"#3a3a3a", gray800:"#212121", gray900:"#212121",
  green:"#1a7a3e", greenLight:"#F0FDF4",
  amber:"#D97706", amberLight:"#FFFBEB",
  blue:"#2563EB", blueLight:"#EFF6FF",
};

export const TABS = {
  vendedor:[
    {id:"dashboard",label:"Dashboard"},
    {id:"ventas",label:"Mis ventas"},
    {id:"inmobiliarias",label:"Mis inmobiliarias"},
    {id:"gestiones",label:"Mis gestiones"},
    {id:"agenda",label:"Mi agenda"},
    {id:"renovaciones",label:"Renovaciones"},
    {id:"cobros",label:"Mis cobros"},
    {id:"kpis",label:"KPIs"},
    {id:"producciones",label:"Producciones"},
    {id:"disponibilidad",label:"Disponibilidad"},
    {id:"presentaciones",label:"Presentaciones"},
    {id:"documentos",label:"Documentos"},
    {id:"tareas",label:"Tareas"},
    {id:"tickets",label:"Tickets"},
  ],
  gerente:[
    {id:"dashboard_gerente",label:"Dashboard"},
    {id:"ventas",label:"Ventas"},
    {id:"inmobiliarias",label:"Inmobiliarias"},
    {id:"gestiones",label:"Gestiones"},
    {id:"agenda",label:"Agenda del equipo"},
    {id:"renovaciones",label:"Renovaciones"},
    {id:"kpis",label:"KPIs"},
    {id:"facturacion",label:"Cobros y facturación"},
    {id:"comisiones_crm",label:"Comisiones CRM"},
    {id:"reportes",label:"Reportes"},
    // {id:"comisiones",label:"Comisiones"}, // comisiones de vendedores: en pausa hasta definir las reglas
    {id:"disponibilidad",label:"Disponibilidad"},
    {id:"producciones",label:"Producciones"},
    {id:"competencias",label:"Competencias"},
    {id:"documentos",label:"Documentos"},
    {id:"tareas",label:"Tareas"},
    {id:"tickets",label:"Tickets"},
    {id:"config_ia",label:"Configuración IA"},
    {id:"config_google",label:"Configuración Google"},
  ],
  marketing:[
    {id:"producciones",label:"Producciones"},
    {id:"social",label:"Redes Sociales"},
    {id:"metricas",label:"Métricas"},
    {id:"competencias",label:"Competencias"},
    {id:"presentaciones",label:"Presentaciones"},
    {id:"documentos",label:"Documentos"},
    {id:"tareas",label:"Tareas"},
    {id:"tickets",label:"Tickets"},
  ],
  admin:[
    {id:"facturacion",label:"Cobros y facturación"},
    {id:"comisiones_crm",label:"Comisiones CRM"},
    {id:"reportes",label:"Reportes"},
    {id:"inmobiliarias",label:"Inmobiliarias"},
    {id:"tareas",label:"Tareas"},
    {id:"tickets",label:"Tickets"},
    {id:"config_ia",label:"Configuración IA"},
    {id:"config_google",label:"Configuración Google"},
  ],
  gerente_general:[
    {id:"dashboard_ggeneral",label:"Dashboard"},
    {id:"ventas_ggeneral",label:"Ventas"},
    {id:"inmobiliarias",label:"Inmobiliarias"},
    {id:"gestiones",label:"Gestiones"},
    {id:"reportes_ggeneral",label:"Reportes"}, // solo la vista comercial: cobros, facturación y comisiones son de Administración y Mika
  ],
};

export const fmt = n => new Intl.NumberFormat("es-CL",{style:"currency",currency:"CLP",maximumFractionDigits:0}).format(n||0);
export const pct = (a,b) => b>0 ? Math.round((a/b)*100) : 0;
export const daysUntil = dateStr => { if(!dateStr) return null; return Math.ceil((new Date(dateStr)-new Date())/(1000*60*60*24)); };

export const getWeekDates = (offset=0) => {
  const now=new Date(), day=now.getDay();
  const mon=new Date(now);
  mon.setDate(now.getDate()-(day===0?6:day-1)+offset*7);
  const sun=new Date(mon); sun.setDate(mon.getDate()+6);
  return {
    inicio:mon.toISOString().split("T")[0],
    fin:sun.toISOString().split("T")[0],
    label:`${mon.getDate()}/${mon.getMonth()+1} - ${sun.getDate()}/${sun.getMonth()+1}`
  };
};

// ISO week string: "2025-W22"
export const getISOWeek = (offset=0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset*7);
  const jan4 = new Date(d.getFullYear(),0,4);
  const dayOfYear = Math.floor((d-new Date(d.getFullYear(),0,0))/(24*60*60*1000));
  const weekNum = Math.ceil((dayOfYear+jan4.getDay()-1)/7);
  return `${d.getFullYear()}-W${String(weekNum).padStart(2,"0")}`;
};

// Cuotas de una venta: src/cuotas.js (único cálculo para todas las pantallas)

// Calcular comisión mensual de un vendedor para una venta
export const calcComisionMensual = (venta, porcentaje) => {
  if(!venta || venta.estado==="cancelada") return 0;
  const meses = venta.num_cuotas||1;
  const montoPorMes = venta.total / meses;
  return Math.round(montoPorMes * (porcentaje/100));
};
