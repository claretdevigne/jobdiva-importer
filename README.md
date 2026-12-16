# LinkedIn → JobDiva Importer (Chrome Extension)

Extensión de Chrome (Manifest V3) con Side Panel para importar candidatos desde una lista de URLs de LinkedIn en Google Sheets hacia el formulario **New Candidate** de JobDiva.

## Instalación en Chrome
1. Descarga o clona este repositorio.
2. Abre `chrome://extensions/` en Google Chrome.
3. Activa el **Modo de desarrollador** (esquina superior derecha).
4. Haz clic en **Cargar descomprimida** y selecciona la carpeta de este proyecto.

## Configuración y uso
1. Inicia sesión en **LinkedIn** y en **JobDiva** en el mismo navegador.
2. Abre el panel lateral haciendo clic en el ícono de la extensión.
3. Ingresa:
   - **URL Web App (Google Apps Script)** conectada a tu Google Sheet.
   - **OpenAI API Key** (`sk-...`) y el **Modelo OpenAI** (por defecto `gpt-6-luna`).
   - **Cantidad de candidatos a subir**.
4. Haz clic en **Guardar configuración** y luego en **Iniciar**.