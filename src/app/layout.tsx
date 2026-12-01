import type { Metadata } from "next"
import { Fredoka, Geist_Mono } from "next/font/google"
import "./globals.css"

const purinSans = Fredoka({
  variable: "--font-purin",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: "콩순이톡",
  description: "콩순이와 함께하는 Gemini 채팅",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${purinSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        {children}
      </body>
    </html>
  )
}
