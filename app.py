import hmac
import json
import logging
import os
import re
import threading
import time
import uuid
from collections import defaultdict, deque
from functools import wraps
from urllib.parse import quote

from flask import Flask, jsonify, request, send_from_directory, session
from flask_cors import CORS
from werkzeug.exceptions import HTTPException
from werkzeug.middleware.proxy_fix import ProxyFix
from werkzeug.utils import secure_filename

from config import Config, EN_PRODUCCION
from db import (
    CAMPOS_NUMERICOS_CONFIG,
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
    eliminar_integrante,
    eliminar_proyecto,
    eliminar_servicio,
    eliminar_stack,
    guardar_mensaje_contacto,
    marcar_mensaje_leido,
    obtener_datos_admin,
    obtener_datos_pagina_principal,
    obtener_proyectos_publicos,
    obtener_whatsapp_numero,
    quitar_imagen_proyecto,
    url_en_uso,
)

VERSION = "2.0"

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("portafolio")

app = Flask(__name__)
app.config.from_object(Config)

# Render (y la mayoría de hosts) ponen un proxy delante: así request.remote_addr
# es la IP real del visitante y no la del proxy.
if EN_PRODUCCION or os.getenv("TRUST_PROXY") == "true":
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)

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


# ==========================================
# UTILIDADES
# ==========================================


class ErrorValidacion(Exception):
    def __init__(self, mensaje, status=400):
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.status = status


def _payload():
    """Lee datos tanto si llegan como JSON como si llegan en form-data."""
    if request.is_json:
        return request.get_json(silent=True) or {}
    return request.form


def _a_bool(valor, defecto=False):
    if valor is None:
        return defecto
    return valor is True or str(valor).strip().lower() in ("on", "true", "1")


def _a_int(valor, campo="orden", defecto=0, minimo=-100000, maximo=100000):
    texto = str(valor if valor is not None else "").strip()
    if texto == "":
        return defecto
    try:
        numero = int(texto)
    except ValueError:
        raise ErrorValidacion(f"El campo «{campo}» debe ser un número entero.")
    if not minimo <= numero <= maximo:
        raise ErrorValidacion(f"El campo «{campo}» está fuera de rango.")
    return numero


def _texto(src, campo, maximo=500):
    valor = str(src.get(campo, "") or "").strip()
    if len(valor) > maximo:
        raise ErrorValidacion(f"«{campo}» es demasiado largo (máximo {maximo} caracteres).")
    return valor


_DRIVE_ID = re.compile(
    r"(?:drive\.google\.com/(?:file/d/|open\?id=|uc\?(?:[^#\s]*&)?id=|thumbnail\?(?:[^#\s]*&)?id=)"
    r"|docs\.google\.com/uc\?(?:[^#\s]*&)?id=)([A-Za-z0-9_-]{10,})"
)


def normalizar_url_imagen(url):
    """
    Acepta una URL de imagen. Los enlaces de Google Drive (/file/d/ID/view, open?id=,
    uc?id=) se convierten a un enlace directo que sí se puede mostrar en <img>.
    El archivo de Drive debe estar compartido como «Cualquier persona con el enlace».
    """
    url = (url or "").strip()
    if not url:
        return ""
    if "drive.google.com/drive/folders" in url:
        raise ErrorValidacion(
            "Ese enlace es de una carpeta de Drive. Comparte cada imagen "
            "(clic derecho → Compartir → Cualquier persona con el enlace) y copia su enlace."
        )
    m = _DRIVE_ID.search(url)
    if m:
        return f"https://lh3.googleusercontent.com/d/{m.group(1)}"
    if not (re.match(r"^https?://", url, re.IGNORECASE) or url.startswith("/")):
        raise ErrorValidacion("Las imágenes deben ser un enlace que empiece con http:// o https://")
    if len(url) > 1000:
        raise ErrorValidacion("El enlace de la imagen es demasiado largo.")
    return url


def _url_opcional(src, campo):
    """Solo se aceptan enlaces http(s) (evita javascript:, data:, etc.)."""
    valor = _texto(src, campo, 500)
    if valor and not re.match(r"^https?://", valor, re.IGNORECASE):
        raise ErrorValidacion(f"«{campo}» debe empezar con http:// o https://")
    return valor


# ---- Límite de intentos (en memoria; suficiente para una instancia pequeña) ----

_intentos = defaultdict(deque)
_intentos_lock = threading.Lock()


