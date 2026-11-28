import { useCallback, useEffect, useRef, useState } from 'react'
import { IM, api, post, postF } from '../lib'

function Dlg({ open, onClose, id, children }) {
  const r = useRef()
  useEffect(() => {
    const d = r.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={r} id={id} onClose={onClose}>
      {open && children}
    </dialog>
  )
}

export function Contact({ open, onClose, flash }) {
  const [err, setErr] = useState('')
  const [sending, setSending] = useState(false)

  const go = async (e) => {
    e.preventDefault()
    setErr('')
    setSending(true)
    const form = e.currentTarget
    const b = Object.fromEntries(new FormData(form))
    b.canal = e.nativeEvent.submitter?.value || 'guardar'

    try {
      const r = await post('/contacto', b)
      if (r.ok) {
        form.reset()
        onClose()
        if (flash) flash(r.mensaje || 'Mensaje enviado.')
        if (r.whatsapp_url) window.open(r.whatsapp_url, '_blank', 'noopener')
      } else {
        setErr(r.error || 'No se pudo enviar.')
      }
    } catch {
      setErr('No se pudo conectar con el servidor.')
    } finally {
      setSending(false)
    }
  }

  return (
    <Dlg open={open} onClose={onClose}>
      <form onSubmit={go} noValidate>
        <h3>Enviar un mensaje</h3>
        <label htmlFor="cn">Nombre</label>
        <input id="cn" name="nombre" autoComplete="name" />
        <label htmlFor="ce">Correo electrónico</label>
        <input id="ce" name="email" type="email" autoComplete="email" />
        <label htmlFor="ct">Teléfono (opcional)</label>
        <input id="ct" name="telefono" autoComplete="tel" />
        <label htmlFor="cp">Tipo de proyecto</label>
        <select id="cp" name="tipo_proyecto" defaultValue="Sitio web">
          <option>Sitio web</option>
          <option>Sistema</option>
          <option>Otro</option>
        </select>
        <label htmlFor="cm">Mensaje</label>
        <textarea id="cm" name="mensaje" rows={4} />
        <p className="err" role="alert">
          {err}
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn p" type="submit" value="guardar" disabled={sending}>
            Enviar
          </button>
          <button className="btn" type="submit" value="whatsapp" disabled={sending}>
            Enviar y abrir WhatsApp
          </button>
          <button className="btn" type="button" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </Dlg>
  )
}

const ui = {
  page: {
    maxWidth: 1080,
    margin: '0 auto',
    padding: '28px 20px 64px',
    color: 'var(--ink, #f3f4f6)',
  },
  topbar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 16,
    flexWrap: 'wrap',
    padding: '18px 22px',
    borderRadius: 14,
    background: 'var(--surface, #111827)',
    border: '1px solid var(--line, rgba(255,255,255,0.1))',
  },
  statsRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
    gap: 12,
    marginTop: 16,
  },
  statCard: {
    padding: '14px 16px',
    borderRadius: 12,
    background: 'var(--surface, #111827)',
    border: '1px solid var(--line, rgba(255,255,255,0.08))',
  },
  tabs: {
    display: 'flex',
    gap: 8,
    flexWrap: 'wrap',
    marginTop: 18,
    padding: 8,
    borderRadius: 12,
    background: 'rgba(15, 23, 42, 0.55)',
    border: '1px solid var(--line, rgba(255,255,255,0.08))',
  },
  panel: {
    marginTop: 18,
    padding: 22,
    borderRadius: 14,
    background: 'var(--surface, #111827)',
    border: '1px solid var(--line, rgba(255,255,255,0.1))',
  },
  formGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: 14,
  },
  field: {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: '0.02em',
    opacity: 0.85,
  },
  input: {
    width: '100%',
    padding: '10px 12px',
    borderRadius: 9,
    border: '1px solid rgba(148, 163, 184, 0.25)',
    background: 'rgba(2, 6, 23, 0.55)',
    color: 'inherit',
    fontSize: 14,
  },
  itemCard: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 14,
    flexWrap: 'wrap',
    padding: '14px 16px',
    borderRadius: 12,
    background: 'rgba(2, 6, 23, 0.4)',
    border: '1px solid rgba(148, 163, 184, 0.16)',
  },
  badge: (accent = false) => ({
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: 999,
    fontSize: 11,
    fontWeight: 600,
    background: accent ? 'rgba(59, 130, 246, 0.2)' : 'rgba(148, 163, 184, 0.14)',
    color: accent ? '#93c5fd' : '#cbd5e1',
  }),
}

function Field({ label, spanFull = false, children }) {
  return (
    <div style={{ ...ui.field, ...(spanFull ? { gridColumn: '1 / -1' } : {}) }}>
      <span style={ui.label}>{label}</span>
      {children}
    </div>
  )
}

const estadoNuevoIntegranteInicial = {
  nombre: '',
  rol: '',
  ubicacion: '',
  avatar_url: '',
  github_url: '',
  linkedin_url: '',
  orden: 0,
}

const estadoServicioInicial = {
  id: '',
  titulo: '',
  descripcion: '',
  precio_desde: '',
  icono_nombre: '🧩',
}

