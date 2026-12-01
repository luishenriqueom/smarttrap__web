"use client"

import { useMutation, useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import { LocationMap } from "@/components/location-map"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ApiError, api } from "@/lib/api"
import { FRAME_SIZES } from "@/lib/framesize"
import { formatClockMinute, modelLabel } from "@/lib/format"
import type { TrainedModel } from "@/lib/types"

export type TrapDraft = {
  id: string
  name: string
  code: string
  location: string | null
  latitude: number | null
  longitude: number | null
  owner_id: string
  frame_size: string
  jpeg_quality: number
  sleep_seconds: number
  night_start_minute: number
  night_end_minute: number
  night_pause: boolean
  operating_mode: string
  image_link: string
  model_id: string | null
}

function clockToMinutes(value: string) {
  const match = /^(\d{2}):(\d{2})/.exec(value)
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) return null
  return hour * 60 + minute
}

function coordinateValue(value: string) {
  const text = value.trim()
  if (text === "") return null
  const parsed = Number(text)
  return Number.isFinite(parsed) ? parsed : undefined
}

export function TrapForm({
  initial,
  superadmin,
  users,
  onClose,
  onSaved,
}: {
  initial: TrapDraft | null
  superadmin: boolean
  users: { id: string; name: string }[]
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(initial?.name ?? "")
  const [code, setCode] = useState(initial?.code ?? "")
  const [location, setLocation] = useState(initial?.location ?? "")
  const [latitudeText, setLatitudeText] = useState(initial?.latitude == null ? "" : String(initial.latitude))
  const [longitudeText, setLongitudeText] = useState(initial?.longitude == null ? "" : String(initial.longitude))
  const latitude = coordinateValue(latitudeText)
  const longitude = coordinateValue(longitudeText)
  const [ownerId, setOwnerId] = useState(initial?.owner_id ?? "")
  const [frameSize, setFrameSize] = useState(initial?.frame_size ?? "svga")
  const [jpegQuality, setJpegQuality] = useState(String(initial?.jpeg_quality ?? 12))
  const [sleepMinutes, setSleepMinutes] = useState(String(Math.round((initial?.sleep_seconds ?? 300) / 60)))
  const [nightStart, setNightStart] = useState(formatClockMinute(initial?.night_start_minute ?? 17 * 60 + 30))
  const [nightEnd, setNightEnd] = useState(formatClockMinute(initial?.night_end_minute ?? 6 * 60 + 30))
  const [nightPause, setNightPause] = useState(initial?.night_pause ?? true)
  const [operatingMode, setOperatingMode] = useState(initial?.operating_mode ?? "collect")
  const [imageLink, setImageLink] = useState(initial?.image_link ?? "wifi")
  const [modelId, setModelId] = useState(initial?.model_id ?? "")
  const models = useQuery({ queryKey: ["models"], queryFn: () => api.models(), enabled: Boolean(initial) })
  const readyModels = (models.data ?? [])
    .filter((model): model is TrainedModel => model.status === "ready")
    .sort((left, right) => new Date(right.created_at).getTime() - new Date(left.created_at).getTime())
  const latestReadyId = readyModels[0]?.id
  const modelItems = {
    none: "Nenhum",
    ...Object.fromEntries(readyModels.map((model) => [model.id, modelLabel(model, model.id === latestReadyId)])),
  }
  const mutation = useMutation({
    mutationFn: async () => {
      const quality = Number(jpegQuality)
      const minutes = Number(sleepMinutes)
      if (!Number.isInteger(quality) || quality < 4 || quality > 63) {
        throw new ApiError(422, "A qualidade JPEG deve ficar entre 4 e 63")
      }
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
        throw new ApiError(422, "O intervalo de sono deve ficar entre 1 minuto e 24 horas")
      }
      const nightStartMinute = clockToMinutes(nightStart)
      const nightEndMinute = clockToMinutes(nightEnd)
      if (nightStartMinute === null || nightEndMinute === null) {
        throw new ApiError(422, "O horário da pausa deve ficar entre 00:00 e 23:59")
      }
      if (nightPause && nightStartMinute === nightEndMinute) {
        throw new ApiError(422, "Os horários de dormir e acordar precisam ser diferentes")
      }
      if (latitude === undefined || longitude === undefined) {
        throw new ApiError(422, "Informe uma latitude e uma longitude válidas")
      }
      if ((latitude === null) !== (longitude === null)) {
        throw new ApiError(422, "Informe latitude e longitude juntas")
      }
      if (latitude !== null && (latitude < -90 || latitude > 90)) {
        throw new ApiError(422, "A latitude deve ficar entre -90 e 90")
      }
      if (longitude !== null && (longitude < -180 || longitude > 180)) {
        throw new ApiError(422, "A longitude deve ficar entre -180 e 180")
      }
      const sleepSeconds = minutes * 60
      if (initial) {
        return api.updateDevice(initial.id, {
          name,
          location,
          latitude,
          longitude,
          frame_size: frameSize,
          jpeg_quality: quality,
          sleep_seconds: sleepSeconds,
          night_start_minute: nightStartMinute,
          night_end_minute: nightEndMinute,
          night_pause: nightPause,
          operating_mode: operatingMode,
          image_link: imageLink,
          model_id: modelId || null,
          ...(superadmin && ownerId ? { owner_id: ownerId } : {}),
        })
      }
      return api.createDevice({
        name,
        code,
        location,
        latitude,
        longitude,
        frame_size: frameSize,
        jpeg_quality: quality,
        sleep_seconds: sleepSeconds,
        night_start_minute: nightStartMinute,
        night_end_minute: nightEndMinute,
        night_pause: nightPause,
        operating_mode: operatingMode,
        image_link: imageLink,
        ...(superadmin && ownerId ? { owner_id: ownerId } : {}),
      })
    },
    onSuccess: () => {
      toast.success(initial ? "Armadilha atualizada" : "Armadilha cadastrada")
      onSaved()
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Não foi possível salvar"),
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>{initial ? "Editar armadilha" : "Nova armadilha"}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            mutation.mutate()
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="trap-name">Nome</Label>
            <Input id="trap-name" value={name} onChange={(event) => setName(event.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="trap-code">Código</Label>
            <Input id="trap-code" value={code} onChange={(event) => setCode(event.target.value)} required disabled={Boolean(initial)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="trap-location">Descrição do local</Label>
            <Input id="trap-location" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Talhão, fazenda ou referência" />
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Ponto no mapa</Label>
            <LocationMap
              latitude={latitude ?? null}
              longitude={longitude ?? null}
              onChange={(point) => {
                setLatitudeText(String(point.latitude))
                setLongitudeText(String(point.longitude))
              }}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="trap-latitude">Latitude</Label>
                <Input
                  id="trap-latitude"
                  inputMode="decimal"
                  value={latitudeText}
                  onChange={(event) => setLatitudeText(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="trap-longitude">Longitude</Label>
                <Input
                  id="trap-longitude"
                  inputMode="decimal"
                  value={longitudeText}
                  onChange={(event) => setLongitudeText(event.target.value)}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">Clique no mapa para marcar onde a armadilha está. O ponto pode ser arrastado.</p>
              {latitudeText !== "" || longitudeText !== "" ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setLatitudeText("")
                    setLongitudeText("")
                  }}
                >
                  Remover ponto
                </Button>
              ) : null}
            </div>
          </div>
          <div className="space-y-2">
            <Label>Resolução da câmera</Label>
            <Select
              items={Object.fromEntries(FRAME_SIZES.map((item) => [item.id, item.label]))}
              value={frameSize}
              onValueChange={(value) => value && setFrameSize(value)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FRAME_SIZES.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">Vale para a foto deste ciclo, depois que a armadilha ler a configuração.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="trap-jpeg">Qualidade JPEG</Label>
            <Input
              id="trap-jpeg"
              type="number"
              min={4}
              max={63}
              step={1}
              value={jpegQuality}
              onChange={(event) => setJpegQuality(event.target.value)}
              required
            />
            <p className="text-xs text-muted-foreground">De 4 a 63. Um número menor gera um arquivo maior e mais nítido. O padrão é 12.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="trap-sleep">Intervalo de sono (minutos)</Label>
            <Input
              id="trap-sleep"
              type="number"
              min={1}
              max={1440}
              step={1}
              value={sleepMinutes}
              onChange={(event) => setSleepMinutes(event.target.value)}
              required
            />
            <p className="text-xs text-muted-foreground">Depois de cada ciclo. O padrão é 5 minutos. Vale no fim do ciclo em que a armadilha buscar a configuração.</p>
          </div>
          <div className="flex items-center justify-between gap-4 md:col-span-2">
            <div className="space-y-1">
              <Label htmlFor="trap-night-pause">Pausa da noite</Label>
              <p className="text-xs text-muted-foreground">Horário local da armadilha, UTC−3. Ligada, ela não fotografa entre os horários abaixo. O padrão é 17:30 e 06:30. Vale no despertar seguinte ao ciclo em que a configuração for lida.</p>
            </div>
            <Switch id="trap-night-pause" checked={nightPause} onCheckedChange={setNightPause} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="trap-night-start">Dormir às</Label>
            <Input id="trap-night-start" type="time" value={nightStart} onChange={(event) => setNightStart(event.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="trap-night-end">Acordar às</Label>
            <Input id="trap-night-end" type="time" value={nightEnd} onChange={(event) => setNightEnd(event.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label>Uso da foto</Label>
            <Select
              items={{ collect: "Só envia a foto", infer: "Classifica na plataforma" }}
              value={operatingMode}
              onValueChange={(value) => value && setOperatingMode(value)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="collect">Só envia a foto</SelectItem>
                <SelectItem value="infer">Classifica na plataforma</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">A armadilha só envia a imagem. Em classificar, a plataforma aplica o modelo desta armadilha assim que a foto chega.</p>
          </div>
          <div className="space-y-2">
            <Label>Envio da foto</Label>
            <Select
              items={{ wifi: "Wi-Fi", lora: "LoRa" }}
              value={imageLink}
              onValueChange={(value) => value && setImageLink(value)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="wifi">Wi-Fi</SelectItem>
                <SelectItem value="lora">LoRa</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Wi-Fi envia a foto como hoje. LoRa manda a foto em pedaços para a Heltec, que publica na plataforma. Vale no ciclo em que a armadilha ler esta configuração. No LoRa, uma foto acima de 48 KB é refeita em QVGA.
            </p>
          </div>
          {initial ? (
            <div className="space-y-2">
              <Label>Modelo</Label>
              <Select
                items={modelItems}
                value={modelId || "none"}
                onValueChange={(value) => setModelId(!value || value === "none" ? "" : value)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Nenhum" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhum</SelectItem>
                  {readyModels.map((model) => (
                    <SelectItem key={model.id} value={model.id}>
                      {modelLabel(model, model.id === latestReadyId)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">A armadilha baixa este arquivo na próxima janela de Wi-Fi.</p>
            </div>
          ) : null}
          {superadmin ? (
            <div className="space-y-2">
              <Label>Dono</Label>
              <Select
                items={Object.fromEntries(users.map((item) => [item.id, item.name]))}
                value={ownerId || null}
                onValueChange={(value) => setOwnerId(value ?? "")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {users.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="flex gap-2 md:col-span-2">
            <Button type="submit" disabled={mutation.isPending}>
              Salvar
            </Button>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
