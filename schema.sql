-- Esquema RECONSTRUIDO a partir de las consultas de db.py.
-- Compáralo con tu base de datos actual en Neon antes de usarlo (los tipos exactos
-- pueden diferir). Es idempotente: se puede ejecutar varias veces.

CREATE TABLE IF NOT EXISTS configuracion_general (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    nombre_marca TEXT,
    estado_disponibilidad TEXT,
    disponible BOOLEAN NOT NULL DEFAULT TRUE,
    titulo_hero TEXT,
    subtitulo_hero TEXT,
    proyectos_entregados INTEGER DEFAULT 0,
    anos_experiencia INTEGER DEFAULT 0,
    score_pagespeed INTEGER DEFAULT 0,
    whatsapp_numero TEXT,
    whatsapp_mensaje_default TEXT,
    email_contacto TEXT,
    github_url TEXT,
    linkedin_url TEXT,
    actualizado_en TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO configuracion_general (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS integrantes (
    id SERIAL PRIMARY KEY,
    nombre TEXT NOT NULL,
    rol TEXT,
    ubicacion TEXT,
    avatar_url TEXT,
    github_url TEXT,
    linkedin_url TEXT,
    orden INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS proyectos (
    id SERIAL PRIMARY KEY,
    titulo TEXT NOT NULL,
    descripcion TEXT,
    categoria TEXT,
    imagen_url TEXT,
    metrica_valor TEXT,
    url_proyecto TEXT,
    url_repositorio TEXT,
    destacado BOOLEAN NOT NULL DEFAULT TRUE,
    orden INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS proyecto_imagenes (
    id SERIAL PRIMARY KEY,
    proyecto_id INTEGER NOT NULL REFERENCES proyectos(id) ON DELETE CASCADE,
    imagen_url TEXT NOT NULL,
    orden INTEGER NOT NULL DEFAULT 0,
    UNIQUE (proyecto_id, imagen_url)
);

CREATE TABLE IF NOT EXISTS servicios (
    id SERIAL PRIMARY KEY,
    titulo TEXT NOT NULL,
    descripcion TEXT,
    precio_desde TEXT,
    icono_nombre TEXT,
    orden INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS stack_tecnologico (
    id SERIAL PRIMARY KEY,
    nombre TEXT NOT NULL,
    icono_url TEXT,
    orden INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS mensajes_contacto (
    id SERIAL PRIMARY KEY,
    nombre TEXT NOT NULL,
    email TEXT NOT NULL,
    telefono TEXT,
    tipo_proyecto TEXT,
    mensaje TEXT NOT NULL,
    leido BOOLEAN NOT NULL DEFAULT FALSE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS usuarios_admin (
    id SERIAL PRIMARY KEY,
    nombre TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Si tu tabla actual ya existe SIN estas restricciones, aplícalas a mano:
--   ALTER TABLE usuarios_admin ADD CONSTRAINT usuarios_admin_email_key UNIQUE (email);
--   ALTER TABLE proyecto_imagenes
--     DROP CONSTRAINT IF EXISTS proyecto_imagenes_proyecto_id_fkey,
--     ADD CONSTRAINT proyecto_imagenes_proyecto_id_fkey
--       FOREIGN KEY (proyecto_id) REFERENCES proyectos(id) ON DELETE CASCADE;
