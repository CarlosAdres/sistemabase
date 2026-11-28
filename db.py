from datetime import date, datetime
from decimal import Decimal

import psycopg2
from werkzeug.security import check_password_hash, generate_password_hash

from config import Config


def get_db_connection():
    return psycopg2.connect(Config.get_database_url())


def _normalizar_valor(valor):
    if isinstance(valor, (datetime, date)):
        return valor.isoformat()
    if isinstance(valor, Decimal):
        return float(valor) if valor % 1 else int(valor)
    return valor


def rows_to_dicts(cursor):
    columns = [col[0] for col in cursor.description]
    return [
        {col: _normalizar_valor(val) for col, val in zip(columns, row)}
        for row in cursor.fetchall()
    ]


def _cargar_imagenes_por_proyecto(cursor):
    try:
        cursor.execute(
            """
            SELECT id, proyecto_id, imagen_url, orden
            FROM proyecto_imagenes
            ORDER BY orden ASC, id ASC
            """
        )
    except psycopg2.ProgrammingError:
        return {}

    mapa = {}
    for row in rows_to_dicts(cursor):
        pid = row["proyecto_id"]
        mapa.setdefault(pid, []).append(row["imagen_url"])
    return mapa


def _adjuntar_imagenes(cursor, proyectos):
    imgs_map = _cargar_imagenes_por_proyecto(cursor)
    for p in proyectos:
        extras = imgs_map.get(p["id"], [])
        principal = [p["imagen_url"]] if p.get("imagen_url") else []
        p["imagenes"] = list(dict.fromkeys(principal + extras))
    return proyectos


def agregar_imagenes_proyecto(proyecto_id, urls):
    limpias = [u.strip() for u in (urls or []) if u and str(u).strip()]
    if not limpias:
        return
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        for idx, url in enumerate(limpias):
            cursor.execute(
                """
                INSERT INTO proyecto_imagenes (proyecto_id, imagen_url, orden)
                VALUES (%s, %s, %s)
                """,
                (proyecto_id, url, idx),
            )
        conn.commit()
    finally:
        conn.close()


def obtener_datos_pagina_principal():
    conn = get_db_connection()
    try:
        cursor = conn.cursor()

        cursor.execute("SELECT * FROM configuracion_general WHERE id = 1 LIMIT 1")
        config_row = cursor.fetchone()
        config_data = (
            {
                col: _normalizar_valor(val)
                for col, val in zip([c[0] for c in cursor.description], config_row)
            }
            if config_row
            else {}
        )

        cursor.execute(
            """
            SELECT id, nombre, rol, ubicacion, avatar_url, github_url, linkedin_url
            FROM integrantes
            ORDER BY orden ASC, id ASC
            """
        )
        integrantes = rows_to_dicts(cursor)

        cursor.execute(
            """
            SELECT
                id, titulo, descripcion, categoria,
                imagen_url, metrica_valor, url_proyecto, url_repositorio
            FROM proyectos
            WHERE destacado = TRUE
            ORDER BY orden ASC, id DESC
            """
        )
        proyectos = _adjuntar_imagenes(cursor, rows_to_dicts(cursor))

        categorias = sorted(
            {p["categoria"].strip() for p in proyectos if p.get("categoria")}
        )

        cursor.execute(
            """
            SELECT id, titulo, descripcion, precio_desde, icono_nombre
            FROM servicios
            ORDER BY orden ASC, id ASC
            """
        )
        servicios = rows_to_dicts(cursor)

        cursor.execute(
            """
            SELECT id, nombre, icono_url
            FROM stack_tecnologico
            ORDER BY orden ASC, id ASC
            """
        )
        stack = rows_to_dicts(cursor)

        return {
            "config": config_data,
            "integrantes": integrantes,
            "proyectos": proyectos,
            "categorias": categorias,
            "servicios": servicios,
            "stack": stack,
        }
    finally:
        conn.close()


def guardar_mensaje_contacto(nombre, email, telefono, tipo_proyecto, mensaje):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO mensajes_contacto
                (nombre, email, telefono, tipo_proyecto, mensaje)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (nombre, email, telefono, tipo_proyecto, mensaje),
        )
        conn.commit()
    finally:
        conn.close()


