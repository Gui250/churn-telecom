"use client"

import { useState } from "react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts"

import { Dica, Quadro, Secao } from "@/components/quadro"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Slider } from "@/components/ui/slider"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { Modelo as Dados } from "@/lib/api"
import { dec, EFEITOS, num, pct } from "@/lib/textos"

const LINHAS: ChartConfig = {
  encontrados: { label: "Cancelamentos encontrados", color: "var(--chart-1)" },
  acerto: { label: "Marcados que cancelaram de fato", color: "var(--chart-2)" },
}

function Numero({ valor, texto }: { valor: string; texto: string }) {
  return (
    <div className="flex flex-col">
      <dd className="text-2xl font-semibold tabular-nums">{valor}</dd>
      <dt className="text-muted-foreground">{texto}</dt>
    </div>
  )
}

function Corte({ modelo }: { modelo: Dados }) {
  const [corte, setCorte] = useState(Math.round(modelo.corte * 100))
  const { clientes, cancelaram } = modelo.teste
  const linhas = modelo.por_corte.map((l) => ({
    corte: Math.round(l.corte * 100),
    marcados: l.marcados,
    acertos: l.acertos,
    encontrados: (l.acertos / cancelaram) * 100,
    // Sem ninguém marcado não há taxa de acerto
    acerto: l.marcados ? (l.acertos / l.marcados) * 100 : null,
  }))
  const atual = linhas.find((l) => l.corte === corte)!
  return (
    <Card>
      <CardHeader>
        <CardTitle>A partir de que risco vale agir?</CardTitle>
        <CardDescription>
          Resultado em {num(clientes)} clientes que o modelo nunca viu, dos
          quais {num(cancelaram)} cancelaram
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <Field>
          <FieldLabel id="corte-nome">
            Marcar clientes com risco a partir de {corte}%
          </FieldLabel>
          <Slider
            min={5}
            max={95}
            step={1}
            value={[corte]}
            onValueChange={([v]) => setCorte(v)}
            aria-labelledby="corte-nome"
          />
          <FieldDescription>
            {Math.round(modelo.corte * 100)}% é o ponto de maior equilíbrio
            encontrado no treino.
          </FieldDescription>
        </Field>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Numero valor={num(atual.marcados)} texto="clientes marcados" />
          <Numero valor={num(atual.acertos)} texto="cancelariam mesmo" />
          <Numero
            valor={num(atual.marcados - atual.acertos)}
            texto="alarmes falsos"
          />
          <Numero
            valor={num(cancelaram - atual.acertos)}
            texto="passariam sem aviso"
          />
        </dl>
        <ChartContainer config={LINHAS} className="aspect-auto h-64 w-full">
          <LineChart
            data={linhas}
            margin={{ left: 0, right: 12, top: 8 }}
            accessibilityLayer
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="corte"
              type="number"
              domain={[5, 95]}
              ticks={[10, 30, 50, 70, 90]}
              tickFormatter={(v) => `${v}%`}
              tickLine={false}
            />
            <YAxis
              domain={[0, 100]}
              width={44}
              tickFormatter={(v) => `${v}%`}
              axisLine={false}
              tickLine={false}
            />
            <ReferenceLine
              x={corte}
              stroke="var(--foreground)"
              strokeDasharray="4 4"
            />
            <ChartTooltip
              content={({ active, payload }) => {
                const l = active && payload?.[0]?.payload
                return l ? (
                  <Dica
                    titulo={`Corte em ${l.corte}%`}
                    itens={[
                      ["Encontrados", pct(l.encontrados)],
                      [
                        "Marcados que cancelaram",
                        l.acerto === null ? "ninguém marcado" : pct(l.acerto),
                      ],
                    ]}
                  />
                ) : null
              }}
            />
            <ChartLegend
              content={<ChartLegendContent className="flex-wrap" />}
            />
            <Line
              dataKey="encontrados"
              stroke="var(--color-encontrados)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              dataKey="acerto"
              stroke="var(--color-acerto)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ChartContainer>
      </CardContent>
      <CardFooter className="text-muted-foreground">
        O melhor corte depende do custo de cada contato e de cada cliente
        perdido, que não está nos dados.
      </CardFooter>
    </Card>
  )
}

