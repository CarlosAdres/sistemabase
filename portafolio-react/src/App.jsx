import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DEMO, IM, U, ini, ico, pr, grads, STK, AL, SU, api, useInView } from './lib'
import { Contact } from './pages/AdminPage'
import LoginPage from './pages/LoginPage'
import AdminPage from './pages/AdminPage'

const alt = { background: 'var(--surface)', borderBlock: '1px solid var(--line)' }
const BASE = '/sistemabase'

function stripBase(pathname) {
  const p = pathname || '/'
  if (p === BASE || p === `${BASE}/`) return '/'
  if (p.startsWith(`${BASE}/`)) return p.slice(BASE.length) || '/'
  return p
}

function getPath() {
  const p = stripBase(window.location.pathname)
  if (p === '/login' || p === '/admin') return p
  return '/'
}

function ModalCarrusel({ proyecto, onClose }) {
  const ref = useRef()
  const imgs = useMemo(() => {
    if (!proyecto) return []
    const lista =
      Array.isArray(proyecto.imagenes) && proyecto.imagenes.length
        ? proyecto.imagenes
        : proyecto.imagen_url
          ? [proyecto.imagen_url]
          : []
    return lista.map((u) => IM(u)).filter(Boolean)
  }, [proyecto])

  const [idx, setIdx] = useState(0)

  useEffect(() => {
    setIdx(0)
  }, [proyecto])

  useEffect(() => {
    const dlg = ref.current
    if (!dlg) return
    if (proyecto && !dlg.open) dlg.showModal()
    if (!proyecto && dlg.open) dlg.close()
  }, [proyecto])

  const total = imgs.length
  const prev = () => setIdx((c) => (c - 1 + total) % total)
  const next = () => setIdx((c) => (c + 1) % total)

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      style={{
        maxWidth: 'min(920px, 94vw)',
        width: '100%',
        padding: 0,
        border: '1px solid rgba(148, 163, 184, 0.25)',
        borderRadius: 14,
        background: '#0b1220',
        color: '#f3f4f6',
      }}
    >
      {proyecto && (
        <div style={{ padding: 20 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              marginBottom: 14,
            }}
          >
            <div>
              <h3 style={{ margin: 0 }}>{proyecto.titulo}</h3>
              {total > 1 && (
                <small style={{ opacity: 0.75 }}>
                  Imagen {idx + 1} de {total}
                </small>
              )}
            </div>
            <button type="button" className="btn" onClick={onClose}>
              Cerrar
            </button>
          </div>

          {total > 0 ? (
            <div
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 260,
                maxHeight: '68vh',
                borderRadius: 10,
                background: '#020617',
                overflow: 'hidden',
              }}
            >
              <img
                src={imgs[idx]}
                alt={`${proyecto.titulo || 'Proyecto'} - ${idx + 1}`}
                style={{
                  maxWidth: '100%',
                  maxHeight: '68vh',
                  width: 'auto',
                  height: 'auto',
                  objectFit: 'contain',
                  display: 'block',
                }}
              />
              {total > 1 && (
                <>
                  <button
                    type="button"
                    onClick={prev}
                    aria-label="Imagen anterior"
                    style={{
                      position: 'absolute',
                      left: 12,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      width: 38,
                      height: 38,
                      borderRadius: 999,
                      border: '1px solid rgba(255,255,255,0.2)',
                      background: 'rgba(15, 23, 42, 0.85)',
                      color: '#fff',
                      fontSize: 20,
                      cursor: 'pointer',
                    }}
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={next}
                    aria-label="Siguiente imagen"
                    style={{
                      position: 'absolute',
                      right: 12,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      width: 38,
                      height: 38,
                      borderRadius: 999,
                      border: '1px solid rgba(255,255,255,0.2)',
                      background: 'rgba(15, 23, 42, 0.85)',
                      color: '#fff',
                      fontSize: 20,
                      cursor: 'pointer',
                    }}
                  >
                    ›
                  </button>
                </>
              )}
            </div>
          ) : (
            <p style={{ opacity: 0.75 }}>Este proyecto no tiene imágenes cargadas.</p>
          )}

          {total > 1 && (
            <div
              style={{
                display: 'flex',
                gap: 8,
                overflowX: 'auto',
                marginTop: 12,
                paddingBottom: 4,
              }}
            >
              {imgs.map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setIdx(i)}
                  style={{
                    padding: 0,
                    border: i === idx ? '2px solid #60a5fa' : '2px solid transparent',
                    borderRadius: 6,
                    overflow: 'hidden',
                    background: 'transparent',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={src}
                    alt={`Miniatura ${i + 1}`}
                    style={{
                      width: 72,
                      height: 48,
                      objectFit: 'cover',
                      display: 'block',
                      opacity: i === idx ? 1 : 0.65,
                    }}
                  />
                </button>
              ))}
            </div>
          )}

          {proyecto.descripcion && (
            <p style={{ marginTop: 14, marginBottom: 0, opacity: 0.88, lineHeight: 1.5 }}>
              {proyecto.descripcion}
            </p>
          )}
        </div>
      )}
    </dialog>
  )
}

