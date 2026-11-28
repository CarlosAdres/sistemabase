from contextlib import contextmanager
from datetime import date, datetime
from decimal import Decimal

import psycopg2
from werkzeug.security import check_password_hash, generate_password_hash

from config import Config

CAMPOS_NUMERICOS_CONFIG = ("proyectos_entregados", "anos_experiencia", "score_pagespeed")


def get_db_connection():
    return psycopg2.connect(Config.get_database_url(), connect_timeout=10)


@contextmanager
def _conn():
    """Abre una conexión, hace commit si todo sale bien y siempre la cierra."""
    conn = get_db_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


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


def _row_to_dict(cursor, row):
    if not row:
        return {}
    columns = [col[0] for col in cursor.description]
    return {col: _normalizar_valor(val) for col, val in zip(columns, row)}


# ------------------------------------------------------------------
# Imágenes
# ------------------------------------------------------------------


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
        # Si la tabla no existe, hay que limpiar la transacción abortada.
        cursor.connection.rollback()
        return {}

    mapa = {}
    for row in rows_to_dicts(cursor):
        mapa.setdefault(row["proyecto_id"], []).append(row["imagen_url"])
    return mapa


def _adjuntar_imagenes(cursor, proyectos):
    imgs_map = _cargar_imagenes_por_proyecto(cursor)
    for p in proyectos:
        extras = imgs_map.get(p["id"], [])
        principal = [p["imagen_url"]] if p.get("imagen_url") else []
        p["imagenes"] = list(dict.fromkeys(principal + extras))
    return proyectos


def url_en_uso(url):
    """True si alguna fila de la BD todavía referencia esta imagen."""
    if not url:
        return False
    with _conn() as conn:
        cur = conn.cursor()
        cur.execute(
            """
            SELECT
                (SELECT COUNT(*) FROM proyectos WHERE imagen_url = %s)
              + (SELECT COUNT(*) FROM proyecto_imagenes WHERE imagen_url = %s)
              + (SELECT COUNT(*) FROM integrantes WHERE avatar_url = %s)
            """,
            (url, url, url),
        )
        return cur.fetchone()[0] > 0


def agregar_imagenes_proyecto(proyecto_id, urls):
    """Agrega imágenes a la galería sin duplicar las que ya existen."""
    limpias = [u.strip() for u in (urls or []) if u and str(u).strip()]
    if not limpias:
        return
    with _conn() as conn:
        cur = conn.cursor()
        cur.execute("SELECT imagen_url FROM proyectos WHERE id = %s", (proyecto_id,))
        fila = cur.fetchone()
        existentes = {fila[0]} if fila and fila[0] else set()
        cur.execute(
            "SELECT imagen_url, orden FROM proyecto_imagenes WHERE proyecto_id = %s",
            (proyecto_id,),
        )
        max_orden = -1
        for url, orden in cur.fetchall():
            existentes.add(url)
            max_orden = max(max_orden, orden or 0)

        for url in dict.fromkeys(limpias):
            if url in existentes:
                continue
            max_orden += 1
            cur.execute(
                """
                INSERT INTO proyecto_imagenes (proyecto_id, imagen_url, orden)
                VALUES (%s, %s, %s)
                """,
                (proyecto_id, url, max_orden),
            )


def quitar_imagen_proyecto(proyecto_id, url):
    """
    Quita una imagen de un proyecto (principal o de galería).
    Devuelve (ok, error). Si es la principal, promueve la siguiente de la galería.
    """
    with _conn() as conn:
        cur = conn.cursor()
        cur.execute("SELECT imagen_url FROM proyectos WHERE id = %s", (proyecto_id,))
        fila = cur.fetchone()
        if not fila:
            return False, "Proyecto no encontrado."
        principal = fila[0]

        if url == principal:
            cur.execute(
                """
                SELECT id, imagen_url FROM proyecto_imagenes
                WHERE proyecto_id = %s AND imagen_url <> %s
                ORDER BY orden ASC, id ASC LIMIT 1
                """,
                (proyecto_id, url),
            )
            siguiente = cur.fetchone()
            if not siguiente:
                return False, "No puedes quitar la única imagen del proyecto."
            cur.execute(
                "UPDATE proyectos SET imagen_url = %s WHERE id = %s",
                (siguiente[1], proyecto_id),
            )

        cur.execute(
            "DELETE FROM proyecto_imagenes WHERE proyecto_id = %s AND imagen_url = %s",
            (proyecto_id, url),
        )
    return True, None


# ------------------------------------------------------------------
# Lectura pública
# ------------------------------------------------------------------


def _proyectos_publicos(cursor):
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
    return _adjuntar_imagenes(cursor, rows_to_dicts(cursor))


def obtener_proyectos_publicos():
    with _conn() as conn:
        return _proyectos_publicos(conn.cursor())