function Decimos({ modelo }: { modelo: Dados }) {
  const media = (modelo.teste.cancelaram / modelo.teste.clientes) * 100
  return (
    <Quadro
      titulo="Quem o modelo põe no topo da fila cancela mais"
      descricao="Clientes do teste em dez grupos iguais, do maior para o menor risco previsto"
      colunas={["Grupo", "Risco previsto", "Cancelaram de fato"]}
      linhas={modelo.decimos.map((d) => [
        `${d.decimo}º`,
        pct(d.previsto),
        pct(d.real),
      ])}
      rodape={`A linha tracejada é a média do teste, ${pct(media)}.`}
    >
      <ChartContainer config={{}} className="aspect-auto h-64 w-full">
        <BarChart data={modelo.decimos} margin={{ top: 8 }} accessibilityLayer>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="decimo"
            tickFormatter={(v) => `${v}º`}
            tickLine={false}
            axisLine={false}
            interval={0}
          />
          <YAxis
            domain={[0, 80]}
            width={44}
            tickFormatter={(v) => `${v}%`}
            axisLine={false}
            tickLine={false}
          />
          <ChartTooltip
            cursor={{ fill: "var(--muted)" }}
            content={({ active, payload }) => {
              const d = active && payload?.[0]?.payload
              return d ? (
                <Dica
                  titulo={`${d.decimo}º grupo de risco`}
                  itens={[
                    ["Cancelaram de fato", pct(d.real)],
                    ["Risco previsto", pct(d.previsto)],
                  ]}
                />
              ) : null
            }}
          />
          <Bar
            isAnimationActive={false}
            dataKey="real"
            fill="var(--cancelou)"
            radius={[4, 4, 0, 0]}
            maxBarSize={40}
          />
          <ReferenceLine
            y={media}
            stroke="var(--muted-foreground)"
            strokeDasharray="4 4"
          />
        </BarChart>
      </ChartContainer>
    </Quadro>
  )
}

type Efeito = Dados["efeitos"][number] & {
  nome: string
  faixa: [number, number]
  cor: string
}

/** Linha com a margem de erro e um ponto no valor estimado (escala logarítmica). */
function Intervalo({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  payload,
}: {
  x?: number
  y?: number
  width?: number
  height?: number
  payload?: Efeito
}) {
  if (!payload) return null
  const { razao, minimo, maximo, cor } = payload
  const cx =
    maximo > minimo
      ? x + (width * Math.log(razao / minimo)) / Math.log(maximo / minimo)
      : x
  const cy = y + height / 2
  return (
    <g>
      <line
        x1={x}
        x2={x + width}
        y1={cy}
        y2={cy}
        stroke={cor}
        strokeWidth={2}
      />
      <circle
        cx={cx}
        cy={cy}
        r={5}
        fill={cor}
        stroke="var(--card)"
        strokeWidth={2}
      />
    </g>
  )
}

