@echo off
setlocal enableextensions enabledelayedexpansion

REM ============================================
REM RouteMaster Dev Starter
REM - Starts Next.js dev server (port 3000)
REM - Starts Firebase Functions + Firestore emulators
REM ============================================

REM Resolve project root to this script directory
set "ROOT=%~dp0"

echo --------------------------------------------
echo Using project directory: %ROOT%
cd /d "%ROOT%"

REM Optional: free common dev ports to avoid conflicts
for %%P in (3000 5001 8081 4401 4501) do (
  for /f "tokens=5" %%I in ('netstat -ano ^| findstr :%%P ^| findstr LISTENING') do (
    echo Killing PID %%I on port %%P
    taskkill /PID %%I /F >nul 2>&1
  )
)

REM Build Firebase Functions first so emulator uses latest code
echo Building Functions...
pushd functions
if exist node_modules (
  echo Functions dependencies already installed.
) else (
  echo Installing functions dependencies...
  call npm install
)
call npm run build
popd

REM Start Next.js dev server in a new window
echo Starting Next.js dev server (http://localhost:3000)...
start "Next Dev (localhost:3000)" cmd /k "cd /d \"%ROOT%\" && npm run dev"

REM Start Firebase Emulators (Functions + Firestore) in a new window
REM Uses project alias from .firebaserc; explicitly pass --project to be safe
echo Starting Firebase emulators (Functions + Firestore)...
start "Firebase Emulators (functions,firestore)" cmd /k "cd /d \"%ROOT%\" && firebase emulators:start --only functions,firestore --project routemaster-admin-k1thy"

REM Open app in default browser
start http://localhost:3000/

echo --------------------------------------------
echo Dev environment launching. Two windows will open:
echo - Next Dev (localhost:3000)
echo - Firebase Emulators (functions, firestore)
echo Close those windows to stop everything.
endlocal