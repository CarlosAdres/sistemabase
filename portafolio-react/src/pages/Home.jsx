import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch, API_URL } from "../api/client";

export default function Home() {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [contacto, setContacto] = useState({
    nombre: "",
    email: "",
    telefono: "",
    tipo_proyecto: "",
    mensaje: "",
  });
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    apiFetch("/api/inicio")
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => setDatos(json))
      .catch((err) => setError(`Error al conectar con Flask: ${err.message}`));
  }, []);

  const handleEnviar = async (e) => {
    e.preventDefault();
    setAviso("");
    const res = await apiFetch("/contacto", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...contacto, canal: "guardar" }),
    });
    const out = await res.json();
    if (res.ok && out.ok) {
      setAviso(out.mensaje);
      setContacto({ nombre: "", email: "", telefono: "", tipo_proyecto: "", mensaje: "" });
    } else {
      setAviso(out.error || "No se pudo enviar el mensaje.");
    }
  };

  if (error) return <div style={{ padding: 24, color: "#f87171" }}>{error}</div>;
  if (!datos) return <div style={{ padding: 24, color: "#f3f4f6" }}>Conectando con API...</div>;

  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: 24, color: "#f3f4f6" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <strong>{datos.config?.nombre_marca || "equipo.dev"}</strong>
        <Link to="/login">Login Admin</Link>
      </header>

      <section style={{ marginTop: 32 }}>
        <h1>{datos.config?.titulo_hero}</h1>
        <p>{datos.config?.subtitulo_hero}</p>
        <h3>Integrantes ({datos.integrantes?.length || 0})</h3>
        <ul>
          {(datos.integrantes || []).map((m) => (
            <li key={m.id}>
              {m.nombre} — {m.rol}
            </li>
          ))}
        </ul>
      </section>

      <section style={{ marginTop: 32 }}>
        <h3>Proyectos ({datos.proyectos?.length || 0})</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 16 }}>
          {(datos.proyectos || []).map((p) => (
            <div key={p.id} style={{ border: "1px solid #334155", borderRadius: 8, padding: 12 }}>
              {p.imagen_url && (
                <img
                  src={p.imagen_url.startsWith("http") ? p.imagen_url : `${API_URL}${p.imagen_url}`}
                  alt={p.titulo}
                  style={{ width: "100%", height: 130, objectFit: "cover", borderRadius: 6 }}
                />
              )}
              <h4>{p.titulo}</h4>
              <p>{p.descripcion}</p>
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginTop: 32 }}>
        <h3>Prueba de Contacto</h3>
        {aviso && <p>{aviso}</p>}
        <form onSubmit={handleEnviar} style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 460 }}>
          <input
            placeholder="Nombre *"
            value={contacto.nombre}
            onChange={(e) => setContacto({ ...contacto, nombre: e.target.value })}
            required
          />
          <input
            type="email"
            placeholder="Correo *"
            value={contacto.email}
            onChange={(e) => setContacto({ ...contacto, email: e.target.value })}
            required
          />
          <textarea
            placeholder="Mensaje *"
            value={contacto.mensaje}
            onChange={(e) => setContacto({ ...contacto, mensaje: e.target.value })}
            required
          />
          <button type="submit">Enviar prueba</button>
        </form>
      </section>
    </div>
  );
}