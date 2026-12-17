import { cicloDiario, cicloFrecuente, prospectar, reintentarSinEmail, buscarDirectorios } from '@/lib/pasos';
import { reloj } from '@/lib/util';
import { fusionarRepetidas } from '@/lib/fusion';
import { sincronizarClientesCRM } from '@/lib/crm';
import { importarBaseOficial } from '@/lib/baseOficial';
import { importarVentasPlanilla } from '@/lib/ventasPlanilla';
import { marcarCuotas } from '@/lib/cuotasEstado';
import { bajaUsuarios, altaUsuarios } from '@/lib/usuarios';
import { auditarVentas } from '@/lib/ventasAuditoria';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// Protegido por middleware (clave del panel)
export async function POST(req) {
  const paso = new URL(req.url).searchParams.get('paso');
  try {
    if (paso === 'prospectar') return Response.json({ encontrados: await prospectar(reloj()(280_000)) });
    if (paso === 'crm') return Response.json(await sincronizarClientesCRM());
    // base oficial (planilla de los vendedores), ya cruzada: body {filas:[...]}; ?aplicar=1 para escribir
    // ventas de la planilla del equipo comercial, ya en formato del CRM: body {ventas:[...]}; ?aplicar=1 para escribir
    if (paso === 'ventas_planilla') {
      const { ventas, cancelar } = await req.json();
      return Response.json(await importarVentasPlanilla(ventas || [], { aplicar: new URL(req.url).searchParams.get('aplicar') === '1', cancelar: cancelar || [] }));
    }
    // ventas: qué cambió desde `antes` (ISO) y cuáles se editaron en el CRM desde `desde`; restaurar: ids (+ campos) con ?aplicar=1
    // estado de cuotas del control de cobranza (facturadas/pagadas): body {cuotas:[...]}; ?aplicar=1 para escribir
    if (paso === 'cuotas_estado') {
      const { cuotas } = await req.json();
      return Response.json(await marcarCuotas(cuotas || [], { aplicar: new URL(req.url).searchParams.get('aplicar') === '1' }));
    }
    if (paso === 'ventas_auditoria') {
      const body = await req.json();
      return Response.json(await auditarVentas({ ...body, aplicar: new URL(req.url).searchParams.get('aplicar') === '1' }));
    }
    // volver a dar de alta usuarios dados de baja: body {ids:[...], rol?}; ?aplicar=1 para escribir
    if (paso === 'alta_usuarios') {
      const { ids, rol } = await req.json();
      return Response.json(await altaUsuarios(ids || [], { aplicar: new URL(req.url).searchParams.get('aplicar') === '1', rol }));
    }
    // dar de baja usuarios del CRM: body {ids:[...], reasignarA?}; ?aplicar=1 para escribir
    if (paso === 'baja_usuarios') {
      const { ids, reasignarA } = await req.json();
      return Response.json(await bajaUsuarios(ids || [], { aplicar: new URL(req.url).searchParams.get('aplicar') === '1', reasignarA }));
    }
    if (paso === 'base_oficial') {
      const { filas } = await req.json();
      return Response.json(await importarBaseOficial(filas || [], { aplicar: new URL(req.url).searchParams.get('aplicar') === '1' }));
    }
    // fusionar: ?aplicar=1 para escribir; sin eso muestra qué haría
    if (paso === 'fusionar') return Response.json(await fusionarRepetidas({ aplicar: new URL(req.url).searchParams.get('aplicar') === '1' }));
    if (paso === 'directorios') return Response.json(await buscarDirectorios(reloj()(280_000), new URL(req.url).searchParams.get('solo') || ''));
    if (paso === 'reintentar_sin_email') return Response.json(await reintentarSinEmail());
    if (paso === 'frecuente') return Response.json(await cicloFrecuente(reloj()));
    return Response.json(await cicloDiario(reloj()));
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