function Num({ v, p }) {
  const n = parseFloat(v)
  const [x, setX] = useState(0)
  useEffect(() => {
    if (isNaN(n)) return
    let t0 = null, id
    const f = (t) => {
      t0 ??= t
      const k = Math.min((t - t0) / 1400, 1)
      setX(Math.round(n * (1 - (1 - k) ** 3)))
      if (k < 1) id = requestAnimationFrame(f)
    }
    id = requestAnimationFrame(f)
    return () => cancelAnimationFrame(id)
  }, [n])
  return <b>{isNaN(n) ? v || '—' : x + p}</b>
}

function Marca({ name }) {
  const r = useRef()
  const on = useInView(r, 0.35)
  return (
    <section className="brand-sec" id="marca" ref={r}>
      <div className="wrap">
        <div className={'bn' + (on ? ' in' : '')} role="img" aria-label={name}>
          {[...String(name || '')].map((l, i) => <span key={i} style={{ '--d': i * 0.14 + 's' }}>{l}</span>)}
        </div>
      </div>
    </section>
  )
}

function Hero({ C }) {
  const ti = useRef()
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const mv = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5, s = ti.current
    s.classList.add('act')
    s.style.transform = `rotateX(${-y * 18}deg) rotateY(${x * 18}deg) translateZ(30px)`
    s.style.setProperty('--mx', (x + 0.5) * 100 + '%')
    s.style.setProperty('--my', (y + 0.5) * 100 + '%')
  }
  const lv = () => { ti.current.classList.remove('act'); ti.current.style.transform = '' }
  return (
    <div className="hero" id="inicio">
      <div className="wrap">
        <div className="tilt" onPointerMove={rm ? undefined : mv} onPointerLeave={rm ? undefined : lv}>
          <div className="tilt-in" ref={ti}>
            <h1>{C.titulo_hero}</h1>
            <p className="sub">{C.subtitulo_hero}</p>
            <div className="stats">
              <div><Num v={C.proyectos_entregados} p="+" /><span>Proyectos entregados</span></div>
              <div><Num v={C.anos_experiencia} p="+" /><span>Años de experiencia</span></div>
              <div><Num v={C.score_pagespeed} p="" /><span>Puntaje PageSpeed</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Equipo({ list }) {
  const r = useRef()
  const on = useInView(r, 0.3)
  return (
    <section id="equipo" ref={r} className={on ? 'in' : ''}>
      <div className="wrap">
        <h2>El equipo</h2>
        <p className="lead">Dos personas, un solo estándar de calidad: cada proyecto lo diseñamos y construimos juntos.</p>
        <div className="grid g2">
          {list.map((p, i, a) => (
            <div className="slide" key={p.id ?? i} style={{ '--d': i * 0.18 + 's', '--o': (a.length - 1 - i) * 0.12 + 's' }}>
              <article className="card person">
                <div className="av">
                  {p.avatar_url
                    ? <img alt="" src={IM(p.avatar_url)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    : ini(p.nombre || '?')}
                </div>
                <div>
                  <h3>{p.nombre}</h3>
                  <div className="role">{p.rol}</div>
                  <div className="loc">{p.ubicacion}</div>
                  <div className="links">
                    {U(p.github_url) && <a href={p.github_url} target="_blank" rel="noopener noreferrer">GitHub</a>}
                    {U(p.linkedin_url) && <a href={p.linkedin_url} target="_blank" rel="noopener noreferrer">LinkedIn</a>}
                  </div>
                </div>
              </article>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Servicios({ list }) {
  return (
    <section id="servicios" style={alt}>
      <div className="wrap">
        <h2>Servicios</h2>
        <p className="lead">Lo que podemos construir para ti, con precios de referencia.</p>
        <div className="grid g3">
          {list.map((s, i) => {
            const p = pr(s.precio_desde)
            return (
              <article className="card" key={s.id ?? i}>
                <div className="ico">{ico(s.icono_nombre)}</div>
                <h3>{s.titulo}</h3>
                <p>{s.descripcion}</p>
                {p && <div className="price">Desde <b>{p}</b></div>}
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function Stack({ list }) {
  const r = useRef()
  const on = useInView(r, 0.3)
  const [done, setDone] = useState(false)
  const n = list.length
  useEffect(() => {
    if (!on) { setDone(false); return }
    const t = setTimeout(() => setDone(true), 1900)
    return () => clearTimeout(t)
  }, [on])
  return (
    <section id="stack" ref={r}>
      <div className="wrap">
        <h2>Stack tecnológico</h2>
        <p className="lead">Las herramientas que dominamos y usamos todos los días.</p>
        <div className={'deck' + (on ? ' in' : '') + (done ? ' done' : '')}>
          {list.map((s, i) => {
            const nm = String(s.nombre || '?'), k = nm.toLowerCase().replace(/[\s.]/g, ''), m = STK[AL[k] || k]
            const ab = m ? m[0] : nm[0].toUpperCase() + (nm[1] || '').toLowerCase()
            const lg = m
              ? <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: m[1] }} />
              : s.icono_url
                ? <img alt="" src={IM(s.icono_url)} style={{ width: '50cqw', height: '50cqw', objectFit: 'contain' }} />
                : <svg viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#2f5bff" /><text x="32" y="43" textAnchor="middle" fontSize="30" fontWeight="800" fontFamily="Arial,sans-serif" fill="#fff">{nm[0].toUpperCase()}</text></svg>
            const red = i % 2 === 1 ? ' red' : ''
            const c = <><b>{ab}</b><span>{SU[i % 4]}</span></>
            return (
              <div className="pc" key={s.id ?? i} style={{ '--k': i - (n - 1) / 2, '--d': i * 0.09 + 's', '--o': (n - 1 - i) * 0.05 + 's' }}>
                <div className={'cn' + red}>{c}</div>
                <div className="mid">{lg}<em>{nm}</em></div>
                <div className={'cn bt' + red}>{c}</div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

function Proyectos({ list, cats, onSelect }) {
  const [fc, setFc] = useState('Todos')
  const c = ['Todos', ...cats]
  const cur = c.includes(fc) ? fc : 'Todos'
  const ps = list.filter((p) => cur === 'Todos' || (p.categoria || '').trim() === cur)
  return (
    <section id="proyectos" style={alt}>
      <div className="wrap">
        <h2>Proyectos</h2>
        <p className="lead">Una selección de nuestro trabajo reciente. Haz clic en un proyecto para ver su galería.</p>
        <div className="filters">
          {c.map((x) => <button key={x} className="btn" aria-pressed={x === cur} onClick={() => setFc(x)}>{x}</button>)}
        </div>
        <div className="grid g3">
          {ps.map((p, i) => {
            const u = U(p.url_proyecto)
            const totalFotos =
              Array.isArray(p.imagenes) && p.imagenes.length
                ? p.imagenes.length
                : p.imagen_url
                  ? 1
                  : 0
            return (
              <article
                className="card"
                key={p.id ?? i}
                onClick={() => onSelect(p)}
                style={{ cursor: 'pointer' }}
              >
                <div
                  className="pimg"
                  style={{
                    background: `linear-gradient(135deg,${grads[i % 4]})`,
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  {p.imagen_url ? (
                    <img
                      alt={p.titulo || ''}
                      loading="lazy"
                      src={IM(p.imagen_url)}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                    />
                  ) : (
                    (p.titulo || '').split(' ')[0]
                  )}
                  {totalFotos > 1 && (
                    <span
                      style={{
                        position: 'absolute',
                        right: 8,
                        bottom: 8,
                        padding: '2px 8px',
                        borderRadius: 999,
                        fontSize: 11,
                        fontWeight: 600,
                        background: 'rgba(15, 23, 42, 0.78)',
                        color: '#fff',
                      }}
                    >
                      {totalFotos} fotos
                    </span>
                  )}
                </div>
                <div className="tag">{p.categoria}</div>
                <h3>{p.titulo}</h3>
                <p>{p.descripcion}</p>
                {p.metrica_valor && <span className="metric">{p.metrica_valor}</span>}
                <div className="links" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={() => onSelect(p)}
                  >
                    Ver carrusel
                  </button>
                  {u && <a href={u} target="_blank" rel="noopener noreferrer">Ver proyecto</a>}
                </div>
              </article>
            )
          })}
          {!ps.length && <p className="lead" style={{ gridColumn: '1/-1', textAlign: 'center' }}>Aún no hay proyectos publicados.</p>}
        </div>
      </div>
    </section>
  )
}

function Info({ C, onContact }) {
  const name = C.nombre_marca || ''
  const rain = useMemo(() => Array.from({ length: 11 }, (_, i) => ({
    top: i * (100 / 11) + Math.random() * 4 + '%', '--fs': 18 + Math.random() * 34 + 'px',
    '--op': 0.05 + Math.random() * 0.06, '--t': 12 + Math.random() * 14 + 's', '--dl': -Math.random() * 20 + 's',
  })), [])
  const rows = [
    ['Marca', name], ['Correo', C.email_contacto], ['WhatsApp', C.whatsapp_numero ? '+' + C.whatsapp_numero : ''],
    ['GitHub', (C.github_url || '').replace(/^https?:\/\//, '')], ['LinkedIn', (C.linkedin_url || '').replace(/^https?:\/\//, '')],
  ].filter((x) => x[1])
  return (
    <section id="info">
      <div className="rain">{rain.map((s, i) => <span key={i} style={s}>{name}</span>)}</div>
      <div className="wrap">
        <h2>Información general</h2>
        <p className="lead">Datos de contacto y configuración actual del estudio.</p>
        <div className="info">{rows.map((x) => <div key={x[0]}><small>{x[0]}</small><strong>{x[1]}</strong></div>)}</div>
        <p style={{ margin: '14px 0 0' }}><button className="btn p" type="button" onClick={onContact}>Enviar un mensaje</button></p>
      </div>
    </section>
  )
}

export default function App() {
  const [route, setRoute] = useState(getPath)
  const [D, setD] = useState(DEMO)
  const [msg, setMsg] = useState(null)
  const [contactOpen, setContactOpen] = useState(false)
  const [proyectoSeleccionado, setProyectoSeleccionado] = useState(null)
  const C = D.config || {}

  const navigate = useCallback((to) => {
    const target = to === '/login' || to === '/admin' ? to : '/'
    const fullPath = target === '/' ? `${BASE}/` : `${BASE}${target}`
    if (window.location.pathname !== fullPath) {
      window.history.pushState({}, '', fullPath)
    }
    setRoute(target)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  useEffect(() => {
    const onPop = () => setRoute(getPath())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const flash = useCallback((t, bad, keep) => {
    setMsg({ t, bad })
    if (!keep) setTimeout(() => setMsg(null), 4500)
  }, [])

  const cargar = useCallback(() =>
    api('/api/inicio')
      .then((d) => { if (d._s !== 200 || !d.config) throw 0; setD(d) })
      .catch(() => { setD(DEMO); flash('No se pudo conectar con el servidor. Se muestran datos de ejemplo.', true, true) }), [flash])

  useEffect(() => {
    if (route === '/') cargar()
  }, [route, cargar])

  useEffect(() => {
    const brand = C.nombre_marca || 'Portafolio'
    if (route === '/login') document.title = `Acceso · ${brand}`
    else if (route === '/admin') document.title = `Administración · ${brand}`
    else document.title = `${brand} · Portafolio`
  }, [C.nombre_marca, route])

  return (
    <>
      {msg && (
        <div
          className="adm show"
          role="status"
          style={msg.bad ? { background: '#d6405a', color: '#fff' } : undefined}
        >
          {msg.t}
        </div>
      )}

      {route === '/login' && (
        <LoginPage
          onNavigate={navigate}
          onSuccess={() => flash('Sesión iniciada.')}
        />
      )}

      {route === '/admin' && (
        <AdminPage
          onNavigate={navigate}
          flash={flash}
        />
      )}

      {route === '/' && (
        <>
          <main>
            <Marca name={C.nombre_marca} />
            <Hero C={C} />
            <Equipo list={D.integrantes || []} />
            <Servicios list={D.servicios || []} />
            <Stack list={D.stack || []} />
            <Proyectos
              list={D.proyectos || []}
              cats={D.categorias || []}
              onSelect={(p) => setProyectoSeleccionado(p)}
            />
            <Info C={C} onContact={() => setContactOpen(true)} />
          </main>
          <footer>
            <div className="wrap fr">
              <span>© 2026 {C.nombre_marca}. Todos los derechos reservados.</span>
            </div>
          </footer>
          <Contact open={contactOpen} onClose={() => setContactOpen(false)} flash={flash} />
          <ModalCarrusel
            proyecto={proyectoSeleccionado}
            onClose={() => setProyectoSeleccionado(null)}
          />
        </>
      )}
    </>
  )
}