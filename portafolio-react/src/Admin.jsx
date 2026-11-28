import { useCallback, useEffect, useState } from 'react'
import { IM, api, post, postF } from './lib'

const Fi = ({ n, l, v, t, w }) => (
  <label className={'lb' + (w ? ' w' : '')}>
    {l}
    {t === 'area' ? (
      <textarea name={n} rows={3} defaultValue={v ?? ''} />
    ) : (
      <input name={n} type={t || 'text'} defaultValue={v ?? ''} />
    )}
  </label>
)

export default function AdminPage({ onNavigate, flash }) {
  const [AD, setAD] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('proyectos')
  const [ed, setEd] = useState(null)

  const cargarAdmin = useCallback(async () => {
    try {
      const d = await api('/api/admin/datos')
      if (d._s === 200) {
        setAD(d)
        setLoading(false)
      } else if (d._s === 401 || d._s === 403) {
        onNavigate('/login')
      } else {
        flash(d.error || 'No se pudieron cargar los datos de administración.', true)
        setLoading(false)
      }
    } catch {
      flash('No se pudo conectar con el servidor.', true)
      setLoading(false)
    }
  }, [flash, onNavigate])

  useEffect(() => {
    cargarAdmin()
  }, [cargarAdmin])

  const res = async (r) => {
    if (r.ok) {
      flash(r.mensaje || 'Listo.')
      await cargarAdmin()
    } else {
      flash(r.error || 'No se pudo completar la acción.', true)
    }
  }

  const send = (e, url, k) => {
    e.preventDefault()
    const f = e.currentTarget
    const fd = new FormData(f)
    if (k === 'proy') {
      fd.set('destacado', f.destacado.checked ? 'true' : 'false')
      if (!fd.get('imagen')?.name) fd.delete('imagen')
    }
    if (k === 'integ' && !fd.get('avatar')?.name) fd.delete('avatar')

    postF(url, fd)
      .then((r) => {
        if (r.ok && k === 'proy') setEd(null)
        return res(r)
      })
      .catch(() => flash('No se pudo conectar con el servidor.', true))
  }

  const logout = async () => {
    try {
      await post('/logout')
    } finally {
      flash('Sesión cerrada.')
      onNavigate('/login')
    }
  }

  if (loading) {
    return (
      <main className="wrap" style={{ paddingBlock: 64 }}>
        <p className="lead">Cargando panel de administración...</p>
      </main>
    )
  }

  if (!AD) {
    return (
      <main className="wrap" style={{ paddingBlock: 64 }}>
        <div className="card">
          <h1 style={{ fontSize: 28, marginBottom: 8 }}>Panel de administración</h1>
          <p className="lead" style={{ marginBottom: 16 }}>
            No fue posible obtener los datos del servidor.
          </p>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn p" type="button" onClick={() => onNavigate('/login')}>
              Ir a iniciar sesión
            </button>
            <button className="btn" type="button" onClick={() => onNavigate('/')}>
              Ver sitio público
            </button>
          </div>
        </div>
      </main>
    )
  }

  const un = (AD.mensajes || []).filter((m) => !m.leido).length
  const tabs = [
    ['proyectos', 'Proyectos'],
    ['integrantes', 'Integrantes'],
    ['config', 'Configuración'],
    ['mensajes', 'Mensajes' + (un ? ` (${un})` : '')],
  ]

  const renderProyectos = () => {
    if (ed) {
      const p = ed
      return (
        <form
          key={p.id || 'nuevo'}
          className="fg"
          onSubmit={(e) =>
            send(e, p.id ? `/admin/proyectos/${p.id}/editar` : '/admin/proyectos/crear', 'proy')
          }
        >
          <Fi n="titulo" l="Título" v={p.titulo} />
          <Fi n="categoria" l="Categoría (ej. Sitios o Sistemas)" v={p.categoria} />
          <Fi n="descripcion" l="Descripción" v={p.descripcion} t="area" w />
          <Fi n="metrica_valor" l="Resultado o métrica" v={p.metrica_valor} />
          <Fi n="url_proyecto" l="Enlace del proyecto (https://...)" v={p.url_proyecto} />
          <Fi n="orden" l="Orden" v={p.orden || 0} t="number" />
          <input type="hidden" name="url_repositorio" defaultValue={p.url_repositorio ?? ''} />
          <label className="lb">
            Imagen (archivo, máx. 5 MB)
            <input name="imagen" type="file" accept="image/*" />
          </label>
          <Fi n="imagen_url" l="…o URL de la imagen" v="" />
          <label className="lb ck w">
            <input
              type="checkbox"
              name="destacado"
              defaultChecked={!(p.id && !p.destacado)}
            />
            Mostrar en la página
          </label>
          <div className="acts">
            <button className="btn p">Guardar</button>
            <button className="btn" type="button" onClick={() => setEd(null)}>
              Cancelar
            </button>
          </div>
        </form>
      )
    }
    const list = AD.proyectos || []
    return (
      <>
        <p>
          <button className="btn p" type="button" onClick={() => setEd({})}>
            Nuevo proyecto
          </button>
        </p>
        {list.map((p) => (
          <div className="row" key={p.id}>
            {p.imagen_url && <img alt="" src={IM(p.imagen_url)} />}
            <div className="t">
              <b>{p.titulo}</b>
              <br />
              <small>
                {p.categoria}
                {p.destacado ? '' : ' · oculto'}
              </small>
            </div>
            <button className="btn" type="button" onClick={() => setEd(p)}>
              Editar
            </button>
            <button
              className="btn d"
              type="button"
              onClick={() =>
                confirm('¿Eliminar este proyecto? Esta acción no se puede deshacer.') &&
                post(`/admin/proyectos/${p.id}/eliminar`).then(res)
              }
            >
              Eliminar
            </button>
          </div>
        ))}
        {!list.length && <p>Todavía no hay proyectos.</p>}
      </>
    )
  }

  const renderIntegrantes = () =>
    (AD.integrantes || []).map((p) => (
      <form
        key={p.id}
        className="fg card"
        style={{ marginBottom: 14 }}
        onSubmit={(e) => send(e, `/admin/integrantes/${p.id}`, 'integ')}
      >
        <Fi n="nombre" l="Nombre" v={p.nombre} />
        <Fi n="rol" l="Rol" v={p.rol} />
        <Fi n="ubicacion" l="Ubicación" v={p.ubicacion} />
        <Fi n="github_url" l="GitHub" v={p.github_url} />
        <Fi n="linkedin_url" l="LinkedIn" v={p.linkedin_url} />
        <label className="lb">
          Foto
          <input name="avatar" type="file" accept="image/*" />
        </label>
        <div className="acts">
          <button className="btn p">Guardar</button>
        </div>
      </form>
    ))

  const renderConfig = () => {
    const c = AD.config || {}
    return (
      <form className="fg" onSubmit={(e) => send(e, '/admin/configuracion', 'cfg')}>
        <Fi n="nombre_marca" l="Nombre de la marca" v={c.nombre_marca} />
        <Fi n="titulo_hero" l="Título principal" v={c.titulo_hero} />
        <Fi n="subtitulo_hero" l="Subtítulo" v={c.subtitulo_hero} t="area" w />
        <Fi n="proyectos_entregados" l="Proyectos entregados" v={c.proyectos_entregados} />
        <Fi n="anos_experiencia" l="Años de experiencia" v={c.anos_experiencia} />
        <Fi n="score_pagespeed" l="Puntaje PageSpeed" v={c.score_pagespeed} />
        <Fi n="whatsapp_numero" l="WhatsApp (solo números, con código de país)" v={c.whatsapp_numero} />
        <Fi n="whatsapp_mensaje_default" l="Mensaje de WhatsApp" v={c.whatsapp_mensaje_default} />
        <Fi n="email_contacto" l="Correo de contacto" v={c.email_contacto} />
        <Fi n="github_url" l="GitHub" v={c.github_url} />
        <Fi n="linkedin_url" l="LinkedIn" v={c.linkedin_url} />
        <input type="hidden" name="estado_disponibilidad" defaultValue={c.estado_disponibilidad ?? ''} />
        <input type="hidden" name="disponible" defaultValue={c.disponible ? 'true' : 'false'} />
        <div className="acts">
          <button className="btn p">Guardar configuración</button>
        </div>
      </form>
    )
  }

  const renderMensajes = () => {
    const list = AD.mensajes || []
    return (
      <>
        {list.map((m) => (
          <div className="row" key={m.id} style={{ alignItems: 'flex-start' }}>
            <div className="t">
              <b>{m.nombre}</b>{' '}
              <small>
                {m.email}
                {m.telefono ? ' · ' + m.telefono : ''}
                {m.tipo_proyecto ? ' · ' + m.tipo_proyecto : ''} ·{' '}
                {String(m.creado_en || '').slice(0, 16).replace('T', ' ')}
              </small>
              <p style={{ margin: '6px 0 0' }}>{m.mensaje}</p>
            </div>
            {m.leido ? (
              <small>Leído</small>
            ) : (
              <button
                className="btn"
                type="button"
                onClick={() => post(`/admin/mensajes/${m.id}/leido`).then(res)}
              >
                Marcar leído
              </button>
            )}
          </div>
        ))}
        {!list.length && <p>No hay mensajes todavía.</p>}
      </>
    )
  }

  const vistas = {
    proyectos: renderProyectos,
    integrantes: renderIntegrantes,
    config: renderConfig,
    mensajes: renderMensajes,
  }

  return (
    <main className="wrap" style={{ paddingBlock: 40 }}>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="ph">
          <h3>Panel de administración</h3>
          <span>{AD.admin_nombre}</span>
          <button className="btn" type="button" onClick={() => onNavigate('/')}>
            Ver sitio público
          </button>
          <button className="btn" type="button" onClick={logout}>
            Cerrar sesión
          </button>
        </div>
        <div className="tabs">
          {tabs.map(([k, l]) => (
            <button
              key={k}
              type="button"
              className="btn"
              aria-pressed={tab === k}
              onClick={() => {
                setTab(k)
                setEd(null)
              }}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="pb">{vistas[tab]()}</div>
      </div>
    </main>
  )
}