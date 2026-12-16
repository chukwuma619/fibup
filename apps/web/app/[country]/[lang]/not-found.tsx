"use client"

import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

import { useLocale } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export default function NotFound() {
  const { dict, href } = useLocale()
  return (
    <main className="mx-auto flex max-w-lg flex-col px-4 py-16">
      <Card>
        <CardHeader>
          <CardTitle>{dict.notFoundTitle}</CardTitle>
          <CardDescription>{dict.notFoundBody}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            render={<Link href={href("/")} />}
            nativeButton={false}
            className="fibup-press rounded-full px-5"
          >
            <ArrowLeftIcon data-icon="inline-start" />
            {dict.backToStore}
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
