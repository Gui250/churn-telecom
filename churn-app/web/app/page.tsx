import { Suspense } from "react"
import { connection } from "next/server"

import { Explorador } from "@/components/explorador"
import { Modelo } from "@/components/modelo"
import { Secao } from "@/components/quadro"
import { Relacoes } from "@/components/relacoes"
import { Simulador } from "@/components/simulador"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table"
import {
  api,
  buscarSegmento,
  type Cliente,
  type Modelo as DadosModelo,
  type Previsao,
  type Qualidade,
  type Relacao,
} from "@/lib/api"
import { num } from "@/lib/textos"

const CLIENTE: Cliente = {
  tenure: 5,
  contrato: "Month-to-month",
  internet: "Fiber optic",
  pagamento: "Electronic check",
  homem: false,
  idoso: false,
  parceiro: false,
  dependentes: false,
  telefone: true,
  varias_linhas: false,
  seguranca: false,
  backup: false,
  protecao: false,
  suporte: false,
  tv: false,
  filmes: false,
  fatura_digital: true,
}

async function Painel() {
  // A API só existe durante o acesso, não durante a montagem do site
  await connection()
  const [segmento, qualidade, relacoes, modelo, previsao] = await Promise.all([
    buscarSegmento({}),
    api<Qualidade>("qualidade"),
    api<Relacao[]>("relacoes"),
    api<DadosModelo>("modelo"),
    api<Previsao>("prever", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(CLIENTE),
    }),
  ])
  const checagem: [string, string][] = [
    ["Clientes analisados", num(qualidade.clientes)],
    ["Colunas", num(qualidade.colunas)],
    ["Cobranças em branco, preenchidas com 0", num(qualidade.nulos_tratados)],
    ["Clientes repetidos", num(qualidade.ids_repetidos)],
    ["Valores fora da curva", num(qualidade.outliers)],
  ]
  return (
    <>
      <Explorador inicial={segmento} />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-20 px-5 py-20 sm:px-8 lg:gap-28 lg:py-28">
        <Relacoes relacoes={relacoes} />
        <Modelo modelo={modelo} />
        <Simulador clienteInicial={CLIENTE} inicial={previsao} />
        <Secao
          titulo="O que estes dados não dizem"
          texto={
            <p>Os limites valem tanto quanto os achados na hora de decidir.</p>
          }
        >
          <ul className="flex max-w-prose list-disc flex-col gap-2 pl-5">
            <li>
              Não há motivo de saída registrado. O que aparece aqui é
              associação, não causa.
            </li>
            <li>
              Não há datas. Falta testar o modelo com clientes de um período
              mais recente.
            </li>
            <li>
              A moeda das cobranças não é informada, então não há estimativa em
              dinheiro.
            </li>
          </ul>
          <Table>
            <TableBody>
              {checagem.map(([nome, valor]) => (
                <TableRow key={nome}>
                  <TableCell className="whitespace-normal">{nome}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {valor}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="text-sm text-muted-foreground">
            Fonte: WA_Fn-UseC_-Telco-Customer-Churn.csv. As cobranças em branco
            são de clientes com zero mês de casa.
          </p>
        </Secao>
      </div>
    </>
  )
}

function Carregando() {
  return (
    <div role="status" aria-label="Carregando o painel">
      <div className="faixa bg-faixa">
        <div className="mx-auto grid h-[30rem] max-w-6xl content-center gap-5 px-5 sm:px-8">
          <Skeleton className="h-12 max-w-xl opacity-20" />
          <Skeleton className="h-12 max-w-md opacity-20" />
          <Skeleton className="h-8 max-w-sm opacity-20" />
        </div>
      </div>
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <Skeleton className="h-80 w-full" />
      </div>
    </div>
  )
}

export default function Page() {
  return (
    <main>
      <Suspense fallback={<Carregando />}>
        <Painel />
      </Suspense>
    </main>
  )
}
