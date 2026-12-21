"use client"

import { useRef, useState } from "react"

import { Secao } from "@/components/quadro"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { api, type Cliente, type Previsao } from "@/lib/api"
import { COLUNAS, pct } from "@/lib/textos"
import { cn } from "@/lib/utils"

const ESCOLHAS: {
  campo: "contrato" | "internet" | "pagamento"
  nome: string
  itens: [string, string][]
}[] = [
  {
    campo: "contrato",
    nome: "Contrato",
    itens: [
      ["Month-to-month", "Mensal"],
      ["One year", "Um ano"],
      ["Two year", "Dois anos"],
    ],
  },
  {
    campo: "internet",
    nome: "Internet",
    itens: [
      ["Fiber optic", "Fibra"],
      ["DSL", "DSL"],
      ["No", "Sem internet"],
    ],
  },
  {
    campo: "pagamento",
    nome: "Pagamento",
    itens: [
      ["Electronic check", "Cheque eletrônico"],
      ["Mailed check", "Cheque pelo correio"],
      ["Bank transfer (automatic)", "Débito automático"],
      ["Credit card (automatic)", "Cartão automático"],
    ],
  },
]
type Chave = {
  [K in keyof Cliente]: Cliente[K] extends boolean ? K : never
}[keyof Cliente]
const ADICIONAIS: [Chave, string][] = [
  ["seguranca", "Segurança online"],
  ["suporte", "Suporte técnico"],
  ["backup", "Backup online"],
  ["protecao", "Proteção do aparelho"],
  ["tv", "Streaming de TV"],
  ["filmes", "Streaming de filmes"],
]
const PERFIL: [Chave, string][] = [
  ["telefone", "Telefone"],
  ["varias_linhas", "Várias linhas"],
  ["fatura_digital", "Fatura digital"],
  ["parceiro", "Tem parceiro(a)"],
  ["dependentes", "Tem dependentes"],
  ["idoso", "Idoso"],
  ["homem", "Homem"],
]