function Efeitos({ modelo }: { modelo: Dados }) {
  const linhas: Efeito[] = modelo.efeitos.map((e) => ({
    ...e,
    nome: EFEITOS[e.variavel] ?? e.variavel,
    faixa: [e.minimo, e.maximo],
    cor:
      e.minimo > 1
        ? "var(--cancelou)"
        : e.maximo < 1
          ? "var(--ficou)"
          : "var(--chart-4)",
  }))
  return (
    <Quadro
      titulo="O que aumenta e o que reduz o risco no modelo"
      descricao="Por quanto se multiplica a chance de cancelar, com as outras características iguais"
      colunas={["Característica", "Multiplica por", "Margem de 95%"]}
      linhas={linhas.map((l) => [
        l.nome,
        dec(l.razao),
        `${dec(l.minimo)} a ${dec(l.maximo)}`,
      ])}
      rodape="Contratos são comparados ao mensal, internet à DSL e pagamento ao cheque pelo correio. Chance é a razão entre cancelar e ficar. Cada linha é a margem de erro."
    >
      <div className="flex flex-col gap-3">
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
          {[
            ["bg-cancelou", "Aumenta"],
            ["bg-ficou", "Reduz"],
            ["bg-chart-4", "Efeito não claro"],
          ].map(([cor, texto]) => (
            <li key={texto} className="flex items-center gap-2">
              <span className={`size-2.5 rounded-full ${cor}`} />
              {texto}
            </li>
          ))}
        </ul>
        <ChartContainer config={{}} className="aspect-auto h-[40rem] w-full">
          <BarChart
            data={linhas}
            layout="vertical"
            margin={{ right: 16 }}
            accessibilityLayer
          >
            <CartesianGrid horizontal={false} />
            <XAxis
              type="number"
              scale="log"
              domain={[0.18, 4]}
              ticks={[0.25, 0.5, 1, 2, 4]}
              tickFormatter={(v) => `${v.toLocaleString("pt-BR")}x`}
              tickLine={false}
              allowDataOverflow
            />
            <YAxis
              type="category"
              dataKey="nome"
              width={150}
              axisLine={false}
              tickLine={false}
              interval={0}
            />
            <ReferenceLine
              x={1}
              stroke="var(--muted-foreground)"
              strokeDasharray="4 4"
            />
            <ChartTooltip
              cursor={{ fill: "var(--muted)" }}
              content={({ active, payload }) => {
                const e = active && payload?.[0]?.payload
                return e ? (
                  <Dica
                    titulo={e.nome}
                    itens={[
                      ["Multiplica por", dec(e.razao)],
                      ["Margem de 95%", `${dec(e.minimo)} a ${dec(e.maximo)}`],
                    ]}
                  />
                ) : null
              }}
            />
            <Bar
              dataKey="faixa"
              shape={<Intervalo />}
              isAnimationActive={false}
            />
          </BarChart>
        </ChartContainer>
      </div>
    </Quadro>
  )
}

function Comparacao({ modelo }: { modelo: Dados }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Por que o modelo mais simples ficou</CardTitle>
        <CardDescription>
          Os três empatam dentro da variação entre rodadas de teste, e a
          regressão logística é a mais fácil de explicar
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Modelo</TableHead>
              <TableHead className="text-right">AUC</TableHead>
              <TableHead className="text-right">Variação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {modelo.comparacao.map((m) => (
              <TableRow key={m.modelo}>
                <TableCell className="flex flex-wrap items-center gap-2">
                  {m.modelo}
                  {m.modelo === modelo.escolhido && <Badge>Escolhido</Badge>}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {dec(m.auc, 3)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  ± {dec(m.auc_desvio, 3)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
      <CardFooter className="text-muted-foreground">
        AUC é a chance de o modelo dar risco maior a quem cancelou do que a quem
        ficou: 0,5 é sorteio e 1 é perfeito.
      </CardFooter>
    </Card>
  )
}

export function Modelo({ modelo }: { modelo: Dados }) {
  const { teste, regra_simples: regra } = modelo
  return (
    <Secao
      titulo="Um modelo que ordena os clientes por risco"
      texto={
        <>
          <p>
            Em clientes que nunca viu, o modelo acertou a ordem em{" "}
            {pct(teste.auc * 100)} das comparações entre quem cancelou e quem
            ficou (margem de {pct(teste.auc_min * 100)} a{" "}
            {pct(teste.auc_max * 100)}).
          </p>
          <p>
            O ganho sobre uma regra simples é pequeno. Marcar todo contrato
            mensal encontra {num(regra.acertos)} cancelamentos em{" "}
            {num(regra.marcados)} clientes; o modelo, com a mesma quantidade,
            encontra {num(regra.acertos_modelo)}. A vantagem dele é a fila: dá
            para começar por quem tem mais risco.
          </p>
        </>
      }
    >
      <Corte modelo={modelo} />
      <Decimos modelo={modelo} />
      <Efeitos modelo={modelo} />
      <Comparacao modelo={modelo} />
    </Secao>
  )
}