export default function Admin({ onNavigate, flash }) {
  const [datos, setDatos] = useState(null)
  const [tab, setTab] = useState('config')
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState('')
  const [configForm, setConfigForm] = useState({})
  const [editProy, setEditProy] = useState(null)
  const [archivoProy, setArchivoProy] = useState(null)
  const [archivosGaleria, setArchivosGaleria] = useState([])
  const [archivosAvatares, setArchivosAvatares] = useState({})
  const [nuevoIntegrante, setNuevoIntegrante] = useState(estadoNuevoIntegranteInicial)
  const [archivoNuevoAvatar, setArchivoNuevoAvatar] = useState(null)
  const [servicioForm, setServicioForm] = useState(estadoServicioInicial)
  const [stackForm, setStackForm] = useState({
    nombre: '',
    icono_url: '',
  })

  const irA = useCallback(
    (ruta) => {
      if (onNavigate) {
        onNavigate(ruta)
      } else {
        window.history.pushState({}, '', ruta)
        window.dispatchEvent(new PopStateEvent('popstate'))
      }
    },
    [onNavigate]
  )

  const notificar = useCallback(
    (texto, esError = false) => {
      setAviso(texto)
      if (flash) flash(texto, esError)
    },
    [flash]
  )

  const cargarPanel = useCallback(async () => {
    setError('')
    try {
      const json = await api('/api/admin/datos')
      if (json._s === 401 || json._s === 403) {
        irA('/login')
        return
      }
      if (json._s !== 200) {
        throw new Error(json.error || `HTTP ${json._s}`)
      }
      setDatos(json)
      setConfigForm(json.config || {})
    } catch (err) {
      setError(`Error cargando el panel: ${err.message}`)
    }
  }, [irA])

  useEffect(() => {
    cargarPanel()
  }, [cargarPanel])

  const handleLogout = async () => {
    await post('/logout')
    notificar('Sesión cerrada.')
    irA('/login')
  }

  const handleGuardarConfig = async (e) => {
    e.preventDefault()
    setAviso('')
    const fd = new FormData()
    Object.entries(configForm).forEach(([k, v]) => {
      if (v !== undefined && v !== null) fd.append(k, String(v))
    })
    try {
      const out = await postF('/admin/configuracion', fd)
      if (out._s >= 200 && out._s < 300 && out.ok !== false) {
        notificar(out.mensaje || 'Configuración guardada.')
        await cargarPanel()
      } else {
        notificar(out.error || 'No se pudo guardar la configuración.', true)
      }
    } catch {
      notificar('No se pudo conectar con el servidor.', true)
    }
  }

  const handleGuardarProyecto = async (e) => {
    e.preventDefault()
    if (!editProy) return
    setAviso('')

    const fd = new FormData()
    fd.append('titulo', editProy.titulo || '')
    fd.append('categoria', editProy.categoria || '')
    fd.append('descripcion', editProy.descripcion || '')
    fd.append('metrica_valor', editProy.metrica_valor || '')
    fd.append('url_proyecto', editProy.url_proyecto || '')
    fd.append('url_repositorio', editProy.url_repositorio || '')
    fd.append('orden', String(editProy.orden ?? 0))
    fd.append('destacado', editProy.destacado ? 'true' : 'false')
    if (archivoProy) {
      fd.append('imagen', archivoProy)
    } else if (editProy.imagen_url) {
      fd.append('imagen_url', editProy.imagen_url)
    }
    archivosGaleria.forEach((file, idx) => {
      if (idx === 0 && !archivoProy && !editProy.imagen_url) {
        fd.append('imagen', file)
      }
      fd.append('imagenes', file)
    })

    const url = editProy.id
      ? `/admin/proyectos/${editProy.id}/editar`
      : '/admin/proyectos/crear'

    try {
      const out = await postF(url, fd)
      if (out._s >= 200 && out._s < 300 && out.ok !== false) {
        notificar(out.mensaje || (editProy.id ? 'Proyecto actualizado.' : 'Proyecto creado.'))
        setEditProy(null)
        setArchivoProy(null)
        setArchivosGaleria([])
        await cargarPanel()
      } else {
        notificar(out.error || 'No se pudo guardar el proyecto.', true)
      }
    } catch {
      notificar('No se pudo conectar con el servidor.', true)
    }
  }

  const handleEliminarProyecto = async (id) => {
    if (!window.confirm('¿Eliminar este proyecto? Esta acción no se puede deshacer.')) return
    try {
      const out = await post(`/admin/proyectos/${id}/eliminar`)
      if (out._s >= 200 && out._s < 300 && out.ok !== false) {
        notificar(out.mensaje || 'Proyecto eliminado.')
        await cargarPanel()
      } else {
        notificar(out.error || 'No se pudo eliminar el proyecto.', true)
      }
    } catch {
      notificar('No se pudo conectar con el servidor.', true)
    }
  }

  const handleCrearIntegrante = async (e) => {
    e.preventDefault()
    setAviso('')
    const fd = new FormData()
    fd.append('nombre', nuevoIntegrante.nombre || '')
    fd.append('rol', nuevoIntegrante.rol || '')
    fd.append('ubicacion', nuevoIntegrante.ubicacion || '')
    fd.append('github_url', nuevoIntegrante.github_url || '')
    fd.append('linkedin_url', nuevoIntegrante.linkedin_url || '')
    fd.append('orden', String(nuevoIntegrante.orden ?? 0))

    if (archivoNuevoAvatar) {
      fd.append('avatar', archivoNuevoAvatar)
    } else if (nuevoIntegrante.avatar_url) {
      fd.append('avatar_url', nuevoIntegrante.avatar_url.trim())
    }

    try {
      const out = await postF('/admin/integrantes/crear', fd)
      if (out._s >= 200 && out._s < 300 && out.ok !== false) {
        notificar(out.mensaje || 'Integrante agregado correctamente.')
        setNuevoIntegrante(estadoNuevoIntegranteInicial)
        setArchivoNuevoAvatar(null)
        await cargarPanel()
      } else {
        notificar(out.error || 'No se pudo agregar el integrante.', true)
      }
    } catch {
      notificar('No se pudo conectar con el servidor.', true)
    }
  }

  const handleGuardarIntegrante = async (e, integrante) => {
    e.preventDefault()
    setAviso('')
    const f = e.currentTarget
    const fd = new FormData(f)
    const file = archivosAvatares[integrante.id]
    if (file) {
      fd.set('avatar', file)
    } else {
      fd.delete('avatar')
    }
    try {
      const out = await postF(`/admin/integrantes/${integrante.id}`, fd)
      if (out._s >= 200 && out._s < 300 && out.ok !== false) {
        notificar(out.mensaje || 'Integrante actualizado.')
        setArchivosAvatares((prev) => ({ ...prev, [integrante.id]: null }))
        await cargarPanel()
      } else {
        notificar(out.error || 'No se pudo actualizar el integrante.', true)
      }
    } catch {
      notificar('No se pudo conectar con el servidor.', true)
    }
  }

  const handleEliminarIntegrante = async (integrante) => {
    if (!window.confirm(`¿Eliminar a ${integrante.nombre || 'este integrante'} del equipo?`)) return
    try {
      const out = await post(`/admin/integrantes/${integrante.id}/eliminar`)
      if (out._s >= 200 && out._s < 300 && out.ok !== false) {
        notificar(out.mensaje || 'Integrante eliminado.')
        await cargarPanel()
      } else {
        notificar(out.error || 'No se pudo eliminar el integrante.', true)
      }
    } catch {
      notificar('No se pudo conectar con el servidor.', true)
    }
  }

  const handleQuitarImagen = async (proyecto, url) => {
    if (!window.confirm('¿Quitar esta imagen del proyecto?')) return
    try {
      const out = await post(`/admin/proyectos/${proyecto.id}/imagenes/eliminar`, { url })
      if (out._s >= 200 && out._s < 300 && out.ok !== false) {
        notificar(out.mensaje || 'Imagen quitada.')
        setEditProy((prev) =>
          prev && prev.id === proyecto.id
            ? {
                ...prev,
                imagenes: (prev.imagenes || []).filter((u) => u !== url),
                imagen_url:
                  prev.imagen_url === url
                    ? (prev.imagenes || []).find((u) => u !== url) || ''
                    : prev.imagen_url,
              }
            : prev
        )
        await cargarPanel()
      } else {
        notificar(out.error || 'No se pudo quitar la imagen.', true)
      }
    } catch {
      notificar('No se pudo conectar con el servidor.', true)
    }
  }

  const handleGuardarServicio = async (e) => {
    e.preventDefault()
    setAviso('')
    const url = servicioForm.id
      ? `/admin/servicios/${servicioForm.id}/editar`
      : '/admin/servicios/crear'
    try {
      const out = await post(url, servicioForm)
      if (out._s >= 200 && out._s < 300 && out.ok !== false) {
        notificar(out.mensaje || 'Servicio guardado.')
        setServicioForm(estadoServicioInicial)
        await cargarPanel()
      } else {
        notificar(out.error || 'No se pudo guardar el servicio.', true)
      }
    } catch {
      notificar('No se pudo conectar con el servidor.', true)
    }
  }

  const handleEliminarServicio = async (id) => {
    if (!window.confirm('¿Eliminar este servicio?')) return
    try {
      const out = await post(`/admin/servicios/${id}/eliminar`)
      if (out._s >= 200 && out._s < 300 && out.ok !== false) {
        notificar(out.mensaje || 'Servicio eliminado.')
        await cargarPanel()
      } else {
        notificar(out.error || 'No se pudo eliminar el servicio.', true)
      }
    } catch {
      notificar('No se pudo conectar con el servidor.', true)
    }
  }

  const handleAgregarStack = async (e) => {
    e.preventDefault()
    setAviso('')
    try {
      const out = await post('/admin/stack/crear', stackForm)
      if (out._s >= 200 && out._s < 300 && out.ok !== false) {
        notificar(out.mensaje || 'Tecnología agregada al stack.')
        setStackForm({ nombre: '', icono_url: '' })
        await cargarPanel()
      } else {
        notificar(out.error || 'No se pudo agregar al stack.', true)
      }
    } catch {
      notificar('No se pudo conectar con el servidor.', true)
    }
  }

  const handleEliminarStack = async (id) => {
    if (!window.confirm('¿Quitar esta tecnología del stack?')) return
    try {
      const out = await post(`/admin/stack/${id}/eliminar`)
      if (out._s >= 200 && out._s < 300 && out.ok !== false) {
        notificar(out.mensaje || 'Tecnología eliminada.')
        await cargarPanel()
      } else {
        notificar(out.error || 'No se pudo eliminar la tecnología.', true)
      }
    } catch {
      notificar('No se pudo conectar con el servidor.', true)
    }
  }

  const handleMarcarLeido = async (id) => {
    try {
      const out = await post(`/admin/mensajes/${id}/leido`)
      if (out._s >= 200 && out._s < 300 && out.ok !== false) {
        notificar(out.mensaje || 'Mensaje marcado como leído.')
        await cargarPanel()
      } else {
        notificar(out.error || 'No se pudo actualizar el mensaje.', true)
      }
    } catch {
      notificar('No se pudo conectar con el servidor.', true)
    }
  }

  if (error) {
    return (
      <div style={ui.page}>
        <div style={{ ...ui.panel, borderColor: 'rgba(248, 113, 113, 0.45)', color: '#fca5a5' }}>
          {error}
        </div>
      </div>
    )
  }

  if (!datos) {
    return (
      <div style={ui.page}>
        <div style={ui.panel}>Cargando panel de administración...</div>
      </div>
    )
  }

  const proyectos = datos.proyectos || []
  const integrantes = datos.integrantes || []
  const servicios = datos.servicios || []
  const stack = datos.stack || []
  const mensajes = datos.mensajes || []
  const noLeidos = mensajes.filter((m) => !m.leido).length

  const tabs = [
    ['config', 'Configuración & Hero'],
    ['proyectos', 'Proyectos'],
    ['equipo', 'Equipo'],
    ['servicios', 'Servicios'],
    ['stack', 'Stack'],
    ['mensajes', 'Mensajes'],
  ]

  return (
    <div style={ui.page}>
      <header style={ui.topbar}>
        <div>
          <span style={ui.badge(true)}>Panel de control</span>
          <h2 style={{ margin: '6px 0 4px', fontSize: 24 }}>Hola, {datos.admin_nombre}</h2>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault()
              irA('/')
            }}
            style={{ fontSize: 13, opacity: 0.85 }}
          >
            ← Ver sitio público
          </a>
        </div>
        <button type="button" className="btn" onClick={handleLogout}>
          Cerrar sesión
        </button>
      </header>

      <div style={ui.statsRow}>
        <div style={ui.statCard}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>Proyectos</div>
          <strong style={{ fontSize: 22 }}>{proyectos.length}</strong>
        </div>
        <div style={ui.statCard}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>Servicios</div>
          <strong style={{ fontSize: 22 }}>{servicios.length}</strong>
        </div>
        <div style={ui.statCard}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>Stack</div>
          <strong style={{ fontSize: 22 }}>{stack.length}</strong>
        </div>
        <div style={ui.statCard}>
          <div style={{ fontSize: 12, opacity: 0.7 }}>Mensajes sin leer</div>
          <strong style={{ fontSize: 22 }}>{noLeidos}</strong>
        </div>
      </div>

      <nav style={ui.tabs} aria-label="Secciones del panel">
        {tabs.map(([key, label]) => {
          const active = tab === key
          return (
            <button
              key={key}
              type="button"
              className={active ? 'btn p' : 'btn'}
              aria-pressed={active}
              onClick={() => {
                setTab(key)
                setEditProy(null)
              }}
            >
              {label}
              {key === 'mensajes' && noLeidos > 0 ? ` (${noLeidos})` : ''}
            </button>
          )
        })}
      </nav>

      {aviso && (
        <div
          role="status"
          style={{
            marginTop: 14,
            padding: '12px 16px',
            borderRadius: 10,
            background: 'rgba(30, 41, 59, 0.9)',
            border: '1px solid rgba(148, 163, 184, 0.25)',
            fontSize: 14,
          }}
        >
          {aviso}
        </div>
      )}

      {tab === 'config' && (
        <section style={ui.panel}>
          <h3 style={{ marginTop: 0, marginBottom: 16 }}>Configuración General, Hero y Estadísticas</h3>
          <form onSubmit={handleGuardarConfig} style={ui.formGrid}>
            <Field label="Nombre de marca">
              <input
                style={ui.input}
                placeholder="Ej. Bitnoba"
                value={configForm.nombre_marca || ''}
                onChange={(e) => setConfigForm({ ...configForm, nombre_marca: e.target.value })}
              />
            </Field>
            <Field label="Estado de disponibilidad">
              <input
                style={ui.input}
                placeholder="Ej. Disponible para proyectos"
                value={configForm.estado_disponibilidad || ''}
                onChange={(e) => setConfigForm({ ...configForm, estado_disponibilidad: e.target.value })}
              />
            </Field>
            <Field label="Título principal (Hero)" spanFull>
              <input
                style={ui.input}
                placeholder="Título del hero"
                value={configForm.titulo_hero || ''}
                onChange={(e) => setConfigForm({ ...configForm, titulo_hero: e.target.value })}
              />
            </Field>
            <Field label="Subtítulo (Hero)" spanFull>
              <textarea
                rows={3}
                style={ui.input}
                placeholder="Descripción corta debajo del título principal"
                value={configForm.subtitulo_hero || ''}
                onChange={(e) => setConfigForm({ ...configForm, subtitulo_hero: e.target.value })}
              />
            </Field>
            <Field label="Proyectos entregados">
              <input
                style={ui.input}
                placeholder="Ej. 24"
                value={configForm.proyectos_entregados ?? ''}
                onChange={(e) => setConfigForm({ ...configForm, proyectos_entregados: e.target.value })}
              />
            </Field>
            <Field label="Años de experiencia">
              <input
                style={ui.input}
                placeholder="Ej. 4"
                value={configForm.anos_experiencia ?? ''}
                onChange={(e) => setConfigForm({ ...configForm, anos_experiencia: e.target.value })}
              />
            </Field>
            <Field label="Puntaje PageSpeed">
              <input
                style={ui.input}
                placeholder="Ej. 96"
                value={configForm.score_pagespeed ?? ''}
                onChange={(e) => setConfigForm({ ...configForm, score_pagespeed: e.target.value })}
              />
            </Field>
            <Field label="WhatsApp (con código de país)">
              <input
                style={ui.input}
                placeholder="Ej. 59170000000"
                value={configForm.whatsapp_numero || ''}
                onChange={(e) => setConfigForm({ ...configForm, whatsapp_numero: e.target.value })}
              />
            </Field>
            <Field label="Correo de contacto">
              <input
                style={ui.input}
                placeholder="contacto@estudio.com"
                value={configForm.email_contacto || ''}
                onChange={(e) => setConfigForm({ ...configForm, email_contacto: e.target.value })}
              />
            </Field>
            <Field label="URL de GitHub">
              <input
                style={ui.input}
                placeholder="https://github.com/..."
                value={configForm.github_url || ''}
                onChange={(e) => setConfigForm({ ...configForm, github_url: e.target.value })}
              />
            </Field>
            <Field label="URL de LinkedIn">
              <input
                style={ui.input}
                placeholder="https://linkedin.com/in/..."
                value={configForm.linkedin_url || ''}
                onChange={(e) => setConfigForm({ ...configForm, linkedin_url: e.target.value })}
              />
            </Field>
            <Field label="Mensaje inicial de WhatsApp">
              <input
                style={ui.input}
                placeholder="Hola, quisiera cotizar un proyecto..."
                value={configForm.whatsapp_mensaje_default || ''}
                onChange={(e) => setConfigForm({ ...configForm, whatsapp_mensaje_default: e.target.value })}
              />
            </Field>
            <div style={{ gridColumn: '1 / -1', marginTop: 4 }}>
              <button type="submit" className="btn p">
                Guardar configuración
              </button>
            </div>
          </form>
        </section>
      )}

      {tab === 'proyectos' && (
        <section style={ui.panel}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>
              {editProy?.id ? `Editar proyecto #${editProy.id}` : 'Proyectos del portafolio'}
            </h3>
            {!editProy && (
              <button
                type="button"
                className="btn p"
                onClick={() => {
                  setArchivoProy(null)
                  setArchivosGaleria([])
                  setEditProy({
                    titulo: '',
                    descripcion: '',
                    categoria: '',
                    imagen_url: '',
                    metrica_valor: '',
                    url_proyecto: '',
                    url_repositorio: '',
                    destacado: true,
                    orden: 0,
                  })
                }}
              >
                + Nuevo proyecto
              </button>
            )}
          </div>

          {editProy && (
            <form
              onSubmit={handleGuardarProyecto}
              style={{
                ...ui.formGrid,
                padding: 18,
                borderRadius: 12,
                background: 'rgba(2, 6, 23, 0.45)',
                border: '1px solid rgba(148, 163, 184, 0.2)',
                marginBottom: 22,
              }}
            >
              <Field label="Título *">
                <input
                  style={ui.input}
                  placeholder="Nombre del proyecto"
                  value={editProy.titulo || ''}
                  onChange={(e) => setEditProy({ ...editProy, titulo: e.target.value })}
                  required
                />
              </Field>
              <Field label="Categoría">
                <input
                  style={ui.input}
                  placeholder="Ej. Sitios, Sistemas"
                  value={editProy.categoria || ''}
                  onChange={(e) => setEditProy({ ...editProy, categoria: e.target.value })}
                />
              </Field>
              <Field label="Imagen principal (opcional si subes galería)">
                <input
                  style={ui.input}
                  type="file"
                  accept="image/*"
                  onChange={(e) => setArchivoProy(e.target.files?.[0] || null)}
                />
              </Field>
              <Field label="Galería para carrusel (varias imágenes)">
                <input
                  style={ui.input}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => setArchivosGaleria(Array.from(e.target.files || []))}
                />
              </Field>
              <Field label="O URL / ruta de imagen">
                <input
                  style={ui.input}
                  placeholder="https://... o /static/uploads/..."
                  value={editProy.imagen_url || ''}
                  onChange={(e) => setEditProy({ ...editProy, imagen_url: e.target.value })}
                />
              </Field>
              {editProy.id && Array.isArray(editProy.imagenes) && editProy.imagenes.length > 0 && (
                <Field label="Imágenes actuales (toca ✕ para quitar)" spanFull>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {editProy.imagenes.map((u) => (
                      <div key={u} style={{ position: 'relative' }}>
                        <img
                          src={IM(u)}
                          alt=""
                          style={{ width: 96, height: 64, objectFit: 'cover', borderRadius: 8 }}
                        />
                        <button
                          type="button"
                          aria-label="Quitar imagen"
                          onClick={() => handleQuitarImagen(editProy, u)}
                          style={{
                            position: 'absolute',
                            top: -6,
                            right: -6,
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            border: 0,
                            cursor: 'pointer',
                            background: '#dc2626',
                            color: '#fff',
                            lineHeight: '22px',
                            padding: 0,
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                </Field>
              )}
              <Field label="Métrica destacada">
                <input
                  style={ui.input}
                  placeholder="Ej. +45% conversión"
                  value={editProy.metrica_valor || ''}
                  onChange={(e) => setEditProy({ ...editProy, metrica_valor: e.target.value })}
                />
              </Field>
              <Field label="URL del proyecto">
                <input
                  style={ui.input}
                  placeholder="https://..."
                  value={editProy.url_proyecto || ''}
                  onChange={(e) => setEditProy({ ...editProy, url_proyecto: e.target.value })}
                />
              </Field>
              <Field label="Orden de aparición">
                <input
                  style={ui.input}
                  type="number"
                  value={editProy.orden ?? 0}
                  onChange={(e) => setEditProy({ ...editProy, orden: e.target.value })}
                />
              </Field>
              <Field label="Visibilidad">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 8 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(editProy.destacado)}
                    onChange={(e) => setEditProy({ ...editProy, destacado: e.target.checked })}
                  />
                  Mostrar en la página principal
                </label>
              </Field>
              <Field label="Descripción" spanFull>
                <textarea
                  rows={3}
                  style={ui.input}
                  placeholder="Qué problema resuelve y cómo se construyó"
                  value={editProy.descripcion || ''}
                  onChange={(e) => setEditProy({ ...editProy, descripcion: e.target.value })}
                />
              </Field>
              <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="submit" className="btn p">
                  {editProy.id ? 'Guardar cambios' : 'Crear proyecto'}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setEditProy(null)
                    setArchivoProy(null)
                    setArchivosGaleria([])
                  }}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          <div style={{ display: 'grid', gap: 12 }}>
            {proyectos.map((p) => (
              <div key={p.id} style={ui.itemCard}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: '1 1 320px' }}>
                  {p.imagen_url && (
                    <img
                      src={IM(p.imagen_url)}
                      alt={p.titulo}
                      style={{ width: 84, height: 56, objectFit: 'cover', borderRadius: 8, flexShrink: 0 }}
                    />
                  )}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong>{p.titulo}</strong>
                      {p.categoria && <span style={ui.badge(true)}>{p.categoria}</span>}
                      {Array.isArray(p.imagenes) && p.imagenes.length > 1 && (
                        <span style={ui.badge(false)}>{p.imagenes.length} fotos</span>
                      )}
                      {!p.destacado && <span style={ui.badge(false)}>Oculto</span>}
                    </div>
                    <div style={{ fontSize: 13, opacity: 0.8, marginTop: 4 }}>{p.descripcion}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setArchivoProy(null)
                      setArchivosGaleria([])
                      setEditProy({ ...p })
                    }}
                  >
                    Editar
                  </button>
                  <button type="button" className="btn" onClick={() => handleEliminarProyecto(p.id)}>
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
            {!proyectos.length && <p style={{ opacity: 0.75, margin: 0 }}>No hay proyectos registrados todavía.</p>}
          </div>
        </section>
      )}

      {tab === 'equipo' && (
        <section style={ui.panel}>
          <h3 style={{ marginTop: 0, marginBottom: 16 }}>Agregar nuevo integrante</h3>
          <form
            onSubmit={handleCrearIntegrante}
            style={{
              ...ui.formGrid,
              padding: 18,
              borderRadius: 12,
              background: 'rgba(2, 6, 23, 0.45)',
              border: '1px solid rgba(148, 163, 184, 0.2)',
              marginBottom: 24,
            }}
          >
            <Field label="Nombre *">
              <input
                style={ui.input}
                placeholder="Nombre del colaborador"
                value={nuevoIntegrante.nombre}
                onChange={(e) => setNuevoIntegrante({ ...nuevoIntegrante, nombre: e.target.value })}
                required
              />
            </Field>
            <Field label="Rol">
              <input
                style={ui.input}
                placeholder="Ej. Frontend / Backend Dev"
                value={nuevoIntegrante.rol}
                onChange={(e) => setNuevoIntegrante({ ...nuevoIntegrante, rol: e.target.value })}
              />
            </Field>
            <Field label="Ubicación">
              <input
                style={ui.input}
                placeholder="Ej. La Paz, Bolivia"
                value={nuevoIntegrante.ubicacion}
                onChange={(e) => setNuevoIntegrante({ ...nuevoIntegrante, ubicacion: e.target.value })}
              />
            </Field>
            <Field label="Avatar (archivo)">
              <input
                style={ui.input}
                type="file"
                accept="image/*"
                onChange={(e) => setArchivoNuevoAvatar(e.target.files?.[0] || null)}
              />
            </Field>
            <Field label="O URL de avatar">
              <input
                style={ui.input}
                placeholder="https://..."
                value={nuevoIntegrante.avatar_url}
                onChange={(e) => setNuevoIntegrante({ ...nuevoIntegrante, avatar_url: e.target.value })}
              />
            </Field>
            <Field label="Orden">
              <input
                style={ui.input}
                type="number"
                value={nuevoIntegrante.orden}
                onChange={(e) => setNuevoIntegrante({ ...nuevoIntegrante, orden: e.target.value })}
              />
            </Field>
            <Field label="GitHub">
              <input
                style={ui.input}
                placeholder="https://github.com/..."
                value={nuevoIntegrante.github_url}
                onChange={(e) => setNuevoIntegrante({ ...nuevoIntegrante, github_url: e.target.value })}
              />
            </Field>
            <Field label="LinkedIn">
              <input
                style={ui.input}
                placeholder="https://linkedin.com/in/..."
                value={nuevoIntegrante.linkedin_url}
                onChange={(e) => setNuevoIntegrante({ ...nuevoIntegrante, linkedin_url: e.target.value })}
              />
            </Field>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className="btn p">
                Agregar integrante
              </button>
            </div>
          </form>

          <h3 style={{ marginTop: 0, marginBottom: 16 }}>Integrantes del equipo</h3>
          <div style={{ display: 'grid', gap: 16 }}>
            {integrantes.map((persona) => (
              <form
                key={persona.id}
                onSubmit={(e) => handleGuardarIntegrante(e, persona)}
                style={{
                  ...ui.formGrid,
                  padding: 18,
                  borderRadius: 12,
                  background: 'rgba(2, 6, 23, 0.4)',
                  border: '1px solid rgba(148, 163, 184, 0.16)',
                }}
              >
                <Field label="Nombre">
                  <input style={ui.input} name="nombre" defaultValue={persona.nombre || ''} />
                </Field>
                <Field label="Rol">
                  <input style={ui.input} name="rol" defaultValue={persona.rol || ''} />
                </Field>
                <Field label="Ubicación">
                  <input style={ui.input} name="ubicacion" defaultValue={persona.ubicacion || ''} />
                </Field>
                <Field label="Avatar (imagen)">
                  <input
                    style={ui.input}
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      setArchivosAvatares((prev) => ({
                        ...prev,
                        [persona.id]: e.target.files?.[0] || null,
                      }))
                    }
                  />
                </Field>
                <Field label="GitHub">
                  <input style={ui.input} name="github_url" defaultValue={persona.github_url || ''} />
                </Field>
                <Field label="LinkedIn">
                  <input style={ui.input} name="linkedin_url" defaultValue={persona.linkedin_url || ''} />
                </Field>
                <Field label="Orden">
                  <input style={ui.input} type="number" name="orden" defaultValue={persona.orden ?? 0} />
                </Field>
                <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <button type="submit" className="btn p">
                    Guardar integrante
                  </button>
                  <button type="button" className="btn" onClick={() => handleEliminarIntegrante(persona)}>
                    Eliminar
                  </button>
                </div>
              </form>
            ))}
          </div>
        </section>
      )}

      {tab === 'servicios' && (
        <section style={ui.panel}>
          <h3 style={{ marginTop: 0, marginBottom: 16 }}>
            {servicioForm.id ? `Editar servicio #${servicioForm.id}` : 'Servicios ofrecidos'}
          </h3>
          <form
            onSubmit={handleGuardarServicio}
            style={{
              ...ui.formGrid,
              padding: 18,
              borderRadius: 12,
              background: 'rgba(2, 6, 23, 0.45)',
              border: '1px solid rgba(148, 163, 184, 0.2)',
              marginBottom: 22,
            }}
          >
            <Field label="Título del servicio *">
              <input
                style={ui.input}
                placeholder="Ej. Desarrollo Web a Medida"
                value={servicioForm.titulo}
                onChange={(e) => setServicioForm({ ...servicioForm, titulo: e.target.value })}
                required
              />
            </Field>
            <Field label="Precio desde">
              <input
                style={ui.input}
                placeholder="Ej. $250 o Bs. 1800"
                value={servicioForm.precio_desde}
                onChange={(e) => setServicioForm({ ...servicioForm, precio_desde: e.target.value })}
              />
            </Field>
            <Field label="Ícono / emoji">
              <input
                style={ui.input}
                placeholder="🧩"
                value={servicioForm.icono_nombre}
                onChange={(e) => setServicioForm({ ...servicioForm, icono_nombre: e.target.value })}
              />
            </Field>
            <Field label="Descripción" spanFull>
              <textarea
                rows={2}
                style={ui.input}
                placeholder="Qué incluye este servicio"
                value={servicioForm.descripcion}
                onChange={(e) => setServicioForm({ ...servicioForm, descripcion: e.target.value })}
              />
            </Field>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="submit" className="btn p">
                {servicioForm.id ? 'Guardar servicio' : 'Agregar servicio'}
              </button>
              {servicioForm.id && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => setServicioForm(estadoServicioInicial)}
                >
                  Cancelar edición
                </button>
              )}
            </div>
          </form>

          <div style={{ display: 'grid', gap: 12 }}>
            {servicios.map((s) => (
              <div key={s.id} style={ui.itemCard}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span>{s.icono_nombre || '🧩'}</span>
                    <strong>{s.titulo}</strong>
                    {s.precio_desde && <span style={ui.badge(true)}>{s.precio_desde}</span>}
                  </div>
                  <div style={{ fontSize: 13, opacity: 0.8, marginTop: 4 }}>{s.descripcion}</div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      setServicioForm({
                        id: s.id,
                        titulo: s.titulo || '',
                        descripcion: s.descripcion || '',
                        precio_desde: s.precio_desde || '',
                        icono_nombre: s.icono_nombre || '🧩',
                      })
                    }
                  >
                    Editar
                  </button>
                  <button type="button" className="btn" onClick={() => handleEliminarServicio(s.id)}>
                    Eliminar
                  </button>
                </div>
              </div>
            ))}
            {!servicios.length && <p style={{ opacity: 0.75, margin: 0 }}>No hay servicios registrados todavía.</p>}
          </div>
        </section>
      )}

      {tab === 'stack' && (
        <section style={ui.panel}>
          <h3 style={{ marginTop: 0, marginBottom: 16 }}>Stack tecnológico</h3>
          <form
            onSubmit={handleAgregarStack}
            style={{
              ...ui.formGrid,
              padding: 18,
              borderRadius: 12,
              background: 'rgba(2, 6, 23, 0.45)',
              border: '1px solid rgba(148, 163, 184, 0.2)',
              marginBottom: 22,
            }}
          >
            <Field label="Tecnología *">
              <input
                style={ui.input}
                placeholder="Ej. React, Flask, PostgreSQL"
                value={stackForm.nombre}
                onChange={(e) => setStackForm({ ...stackForm, nombre: e.target.value })}
                required
              />
            </Field>
            <Field label="URL de ícono (opcional)">
              <input
                style={ui.input}
                placeholder="https://..."
                value={stackForm.icono_url}
                onChange={(e) => setStackForm({ ...stackForm, icono_url: e.target.value })}
              />
            </Field>
            <div style={{ gridColumn: '1 / -1' }}>
              <button type="submit" className="btn p">
                Agregar al stack
              </button>
            </div>
          </form>

          <div style={{ display: 'grid', gap: 12 }}>
            {stack.map((item) => (
              <div key={item.id} style={ui.itemCard}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {item.icono_url && (
                    <img
                      src={IM(item.icono_url)}
                      alt={item.nombre}
                      style={{ width: 28, height: 28, objectFit: 'contain' }}
                    />
                  )}
                  <strong>{item.nombre}</strong>
                </div>
                <button type="button" className="btn" onClick={() => handleEliminarStack(item.id)}>
                  Eliminar
                </button>
              </div>
            ))}
            {!stack.length && <p style={{ opacity: 0.75, margin: 0 }}>No hay tecnologías registradas todavía.</p>}
          </div>
        </section>
      )}

      {tab === 'mensajes' && (
        <section style={ui.panel}>
          <h3 style={{ marginTop: 0, marginBottom: 16 }}>Mensajes de contacto</h3>
          <div style={{ display: 'grid', gap: 12 }}>
            {mensajes.map((m) => (
              <div key={m.id} style={ui.itemCard}>
                <div style={{ flex: '1 1 320px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong>{m.nombre}</strong>
                    <span style={{ fontSize: 13, opacity: 0.8 }}>{m.email}</span>
                    {m.tipo_proyecto && <span style={ui.badge(true)}>{m.tipo_proyecto}</span>}
                    <span style={ui.badge(false)}>{m.leido ? 'Leído' : 'Sin leer'}</span>
                  </div>
                  {m.telefono && <div style={{ fontSize: 12, opacity: 0.75, marginTop: 2 }}>Tel: {m.telefono}</div>}
                  <p style={{ margin: '8px 0 0', fontSize: 14 }}>{m.mensaje}</p>
                </div>
                {!m.leido && (
                  <button type="button" className="btn p" onClick={() => handleMarcarLeido(m.id)}>
                    Marcar leído
                  </button>
                )}
              </div>
            ))}
            {!mensajes.length && <p style={{ opacity: 0.75, margin: 0 }}>No hay mensajes todavía.</p>}
          </div>
        </section>
      )}
    </div>
  )
}