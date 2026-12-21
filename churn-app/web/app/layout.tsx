import type { Metadata } from "next"
import { Archivo } from "next/font/google"

import "./globals.css"

// Uma família só: a largura (wdth) separa títulos de texto corrido
const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
  axes: ["wdth"],
})

export const metadata: Metadata = {
  title: "Quem cancela na operadora: análise de churn",
  description:
    "Análise de cancelamento de 7.043 clientes de telecom: onde o churn se concentra, um modelo que ordena o risco e um simulador.",
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" className={archivo.variable}>
      <body className="antialiased">{children}</body>
    </html>
  )
}
