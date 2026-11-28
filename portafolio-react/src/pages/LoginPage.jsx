import { useState } from 'react'
import { post } from '../lib'

export default function LoginPage({ onNavigate, onSuccess }) {
  const [reg, setReg] = useState(false)
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(false)

  const irA = (ruta) => {
    if (typeof onNavigate === 'function') {
      onNavigate(ruta)
      return
    }
    window.history.pushState({}, '', ruta)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErr('')
    setLoading(true)

    const f = new FormData(e.currentTarget)
    const payload = {
      email: String(f.get('email') || '').trim(),
      password: String(f.get('password') || ''),
    }
    if (reg) {
      payload.nombre = String(f.get('nombre') || '').trim()
      payload.codigo = String(f.get('codigo') || '')
    }

    try {
      const r = await post(reg ? '/registro' : '/login', payload)
      const ok = r._s >= 200 && r._s < 300 && r.ok !== false
      if (ok) {
        if (typeof onSuccess === 'function') onSuccess(r)
        irA('/admin')
      } else {
        setErr(
          r.error ||
            (reg ? 'No se pudo crear la cuenta.' : 'No se pudo iniciar sesión.')
        )
      }
    } catch {
      setErr('No se pudo conectar con el servidor.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="wrap" style={{ paddingBlock: 64, maxWidth: 460 }}>
      <div className="card">
        <h1 style={{ fontSize: 32, marginBottom: 8 }}>
          {reg ? 'Crear cuenta de administrador' : 'Acceso administrador'}
        </h1>
        <p className="lead" style={{ marginBottom: 20 }}>
          {reg
            ? 'Necesitas el código de invitación del equipo para crear una cuenta.'
            : 'Inicia sesión para gestionar proyectos, equipo, configuración y mensajes.'}
        </p>

        <form onSubmit={handleSubmit} noValidate>
          {reg && (
            <>
              <label htmlFor="ln">Nombre</label>
              <input id="ln" name="nombre" autoComplete="name" />
            </>
          )}

          <label htmlFor="le">Correo electrónico</label>
          <input id="le" name="email" type="email" autoComplete="username" />

          <label htmlFor="lp">Contraseña</label>
          <input
            id="lp"
            name="password"
            type="password"
            autoComplete={reg ? 'new-password' : 'current-password'}
          />

          {reg && (
            <>
              <label htmlFor="lc">Código de invitación</label>
              <input id="lc" name="codigo" type="password" autoComplete="off" />
            </>
          )}

          <p className="err" role="alert">
            {err}
          </p>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn p" style={{ flex: 1 }} disabled={loading}>
              {loading ? 'Procesando...' : reg ? 'Crear cuenta' : 'Entrar'}
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => irA('/')}
            >
              Volver al inicio
            </button>
          </div>

          <p className="hint">
            <a
              href="#toggle-mode"
              onClick={(e) => {
                e.preventDefault()
                setReg((prev) => !prev)
                setErr('')
              }}
            >
              {reg ? 'Ya tengo cuenta' : 'Crear cuenta de administrador'}
            </a>
          </p>
        </form>
      </div>
    </main>
  )
}