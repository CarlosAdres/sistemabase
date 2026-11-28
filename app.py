import json
import os
import uuid
from functools import wraps
from urllib.parse import quote

from flask import (
    Flask,
    jsonify,
    request,
    send_from_directory,
    session,
)
from flask_cors import CORS
from werkzeug.utils import secure_filename

from config import Config
from db import (
    actualizar_configuracion_general,
    actualizar_integrante,
    actualizar_proyecto,
    actualizar_servicio,
    agregar_imagenes_proyecto,
    autenticar_admin,
    crear_admin,
    crear_integrante,
    crear_proyecto,
    crear_servicio,
    crear_stack,
    eliminar_proyecto,
    eliminar_servicio,
    eliminar_stack,
    guardar_mensaje_contacto,
    marcar_mensaje_leido,
    obtener_datos_admin,
    obtener_datos_pagina_principal,
)

app = Flask(__name__)
app.config.from_object(Config)

os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)

allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://carlosadres.github.io",
]
extra_origin = os.getenv("FRONTEND_ORIGIN", "").strip()
if extra_origin and extra_origin not in allowed_origins:
    allowed_origins.append(extra_origin)

CORS(
    app,
    resources={r"/*": {"origins": allowed_origins}},
    supports_credentials=True,
)


def _payload():
    """Lee datos tanto si llegan como JSON como si llegan en form-data."""
    if request.is_json:
        return request.get_json(silent=True) or {}
    return request.form


