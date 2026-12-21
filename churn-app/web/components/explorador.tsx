"use client"

import { useRef, useState } from "react"
import { PhoneIcon, PhoneOffIcon } from "lucide-react"
import { Bar, BarChart, LabelList, ReferenceLine, XAxis, YAxis } from "recharts"

import { Dica, Quadro, Secao } from "@/components/quadro"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ChartContainer, ChartTooltip } from "@/components/ui/chart"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  buscarSegmento,
  type Dimensao,
  type Filtros,
  type Segmento,
} from "@/lib/api"
import { categoria, DIMENSOES, num, pct } from "@/lib/textos"
import { cn } from "@/lib/utils"

const TODOS = "todos"
const OPCOES: {
  campo: keyof Filtros
  nome: string
  itens: [string, string][]
}[] = [
  {
    campo: "contrato",
    nome: "Contrato",
    itens: [
      [TODOS, "qualquer contrato"],
      ["Month-to-month", "contrato mensal"],
      ["One year", "contrato de um ano"],
      ["Two year", "contrato de dois anos"],
    ],
  },
  {
    campo: "internet",
    nome: "Internet",
    itens: [
      [TODOS, "com ou sem internet"],
      ["Fiber optic", "internet de fibra"],
      ["DSL", "internet DSL"],
      ["No", "sem internet"],
    ],
  },
  {
    campo: "faixa",
    nome: "Tempo de casa",
    itens: [
      [TODOS, "qualquer tempo de casa"],
      ["0-12", "até 12 meses de casa"],
      ["13-24", "13 a 24 meses de casa"],
      ["25-48", "25 a 48 meses de casa"],
      ["49-72", "49 a 72 meses de casa"],
    ],
  },
]
const CRITICO: Filtros = {
  contrato: "Month-to-month",
  internet: "Fiber optic",
  faixa: "0-12",
}
const POUCOS = 30

