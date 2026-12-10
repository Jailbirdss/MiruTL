Unicode true
RequestExecutionLevel user
SilentInstall silent
Name "MiruTL Studio update"
OutFile "${UPDATE_EXE}"
InstallDir "$LOCALAPPDATA\MiruTL Studio"
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey "ProductName" "MiruTL Studio"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "FileDescription" "MiruTL Studio application update"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "LegalCopyright" "MiruTL Studio contributors"

!include LogicLib.nsh
!include FileFunc.nsh
!include "update-status.nsh"

Var WorkDir

Section
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} "$0" "/UPDATE" $1
  IfErrors incompatible
  IfFileExists "$INSTDIR\uninstall.exe" 0 incompatible
  IfFileExists "$INSTDIR\mirutl-studio.exe" 0 incompatible
  IfFileExists "$INSTDIR\backend\python\python.exe" 0 incompatible
  IfFileExists "$INSTDIR\backend\python\python312.dll" 0 incompatible
  IfFileExists "$INSTDIR\backend\python\Lib\site-packages\*.*" 0 incompatible
  IfFileExists "$INSTDIR\backend\fonts\*.*" 0 incompatible
  IfFileExists "$INSTDIR\backend\installer\models.json" 0 incompatible
  IfFileExists "$INSTDIR\backend\code\server.py" 0 incompatible
  ClearErrors
  FileOpen $0 "$INSTDIR\backend\runtime-id.txt" r
  IfErrors incompatible
  FileRead $0 $1
  FileClose $0
  StrCmp $1 "${RUNTIME_ID}" 0 incompatible

  !insertmacro MIRUTL_UPDATE_STAGE "extracting_app"
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  ClearErrors
  File /oname=app-code.zip "${APP_ARCHIVE}"
  IfErrors prepare_failed
  GetTempFileName $WorkDir "$INSTDIR"
  IfErrors prepare_failed
  Delete "$WorkDir"
  CreateDirectory "$WorkDir"
  IfErrors prepare_failed
  SetOutPath "$WorkDir"
  File /oname=new-app.exe "${APP_EXE}"
  IfErrors prepare_failed
  nsExec::ExecToStack '"$SYSDIR\tar.exe" -xf "$PLUGINSDIR\app-code.zip" -C "$WorkDir"'
  Pop $0
  Pop $1
  StrCmp $0 "0" 0 prepare_failed
  IfFileExists "$WorkDir\code\server.py" 0 prepare_failed
  SetOutPath "$INSTDIR"

  !insertmacro MIRUTL_UPDATE_STAGE "finishing"
  ClearErrors
  Rename "$INSTDIR\mirutl-studio.exe" "$WorkDir\old-app.exe"
  IfErrors prepare_failed
  Rename "$INSTDIR\backend\code" "$WorkDir\old-code"
  IfErrors restore_app
  Rename "$WorkDir\code" "$INSTDIR\backend\code"
  IfErrors restore_code
  Rename "$WorkDir\new-app.exe" "$INSTDIR\mirutl-studio.exe"
  IfErrors undo_new_code

  RMDir /r "$WorkDir"
  SetErrorLevel 0
  Goto done

undo_new_code:
  ClearErrors
  Rename "$INSTDIR\backend\code" "$WorkDir\code"
  IfErrors rollback_failed
restore_code:
  ClearErrors
  Rename "$WorkDir\old-code" "$INSTDIR\backend\code"
  IfErrors rollback_failed
restore_app:
  ClearErrors
  Rename "$WorkDir\old-app.exe" "$INSTDIR\mirutl-studio.exe"
  IfErrors rollback_failed
prepare_failed:
  SetOutPath "$INSTDIR"
  ${If} $WorkDir != ""
    RMDir /r "$WorkDir"
  ${EndIf}
  SetErrorLevel 74
  Goto done
rollback_failed:
  SetErrorLevel 75
  Goto done
incompatible:
  SetErrorLevel 73
done:
SectionEnd
