@echo off
chcp 65001 >nul
cd /d "%~dp0"
title StreamFlix

where node >nul 2>nul
if errorlevel 1 (
    echo [ERRO] Node.js nao encontrado. Instale a versao LTS em https://nodejs.org
    pause
    exit /b 1
)

if not exist node_modules (
    echo Instalando dependencias...
    call npm install --omit=dev --no-fund --no-audit
)

rem Aceita conexoes da rede local (para assistir no celular). Use HOST=127.0.0.1 para so este PC.
if not defined HOST set HOST=0.0.0.0
echo Abrindo em http://localhost:5000  (Ctrl+C para encerrar)
start "" http://localhost:5000
call npm start
pause
