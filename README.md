# 💸 Gastro — Rastreador de gastos personal

App web personal para registrar gastos, alojada en **GitHub Pages** y con **GitHub Issues** como base de datos. Sin backend, sin costo.

## Cómo funciona

Cada gasto que registrás se guarda como un **Issue** en este repositorio:
- El **título** del issue = descripción del gasto
- El **body** = datos en JSON (monto, fecha, notas)
- Las **labels** = categoría (`cat:comida`, `cat:transporte`, etc.)

## Setup inicial (una sola vez)

### 1. Activar GitHub Pages

1. Ir a **Settings** → **Pages** (en este repositorio)
2. En *Source*, seleccionar **Deploy from a branch**
3. Branch: `main` / Folder: `/ (root)` → **Save**
4. En unos segundos la app va a estar en `https://TrittoG.github.io/literate-octo-couscous/`

### 2. Crear un token de GitHub

1. Ir a [github.com/settings/tokens/new](https://github.com/settings/tokens/new)
2. Darle un nombre (ej: "Gastro")
3. Seleccionar el scope: **`repo`** (acceso completo a repos privados/públicos)
4. Copiar el token generado (empieza con `ghp_...`)

> ⚠️ El token se guarda **solo en tu navegador** (`localStorage`). Nunca se sube al código ni a GitHub.

### 3. Abrir la app y configurar

Abrí la URL de GitHub Pages y completá el formulario de configuración:
- **Token**: el que generaste en el paso anterior
- **Usuario**: `TrittoG`
- **Repositorio**: `literate-octo-couscous`
- **Moneda**: `$` (o lo que prefieras)

La app va a crear automáticamente todas las etiquetas necesarias en el repo.

## Funcionalidades

- 📊 **Resumen**: total del mes, gráfico por categoría, presupuesto
- ➕ **Agregar**: registrar un gasto con monto, descripción, categoría y fecha
- 📋 **Historial**: filtrar por categoría, ver todos los gastos del mes
- ⚙️ **Config**: cambiar moneda, definir presupuesto mensual

## Categorías disponibles

🍔 Comida · 🚗 Transporte · 🎉 Entrete. · 🏥 Salud · 🏠 Hogar · 👔 Ropa · 💡 Servicios · 📚 Educación · ❓ Otros

## Tecnologías

- HTML + CSS + JavaScript vanilla (sin frameworks, sin build)
- [Chart.js](https://www.chartjs.org/) para el gráfico
- [GitHub Issues API](https://docs.github.com/en/rest/issues) como base de datos
- [GitHub Pages](https://pages.github.com/) para el hosting
