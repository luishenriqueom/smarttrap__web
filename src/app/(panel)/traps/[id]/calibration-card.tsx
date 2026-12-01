"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ApiError, api, fetchCalibrationImage } from "@/lib/api"
import type { Device } from "@/lib/types"

export function CalibrationCard({ device, canWrite }: { device: Device; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const status = useQuery({
    queryKey: ["calibration", device.id],
    queryFn: () => api.calibration(device.id),
    refetchInterval: (query) => (query.state.data && query.state.data.phase !== "idle" ? 1000 : false),
  })
  const current = status.data
  const active = current != null && current.phase !== "idle"
  const [watching, setWatching] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const showLive = current?.phase === "live" || (current?.phase === "review" && watching)
  const imported = current?.phase === "idle" && current.has_preview
  const [src, setSrc] = useState<string | null>(null)
  const [imageVersion, setImageVersion] = useState(0)
  const srcRef = useRef<string | null>(null)

  useEffect(() => {
    if (!current) return
    const kind =
      (current.phase === "review" && current.has_preview && !watching) || (current.phase === "idle" && current.has_preview)
        ? "preview"
        : current.has_frame
          ? "frame"
          : null
    let ignore = false
    if (!kind) {
      queueMicrotask(() => {
        if (ignore) return
        if (srcRef.current) URL.revokeObjectURL(srcRef.current)
        srcRef.current = null
        setSrc(null)
      })
      return () => {
        ignore = true
      }
    }
    fetchCalibrationImage(device.id, kind, imageVersion)
      .then((url) => {
        if (ignore) {
          URL.revokeObjectURL(url)
          return
        }
        if (srcRef.current) URL.revokeObjectURL(srcRef.current)
        srcRef.current = url
        setSrc(url)
      })
      .catch(() => {
        if (ignore) return
        if (srcRef.current) URL.revokeObjectURL(srcRef.current)
        srcRef.current = null
        setSrc(null)
      })
    return () => {
      ignore = true
    }
  }, [current, device.id, watching, imageVersion])

  useEffect(() => {
    return () => {
      if (srcRef.current) URL.revokeObjectURL(srcRef.current)
    }
  }, [])

  function refresh(updated?: Device) {
    if (updated) {
      queryClient.setQueryData(["device", device.id], updated)
      queryClient.invalidateQueries({ queryKey: ["devices"] })
    }
    queryClient.invalidateQueries({ queryKey: ["calibration", device.id] })
  }

  const arm = useMutation({ mutationFn: () => api.requestCalibration(device.id), onSuccess: (updated) => refresh(updated) })
  const still = useMutation({ mutationFn: () => api.requestCalibrationStill(device.id), onSuccess: () => refresh() })
  const approve = useMutation({ mutationFn: () => api.approveCalibration(device.id), onSuccess: (updated) => refresh(updated) })
  const stop = useMutation({ mutationFn: () => api.cancelCalibration(device.id), onSuccess: (updated) => refresh(updated) })
  const upload = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData()
      body.append("image", file)
      return api.importCalibration(device.id, body)
    },
    onSuccess: () => {
      setImageVersion((version) => version + 1)
      refresh()
    },
  })
  const pending = arm.isPending || still.isPending || approve.isPending || stop.isPending || upload.isPending
  const error = arm.error || still.error || approve.error || stop.error || upload.error

  if (!canWrite && !active) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle>Calibração da grade</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {current?.phase === "armed" ? (
          <p className="text-sm">
            Pedido armado. Reinicie a placa em modo coleta. O Wi-Fi fica ligado o tempo da calibração, então alimente pelo pino de 5 V.
          </p>
        ) : null}
        {showLive ? <p className="text-sm">Ajuste o cartão pela imagem. Quando estiver reto, teste o enquadramento.</p> : null}
        {current?.phase === "still" ? <p className="text-sm">A placa está tirando a foto de 1600×1200.</p> : null}
        {current?.phase === "review" && current.found ? <p className="text-sm">{current.squares} quadrados da armadilha.</p> : null}
        {imported && current?.found ? <p className="text-sm">Foto importada: {current.squares} quadrados da armadilha.</p> : null}
        {current?.phase === "review" && current.found === false ? <p className="text-sm">{current.message}</p> : null}
        {imported && current?.found === false ? <p className="text-sm">{current.message}</p> : null}
        {current?.phase === "approved" ? <p className="text-sm">Enquadramento aceito. A placa encerra a calibração no próximo quadro e volta a dormir.</p> : null}
        {current?.phase === "cancel" ? <p className="text-sm">Encerrando. A placa dorme no próximo quadro.</p> : null}
        {src ? <img key={imageVersion} src={src} alt="Enquadramento da armadilha" className="max-h-[480px] w-full rounded-md object-contain" /> : null}
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            {current?.phase === "idle" || current == null ? (
              <>
                <Button size="sm" disabled={pending} onClick={() => arm.mutate()}>
                  {arm.isPending ? "Enviando..." : "Calibrar grade"}
                </Button>
                <Button size="sm" variant="outline" disabled={pending} onClick={() => fileRef.current?.click()}>
                  {upload.isPending ? "Importando..." : "Importar foto"}
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ""
                    if (file) upload.mutate(file)
                  }}
                />
                {imported ? (
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => stop.mutate()}>
                    Limpar
                  </Button>
                ) : null}
              </>
            ) : null}
            {current?.phase === "live" || current?.phase === "review" ? (
              <Button
                size="sm"
                disabled={pending}
                onClick={() => {
                  setWatching(false)
                  still.mutate()
                }}
              >
                Testar enquadramento
              </Button>
            ) : null}
            {current?.phase === "review" ? (
              <Button size="sm" variant="outline" disabled={pending} onClick={() => setWatching((value) => !value)}>
                {watching ? "Ver o teste" : "Voltar ao vídeo"}
              </Button>
            ) : null}
            {current?.phase === "review" && current.found ? (
              <Button size="sm" disabled={pending} onClick={() => approve.mutate()}>
                Aprovar
              </Button>
            ) : null}
            {active ? (
              <Button size="sm" variant="outline" disabled={pending} onClick={() => stop.mutate()}>
                Cancelar
              </Button>
            ) : null}
          </div>
        ) : null}
        {error ? <p className="text-sm text-destructive">{error instanceof ApiError ? error.message : "Não foi possível concluir a calibração."}</p> : null}
      </CardContent>
    </Card>
  )
}
