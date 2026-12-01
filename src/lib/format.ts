import type { Period } from "@/lib/types"

const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" })

export function formatDateTime(value: string | null) {
  if (!value) return "—"
  return dateTime.format(new Date(value))
}

export function modelLabel(model: { created_at: string; class_labels: string[] }, latest = false) {
  const classes = model.class_labels.join(", ") || "Sem classes"
  return `${formatDateTime(model.created_at)} · ${classes}${latest ? " · mais recente" : ""}`
}

export function formatNumber(value: number | null, digits = 0) {
  if (value === null || Number.isNaN(value)) return "—"
  return value.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export function formatPercent(value: number | null) {
  if (value === null) return "—"
  return `${Math.round(value * 100)}%`
}

export function formatClockMinute(minutes: number) {
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
}

export function nightWindowLabel(start: number, end: number, enabled = true) {
  if (!enabled) return "desligada"
  return `${formatClockMinute(start)}–${formatClockMinute(end)}`
}

export function modeLabel(mode: string | null) {
  if (mode === "infer") return "Classifica na plataforma"
  if (mode === "collect") return "Só envia a foto"
  return "—"
}

export function modeStatus(desired: string, _reported: string | null) {
  return modeLabel(desired)
}

export function imageLinkLabel(link: string | null) {
  if (link === "lora") return "LoRa"
  if (link === "wifi") return "Wi-Fi"
  return "—"
}

export function formatClockSkew(clock: string | null, received: string | null) {
  if (!received) return "Ainda sem informe"
  if (!clock) return "Não acertado"
  const delta = Math.round((new Date(clock).getTime() - new Date(received).getTime()) / 1000)
  const abs = Math.abs(delta)
  if (abs < 120) return "Em dia"
  const amount = abs < 3600 ? `${Math.round(abs / 60)} min` : `${Math.round(abs / 3600)} h`
  return delta > 0 ? `Adiantado ${amount}` : `Atrasado ${amount}`
}

export function timeAgo(value: string | null) {
  if (!value) return "sem comunicação"
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60000)
  if (minutes < 1) return "agora"
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `há ${hours} h`
  return `há ${Math.round(hours / 24)} d`
}

export function roleLabel(role: string, isDemo: boolean) {
  if (isDemo) return "Demonstração"
  if (role === "superadmin") return "SuperAdmin"
  return "Comum"
}

export function labelText(label: string) {
  if (label === "with_pest") return "Com praga"
  if (label === "without_pest") return "Sem praga"
  return "Sem rótulo"
}

export function periodRange(period: Period) {
  const end = new Date()
  const start = new Date(end)
  if (period === "24h") start.setHours(start.getHours() - 24)
  if (period === "7d") start.setDate(start.getDate() - 7)
  if (period === "30d") start.setDate(start.getDate() - 30)
  return {
    from: start.toISOString(),
    to: end.toISOString(),
    bucket: period === "30d" ? ("day" as const) : ("hour" as const),
  }
}

export function formatTick(value: string, bucket: "hour" | "day") {
  const date = new Date(value)
  if (bucket === "day") return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })
  return date.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit" })
}