def obtener_whatsapp_numero():
    with _conn() as conn:
        cur = conn.cursor()
        cur.execute("SELECT whatsapp_numero FROM configuracion_general WHERE id = 1")
        fila = cur.fetchone()
        return (fila[0] or "").strip() if fila else ""


def obtener_datos_pagina_principal():
    with _conn() as conn:
        cursor = conn.cursor()

        cursor.execute("SELECT * FROM configuracion_general WHERE id = 1 LIMIT 1")
        config_data = _row_to_dict(cursor, cursor.fetchone())

        cursor.execute(
            """
            SELECT id, nombre, rol, ubicacion, avatar_url, github_url, linkedin_url
            FROM integrantes
            ORDER BY orden ASC, id ASC
            """
        )
        integrantes = rows_to_dicts(cursor)

        proyectos = _proyectos_publicos(cursor)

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

        # La config pública no debe exponer campos internos innecesarios.
        config_data.pop("actualizado_en", None)

        return {
            "config": config_data,
            "integrantes": integrantes,
            "proyectos": proyectos,
            "categorias": categorias,
            "servicios": servicios,
            "stack": stack,
        }


def guardar_mensaje_contacto(nombre, email, telefono, tipo_proyecto, mensaje):
    with _conn() as conn:
        conn.cursor().execute(
            """
            INSERT INTO mensajes_contacto
                (nombre, email, telefono, tipo_proyecto, mensaje)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (nombre, email, telefono, tipo_proyecto, mensaje),
        )


# ------------------------------------------------------------------
# Administradores
# ------------------------------------------------------------------


def autenticar_admin(email, password):
    with _conn() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "SELECT id, nombre, email, password_hash FROM usuarios_admin WHERE email = %s",
            (email.strip().lower(),),
        )
        user = _row_to_dict(cursor, cursor.fetchone())
        if not user:
            # Hash falso para que el tiempo de respuesta no delate si el correo existe.
            check_password_hash(
                "pbkdf2:sha256:600000$x$0000000000000000000000000000000000000000000000000000000000000000",
                password,
            )
            return None
        if check_password_hash(user["password_hash"], password):
            user.pop("password_hash", None)
            return user
        return None


def crear_admin(nombre, email, password):
    email_limpio = email.strip().lower()
    password_hash = generate_password_hash(password)
    try:
        with _conn() as conn:
            cursor = conn.cursor()
            cursor.execute(
                """
                INSERT INTO usuarios_admin (nombre, email, password_hash)
                VALUES (%s, %s, %s)
                RETURNING id, nombre, email
                """,
                (nombre.strip(), email_limpio, password_hash),
            )
            return _row_to_dict(cursor, cursor.fetchone()), None
    except psycopg2.errors.UniqueViolation:
        return None, "Ese correo ya está registrado."


# ------------------------------------------------------------------
# Panel admin: lectura
# ------------------------------------------------------------------


def obtener_datos_admin():
    with _conn() as conn:
        cursor = conn.cursor()

        cursor.execute("SELECT * FROM configuracion_general WHERE id = 1 LIMIT 1")
        config_data = _row_to_dict(cursor, cursor.fetchone())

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


# ------------------------------------------------------------------
# Panel admin: escritura
# ------------------------------------------------------------------


def actualizar_configuracion_general(data):
    columnas = [
        "nombre_marca",
        "estado_disponibilidad",
        "disponible",
        "titulo_hero",
        "subtitulo_hero",
        "proyectos_entregados",
        "anos_experiencia",
        "score_pagespeed",
        "whatsapp_numero",
        "whatsapp_mensaje_default",
        "email_contacto",
        "github_url",
        "linkedin_url",
    ]
    sets, valores = [], []
    for col in columnas:
        valor = data.get(col)
        # Un campo numérico vacío no se toca (evita error al castear '' a entero).
        if col in CAMPOS_NUMERICOS_CONFIG and valor in ("", None):
            continue
        sets.append(f"{col} = %s")
        valores.append(bool(valor) if col == "disponible" else valor)
    sets.append("actualizado_en = CURRENT_TIMESTAMP")

    with _conn() as conn:
        conn.cursor().execute(
            f"UPDATE configuracion_general SET {', '.join(sets)} WHERE id = 1", valores
        )


def actualizar_integrante(integrante_id, data):
    """Devuelve el avatar anterior si fue reemplazado (para borrar el archivo)."""
    with _conn() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT avatar_url FROM integrantes WHERE id = %s", (integrante_id,))
        fila = cursor.fetchone()
        if not fila:
            return None, False
        anterior = fila[0]

        sets = ["nombre = %s", "rol = %s", "ubicacion = %s", "github_url = %s", "linkedin_url = %s"]
        valores = [
            data["nombre"],
            data["rol"],
            data["ubicacion"],
            data["github_url"],
            data["linkedin_url"],
        ]
        if data.get("avatar_url"):
            sets.append("avatar_url = %s")
            valores.append(data["avatar_url"])
        if data.get("orden") is not None:
            sets.append("orden = %s")
            valores.append(data["orden"])
        valores.append(integrante_id)
        cursor.execute(f"UPDATE integrantes SET {', '.join(sets)} WHERE id = %s", valores)

    reemplazado = data.get("avatar_url") and anterior and anterior != data["avatar_url"]
    return (anterior if reemplazado else None), True


def crear_integrante(data):
    with _conn() as conn:
        conn.cursor().execute(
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
                data.get("orden") or 0,
            ),
        )


def eliminar_integrante(integrante_id):
    """Devuelve (existia, avatar_url)."""
    with _conn() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "DELETE FROM integrantes WHERE id = %s RETURNING avatar_url", (integrante_id,)
        )
        fila = cursor.fetchone()
        return (fila is not None), (fila[0] if fila else None)


def crear_proyecto(data):
    with _conn() as conn:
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
                data.get("orden") or 0,
            ),
        )
        row = cursor.fetchone()
        return row[0] if row else None


def actualizar_proyecto(proyecto_id, data):
    """Devuelve (existia, imagen_principal_anterior_si_fue_reemplazada)."""
    with _conn() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT imagen_url FROM proyectos WHERE id = %s", (proyecto_id,))
        fila = cursor.fetchone()
        if not fila:
            return False, None
        anterior = fila[0]

        sets = [
            "titulo = %s",
            "descripcion = %s",
            "categoria = %s",
            "metrica_valor = %s",
            "url_proyecto = %s",
            "url_repositorio = %s",
            "destacado = %s",
            "orden = %s",
        ]
        valores = [
            data["titulo"],
            data["descripcion"],
            data["categoria"],
            data["metrica_valor"],
            data["url_proyecto"],
            data["url_repositorio"],
            bool(data.get("destacado", True)),
            data.get("orden") or 0,
        ]
        if data.get("imagen_url"):
            sets.append("imagen_url = %s")
            valores.append(data["imagen_url"])
        valores.append(proyecto_id)
        cursor.execute(f"UPDATE proyectos SET {', '.join(sets)} WHERE id = %s", valores)

    reemplazada = data.get("imagen_url") and anterior and anterior != data["imagen_url"]
    return True, (anterior if reemplazada else None)


def eliminar_proyecto(proyecto_id):
    """Devuelve la lista de URLs de imágenes que tenía el proyecto."""
    with _conn() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT imagen_url FROM proyectos WHERE id = %s", (proyecto_id,))
        fila = cursor.fetchone()
        urls = [fila[0]] if fila and fila[0] else []
        cursor.execute(
            "DELETE FROM proyecto_imagenes WHERE proyecto_id = %s RETURNING imagen_url",
            (proyecto_id,),
        )
        urls += [r[0] for r in cursor.fetchall()]
        cursor.execute("DELETE FROM proyectos WHERE id = %s", (proyecto_id,))
    return list(dict.fromkeys(urls))


def crear_servicio(data):
    with _conn() as conn:
        conn.cursor().execute(
            """
            INSERT INTO servicios (titulo, descripcion, precio_desde, icono_nombre, orden)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (
                data["titulo"],
                data["descripcion"],
                data["precio_desde"],
                data["icono_nombre"],
                data.get("orden") or 0,
            ),
        )