def limitar(nombre, maximo, ventana_seg):
    """Lanza 429 si esta IP superó `maximo` peticiones en `ventana_seg`."""
    clave = (nombre, request.remote_addr or "?")
    ahora = time.monotonic()
    with _intentos_lock:
        cola = _intentos[clave]
        while cola and ahora - cola[0] > ventana_seg:
            cola.popleft()
        if len(cola) >= maximo:
            raise ErrorValidacion(
                "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.", 429
            )
        cola.append(ahora)
        if len(_intentos) > 5000:  # evita crecer sin límite
            for k in [k for k, v in _intentos.items() if not v]:
                _intentos.pop(k, None)


def login_required_api(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if "admin_id" not in session:
            return jsonify({"ok": False, "error": "No autenticado"}), 401
        return f(*args, **kwargs)

    return decorated


# ---- Imágenes ----

_FIRMAS_IMAGEN = {
    "png": (b"\x89PNG\r\n\x1a\n",),
    "jpg": (b"\xff\xd8\xff",),
    "jpeg": (b"\xff\xd8\xff",),
    "gif": (b"GIF87a", b"GIF89a"),
    "webp": (b"RIFF",),
}


def _contenido_es_imagen(file_storage, ext):
    cabecera = file_storage.stream.read(16)
    file_storage.stream.seek(0)
    if not any(cabecera.startswith(f) for f in _FIRMAS_IMAGEN[ext]):
        return False
    if ext == "webp" and cabecera[8:12] != b"WEBP":
        return False
    return True


def guardar_imagen_subida(file_storage):
    """Guarda una imagen validada. Devuelve la ruta pública o None si no hay archivo."""
    if not file_storage or not file_storage.filename:
        return None

    filename = secure_filename(file_storage.filename)
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in app.config["ALLOWED_EXTENSIONS"]:
        raise ErrorValidacion("Formato de imagen no permitido (usa png, jpg, webp o gif).")
    if not _contenido_es_imagen(file_storage, ext):
        raise ErrorValidacion("El archivo no parece ser una imagen válida.")

    file_storage.stream.seek(0, os.SEEK_END)
    if file_storage.stream.tell() > app.config["MAX_IMAGEN_BYTES"]:
        raise ErrorValidacion("Cada imagen puede pesar máximo 5 MB.", 413)
    file_storage.stream.seek(0)

    nombre_unico = f"{uuid.uuid4().hex}.{ext}"
    file_storage.save(os.path.join(app.config["UPLOAD_FOLDER"], nombre_unico))
    return f"/uploads/proyectos/{nombre_unico}"


def borrar_si_huerfana(url):
    """Borra el archivo local de una imagen subida si ya nada la referencia."""
    prefijo = "/uploads/proyectos/"
    if not url or not url.startswith(prefijo):
        return
    nombre = os.path.basename(url[len(prefijo):])
    ruta = os.path.join(app.config["UPLOAD_FOLDER"], nombre)
    try:
        if os.path.isfile(ruta) and not url_en_uso(url):
            os.remove(ruta)
    except Exception:
        log.exception("No se pudo borrar el archivo %s", ruta)


def _extraer_urls_galeria(src, files_list):
    urls = []
    for f in files_list or []:
        guardada = guardar_imagen_subida(f)
        if guardada:
            urls.append(guardada)

    raw_extra = src.get("imagenes_extra")
    items = []
    if isinstance(raw_extra, list):
        items = raw_extra
    elif isinstance(raw_extra, str) and raw_extra.strip():
        try:
            parsed = json.loads(raw_extra)
            items = parsed if isinstance(parsed, list) else []
        except Exception:
            # Una URL por línea (o separadas por espacios/comas)
            items = re.split(r"[\s,]+", raw_extra)
    for item in items:
        if item and str(item).strip():
            urls.append(normalizar_url_imagen(str(item)))

    return list(dict.fromkeys(urls))


# ==========================================
# SEGURIDAD GLOBAL: CSRF + ERRORES
# ==========================================

METODOS_SEGUROS = {"GET", "HEAD", "OPTIONS"}


@app.before_request
def proteger_csrf():
    """
    Las peticiones que modifican datos deben traer la cabecera X-Requested-With.
    Un sitio externo no puede enviarla sin pasar por el preflight de CORS, que
    solo aprueba los orígenes de `allowed_origins`.
    """
    if request.method in METODOS_SEGUROS or request.path == "/contacto":
        return None
    if request.headers.get("X-Requested-With") != "fetch":
        return jsonify({"ok": False, "error": "Petición no permitida."}), 403
    return None


@app.after_request
def cabeceras_seguridad(resp):
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("Referrer-Policy", "no-referrer")
    return resp


@app.errorhandler(ErrorValidacion)
def manejar_validacion(e):
    return jsonify({"ok": False, "error": e.mensaje}), e.status


@app.errorhandler(HTTPException)
def manejar_http(e):
    if e.code == 413:
        return jsonify({"ok": False, "error": "El envío es demasiado grande."}), 413
    return jsonify({"ok": False, "error": e.description or e.name}), e.code


@app.errorhandler(Exception)
def manejar_error(e):
    log.exception("Error no controlado en %s %s", request.method, request.path)
    return jsonify({"ok": False, "error": "Error interno del servidor."}), 500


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
            "version": VERSION,
            "endpoints": [
                "/api/inicio",
                "/api/proyectos",
                "/api/sesion",
                "/login",
                "/registro",
                "/contacto",
                "/api/admin/datos",
                "/admin/integrantes/crear",
            ],
        }
    ), 200


