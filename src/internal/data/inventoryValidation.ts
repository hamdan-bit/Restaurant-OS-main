export function pricePrecision(currency: string): number {
  try { return Math.min(2, new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2) }
  catch { return 2 }
}
export function validCataloguePrice(value: unknown, currency: string): boolean {
  if (typeof value !== 'string' && typeof value !== 'number') return false
  const raw=String(value).trim(), amount=Number(raw)
  return /^\d+(?:\.\d+)?$/.test(raw) && Number.isFinite(amount) && amount>=0 && amount<=9999999999.99 && (raw.split('.')[1]?.length??0)<=pricePrecision(currency)
}
export function validTableCapacity(value: unknown): boolean {
  const raw=String(value).trim()
  return /^\d+$/.test(raw)&&Number.isSafeInteger(Number(raw))&&Number(raw)>0&&Number(raw)<=2147483647
}
export function qrPayload(origin:string,slug:string,token:string,tableId:string|null,seatId:string|null) {
  const url=new URL('/r/'+encodeURIComponent(slug),origin)
  url.searchParams.set('qrToken',token);url.searchParams.set('tableId',tableId??'');url.searchParams.set('seatId',seatId??'')
  return url.toString()
}