def autenticar_admin(email, password):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, nombre, email, password_hash FROM usuarios_admin WHERE email = %s",
            (email.strip().lower(),),
        )
        row = cursor.fetchone()
        if not row:
            return None
        columns = [col[0] for col in cursor.description]
        user = {col: _normalizar_valor(val) for col, val in zip(columns, row)}
        if check_password_hash(user["password_hash"], password):
            user.pop("password_hash", None)
            return user
        return None
    finally:
        conn.close()


def obtener_datos_admin():
    conn = get_db_connection()
    try:
        cursor = conn.cursor()

        cursor.execute("SELECT * FROM configuracion_general WHERE id = 1 LIMIT 1")
        config_row = cursor.fetchone()
        config_data = (
            {
                col: _normalizar_valor(val)
                for col, val in zip([c[0] for c in cursor.description], config_row)
            }
            if config_row
            else {}
        )

        cursor.execute("SELECT * FROM integrantes ORDER BY orden ASC, id ASC")
        integrantes = rows_to_dicts(cursor)

        cursor.execute("SELECT * FROM proyectos ORDER BY orden ASC, id DESC")
        proyectos = _adjuntar_imagenes(cursor, rows_to_dicts(cursor))

        cursor.execute("SELECT * FROM servicios ORDER BY orden ASC, id ASC")
        servicios = rows_to_dicts(cursor)

        cursor.execute(
            "SELECT id, nombre, icono_url FROM stack_tecnologico ORDER BY orden ASC, id ASC"
        )
        stack = rows_to_dicts(cursor)

        cursor.execute(
            "SELECT * FROM mensajes_contacto ORDER BY creado_en DESC, id DESC"
        )
        mensajes = rows_to_dicts(cursor)

        return {
            "config": config_data,
            "integrantes": integrantes,
            "proyectos": proyectos,
            "servicios": servicios,
            "stack": stack,
            "mensajes": mensajes,
        }
    finally:
        conn.close()


def actualizar_configuracion_general(data):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE configuracion_general
            SET
                nombre_marca = %s,
                estado_disponibilidad = %s,
                disponible = %s,
                titulo_hero = %s,
                subtitulo_hero = %s,
                proyectos_entregados = %s,
                anos_experiencia = %s,
                score_pagespeed = %s,
                whatsapp_numero = %s,
                whatsapp_mensaje_default = %s,
                email_contacto = %s,
                github_url = %s,
                linkedin_url = %s,
                actualizado_en = CURRENT_TIMESTAMP
            WHERE id = 1
            """,
            (
                data["nombre_marca"],
                data["estado_disponibilidad"],
                bool(data.get("disponible")),
                data["titulo_hero"],
                data["subtitulo_hero"],
                data["proyectos_entregados"],
                data["anos_experiencia"],
                data["score_pagespeed"],
                data["whatsapp_numero"],
                data["whatsapp_mensaje_default"],
                data["email_contacto"],
                data["github_url"],
                data["linkedin_url"],
            ),
        )
        conn.commit()
    finally:
        conn.close()


def actualizar_integrante(integrante_id, data):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        if data.get("avatar_url"):
            cursor.execute(
                """
                UPDATE integrantes
                SET nombre = %s, rol = %s, ubicacion = %s, avatar_url = %s, github_url = %s, linkedin_url = %s
                WHERE id = %s
                """,
                (
                    data["nombre"],
                    data["rol"],
                    data["ubicacion"],
                    data["avatar_url"],
                    data["github_url"],
                    data["linkedin_url"],
                    integrante_id,
                ),
            )
        else:
            cursor.execute(
                """
                UPDATE integrantes
                SET nombre = %s, rol = %s, ubicacion = %s, github_url = %s, linkedin_url = %s
                WHERE id = %s
                """,
                (
                    data["nombre"],
                    data["rol"],
                    data["ubicacion"],
                    data["github_url"],
                    data["linkedin_url"],
                    integrante_id,
                ),
            )
        conn.commit()
    finally:
        conn.close()


def crear_proyecto(data):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO proyectos
                (titulo, descripcion, categoria, imagen_url, metrica_valor, url_proyecto, url_repositorio, destacado, orden)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING id
            """,
            (
                data["titulo"],
                data["descripcion"],
                data["categoria"],
                data["imagen_url"],
                data["metrica_valor"],
                data["url_proyecto"],
                data["url_repositorio"],
                bool(data.get("destacado", True)),
                int(data.get("orden") or 0),
            ),
        )
        row = cursor.fetchone()
        conn.commit()
        return row[0] if row else None
    finally:
        conn.close()