export function Explorador({ inicial }: { inicial: Segmento }) {
  const [filtros, setFiltros] = useState<Filtros>({})
  const [dados, setDados] = useState(inicial)
  const [erro, setErro] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [dimensao, setDimensao] = useState<Dimensao>("Contract")
  const pedido = useRef<AbortController>(null)

  async function mudar(novos: Filtros) {
    // Só vale a última escolha: a consulta anterior é cancelada
    pedido.current?.abort()
    const atual = (pedido.current = new AbortController())
    setFiltros(novos)
    setCarregando(true)
    setErro(false)
    try {
      setDados(await buscarSegmento(novos, atual.signal))
    } catch {
      if (!atual.signal.aborted) setErro(true)
    } finally {
      if (pedido.current === atual) setCarregando(false)
    }
  }

  const filtrado = Object.values(filtros).some(Boolean)
  const emCem = Math.round(dados.churn_pct ?? 0)
  const linhas = (dados.grupos[dimensao] ?? []).map((g) => ({
    ...g,
    nome: categoria(dimensao, g.categoria) + (g.clientes < POUCOS ? " *" : ""),
  }))

  return (
    <>
      <header className="faixa bg-faixa text-foreground">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-16 lg:py-16">
          <div className="flex flex-col gap-7">
            <h1 className="max-w-xl text-4xl leading-[1.05] sm:text-5xl">
              Mais de um em cada quatro clientes desta operadora cancelou
            </h1>
            <p className="max-w-prose text-muted-foreground">
              O cancelamento não se espalha por igual. Troque os filtros e veja,
              em cada 100 clientes do grupo, quantos foram embora.
            </p>
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                {OPCOES.map(({ campo, nome, itens }) => (
                  <Select
                    key={campo}
                    value={filtros[campo] ?? TODOS}
                    onValueChange={(v) =>
                      mudar({
                        ...filtros,
                        [campo]: v === TODOS ? undefined : v,
                      })
                    }
                  >
                    <SelectTrigger aria-label={nome}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        {itens.map(([valor, texto]) => (
                          <SelectItem key={valor} value={valor}>
                            {texto}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => mudar(CRITICO)}>
                  Ver o grupo que mais cancela
                </Button>
                {filtrado && (
                  <Button variant="link" onClick={() => mudar({})}>
                    Limpar filtros
                  </Button>
                )}
              </div>
            </div>
            {erro && (
              <Alert variant="destructive">
                <AlertTitle>Não foi possível atualizar os números</AlertTitle>
                <AlertDescription className="flex flex-col items-start gap-2">
                  Os valores mostrados são da consulta anterior.
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => mudar(filtros)}
                  >
                    Tentar de novo
                  </Button>
                </AlertDescription>
              </Alert>
            )}
          </div>

          <figure
            className={cn(
              "flex flex-col gap-5 transition-opacity",
              carregando && "opacity-60"
            )}
            aria-busy={carregando}
          >
            {dados.clientes ? (
              <div
                role="img"
                aria-label={`De cada 100 clientes do grupo, cerca de ${emCem} cancelaram`}
                className="grid w-fit grid-cols-10 gap-x-3 gap-y-2.5 sm:gap-x-4 sm:gap-y-3"
              >
                {Array.from({ length: 100 }, (_, i) => {
                  const Icone = i < emCem ? PhoneOffIcon : PhoneIcon
                  return (
                    <Icone
                      key={i}
                      strokeWidth={2.25}
                      className={cn(
                        "size-5 sm:size-6",
                        i < emCem ? "text-cancelou" : "text-ficou"
                      )}
                    />
                  )
                })}
              </div>
            ) : (
              <p className="max-w-xs text-lg">
                Nenhum cliente da base combina esses filtros. Escolha outra
                combinação.
              </p>
            )}
            <figcaption aria-live="polite" className="max-w-sm">
              {dados.churn_pct !== null && (
                <>
                  <span className="text-2xl font-semibold tabular-nums">
                    {pct(dados.churn_pct)} cancelaram
                  </span>
                  <span className="block text-muted-foreground tabular-nums">
                    {num(dados.cancelados)} de {num(dados.clientes)} clientes
                    {filtrado && `, ou ${pct(dados.base_pct)} da base`}
                  </span>
                  {dados.clientes < POUCOS && (
                    <span className="block text-muted-foreground">
                      Grupo pequeno demais para tirar conclusões.
                    </span>
                  )}
                </>
              )}
            </figcaption>
          </figure>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-5 pt-16 sm:px-8 lg:pt-20">
        <Secao
          titulo="Onde o cancelamento se concentra"
          texto={
            <>
              <p>
                Contrato mensal, poucos meses de casa e fibra aparecem juntos
                nos grupos que mais cancelam. Quem tem suporte técnico ou
                segurança online cancela menos.
              </p>
              <p>Os filtros do topo também valem para este gráfico.</p>
            </>
          }
        >
          <Quadro
            titulo={`Cancelamento por ${DIMENSOES[dimensao].toLowerCase()}`}
            descricao={
              filtrado
                ? "Somente o grupo filtrado no topo"
                : "Todos os clientes da base"
            }
            colunas={[DIMENSOES[dimensao], "Clientes", "Cancelaram", "Taxa"]}
            linhas={linhas.map((l) => [
              l.nome,
              num(l.clientes),
              num(l.cancelados),
              pct(l.churn_pct),
            ])}
            rodape={
              linhas.some((l) => l.clientes < POUCOS)
                ? `* Menos de ${POUCOS} clientes: a taxa pode enganar.`
                : "A linha tracejada é a taxa média do grupo."
            }
          >
            <div className="flex flex-col gap-5">
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                className="flex-wrap"
                value={dimensao}
                onValueChange={(v) => v && setDimensao(v as Dimensao)}
                aria-label="Separar por"
              >
                {Object.entries(DIMENSOES).map(([valor, nome]) => (
                  <ToggleGroupItem key={valor} value={valor}>
                    {nome}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              {linhas.length ? (
                <ChartContainer
                  config={{}}
                  className="aspect-auto w-full"
                  style={{ height: linhas.length * 52 + 8 }}
                >
                  <BarChart
                    data={linhas}
                    layout="vertical"
                    margin={{ right: 52, top: 4 }}
                    accessibilityLayer
                  >
                    <XAxis type="number" domain={[0, 100]} hide />
                    <YAxis
                      type="category"
                      dataKey="nome"
                      width={132}
                      axisLine={false}
                      tickLine={false}
                    />
                    <ChartTooltip
                      cursor={{ fill: "var(--muted)" }}
                      content={({ active, payload }) => {
                        const g = active && payload?.[0]?.payload
                        return g ? (
                          <Dica
                            titulo={g.nome}
                            itens={[
                              ["Taxa", pct(g.churn_pct)],
                              ["Cancelaram", num(g.cancelados)],
                              ["Clientes", num(g.clientes)],
                            ]}
                          />
                        ) : null
                      }}
                    />
                    <Bar
                      isAnimationActive={false}
                      dataKey="churn_pct"
                      fill="var(--cancelou)"
                      radius={[0, 4, 4, 0]}
                      maxBarSize={26}
                    >
                      <LabelList
                        dataKey="churn_pct"
                        position="right"
                        formatter={(v) => pct(Number(v))}
                        className="fill-foreground font-medium tabular-nums"
                      />
                    </Bar>
                    {dados.churn_pct !== null && (
                      <ReferenceLine
                        x={dados.churn_pct}
                        stroke="var(--muted-foreground)"
                        strokeDasharray="4 4"
                      />
                    )}
                  </BarChart>
                </ChartContainer>
              ) : (
                <p className="py-16 text-center text-muted-foreground">
                  Nenhum cliente combina os filtros do topo.
                </p>
              )}
            </div>
          </Quadro>
        </Secao>
      </div>
    </>
  )
}
