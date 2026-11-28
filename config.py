import os
import secrets

from dotenv import load_dotenv

load_dotenv()

EN_PRODUCCION = bool(os.getenv("RENDER")) or os.getenv("APP_ENV") == "production"


def _secret_key():
    clave = os.getenv("SECRET_KEY", "").strip()
    if clave:
        return clave
    if EN_PRODUCCION:
        raise RuntimeError(
            "Falta SECRET_KEY. Genera una con: "
            'python -c "import secrets; print(secrets.token_hex(32))" '
            "y configúrala en las variables de entorno de Render."
        )
    # En local: clave aleatoria por ejecución (las sesiones se pierden al reiniciar).
    return secrets.token_hex(32)


class Config:
    SECRET_KEY = _secret_key()

    BASE_DIR = os.path.abspath(os.path.dirname(__file__))
    # En Render el disco es efímero: usa UPLOAD_FOLDER apuntando a un Render Disk
    # o, mejor, un servicio externo (Cloudinary / Supabase Storage / S3).
    UPLOAD_FOLDER = os.getenv(
        "UPLOAD_FOLDER", os.path.join(BASE_DIR, "static", "uploads", "proyectos")
    )
    ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "gif"}
    MAX_CONTENT_LENGTH = 12 * 1024 * 1024  # 12 MB por petición (varias imágenes)
    MAX_IMAGEN_BYTES = 5 * 1024 * 1024  # 5 MB por imagen

    # En local (HTTP): SameSite=Lax y Secure=false
    # En producción (HTTPS entre GitHub Pages y backend): SameSite=None y Secure=true
    SESSION_COOKIE_SAMESITE = os.getenv(
        "SESSION_COOKIE_SAMESITE", "None" if EN_PRODUCCION else "Lax"
    )
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SECURE = (
        os.getenv("SESSION_COOKIE_SECURE", "true" if EN_PRODUCCION else "false")
        .strip()
        .lower()
        == "true"
    )
    PERMANENT_SESSION_LIFETIME = 60 * 60 * 8  # 8 horas

    # Código de invitación para crear nuevos admins desde /registro.
    # Si está vacío, el registro público queda DESHABILITADO.
    REGISTRO_CODIGO = os.getenv("REGISTRO_CODIGO", "").strip()

    # Cadena de conexión de PostgreSQL (se lee desde .env o variables de entorno)
    DATABASE_URL = os.getenv("DATABASE_URL", "").strip()

    @classmethod
    def get_database_url(cls):
        if not cls.DATABASE_URL:
            raise ValueError("Falta configurar DATABASE_URL en el entorno o en .env")
        return cls.DATABASE_URL