def actualizar_proyecto(proyecto_id, data):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        if data.get("imagen_url"):
            cursor.execute(
                """
                UPDATE proyectos
                SET
                    titulo = %s, descripcion = %s, categoria = %s, imagen_url = %s,
                    metrica_valor = %s, url_proyecto = %s, url_repositorio = %s,
                    destacado = %s, orden = %s
                WHERE id = %s
                """,
                (
                    data["titulo"],
                    data["descripcion"],
                    data["categoria"],
                    data["imagen_url"],
                    data["metrica_valor"],
                    data["url_proyecto"],
                    data["url_repositorio"],
                    bool(data.get("destacado", True)),
                    int(data.get("orden") or 0),
                    proyecto_id,
                ),
            )
        else:
            cursor.execute(
                """
                UPDATE proyectos
                SET
                    titulo = %s, descripcion = %s, categoria = %s,
                    metrica_valor = %s, url_proyecto = %s, url_repositorio = %s,
                    destacado = %s, orden = %s
                WHERE id = %s
                """,
                (
                    data["titulo"],
                    data["descripcion"],
                    data["categoria"],
                    data["metrica_valor"],
                    data["url_proyecto"],
                    data["url_repositorio"],
                    bool(data.get("destacado", True)),
                    int(data.get("orden") or 0),
                    proyecto_id,
                ),
            )
        conn.commit()
    finally:
        conn.close()


def eliminar_proyecto(proyecto_id):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM proyectos WHERE id = %s", (proyecto_id,))
        conn.commit()
    finally:
        conn.close()


def crear_servicio(data):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO servicios (titulo, descripcion, precio_desde, icono_nombre, orden)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (
                data["titulo"],
                data["descripcion"],
                data["precio_desde"],
                data["icono_nombre"],
                int(data.get("orden") or 0),
            ),
        )
        conn.commit()
    finally:
        conn.close()


def actualizar_servicio(servicio_id, data):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            UPDATE servicios
            SET titulo = %s, descripcion = %s, precio_desde = %s, icono_nombre = %s
            WHERE id = %s
            """,
            (
                data["titulo"],
                data["descripcion"],
                data["precio_desde"],
                data["icono_nombre"],
                servicio_id,
            ),
        )
        conn.commit()
    finally:
        conn.close()


def eliminar_servicio(servicio_id):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM servicios WHERE id = %s", (servicio_id,))
        conn.commit()
    finally:
        conn.close()


def crear_stack(data):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO stack_tecnologico (nombre, icono_url, orden)
            VALUES (%s, %s, %s)
            """,
            (
                data["nombre"],
                data["icono_url"] or None,
                int(data.get("orden") or 0),
            ),
        )
        conn.commit()
    finally:
        conn.close()


def eliminar_stack(stack_id):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM stack_tecnologico WHERE id = %s", (stack_id,))
        conn.commit()
    finally:
        conn.close()


def marcar_mensaje_leido(mensaje_id):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE mensajes_contacto SET leido = TRUE WHERE id = %s", (mensaje_id,)
        )
        conn.commit()
    finally:
        conn.close()


def crear_admin(nombre, email, password):
    email_limpio = email.strip().lower()
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id FROM usuarios_admin WHERE email = %s",
            (email_limpio,),
        )
        if cursor.fetchone():
            return None, "Ese correo ya está registrado."

        password_hash = generate_password_hash(password)
        cursor.execute(
            """
            INSERT INTO usuarios_admin (nombre, email, password_hash)
            VALUES (%s, %s, %s)
            """,
            (nombre.strip(), email_limpio, password_hash),
        )
        conn.commit()

        cursor.execute(
            "SELECT id, nombre, email FROM usuarios_admin WHERE email = %s",
            (email_limpio,),
        )
        row = cursor.fetchone()
        columns = [col[0] for col in cursor.description]
        user = {col: _normalizar_valor(val) for col, val in zip(columns, row)}
        return user, None
    finally:
        conn.close()
def crear_integrante(data):
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO integrantes
                (nombre, rol, ubicacion, avatar_url, github_url, linkedin_url, orden)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (
                data["nombre"],
                data["rol"],
                data["ubicacion"],
                data.get("avatar_url") or None,
                data.get("github_url") or None,
                data.get("linkedin_url") or None,
                int(data.get("orden") or 0),
            ),
        )
        conn.commit()
    finally:
        conn.close()