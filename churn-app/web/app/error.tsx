"use client"

import { Button } from "@/components/ui/button"

export default function Erro({ retry }: { retry: () => void }) {
  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col items-start justify-center gap-4 px-5">
      <h1 className="text-3xl">O painel não conseguiu falar com a API</h1>
      <p className="text-muted-foreground">
        Os números não foram carregados. Tente de novo em alguns segundos.
      </p>
      <Button onClick={() => retry()}>Tentar de novo</Button>
    </main>
  )
}