@app.route("/api/salud")
def salud():
    return jsonify({"ok": True, "version": VERSION}), 200


@app.route("/api/inicio")
def api_inicio():
    return jsonify(obtener_datos_pagina_principal()), 200


@app.route("/api/proyectos")
def api_proyectos():
    categoria = request.args.get("categoria", "").strip()
    proyectos = obtener_proyectos_publicos()

    if categoria and categoria.lower() != "todos":
        proyectos = [
            p
            for p in proyectos
            if (p.get("categoria") or "").strip().lower() == categoria.lower()
        ]

    return jsonify({"proyectos": proyectos}), 200


EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@app.route("/contacto", methods=["POST"])
def contacto():
    limitar("contacto", 5, 10 * 60)
    src = _payload()
    nombre = _texto(src, "nombre", 120)
    email = _texto(src, "email", 200)
    telefono = _texto(src, "telefono", 40)
    tipo_proyecto = _texto(src, "tipo_proyecto", 120)
    mensaje = _texto(src, "mensaje", 5000)
    canal = _texto(src, "canal", 20) or "guardar"

    if not nombre or not email or not mensaje:
        raise ErrorValidacion("Completa nombre, correo y mensaje.")
    if not EMAIL_RE.match(email):
        raise ErrorValidacion("El correo no tiene un formato válido.")

    guardar_mensaje_contacto(nombre, email, telefono, tipo_proyecto, mensaje)

    whatsapp_url = None
    if canal == "whatsapp":
        numero = re.sub(r"\D", "", obtener_whatsapp_numero())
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


def _sesion_json():
    if "admin_id" in session:
        return {
            "autenticado": True,
            "admin": {"id": session["admin_id"], "nombre": session.get("admin_nombre")},
        }
    return {"autenticado": False, "admin": None}


@app.route("/api/sesion")
def api_sesion():
    return jsonify(_sesion_json()), 200


def _iniciar_sesion(admin):
    session.clear()
    session.permanent = True
    session["admin_id"] = admin["id"]
    session["admin_nombre"] = admin["nombre"]


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "GET":
        return jsonify({"ok": True, **_sesion_json()}), 200

    limitar("login", 10, 15 * 60)
    src = _payload()
    email = _texto(src, "email", 200)
    password = str(src.get("password", ""))[:200]
    admin_user = autenticar_admin(email, password)

    if admin_user:
        _iniciar_sesion(admin_user)
        return jsonify({"ok": True, "admin": admin_user}), 200

    return jsonify({"ok": False, "error": "Correo o contraseña incorrectos."}), 401


@app.route("/registro", methods=["POST"])
def registro():
    """
    Crear administradores requiere:
      - estar ya autenticado como admin, o
      - conocer REGISTRO_CODIGO (variable de entorno). Sin ella, está deshabilitado.
    """
    limitar("registro", 5, 30 * 60)
    src = _payload()

    ya_admin = "admin_id" in session
    if not ya_admin:
        codigo_real = Config.REGISTRO_CODIGO
        if not codigo_real:
            raise ErrorValidacion("El registro de nuevos administradores está deshabilitado.", 403)
        codigo = str(src.get("codigo", ""))
        if not hmac.compare_digest(codigo.encode(), codigo_real.encode()):
            raise ErrorValidacion("Código de invitación incorrecto.", 403)

    nombre = _texto(src, "nombre", 120)
    email = _texto(src, "email", 200)
    password = str(src.get("password", ""))

    if not nombre or not email or not password:
        raise ErrorValidacion("Completa nombre, correo y contraseña.")
    if not EMAIL_RE.match(email):
        raise ErrorValidacion("El correo no tiene un formato válido.")
    if len(password) < 8:
        raise ErrorValidacion("La contraseña debe tener al menos 8 caracteres.")
    if len(password) > 200:
        raise ErrorValidacion("La contraseña es demasiado larga.")

    nuevo_user, error = crear_admin(nombre, email, password)
    if error:
        raise ErrorValidacion(error, 409)

    if not ya_admin:
        _iniciar_sesion(nuevo_user)
    return jsonify({"ok": True, "admin": nuevo_user}), 201


