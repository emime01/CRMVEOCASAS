import { useEffect, useState } from "react";
import { C } from "../constants";
import { Card, Btn, Field, inp } from "../components/UI";
import { getConfigGoogle, setConfigGoogle } from "../google-calendar";

export default function ConfigGoogle({ currentUser }) {
  const esAdmin = ["gerente", "admin"].includes(currentUser.role);
  const [cfg, setCfg] = useState({ clientId: "", calendarId: "primary" });
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => { (async () => {
    const actual = await getConfigGoogle();
    setCfg({ clientId: actual.clientId || "", calendarId: actual.calendarId || "primary" });
    setCargando(false);
  })(); }, []);

  const guardar = async () => {
    setGuardando(true); setMsg("");
    try {
      await setConfigGoogle({ clientId: cfg.clientId.trim(), calendarId: cfg.calendarId.trim() || "primary" });
      setMsg("✓ Guardado.");
    } catch (e) { setMsg("Error: " + e.message); }
    setGuardando(false);
  };

  if (!esAdmin) return <div style={{ padding: "1.5rem", color: C.gray500 }}>Solo gerencia o admin pueden configurar Google.</div>;

  const origen = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div style={{ padding: "1.5rem", maxWidth: 720 }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: C.black }}>Configuración Google</div>
        <div style={{ fontSize: 12, color: C.gray500, marginTop: 2 }}>
          OAuth Client ID de Google Cloud para que los vendedores puedan conectar su Google Calendar y que la agenda del CRM se sincronice como eventos propios.
        </div>
      </div>

      <Card>
        {cargando ? <div>Cargando…</div> : (
          <>
            <Field label="Client ID (OAuth 2.0 Web application)" hint="Formato: 123456789-xxxxxxxxxx.apps.googleusercontent.com">
              <input value={cfg.clientId} onChange={e => setCfg(c => ({ ...c, clientId: e.target.value }))} style={inp} placeholder="123456…-xxxxx.apps.googleusercontent.com" />
            </Field>
            <div style={{ marginTop: 12 }}>
              <Field label="Calendar ID destino" hint='"primary" = el calendar principal del usuario que se conecta. También podés poner el ID de un calendar compartido.'>
                <input value={cfg.calendarId} onChange={e => setCfg(c => ({ ...c, calendarId: e.target.value }))} style={inp} placeholder="primary" />
              </Field>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
              <Btn variant="primary" onClick={guardar} disabled={guardando || !cfg.clientId.trim()}>{guardando ? "Guardando…" : "Guardar"}</Btn>
            </div>
            {msg && <div style={{ marginTop: 10, fontSize: 12, color: msg.startsWith("✓") ? C.green : C.red }}>{msg}</div>}
          </>
        )}
      </Card>

      <Card style={{ marginTop: 20 }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: C.black, marginBottom: 10 }}>Cómo generar el Client ID</div>
        <ol style={{ fontSize: 12, color: C.gray700, lineHeight: 1.7, paddingLeft: 20 }}>
          <li>Entrá a <a href="https://console.cloud.google.com" target="_blank" rel="noreferrer" style={{ color: C.red }}>console.cloud.google.com</a> con la cuenta de Google corporativa.</li>
          <li>Creá un proyecto (o usá el de Movimagen que ya existe).</li>
          <li><strong>APIs y servicios → Biblioteca</strong> → buscar <strong>Google Calendar API</strong> → Habilitar.</li>
          <li><strong>APIs y servicios → Credenciales</strong> → Crear credenciales → ID de cliente de OAuth 2.0.</li>
          <li>Tipo de aplicación: <strong>Aplicación web</strong>.</li>
          <li>En <strong>Orígenes de JavaScript autorizados</strong> agregar: <code style={{ background: C.gray100, padding: "2px 6px", borderRadius: 4 }}>{origen}</code></li>
          <li>Guardar y copiar el Client ID que te da (termina en <code>.apps.googleusercontent.com</code>) y pegarlo acá arriba.</li>
          <li>En <strong>Pantalla de consentimiento OAuth</strong>, si el proyecto es "Interno" de la organización no hace falta verificación. Si es "Externo" Google puede requerir aprobar la app (podés limitar a tus 9 usuarios como testers mientras tanto).</li>
        </ol>
      </Card>
    </div>
  );
}
