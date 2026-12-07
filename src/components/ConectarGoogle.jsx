import { useEffect, useState } from "react";
import { C } from "../constants";
import { Btn } from "./UI";
import { conectar, desconectar, tokenValido, emailConectado, getConfigGoogle } from "../google-calendar";

// Botón compacto para conectar/desconectar la cuenta de Google del vendedor logeado.
// Si el admin aún no cargó el Client ID, se muestra deshabilitado con un tooltip.
export default function ConectarGoogle({ compacto = false }) {
  const [conectado, setConectado] = useState(tokenValido());
  const [email, setEmail] = useState(emailConectado());
  const [configurado, setConfigurado] = useState(true);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { (async () => {
    const cfg = await getConfigGoogle();
    setConfigurado(!!cfg.clientId);
  })(); }, []);

  const hacerConectar = async () => {
    setCargando(true); setError("");
    try {
      const t = await conectar();
      setConectado(true);
      setEmail(t.email || null);
    } catch (e) { setError(e.message || String(e)); }
    setCargando(false);
  };

  const hacerDesconectar = async () => {
    await desconectar();
    setConectado(false);
    setEmail(null);
  };

  if (!configurado) {
    return (
      <div style={{ fontSize: 11, color: C.gray500, padding: "6px 10px", background: C.gray100, borderRadius: 8 }}>
        Google Calendar sin configurar (admin).
      </div>
    );
  }

  if (conectado) {
    return (
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span style={{ fontSize: 11, color: C.green, fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}>
          ● Google Calendar conectado{email && !compacto && ` · ${email}`}
        </span>
        <Btn size="sm" onClick={hacerDesconectar}>Desconectar</Btn>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <Btn size="sm" variant="primary" onClick={hacerConectar} disabled={cargando}>
        {cargando ? "Conectando…" : "📅 Conectar Google Calendar"}
      </Btn>
      {error && <span style={{ fontSize: 11, color: C.red }}>{error}</span>}
    </div>
  );
}
