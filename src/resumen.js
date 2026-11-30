// Resumen semanal generado por IA: toma los datos de la última semana (ventas, cuotas, gestiones, renovaciones)
// y le pide a Claude un resumen ejecutivo en español rioplatense para gerencia.
import { USERS } from "./constants";
import { llamarIA } from "./ia";
import { enPesos, fmtMoneda } from "./moneda";
import { renovaciones } from "./renovaciones";
import { cuotasDelMes, mesActual } from "./cuotas";

const nombre = id => USERS.find(u => u.id === id)?.name || id;
const hoy = () => new Date().toISOString().slice(0, 10);
const haceDias = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };

export const datosSemana = ({ sales, prospectos }) => {
  const inicio = haceDias(7);
  const fin = hoy();
  const ventasSem = sales.filter(s => s.estado !== "cancelada" && s.fecha_inicio >= inicio && s.fecha_inicio <= fin);
  const canceladasSem = sales.filter(s => s.estado === "cancelada" && String(s.updated_at || s.created_at || "").slice(0, 10) >= inicio);
  const totalVendidoUYU = ventasSem.reduce((a, s) => a + enPesos(s.total, s), 0);
  const ventasPorVendedor = Object.entries(ventasSem.reduce((a, s) => {
    const k = s.ejecutivo;
    a[k] = a[k] || { cant: 0, total: 0 };
    a[k].cant++; a[k].total += enPesos(s.total, s);
    return a;
  }, {})).map(([id, v]) => ({ vendedor: nombre(id), cantidad: v.cant, total: v.total }));

  // Cuotas del mes: pendientes vs pagadas
  const ym = mesActual();
  const cuotasMes = sales.filter(s => s.estado !== "cancelada").flatMap(s => cuotasDelMes(s, ym));
  const pendientes = cuotasMes.filter(c => !c.pagada).length;
  const pagadas = cuotasMes.filter(c => c.pagada).length;
  const montoPendiente = cuotasMes.filter(c => !c.pagada).reduce((a, c) => a + (c.monto || 0), 0);

  // Renovaciones próximas y vencidas
  const ren = renovaciones(sales);
  const porVencer30 = ren.filter(r => r.estado === "vence_30");
  const vencidasRen = ren.filter(r => r.estado === "vencida");
  const renovadasSem = ren.filter(r => r.estado === "renovada").slice(0, 5);

  // Prospectos: con gestión en la semana
  const prospectosActivos = (prospectos || []).filter(p => (p.gestiones || []).some(g => String(g.fecha || "").slice(0, 10) >= inicio));
  const prospectosNuevos = (prospectos || []).filter(p => String(p.created_at || "").slice(0, 10) >= inicio);

  return {
    periodo: { inicio, fin },
    ventas: {
      cantidad: ventasSem.length,
      total_uyu: totalVendidoUYU,
      por_vendedor: ventasPorVendedor,
      canceladas: canceladasSem.length,
    },
    cobros: {
      cuotas_mes_total: cuotasMes.length,
      pagadas, pendientes,
      monto_pendiente_mes: montoPendiente,
    },
    renovaciones: {
      por_vencer_30_dias: porVencer30.length,
      ya_vencidas: vencidasRen.length,
      renovadas_recientes: renovadasSem.length,
      detalle_urgente: [...vencidasRen, ...porVencer30].slice(0, 8).map(r => ({
        inmobiliaria: r.venta.inmobiliaria,
        vendedor: nombre(r.venta.ejecutivo),
        vence: r.venta.fecha_fin,
        dias: r.dias,
        estado: r.estado,
      })),
    },
    prospectos: {
      con_gestion_semana: prospectosActivos.length,
      nuevos: prospectosNuevos.length,
    },
  };
};

export const generarResumen = async (datos, { contexto = "" } = {}) => {
  const prompt = `Sos un analista comercial de Veo Casas (portal inmobiliario en Uruguay). Generá un resumen ejecutivo de la semana para la gerencia (Mika), en español rioplatense, claro y accionable.

Datos reales de la semana (del ${datos.periodo.inicio} al ${datos.periodo.fin}):
${JSON.stringify(datos, null, 2)}
${contexto ? "\nContexto adicional del usuario: " + contexto : ""}

Devolvé el resumen en Markdown con exactamente estas secciones:

## Lo más importante
(2-3 bullets con lo más relevante de la semana)

## Ventas
(número de ventas, total facturado en UYU, quién vendió más, ventas canceladas si hubo)

## Cobros
(cuotas pagadas vs pendientes del mes, monto pendiente)

## Riesgos y alertas
(renovaciones vencidas o por vencer, lo que hay que atacar sí o sí)

## Prospectos
(actividad del equipo en gestiones nuevas)

## Qué hacer esta semana
(3-5 acciones concretas en bullet, priorizadas)

Sé específico: nombrá las inmobiliarias y vendedores cuando corresponda. No inventes datos: usá solo los del JSON. Si algún número es cero o no aplica, decilo en una frase y seguí.`;

  return llamarIA({
    prompt,
    sistema: "Sos un analista comercial que escribe en español rioplatense. Resumís con honestidad: si no hay datos, lo decís.",
    maxTokens: 2500,
  });
};
