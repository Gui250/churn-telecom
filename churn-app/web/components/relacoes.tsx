"use client"

import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts"

import { Dica, Quadro, Secao } from "@/components/quadro"
import { ChartContainer, ChartTooltip } from "@/components/ui/chart"
import type { Relacao } from "@/lib/api"
import { COLUNAS, dec, num } from "@/lib/textos"

export function Relacoes({ relacoes }: { relacoes: Relacao[] }) {
  const linhas = relacoes.map((r) => ({
    ...r,
    nome: COLUNAS[r.variavel] ?? r.variavel,
  }))
  return (
    <Secao
      titulo="Contrato e tempo de casa pesam mais; gênero, quase nada"
      texto={
        <>
          <p>
            Cada barra mede, de 0 a 1, a ligação de uma coluna com o
            cancelamento. Serviços de internet foram medidos só entre quem tem
            internet, para não confundir o serviço com a falta dela.
          </p>
          <p>
            Ligação não é causa: os dados mostram o que anda junto, sem dizer o
            motivo de cada saída.
          </p>
        </>
      }
    >
      <Quadro
        titulo="Força da relação com o cancelamento"
        descricao="0 é nenhuma relação e 1 é relação total"
        colunas={["Coluna", "Força", "Clientes medidos", "Medida"]}
        linhas={linhas.map((l) => [
          l.nome,
          dec(l.forca),
          num(l.clientes),
          l.medida,
        ])}
      >
        <ChartContainer config={{}} className="aspect-auto h-[34rem] w-full">
          <BarChart
            data={linhas}
            layout="vertical"
            margin={{ right: 40 }}
            accessibilityLayer
          >
            <XAxis type="number" domain={[0, 1]} hide />
            <YAxis
              type="category"
              dataKey="nome"
              width={138}
              axisLine={false}
              tickLine={false}
              interval={0}
            />
            <ChartTooltip
              cursor={{ fill: "var(--muted)" }}
              content={({ active, payload }) => {
                const r = active && payload?.[0]?.payload
                return r ? (
                  <Dica
                    titulo={r.nome}
                    itens={[
                      ["Força", dec(r.forca, 3)],
                      ["Medida", r.medida],
                      ["Clientes", num(r.clientes)],
                    ]}
                  />
                ) : null
              }}
            />
            <Bar
              isAnimationActive={false}
              dataKey="forca"
              fill="var(--chart-3)"
              radius={[0, 4, 4, 0]}
              maxBarSize={16}
            >
              <LabelList
                dataKey="forca"
                position="right"
                formatter={(v) => dec(Number(v))}
                className="fill-foreground tabular-nums"
              />
            </Bar>
          </BarChart>
        </ChartContainer>
      </Quadro>
    </Secao>
  )
}
