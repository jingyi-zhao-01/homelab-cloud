{{- define "seer-stone.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "seer-stone.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{- define "seer-stone.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "seer-stone.labels" -}}
helm.sh/chart: {{ include "seer-stone.chart" . }}
{{ include "seer-stone.selectorLabels" . }}
{{- if .Chart.AppVersion }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
{{- end }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}

{{- define "seer-stone.selectorLabels" -}}
app.kubernetes.io/name: {{ include "seer-stone.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{- define "seer-stone.namespace" -}}
{{- if .Values.namespaceOverride }}
{{- .Values.namespaceOverride }}
{{- else }}
{{- .Release.Namespace }}
{{- end }}
{{- end }}

{{- define "seer-stone.secretName" -}}
{{- if .Values.externalSecrets.enabled }}
{{- .Values.externalSecrets.targetSecretName }}
{{- end }}
{{- end }}

{{- define "seer-stone.ssmParameters" -}}
{{- $common := include "ssm-common.ssmParameters" . | fromYaml }}
{{- $path := .Values.externalSecrets.parameterMapFile | default "ssm-parameter-keys.yaml" -}}
{{- $raw := .Files.Get $path -}}
{{- if not $raw -}}
{{- fail (printf "seer-stone external secret map file not found: %s" $path) -}}
{{- end -}}
{{- $local := $raw | fromYaml }}
{{- $merged := merge $common $local -}}
{{- toYaml $merged }}
{{- end }}
