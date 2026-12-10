!include "${__FILEDIR__}\update-status.nsh"

!macro NSIS_HOOK_POSTINSTALL
  SetDetailsView show
  !insertmacro MIRUTL_UPDATE_STAGE "extracting"
  DetailPrint "Extracting the MiruTL backend..."
  CreateDirectory "$INSTDIR\backend"
  Delete "$INSTDIR\backend\runtime-id.txt"
  Delete "$INSTDIR\backend\runtime-id.pending"
  nsExec::ExecToLog '"$SYSDIR\tar.exe" -xf "$INSTDIR\backend-payload.zip" -C "$INSTDIR\backend"'
  Pop $0
  ${If} $0 != "0"
    MessageBox MB_ICONSTOP "MiruTL could not extract the runtime. Check available disk space and run setup again." /SD IDOK
    SetErrorLevel 1
    Quit
  ${EndIf}
  Delete "$INSTDIR\backend-payload.zip"
  !insertmacro MIRUTL_UPDATE_STAGE "models"
  DetailPrint "Downloading OCR and inpainting models..."
  nsExec::ExecToLog '"$INSTDIR\backend\python\python.exe" -I -B -u "$INSTDIR\backend\installer\install-models.py" "$LOCALAPPDATA\com.mirutl.studio\models"'
  Pop $0
  ${If} $0 != "0"
    MessageBox MB_ICONSTOP "Model setup did not finish. Check your connection and disk space, then run setup again to resume." /SD IDOK
    SetErrorLevel 1
    Quit
  ${EndIf}
  IfFileExists "$INSTDIR\backend\runtime-id.pending" 0 mirutl_runtime_marker_done
  ClearErrors
  Rename "$INSTDIR\backend\runtime-id.pending" "$INSTDIR\backend\runtime-id.txt"
  ${If} ${Errors}
    ClearErrors
    DetailPrint "Runtime marker unavailable. Future updates will use the full installer."
  ${EndIf}
  mirutl_runtime_marker_done:
  !insertmacro MIRUTL_UPDATE_STAGE "finishing"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  RMDir /r "$INSTDIR\backend"
  RMDir "$INSTDIR"
!macroend
