import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-lg flex-col px-4 py-16">
      <Card>
        <CardHeader>
          <CardTitle>Product not in this country</CardTitle>
          <CardDescription>
            This brand is not sold in the country you are browsing. Switch
            country from the header, or head back to the storefront.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            render={<Link href="../" />}
            nativeButton={false}
            className="fibup-press rounded-full px-5"
          >
            <ArrowLeftIcon data-icon="inline-start" />
            Back to the store
          </Button>
        </CardContent>
      </Card>
    </main>
  )
}
