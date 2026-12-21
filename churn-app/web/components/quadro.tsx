"use client"

import { useState } from "react"

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

type Props = {
  titulo: string
  descricao: string
  colunas: string[]
  linhas: (string | number)[][]
  rodape?: React.ReactNode
  children: React.ReactNode
}

/** Moldura dos gráficos: o mesmo dado pode ser visto como gráfico ou como tabela. */
export function Quadro({
  titulo,
  descricao,
  colunas,
  linhas,
  rodape,
  children,
}: Props) {
  const [visao, setVisao] = useState("grafico")
  return (
    <Card>
      <CardHeader>
        <CardTitle>{titulo}</CardTitle>
        <CardDescription>{descricao}</CardDescription>
        <CardAction>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={0}
            value={visao}
            onValueChange={(v) => v && setVisao(v)}
            aria-label={`Como ver: ${titulo}`}
          >
            <ToggleGroupItem value="grafico">Gráfico</ToggleGroupItem>
            <ToggleGroupItem value="tabela">Tabela</ToggleGroupItem>
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent>
        {visao === "grafico" ? (
          children
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {colunas.map((c, i) => (
                  <TableHead key={c} className={i ? "text-right" : undefined}>
                    {c}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {linhas.map((l) => (
                <TableRow key={l[0]}>
                  {l.map((v, i) => (
                    <TableCell
                      key={colunas[i]}
                      className={i ? "text-right tabular-nums" : undefined}
                    >
                      {v}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      {rodape && (
        <CardFooter className="text-muted-foreground">{rodape}</CardFooter>
      )}
    </Card>
  )
}

/** Conteúdo da dica dos gráficos: título e pares nome/valor. */
export function Dica({
  titulo,
  itens,
}: {
  titulo: string
  itens: [string, string][]
}) {
  return (
    <div className="grid gap-1 rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
      <p className="font-medium">{titulo}</p>
      {itens.map(([nome, valor]) => (
        <p key={nome} className="flex justify-between gap-4">
          <span className="text-muted-foreground">{nome}</span>
          <span className="tabular-nums">{valor}</span>
        </p>
      ))}
    </div>
  )
}

/** Seção da página: explicação à esquerda, gráfico à direita. */
export function Secao({
  titulo,
  texto,
  children,
}: {
  titulo: string
  texto: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-12">
      <div className="flex max-w-prose flex-col gap-3 lg:sticky lg:top-8 lg:self-start">
        <h2 className="text-3xl leading-tight">{titulo}</h2>
        <div className="flex flex-col gap-3 text-muted-foreground">{texto}</div>
      </div>
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
    </section>
  )
}