def actualizar_servicio(servicio_id, data):
    sets = ["titulo = %s", "descripcion = %s", "precio_desde = %s", "icono_nombre = %s"]
    valores = [
        data["titulo"],
        data["descripcion"],
        data["precio_desde"],
        data["icono_nombre"],
    ]
    if data.get("orden") is not None:
        sets.append("orden = %s")
        valores.append(data["orden"])
    valores.append(servicio_id)
    with _conn() as conn:
        conn.cursor().execute(
            f"UPDATE servicios SET {', '.join(sets)} WHERE id = %s", valores
        )


def eliminar_servicio(servicio_id):
    with _conn() as conn:
        conn.cursor().execute("DELETE FROM servicios WHERE id = %s", (servicio_id,))


def crear_stack(data):
    with _conn() as conn:
        conn.cursor().execute(
            """
            INSERT INTO stack_tecnologico (nombre, icono_url, orden)
            VALUES (%s, %s, %s)
            """,
            (data["nombre"], data["icono_url"] or None, data.get("orden") or 0),
        )


def eliminar_stack(stack_id):
    with _conn() as conn:
        conn.cursor().execute("DELETE FROM stack_tecnologico WHERE id = %s", (stack_id,))


def marcar_mensaje_leido(mensaje_id):
    with _conn() as conn:
        conn.cursor().execute(
            "UPDATE mensajes_contacto SET leido = TRUE WHERE id = %s", (mensaje_id,)
        )