def login_required_api(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if "admin_id" not in session:
            return jsonify({"ok": False, "error": "No autenticado"}), 401
        return f(*args, **kwargs)

    return decorated


def guardar_imagen_subida(file_storage):
    if not file_storage or not file_storage.filename:
        return None

    filename = secure_filename(file_storage.filename)
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in app.config["ALLOWED_EXTENSIONS"]:
        return None

    nombre_unico = f"{uuid.uuid4().hex}.{ext}"
    ruta_fisica = os.path.join(app.config["UPLOAD_FOLDER"], nombre_unico)
    file_storage.save(ruta_fisica)
    return f"/uploads/proyectos/{nombre_unico}"


def _extraer_urls_galeria(src, files_list):
    urls = []
    for f in files_list or []:
        guardada = guardar_imagen_subida(f)
        if guardada:
            urls.append(guardada)

    raw_extra = src.get("imagenes_extra")
    if isinstance(raw_extra, list):
        for item in raw_extra:
            if item and str(item).strip():
                urls.append(str(item).strip())
    elif isinstance(raw_extra, str) and raw_extra.strip():
        try:
            parsed = json.loads(raw_extra)
            if isinstance(parsed, list):
                for item in parsed:
                    if item and str(item).strip():
                        urls.append(str(item).strip())
        except Exception:
            for linea in raw_extra.splitlines():
                if linea.strip():
                    urls.append(linea.strip())

    return list(dict.fromkeys(urls))


# ==========================================
# ARCHIVOS SUBIDOS
# ==========================================


@app.route("/uploads/proyectos/<path:filename>")
def uploaded_proyecto_file(filename):
    return send_from_directory(app.config["UPLOAD_FOLDER"], filename)


# ==========================================
# RUTAS PÚBLICAS Y API PARA REACT
# ==========================================


@app.route("/")
def index():
    return jsonify(
        {
            "ok": True,
            "servicio": "PortafolioEquipoDB API",
            "endpoints": [
                "/api/inicio",
                "/api/proyectos",
                "/api/sesion",
                "/login",
                "/registro",
                "/contacto",
                "/api/admin/datos",
            ],
        }
    ), 200


@app.route("/api/inicio")
def api_inicio():
    datos = obtener_datos_pagina_principal()
    return jsonify(datos), 200


@app.route("/api/proyectos")
def api_proyectos():
    categoria = request.args.get("categoria", "").strip()
    datos = obtener_datos_pagina_principal()
    proyectos = datos["proyectos"]

    if categoria and categoria.lower() != "todos":
        proyectos = [
            p
            for p in proyectos
            if (p.get("categoria") or "").strip().lower() == categoria.lower()
        ]

    return jsonify({"proyectos": proyectos}), 200


@app.route("/contacto", methods=["POST"])
def contacto():
    src = _payload()
    nombre = str(src.get("nombre", "")).strip()
    email = str(src.get("email", "")).strip()
    telefono = str(src.get("telefono", "")).strip()
    tipo_proyecto = str(src.get("tipo_proyecto", "")).strip()
    mensaje = str(src.get("mensaje", "")).strip()
    canal = str(src.get("canal", "guardar")).strip()

    if not nombre or not email or not mensaje:
        return jsonify(
            {"ok": False, "error": "Completa nombre, correo y mensaje."}
        ), 400

    guardar_mensaje_contacto(nombre, email, telefono, tipo_proyecto, mensaje)

    whatsapp_url = None
    if canal == "whatsapp":
        datos = obtener_datos_pagina_principal()
        numero = (datos["config"].get("whatsapp_numero") or "").strip()
        if numero:
            texto_wa = (
                f"Hola, soy {nombre} ({email}). "
                f"Tipo de proyecto: {tipo_proyecto or 'No especificado'}. "
                f"Mensaje: {mensaje}"
            )
            whatsapp_url = f"https://wa.me/{numero}?text={quote(texto_wa)}"

    return jsonify(
        {
            "ok": True,
            "mensaje": "¡Mensaje enviado! Nos pondremos en contacto contigo pronto.",
            "whatsapp_url": whatsapp_url,
        }
    ), 201


# ==========================================
# AUTENTICACIÓN DEL PANEL ADMIN
# ==========================================


@app.route("/api/sesion")
def api_sesion():
    if "admin_id" in session:
        return jsonify(
            {
                "autenticado": True,
                "admin": {
                    "id": session["admin_id"],
                    "nombre": session.get("admin_nombre"),
                },
            }
        ), 200
    return jsonify({"autenticado": False, "admin": None}), 200


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "GET":
        if "admin_id" in session:
            return jsonify(
                {
                    "ok": True,
                    "autenticado": True,
                    "admin": {
                        "id": session["admin_id"],
                        "nombre": session.get("admin_nombre"),
                    },
                }
            ), 200
        return jsonify({"ok": True, "autenticado": False, "admin": None}), 200

    src = _payload()
    email = str(src.get("email", "")).strip()
    password = str(src.get("password", ""))
    admin_user = autenticar_admin(email, password)

    if admin_user:
        session["admin_id"] = admin_user["id"]
        session["admin_nombre"] = admin_user["nombre"]
        return jsonify({"ok": True, "admin": admin_user}), 200

    return jsonify({"ok": False, "error": "Correo o contraseña incorrectos."}), 401


@app.route("/registro", methods=["POST"])
def registro():
    src = _payload()
    nombre = str(src.get("nombre", "")).strip()
    email = str(src.get("email", "")).strip()
    password = str(src.get("password", ""))

    if not nombre or not email or not password:
        return jsonify(
            {"ok": False, "error": "Completa nombre, correo y contraseña."}
        ), 400

    if len(password) < 6:
        return jsonify(
            {"ok": False, "error": "La contraseña debe tener al menos 6 caracteres."}
        ), 400

    nuevo_user, error = crear_admin(nombre, email, password)
    if error:
        return jsonify({"ok": False, "error": error}), 409

    session["admin_id"] = nuevo_user["id"]
    session["admin_nombre"] = nuevo_user["nombre"]
    return jsonify({"ok": True, "admin": nuevo_user}), 201


@app.route("/logout", methods=["GET", "POST"])
def logout():
    session.clear()
    return jsonify({"ok": True, "mensaje": "Sesión cerrada."}), 200


# ==========================================
# PANEL DE ADMINISTRACIÓN (TÚ Y TU AMIGO)
# ==========================================


@app.route("/admin")
@login_required_api
def admin():
    datos = obtener_datos_admin()
    datos["admin_nombre"] = session.get("admin_nombre")
    return jsonify(datos), 200


@app.route("/api/admin/datos")
@login_required_api
def api_admin_datos():
    datos = obtener_datos_admin()
    datos["admin_nombre"] = session.get("admin_nombre")
    return jsonify(datos), 200


@app.route("/admin/configuracion", methods=["POST"])
@login_required_api
def admin_configuracion():
    src = _payload()
    disponible_raw = src.get("disponible")
    disponible = disponible_raw is True or str(disponible_raw).lower() in (
        "on",
        "true",
        "1",
    )

    data = {
        "nombre_marca": str(src.get("nombre_marca", "")).strip(),
        "estado_disponibilidad": str(src.get("estado_disponibilidad", "")).strip(),
        "disponible": disponible,
        "titulo_hero": str(src.get("titulo_hero", "")).strip(),
        "subtitulo_hero": str(src.get("subtitulo_hero", "")).strip(),
        "proyectos_entregados": str(src.get("proyectos_entregados", "")).strip(),
        "anos_experiencia": str(src.get("anos_experiencia", "")).strip(),
        "score_pagespeed": str(src.get("score_pagespeed", "")).strip(),
        "whatsapp_numero": str(src.get("whatsapp_numero", "")).strip(),
        "whatsapp_mensaje_default": str(
            src.get("whatsapp_mensaje_default", "")
        ).strip(),
        "email_contacto": str(src.get("email_contacto", "")).strip(),
        "github_url": str(src.get("github_url", "")).strip(),
        "linkedin_url": str(src.get("linkedin_url", "")).strip(),
    }
    actualizar_configuracion_general(data)
    return jsonify({"ok": True, "mensaje": "Configuración general actualizada."}), 200


@app.route("/admin/integrantes/<int:integrante_id>", methods=["POST"])
@login_required_api
def admin_integrante(integrante_id):
    src = _payload()
    avatar_url = guardar_imagen_subida(request.files.get("avatar"))
    if not avatar_url and src.get("avatar_url"):
        avatar_url = str(src.get("avatar_url")).strip()

    data = {
        "nombre": str(src.get("nombre", "")).strip(),
        "rol": str(src.get("rol", "")).strip(),
        "ubicacion": str(src.get("ubicacion", "")).strip(),
        "avatar_url": avatar_url,
        "github_url": str(src.get("github_url", "")).strip(),
        "linkedin_url": str(src.get("linkedin_url", "")).strip(),
    }
    actualizar_integrante(integrante_id, data)
    return jsonify({"ok": True, "mensaje": "Perfil del integrante actualizado."}), 200


@app.route("/admin/proyectos/crear", methods=["POST"])
@login_required_api
def admin_crear_proyecto():
    src = _payload()
    archivos_galeria = request.files.getlist("imagenes")
    imagen_principal_subida = guardar_imagen_subida(request.files.get("imagen"))
    urls_galeria = _extraer_urls_galeria(src, archivos_galeria)

    imagen_url = (
        imagen_principal_subida
        or str(src.get("imagen_url", "")).strip()
        or (urls_galeria[0] if urls_galeria else "")
    )

    if not imagen_url:
        return jsonify(
            {"ok": False, "error": "Sube al menos una imagen o indica una URL."}
        ), 400

    destacado_raw = src.get("destacado", True)
    destacado = destacado_raw is True or str(destacado_raw).lower() in (
        "on",
        "true",
        "1",
    )

    data = {
        "titulo": str(src.get("titulo", "")).strip(),
        "descripcion": str(src.get("descripcion", "")).strip(),
        "categoria": str(src.get("categoria", "")).strip(),
        "imagen_url": imagen_url,
        "metrica_valor": str(src.get("metrica_valor", "")).strip(),
        "url_proyecto": str(src.get("url_proyecto", "")).strip(),
        "url_repositorio": str(src.get("url_repositorio", "")).strip(),
        "destacado": destacado,
        "orden": src.get("orden", 0),
    }
    nuevo_id = crear_proyecto(data)

    if nuevo_id:
        extras_sin_duplicar = [u for u in urls_galeria if u != imagen_url]
        agregar_imagenes_proyecto(nuevo_id, extras_sin_duplicar)

    return jsonify({"ok": True, "mensaje": "Proyecto creado correctamente."}), 201


@app.route("/admin/proyectos/<int:proyecto_id>/editar", methods=["POST"])
@login_required_api
def admin_editar_proyecto(proyecto_id):
    src = _payload()
    archivos_galeria = request.files.getlist("imagenes")
    imagen_subida = guardar_imagen_subida(request.files.get("imagen"))
    urls_galeria = _extraer_urls_galeria(src, archivos_galeria)

    imagen_url = (
        imagen_subida
        or str(src.get("imagen_url", "")).strip()
        or (urls_galeria[0] if urls_galeria else None)
    )

    destacado_raw = src.get("destacado", True)
    destacado = destacado_raw is True or str(destacado_raw).lower() in (
        "on",
        "true",
        "1",
    )

    data = {
        "titulo": str(src.get("titulo", "")).strip(),
        "descripcion": str(src.get("descripcion", "")).strip(),
        "categoria": str(src.get("categoria", "")).strip(),
        "imagen_url": imagen_url,
        "metrica_valor": str(src.get("metrica_valor", "")).strip(),
        "url_proyecto": str(src.get("url_proyecto", "")).strip(),
        "url_repositorio": str(src.get("url_repositorio", "")).strip(),
        "destacado": destacado,
        "orden": src.get("orden", 0),
    }
    actualizar_proyecto(proyecto_id, data)
    if urls_galeria:
        agregar_imagenes_proyecto(proyecto_id, urls_galeria)

    return jsonify({"ok": True, "mensaje": "Proyecto actualizado."}), 200


@app.route("/admin/proyectos/<int:proyecto_id>/eliminar", methods=["POST", "DELETE"])
@login_required_api
def admin_eliminar_proyecto(proyecto_id):
    eliminar_proyecto(proyecto_id)
    return jsonify({"ok": True, "mensaje": "Proyecto eliminado."}), 200


@app.route("/admin/servicios/crear", methods=["POST"])
@login_required_api
def admin_crear_servicio():
    src = _payload()
    titulo = str(src.get("titulo", "")).strip()
    if not titulo:
        return jsonify({"ok": False, "error": "Indica el título del servicio."}), 400
    crear_servicio(
        {
            "titulo": titulo,
            "descripcion": str(src.get("descripcion", "")).strip(),
            "precio_desde": str(src.get("precio_desde", "")).strip(),
            "icono_nombre": str(src.get("icono_nombre", "🧩")).strip() or "🧩",
            "orden": src.get("orden", 0),
        }
    )
    return jsonify({"ok": True, "mensaje": "Servicio creado."}), 201


@app.route("/admin/servicios/<int:servicio_id>/editar", methods=["POST"])
@login_required_api
def admin_editar_servicio(servicio_id):
    src = _payload()
    titulo = str(src.get("titulo", "")).strip()
    if not titulo:
        return jsonify({"ok": False, "error": "Indica el título del servicio."}), 400
    actualizar_servicio(
        servicio_id,
        {
            "titulo": titulo,
            "descripcion": str(src.get("descripcion", "")).strip(),
            "precio_desde": str(src.get("precio_desde", "")).strip(),
            "icono_nombre": str(src.get("icono_nombre", "🧩")).strip() or "🧩",
        },
    )
    return jsonify({"ok": True, "mensaje": "Servicio actualizado."}), 200


@app.route("/admin/servicios/<int:servicio_id>/eliminar", methods=["POST", "DELETE"])
@login_required_api
def admin_eliminar_servicio(servicio_id):
    eliminar_servicio(servicio_id)
    return jsonify({"ok": True, "mensaje": "Servicio eliminado."}), 200


@app.route("/admin/stack/crear", methods=["POST"])
@login_required_api
def admin_crear_stack():
    src = _payload()
    nombre = str(src.get("nombre", "")).strip()
    if not nombre:
        return jsonify(
            {"ok": False, "error": "Indica el nombre de la tecnología."}
        ), 400
    crear_stack(
        {
            "nombre": nombre,
            "icono_url": str(src.get("icono_url", "")).strip(),
            "orden": src.get("orden", 0),
        }
    )
    return jsonify({"ok": True, "mensaje": "Tecnología agregada al stack."}), 201


@app.route("/admin/stack/<int:stack_id>/eliminar", methods=["POST", "DELETE"])
@login_required_api
def admin_eliminar_stack(stack_id):
    eliminar_stack(stack_id)
    return jsonify({"ok": True, "mensaje": "Tecnología eliminada."}), 200


@app.route("/admin/mensajes/<int:mensaje_id>/leido", methods=["POST", "PATCH"])
@login_required_api
def admin_marcar_leido(mensaje_id):
    marcar_mensaje_leido(mensaje_id)
    return jsonify({"ok": True, "mensaje": "Mensaje marcado como leído."}), 200


@app.route("/admin/integrantes/crear", methods=["POST"])
@login_required_api
def admin_crear_integrante():
    src = _payload()
    nombre = str(src.get("nombre", "")).strip()
    if not nombre:
        return jsonify({"ok": False, "error": "Indica el nombre del integrante."}), 400

    avatar_url = guardar_imagen_subida(request.files.get("avatar"))
    if not avatar_url and src.get("avatar_url"):
        avatar_url = str(src.get("avatar_url")).strip()

    crear_integrante(
        {
            "nombre": nombre,
            "rol": str(src.get("rol", "")).strip(),
            "ubicacion": str(src.get("ubicacion", "")).strip(),
            "avatar_url": avatar_url,
            "github_url": str(src.get("github_url", "")).strip(),
            "linkedin_url": str(src.get("linkedin_url", "")).strip(),
            "orden": src.get("orden", 0),
        }
    )
    return jsonify({"ok": True, "mensaje": "Integrante agregado correctamente."}), 201


if __name__ == "__main__":
    app.run(debug=True)
