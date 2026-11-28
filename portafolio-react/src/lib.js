import { useEffect, useState } from 'react'

const isLocalHost =
  typeof location !== 'undefined' &&
  (location.hostname === 'localhost' || location.hostname === '127.0.0.1')

const DEFAULT_API = isLocalHost
  ? `http://${location.hostname}:5000`
  : 'https://sistemacentral-3je9.onrender.com'

export const API = (
  window.API_BASE ??
  import.meta.env.VITE_API_URL ??
  DEFAULT_API
).replace(/\/+$/, '')

export const DEMO = {
  config: {
    nombre_marca: 'BITNOBA',
    titulo_hero: 'Sitios y sistemas web que funcionan y se ven bien',
    subtitulo_hero:
      'Somos un equipo de dos desarrolladores que convierte ideas en productos rápidos, claros y fáciles de mantener.',
    proyectos_entregados: 24,
    anos_experiencia: 4,
    score_pagespeed: 96,
  },
  integrantes: [
    { nombre: 'Nombre Apellido', rol: 'Desarrollador Full Stack', ubicacion: 'La Paz, Bolivia' },
    { nombre: 'Nombre Apellido', rol: 'Desarrolladora Front End', ubicacion: 'La Paz, Bolivia' },
  ],
  proyectos: [],
  categorias: [],
  servicios: [],
  stack: ['HTML', 'CSS', 'JavaScript', 'TypeScript', 'React', 'Node.js', 'SQL Server', 'Git'].map(
    (nombre) => ({ nombre })
  ),
}

export const grads = ['#2f5bff,#12b48f', '#12b48f,#2f5bff', '#7a4dff,#2f5bff', '#e8590c,#f0a500']
export const U = (u) => (/^https?:\/\//i.test(u || '') ? u : '')
const DRIVE_RE =
  /(?:drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#\s]*&)?id=|thumbnail\?(?:[^#\s]*&)?id=)|docs\.google\.com\/uc\?(?:[^#\s]*&)?id=)([\w-]{10,})/

// Convierte enlaces de Google Drive a un enlace directo de imagen.
const driveDirecto = (u) => {
  const m = DRIVE_RE.exec(u)
  return m ? `https://lh3.googleusercontent.com/d/${m[1]}` : u
}

export const IM = (u) =>
  !u ? '' : /^(https?:|data:|blob:)/i.test(u) ? driveDirecto(u) : API + (u[0] === '/' ? '' : '/') + u
export const ini = (n) =>
  String(n)
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

// X-Requested-With: protección CSRF (el backend la exige en todo POST/PUT/DELETE).
export const api = (p, o = {}) =>
  fetch(API + p, {
    ...o,
    headers: { 'X-Requested-With': 'fetch', ...(o.headers || {}) },
    credentials: 'include',
  }).then((r) =>
    r.json().catch(() => ({})).then((j) => ({ ...j, _s: r.status }))
  )

export const post = (p, b = {}) =>
  api(p, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(b),
  })

export const postF = (p, fd) => api(p, { method: 'POST', body: fd })

export const AL = {
  js: 'javascript',
  ts: 'typescript',
  node: 'nodejs',
  sql: 'sqlserver',
  mssql: 'sqlserver',
  reactjs: 'react',
  html5: 'html',
  css3: 'css',
}

export const SU = ['\u2660', '\u2665', '\u2663', '\u2666']

const IC = {
  web: '🌐',
  globe: '🌐',
  code: '💻',
  sistema: '🧩',
  system: '🧩',
  database: '🗄️',
  db: '🗄️',
  api: '🔌',
  cart: '🛒',
  shop: '🛒',
  store: '🛒',
  mobile: '📱',
  phone: '📱',
  design: '🎨',
  layout: '🎨',
  server: '🖥️',
  cloud: '☁️',
  rocket: '🚀',
}

export const ico = (n) => {
  n = String(n || '')
  if (/[^\x00-\x7F]/.test(n)) return n
  const k = n.toLowerCase()
  for (const x in IC) if (k.includes(x)) return IC[x]
  return '🧩'
}

export const pr = (v) => {
  v = String(v ?? '').trim()
  return /^[\d.,]+$/.test(v) ? '$ ' + v : v
}

export function useInView(ref, t) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    const o = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { threshold: t })
    o.observe(ref.current)
    return () => o.disconnect()
  }, [ref, t])
  return on
}

export const STK = {
  html: [
    'HT',
    `<svg viewBox='0 0 64 64'><path d='M9 6h46l-4 46-19 7-19-7z' fill='#e44d26'/><path d='M32 9v47l15-5.5L50.5 9z' fill='#f16529'/><text x='32' y='42' text-anchor='middle' font-size='30' font-weight='800' font-family='Arial,sans-serif' fill='#fff'>5</text></svg>`,
  ],
  css: [
    'CS',
    `<svg viewBox='0 0 64 64'><path d='M9 6h46l-4 46-19 7-19-7z' fill='#264de4'/><path d='M32 9v47l15-5.5L50.5 9z' fill='#2965f1'/><text x='32' y='42' text-anchor='middle' font-size='30' font-weight='800' font-family='Arial,sans-serif' fill='#fff'>3</text></svg>`,
  ],
  javascript: [
    'Ja',
    `<svg viewBox='0 0 64 64'><rect x='6' y='6' width='52' height='52' rx='4' fill='#f7df1e'/><text x='53' y='52' text-anchor='end' font-size='26' font-weight='800' font-family='Arial,sans-serif' fill='#111'>JS</text></svg>`,
  ],
  typescript: [
    'Ty',
    `<svg viewBox='0 0 64 64'><rect x='6' y='6' width='52' height='52' rx='4' fill='#3178c6'/><text x='53' y='52' text-anchor='end' font-size='26' font-weight='800' font-family='Arial,sans-serif' fill='#fff'>TS</text></svg>`,
  ],
  react: [
    'Re',
    `<svg viewBox='-32 -32 64 64' fill='none' stroke='#61dafb' stroke-width='3'><ellipse rx='28' ry='11'/><ellipse rx='28' ry='11' transform='rotate(60)'/><ellipse rx='28' ry='11' transform='rotate(120)'/><circle r='5' fill='#61dafb' stroke='none'/></svg>`,
  ],
  nodejs: [
    'No',
    `<svg viewBox='0 0 64 64'><path d='M32 4l24 14v28L32 60 8 46V18z' fill='#5fa04e'/><text x='32' y='41' text-anchor='middle' font-size='26' font-weight='800' font-family='Arial,sans-serif' fill='#fff'>N</text></svg>`,
  ],
  sqlserver: [
    'SQ',
    `<svg viewBox='0 0 64 64'><ellipse cx='32' cy='14' rx='20' ry='8' fill='#cc2927'/><path d='M12 14v14c0 4.4 9 8 20 8s20-3.6 20-8V14c0 4.4-9 8-20 8s-20-3.6-20-8z' fill='#a31f1d'/><path d='M12 30v14c0 4.4 9 8 20 8s20-3.6 20-8V30c0 4.4-9 8-20 8s-20-3.6-20-8z' fill='#cc2927'/></svg>`,
  ],
  git: [
    'Gi',
    `<svg viewBox='0 0 64 64'><g transform='rotate(45 32 32)'><rect x='12' y='12' width='40' height='40' rx='5' fill='#f05033'/></g><g stroke='#fff' stroke-width='3.5' fill='#fff'><path d='M25 22v20M25 32l14-8' fill='none'/><circle cx='25' cy='22' r='4.5'/><circle cx='25' cy='42' r='4.5'/><circle cx='40' cy='23' r='4.5'/></g></svg>`,
  ],
}