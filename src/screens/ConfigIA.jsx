import { useEffect, useState } from "react";
import { C } from "../constants";
import { Card, Btn, Field, inp } from "../components/UI";
import { getConfigIA, setConfigIA, MODELO_DEFECTO, llamarIA } from "../ia";

export default function ConfigIA({ currentUser }) {
  const [cfg, setCfg] = useState({ apiKey: "", model: MODELO_DEFECTO });
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState("");
  const [prueba, setPrueba] = useState("");

  const esAdmin = ["gerente", "admin"].includes(currentUser.role);

  useEffect(() => { (async () => {
    const actual = await getConfigIA();
    setCfg({ apiKey: actual.apiKey || "", model: actual.model || MODELO_DEFECTO });
    setCargando(false);
  })(); }, []);

  const guardar = async () => {
    setGuardando(true); setMsg("");
    try {
      await setConfigIA({ apiKey: cfg.apiKey.trim(), model: cfg.model.trim() || MODELO_DEFECTO });
      setMsg("✓ Guardado.");
    } catch (e) { setMsg("Error: " + e.message); }
    setGuardando(false);
  };

  const probar = async () => {
    setPrueba("Probando…");
    try {
      const r = await llamarIA({ prompt: "Decí 'OK' si me podés leer.", maxTokens: 20 });
      setPrueba("✓ Conexión OK. Respuesta: " + r);
    } catch (e) { setPrueba("✗ " + e.message); }
  };

  if (!esAdmin) return <div style={{ padding: "1.5rem", color: C.gray500 }}>Solo gerencia o admin pueden configurar la IA.</div>;

  return (
    <div style={{ padding: "1.5rem", maxWidth: 640 }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: C.black }}>Configuración IA</div>
        <div style={{ fontSize: 12, color: C.gray500, marginTop: 2 }}>
          API key de Anthropic (Claude) para las funciones con IA del CRM: extracción de competencias, resumen semanal, etc.
        </div>
      </div>

      <Card>
        {cargando ? <div>Cargando…</div> : (
          <>
            <Field label="API Key de Anthropic" hint="Se guarda en Firestore (config/ia). La podés rotar cuando quieras.">
              <input type="password" value={cfg.apiKey} onChange={e => setCfg(c => ({ ...c, apiKey: e.target.value }))} style={inp} placeholder="sk-ant-api…" />
            </Field>
            <div style={{ marginTop: 12 }}>
              <Field label="Modelo" hint={`Por defecto ${MODELO_DEFECTO}. Podés poner otro ID de Anthropic (ej: claude-opus-5-5, claude-haiku-5-5).`}>
                <input value={cfg.model} onChange={e => setCfg(c => ({ ...c, model: e.target.value }))} style={inp} placeholder={MODELO_DEFECTO} />
              </Field>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 16, flexWrap: "wrap" }}>
              <Btn variant="primary" onClick={guardar} disabled={guardando || !cfg.apiKey.trim()}>{guardando ? "Guardando…" : "Guardar"}</Btn>
              <Btn onClick={probar} disabled={!cfg.apiKey.trim()}>Probar conexión</Btn>
            </div>
            {msg && <div style={{ marginTop: 10, fontSize: 12, color: msg.startsWith("✓") ? C.green : C.red }}>{msg}</div>}
            {prueba && <div style={{ marginTop: 6, fontSize: 12, color: prueba.startsWith("✓") ? C.green : C.red }}>{prueba}</div>}
          </>
        )}
      </Card>

      <div style={{ marginTop: 20, padding: "10px 14px", background: "#FFF8E1", border: "1px solid #F5A623", borderRadius: 8, fontSize: 12, color: "#6B4800" }}>
        <strong>Importante:</strong> esta app corre en el navegador. La API key se guarda encriptada en Firestore pero cualquier persona con acceso al CRM podría extraerla con las devtools. Para uso interno con usuarios de confianza es aceptable. Si el equipo crece o se expone fuera, hay que mover las llamadas a Cloud Functions.
      </div>
    </div>
  );
}
