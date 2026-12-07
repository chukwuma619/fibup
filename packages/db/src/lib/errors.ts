export class OrderConflict extends Error {
  constructor(message: string) {
    super(message)
    this.name = "OrderConflict"
  }
}
