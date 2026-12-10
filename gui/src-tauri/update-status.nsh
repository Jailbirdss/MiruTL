!macro MIRUTL_UPDATE_STAGE PHASE
  ReadEnvStr $R8 "MIRUTL_UPDATE_STATUS"
  ${If} $R8 != ""
    ClearErrors
    FileOpen $R9 "$R8" w
    ${IfNot} ${Errors}
      FileWrite $R9 "${PHASE}"
      FileClose $R9
    ${EndIf}
    ClearErrors
  ${EndIf}
!macroend
