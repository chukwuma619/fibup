import Link from "next/link"

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-lg flex-col gap-4 px-4 py-16">
      <h1 className="text-2xl font-semibold">Product not in this country</h1>
      <p className="text-sm text-muted-foreground">
        This brand is not sold in the country you are browsing. Switch country
        from the header, or go back to the store.
      </p>
      <Link href="../" className="text-sm font-medium underline">
        Back to the store
      </Link>
    </main>
  )
}
