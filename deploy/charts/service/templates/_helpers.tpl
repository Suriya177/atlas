{{- define "service.labels" -}}
app.kubernetes.io/name: {{ .Values.name }}
app.kubernetes.io/part-of: atlas
{{- end -}}
{{- define "service.selector" -}}
app.kubernetes.io/name: {{ .Values.name }}
{{- end -}}
