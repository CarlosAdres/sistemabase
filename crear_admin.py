"""Crea un administrador desde la terminal:  python crear_admin.py"""
import getpass

from db import crear_admin

nombre = input("Nombre: ").strip()
email = input("Correo: ").strip()
password = getpass.getpass("Contraseña (mín. 8 caracteres): ")

if len(password) < 8:
    raise SystemExit("La contraseña debe tener al menos 8 caracteres.")

usuario, error = crear_admin(nombre, email, password)
print(error or f"Admin creado: {usuario['email']}")