export function Simulador({
  clienteInicial,
  inicial,
}: {
  clienteInicial: Cliente
  inicial: Previsao
}) {
  const [cliente, setCliente] = useState(clienteInicial)
  const [previsao, setPrevisao] = useState(inicial)
  const [erro, setErro] = useState(false)
  const pedido = useRef<AbortController>(null)
  const espera = useRef<ReturnType<typeof setTimeout>>(null)

  function mudar(parte: Partial<Cliente>) {
    const novo = { ...cliente, ...parte }
    // Sem internet não há adicionais, e sem telefone não há várias linhas
    if (novo.internet === "No") for (const [c] of ADICIONAIS) novo[c] = false
    if (!novo.telefone) novo.varias_linhas = false
    setCliente(novo)
    if (espera.current) clearTimeout(espera.current)
    pedido.current?.abort()
    const atual = (pedido.current = new AbortController())
    espera.current = setTimeout(async () => {
      try {
        const r = await api<Previsao>("prever", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(novo),
          signal: atual.signal,
        })
        setPrevisao(r)
        setErro(false)
      } catch {
        if (!atual.signal.aborted) setErro(true)
      }
    }, 150)
  }

  const chaves = (itens: [Chave, string][]) => (
    <FieldGroup className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {itens.map(([campo, nome]) => {
        const desligado =
          (cliente.internet === "No" &&
            ADICIONAIS.some(([c]) => c === campo)) ||
          (campo === "varias_linhas" && !cliente.telefone)
        return (
          <Field
            key={campo}
            orientation="horizontal"
            data-disabled={desligado || undefined}
          >
            <Switch
              id={campo}
              checked={cliente[campo]}
              disabled={desligado}
              onCheckedChange={(v) => mudar({ [campo]: v })}
            />
            <FieldLabel htmlFor={campo}>{nome}</FieldLabel>
          </Field>
        )
      })}
    </FieldGroup>
  )

  const maior = Math.max(
    ...previsao.fatores.map((f) => Math.abs(f.efeito)),
    0.01
  )
  const risco = previsao.probabilidade * 100
  const corte = previsao.corte * 100

  return (
    <Secao
      titulo="Simule um cliente"
      texto={
        <>
          <p>
            Monte um perfil e veja o risco que o modelo calcula e o que mais
            pesou no resultado.
          </p>
          <p>
            O simulador compara perfis. Ele não prova que mudar o contrato de
            alguém evitaria a saída: para saber isso, seria preciso um teste com
            clientes reais.
          </p>
        </>
      }
    >
      <Card>
        <CardHeader>
          <CardTitle>Perfil do cliente</CardTitle>
          <CardDescription>
            O risco é recalculado a cada mudança
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-8 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <FieldGroup>
            <Field>
              <FieldLabel id="tempo-nome">
                Tempo de casa: {cliente.tenure}{" "}
                {cliente.tenure === 1 ? "mês" : "meses"}
              </FieldLabel>
              <Slider
                min={0}
                max={72}
                value={[cliente.tenure]}
                onValueChange={([v]) => mudar({ tenure: v })}
                aria-labelledby="tempo-nome"
              />
            </Field>
            {ESCOLHAS.map(({ campo, nome, itens }) => (
              <Field key={campo}>
                <FieldLabel id={`${campo}-nome`}>{nome}</FieldLabel>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  className="flex-wrap"
                  value={cliente[campo]}
                  onValueChange={(v) => v && mudar({ [campo]: v })}
                  aria-labelledby={`${campo}-nome`}
                >
                  {itens.map(([valor, texto]) => (
                    <ToggleGroupItem key={valor} value={valor}>
                      {texto}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </Field>
            ))}
            <FieldSet>
              <FieldLegend variant="label">Serviços de internet</FieldLegend>
              {chaves(ADICIONAIS)}
            </FieldSet>
            <FieldSet>
              <FieldLegend variant="label">Telefone e perfil</FieldLegend>
              {chaves(PERFIL)}
            </FieldSet>
          </FieldGroup>

          <div
            className="order-first flex flex-col gap-6 md:order-none md:border-l md:pl-8"
            aria-live="polite"
          >
            {erro && (
              <Alert variant="destructive">
                <AlertTitle>O risco não foi recalculado</AlertTitle>
                <AlertDescription className="flex flex-col items-start gap-2">
                  O valor abaixo é do perfil anterior.
                  <Button variant="outline" size="sm" onClick={() => mudar({})}>
                    Tentar de novo
                  </Button>
                </AlertDescription>
              </Alert>
            )}
            <div className="flex flex-col gap-2">
              <p className="text-muted-foreground">Risco de cancelar</p>
              <p className="text-5xl font-semibold tabular-nums">
                {pct(risco, 0)}
              </p>
              <Badge variant={previsao.em_risco ? "default" : "secondary"}>
                {previsao.em_risco
                  ? "Seria marcado para contato"
                  : "Abaixo do corte"}
              </Badge>
            </div>
            <div className="flex flex-col gap-2">
              <div className="relative h-3 rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-cancelou transition-[width]"
                  style={{ width: `${risco}%` }}
                />
                <div
                  className="absolute -inset-y-1 w-0.5 bg-foreground"
                  style={{ left: `${corte}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                O traço marca o corte de {pct(corte, 0)}
              </p>
            </div>
            <div className="flex flex-col gap-3">
              <p className="font-medium">O que mais pesou</p>
              <ul className="flex flex-col gap-3">
                {previsao.fatores.map((f) => (
                  <li key={f.variavel} className="flex flex-col gap-1">
                    <span className="flex justify-between gap-2">
                      {COLUNAS[f.variavel] ?? f.variavel}
                      <span className="text-muted-foreground">
                        {f.efeito > 0 ? "aumenta" : "reduz"}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "h-1.5 rounded-full transition-[width]",
                        f.efeito > 0 ? "bg-cancelou" : "bg-ficou"
                      )}
                      style={{
                        width: `${(Math.abs(f.efeito) / maior) * 100}%`,
                      }}
                    />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </CardContent>
        <CardFooter className="text-muted-foreground">
          Os pesos comparam este perfil com o cliente médio usado no treino do
          modelo.
        </CardFooter>
      </Card>
    </Secao>
  )
}
