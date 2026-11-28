# sistemabase

Portafolio de equipo con panel de administración.
Backend: Flask + PostgreSQL (Neon) en Render. Frontend: React + Vite en GitHub Pages.

## Backend (local)
```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # rellena SECRET_KEY, DATABASE_URL, REGISTRO_CODIGO
psql "$DATABASE_URL" -f schema.sql   # solo en una BD nueva
python crear_admin.py       # crea tu primer administrador
FLASK_DEBUG=1 python app.py          # http://localhost:5000
```

## Frontend (local)
```bash
cd portafolio-react && npm install && npm run dev   # http://localhost:5173
```

## Variables de entorno en Render
| Variable | Para qué |
|---|---|
| `SECRET_KEY` | **Obligatoria.** Firma las sesiones. Aleatoria y larga. |
| `DATABASE_URL` | Cadena de conexión de Neon. |
| `REGISTRO_CODIGO` | Código para crear admins en `/registro`. Vacío = registro cerrado. |
| `FRONTEND_ORIGIN` | (opcional) otro origen permitido por CORS. |
| `UPLOAD_FOLDER` | (opcional) carpeta de un disco persistente para las imágenes. |

Start command: `gunicorn app:app`. Después de cada `git push` verifica que Render
terminó el deploy: `https://TU-API.onrender.com/` debe mostrar `"version": "2.0"`.

## Seguridad
- Todo POST/DELETE exige la cabecera `X-Requested-With: fetch` (anti-CSRF); el frontend la envía solo.
- Login, registro y contacto tienen límite de intentos por IP.
- Nunca subas `.env` a git.

## Imágenes subidas
El disco de Render (plan gratis) se borra en cada deploy: las imágenes subidas desde el
panel se perderían. Usa un Render Disk (`UPLOAD_FOLDER`) o un servicio externo
(Cloudinary, Supabase Storage, S3) y pega la URL en el campo de URL de imagen.
