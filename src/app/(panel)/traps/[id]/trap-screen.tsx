"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useState } from "react"
import { CaptureDialog, DiscardDialog } from "@/components/capture-dialog"
import { CalibrationCard } from "./calibration-card"
import { LocationMap } from "@/components/location-map"
import { MarkedPhoto } from "@/components/marked-photo"
import { MetricChart } from "@/components/metric-chart"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ApiError, api } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import { frameSizeLabel } from "@/lib/framesize"
import { formatClockSkew, formatDateTime, formatNumber, formatPercent, imageLinkLabel, modeStatus, nightWindowLabel, periodRange } from "@/lib/format"
import type { Capture, Period } from "@/lib/types"

const periods: { value: Period; label: string }[] = [
  { value: "24h", label: "Últimas 24 horas" },
  { value: "7d", label: "Últimos 7 dias" },
  { value: "30d", label: "Últimos 30 dias" },
]

export default function TrapDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params.id
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [period, setPeriod] = useState<Period>("7d")
  const [selected, setSelected] = useState<Capture | null>(null)
  const [pendingDelete, setPendingDelete] = useState<string[] | null>(null)
  const range = periodRange(period)
  const device = useQuery({ queryKey: ["device", id], queryFn: () => api.device(id), enabled: Boolean(id) })
  const photos = useQuery({
    queryKey: ["captures", id, "recent"],
    queryFn: () => api.captures({ device_id: id, limit: 6 }),
    enabled: Boolean(id),
  })
  const syncClock = useMutation({
    mutationFn: () => api.requestClockSync(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(["device", id], updated)
      queryClient.invalidateQueries({ queryKey: ["devices"] })
    },
  })
  const metrics = useQuery({
    queryKey: ["metrics", id, period],
    queryFn: () => api.metrics({ device_id: id, from: range.from, to: range.to, limit: 50 }),
    enabled: Boolean(id),
  })

  if (device.isLoading) return <p className="text-sm text-muted-foreground">Carregando...</p>
  if (device.isError || !device.data) return <p className="text-sm text-destructive">Armadilha não encontrada.</p>

  const current = device.data

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Button variant="ghost" size="sm" className="mb-2 px-0" nativeButton={false} render={<Link href="/traps" />}>
            Voltar
          </Button>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">{current.name}</h1>
            <Badge variant={current.is_online ? "default" : "outline"}>{current.is_online ? "Online" : "Offline"}</Badge>
            {user && !user.is_demo ? (
              <Button variant="outline" size="sm" nativeButton={false} render={<Link href={`/traps/${current.id}/edit`} />}>
                Editar
              </Button>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {current.code}
            {current.location ? ` · ${current.location}` : ""} · {current.owner_name} · {modeStatus(current.operating_mode, current.reported_mode)} · Envio {imageLinkLabel(current.image_link)} · Firmware {current.reported_firmware ?? "—"} · Resolução {frameSizeLabel(current.frame_size)} · JPEG {current.jpeg_quality} · Sono {Math.round(current.sleep_seconds / 60)} min · Pausa {nightWindowLabel(current.night_start_minute, current.night_end_minute, current.night_pause)}
          </p>
        </div>
        <Select
          items={Object.fromEntries(periods.map((item) => [item.value, item.label]))}
          value={period}
          onValueChange={(value) => value && setPeriod(value as Period)}
        >
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {periods.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {current.latitude != null && current.longitude != null ? (
        <Card>
          <CardHeader>
            <CardTitle>Localização</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <LocationMap latitude={current.latitude} longitude={current.longitude} readOnly />
            <p className="text-sm text-muted-foreground">
              {current.latitude.toFixed(5)}, {current.longitude.toFixed(5)}
            </p>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Relógio</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm">
            {current.last_clock_received_at
              ? current.last_clock_at
                ? `Último horário: ${formatDateTime(current.last_clock_at)}`
                : "O último contato chegou sem horário acertado."
              : "A armadilha ainda não informou o horário."}
          </p>
          <p className="text-sm text-muted-foreground">
            Recebido em {formatDateTime(current.last_clock_received_at)} · {formatClockSkew(current.last_clock_at, current.last_clock_received_at)}
          </p>
          {current.clock_sync_requested ? (
            <p className="text-sm">Ajuste pendente. A armadilha recebe o horário do servidor no próximo contato.</p>
          ) : null}
          {user && !user.is_demo ? (
            <Button size="sm" disabled={current.clock_sync_requested || syncClock.isPending} onClick={() => syncClock.mutate()}>
              {syncClock.isPending ? "Enviando..." : "Ajustar relógio"}
            </Button>
          ) : null}
          {syncClock.isError ? (
            <p className="text-sm text-destructive">
              {syncClock.error instanceof ApiError ? syncClock.error.message : "Não foi possível pedir o ajuste."}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <CalibrationCard device={current} canWrite={Boolean(user && !user.is_demo)} />

      <Card>
        <CardHeader>
          <CardTitle>Fotos recentes</CardTitle>
        </CardHeader>
        <CardContent>
          {photos.isLoading ? <p className="text-sm text-muted-foreground">Carregando...</p> : null}
          {photos.data && photos.data.items.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma foto desta armadilha.</p> : null}
          {photos.data && photos.data.items.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {photos.data.items.map((capture) => (
                <RecentPhoto key={capture.id} capture={capture} onOpen={() => setSelected(capture)} />
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Contagem</CardTitle>
        </CardHeader>
        <CardContent>
          <MetricChart period={period} deviceId={id} metric="pest_count" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Leituras do período</CardTitle>
        </CardHeader>
        <CardContent className="px-0">
          {metrics.isLoading ? <p className="px-4 text-sm text-muted-foreground">Carregando...</p> : null}
          {metrics.data && metrics.data.items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">Sem leituras neste período.</p>
          ) : null}
          {metrics.data && metrics.data.items.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Quando</TableHead>
                  <TableHead>Pragas</TableHead>
                  <TableHead>Confiança</TableHead>
                  <TableHead>RSSI</TableHead>
                  <TableHead>SNR</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metrics.data.items.map((metric) => (
                  <TableRow key={metric.id}>
                    <TableCell>{formatDateTime(metric.recorded_at)}</TableCell>
                    <TableCell>{formatNumber(metric.pest_count)}</TableCell>
                    <TableCell>{formatPercent(metric.confidence)}</TableCell>
                    <TableCell>{formatNumber(metric.rssi)}</TableCell>
                    <TableCell>{formatNumber(metric.snr, 1)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
        </CardContent>
      </Card>

      {selected ? (
        <CaptureDialog
          capture={selected}
          readOnly={!user || user.is_demo}
          onClose={() => setSelected(null)}
          onDelete={() => setPendingDelete([selected.id])}
        />
      ) : null}
      {pendingDelete ? (
        <DiscardDialog
          ids={pendingDelete}
          onClose={() => setPendingDelete(null)}
          onDone={() => {
            if (selected && pendingDelete.includes(selected.id)) setSelected(null)
            setPendingDelete(null)
          }}
        />
      ) : null}
    </div>
  )
}

function RecentPhoto({ capture, onOpen }: { capture: Capture; onOpen: () => void }) {
  const boxes = useQuery({ queryKey: ["annotations", capture.id], queryFn: () => api.annotations(capture.id) })
  return (
    <button type="button" className="block w-full space-y-1 text-left" onClick={onOpen}>
      <MarkedPhoto id={capture.id} alt={capture.device_name} boxes={boxes.data ?? []} />
      <span className="block text-xs text-muted-foreground">{formatDateTime(capture.captured_at)}</span>
    </button>
  )
}