@app.route("/logout", methods=["POST"])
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
    data = {
        "nombre_marca": _texto(src, "nombre_marca", 120),
        "estado_disponibilidad": _texto(src, "estado_disponibilidad", 200),
        "disponible": _a_bool(src.get("disponible")),
        "titulo_hero": _texto(src, "titulo_hero", 300),
        "subtitulo_hero": _texto(src, "subtitulo_hero", 1000),
        "whatsapp_numero": _texto(src, "whatsapp_numero", 40),
        "whatsapp_mensaje_default": _texto(src, "whatsapp_mensaje_default", 500),
        "email_contacto": _texto(src, "email_contacto", 200),
        "github_url": _url_opcional(src, "github_url"),
        "linkedin_url": _url_opcional(src, "linkedin_url"),
    }
    for campo in CAMPOS_NUMERICOS_CONFIG:
        bruto = str(src.get(campo, "")).strip()
        data[campo] = "" if bruto == "" else _a_int(bruto, campo, minimo=0, maximo=100000)

    actualizar_configuracion_general(data)
    return jsonify({"ok": True, "mensaje": "Configuración general actualizada."}), 200


def _datos_integrante(src, avatar_url):
    return {
        "nombre": _texto(src, "nombre", 120),
        "rol": _texto(src, "rol", 120),
        "ubicacion": _texto(src, "ubicacion", 120),
        "avatar_url": avatar_url,
        "github_url": _url_opcional(src, "github_url"),
        "linkedin_url": _url_opcional(src, "linkedin_url"),
        "orden": _a_int(src.get("orden")) if str(src.get("orden", "")).strip() else None,
    }


def _avatar_desde_request(src):
    avatar_url = guardar_imagen_subida(request.files.get("avatar"))
    if not avatar_url and src.get("avatar_url"):
        avatar_url = normalizar_url_imagen(str(src.get("avatar_url")))
    return avatar_url


@app.route("/admin/integrantes/crear", methods=["POST"])
@login_required_api
def admin_crear_integrante():
    src = _payload()
    data = _datos_integrante(src, _avatar_desde_request(src))
    if not data["nombre"]:
        raise ErrorValidacion("Indica el nombre del integrante.")
    data["orden"] = data["orden"] or 0
    crear_integrante(data)
    return jsonify({"ok": True, "mensaje": "Integrante agregado correctamente."}), 201


@app.route("/admin/integrantes/<int:integrante_id>", methods=["POST"])
@login_required_api
def admin_integrante(integrante_id):
    src = _payload()
    data = _datos_integrante(src, _avatar_desde_request(src))
    if not data["nombre"]:
        raise ErrorValidacion("Indica el nombre del integrante.")
    avatar_anterior, existe = actualizar_integrante(integrante_id, data)
    if not existe:
        raise ErrorValidacion("Integrante no encontrado.", 404)
    borrar_si_huerfana(avatar_anterior)
    return jsonify({"ok": True, "mensaje": "Perfil del integrante actualizado."}), 200


@app.route("/admin/integrantes/<int:integrante_id>/eliminar", methods=["POST", "DELETE"])
@login_required_api
def admin_eliminar_integrante(integrante_id):
    existia, avatar = eliminar_integrante(integrante_id)
    if not existia:
        raise ErrorValidacion("Integrante no encontrado.", 404)
    borrar_si_huerfana(avatar)
    return jsonify({"ok": True, "mensaje": "Integrante eliminado."}), 200


def _datos_proyecto(src, imagen_url):
    return {
        "titulo": _texto(src, "titulo", 200),
        "descripcion": _texto(src, "descripcion", 3000),
        "categoria": _texto(src, "categoria", 80),
        "imagen_url": imagen_url,
        "metrica_valor": _texto(src, "metrica_valor", 120),
        "url_proyecto": _url_opcional(src, "url_proyecto"),
        "url_repositorio": _url_opcional(src, "url_repositorio"),
        "destacado": _a_bool(src.get("destacado"), True),
        "orden": _a_int(src.get("orden")),
    }


@app.route("/admin/proyectos/crear", methods=["POST"])
@login_required_api
def admin_crear_proyecto():
    src = _payload()
    imagen_principal_subida = guardar_imagen_subida(request.files.get("imagen"))
    urls_galeria = _extraer_urls_galeria(src, request.files.getlist("imagenes"))

    imagen_url = (
        imagen_principal_subida
        or normalizar_url_imagen(src.get("imagen_url"))
        or (urls_galeria[0] if urls_galeria else "")
    )
    if not imagen_url:
        raise ErrorValidacion("Sube al menos una imagen o indica una URL.")

    data = _datos_proyecto(src, imagen_url)
    if not data["titulo"]:
        raise ErrorValidacion("Indica el título del proyecto.")

    nuevo_id = crear_proyecto(data)
    if nuevo_id:
        agregar_imagenes_proyecto(nuevo_id, [u for u in urls_galeria if u != imagen_url])

    return jsonify({"ok": True, "mensaje": "Proyecto creado correctamente."}), 201


@app.route("/admin/proyectos/<int:proyecto_id>/editar", methods=["POST"])
@login_required_api
def admin_editar_proyecto(proyecto_id):
    src = _payload()
    imagen_subida = guardar_imagen_subida(request.files.get("imagen"))
    urls_galeria = _extraer_urls_galeria(src, request.files.getlist("imagenes"))

    imagen_url = (
        imagen_subida
        or normalizar_url_imagen(src.get("imagen_url"))
        or (urls_galeria[0] if urls_galeria else None)
    )

    data = _datos_proyecto(src, imagen_url)
    if not data["titulo"]:
        raise ErrorValidacion("Indica el título del proyecto.")

    existe, imagen_anterior = actualizar_proyecto(proyecto_id, data)
    if not existe:
        raise ErrorValidacion("Proyecto no encontrado.", 404)
    if urls_galeria:
        agregar_imagenes_proyecto(proyecto_id, urls_galeria)
    borrar_si_huerfana(imagen_anterior)

    return jsonify({"ok": True, "mensaje": "Proyecto actualizado."}), 200


@app.route("/admin/proyectos/<int:proyecto_id>/imagenes/eliminar", methods=["POST"])
@login_required_api
def admin_quitar_imagen_proyecto(proyecto_id):
    url = str(_payload().get("url", "")).strip()
    if not url:
        raise ErrorValidacion("Indica la imagen a quitar.")
    ok, error = quitar_imagen_proyecto(proyecto_id, url)
    if not ok:
        raise ErrorValidacion(error, 404 if "no encontrado" in error else 400)
    borrar_si_huerfana(url)
    return jsonify({"ok": True, "mensaje": "Imagen quitada."}), 200


@app.route("/admin/proyectos/<int:proyecto_id>/eliminar", methods=["POST", "DELETE"])
@login_required_api
def admin_eliminar_proyecto(proyecto_id):
    for url in eliminar_proyecto(proyecto_id):
        borrar_si_huerfana(url)
    return jsonify({"ok": True, "mensaje": "Proyecto eliminado."}), 200


def _datos_servicio(src):
    titulo = _texto(src, "titulo", 150)
    if not titulo:
        raise ErrorValidacion("Indica el título del servicio.")
    return {
        "titulo": titulo,
        "descripcion": _texto(src, "descripcion", 1500),
        "precio_desde": _texto(src, "precio_desde", 60),
        "icono_nombre": _texto(src, "icono_nombre", 40) or "🧩",
        "orden": _a_int(src.get("orden")) if str(src.get("orden", "")).strip() else None,
    }


@app.route("/admin/servicios/crear", methods=["POST"])
@login_required_api
def admin_crear_servicio():
    data = _datos_servicio(_payload())
    data["orden"] = data["orden"] or 0
    crear_servicio(data)
    return jsonify({"ok": True, "mensaje": "Servicio creado."}), 201


@app.route("/admin/servicios/<int:servicio_id>/editar", methods=["POST"])
@login_required_api
def admin_editar_servicio(servicio_id):
    actualizar_servicio(servicio_id, _datos_servicio(_payload()))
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
    nombre = _texto(src, "nombre", 60)
    if not nombre:
        raise ErrorValidacion("Indica el nombre de la tecnología.")
    crear_stack(
        {
            "nombre": nombre,
            "icono_url": _texto(src, "icono_url", 500),
            "orden": _a_int(src.get("orden")),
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


if __name__ == "__main__":
    app.run(debug=os.getenv("FLASK_DEBUG") == "1")
