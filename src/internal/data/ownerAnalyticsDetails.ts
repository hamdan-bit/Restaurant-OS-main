import { supabase } from '../../lib/supabase'
import type { SampleItem, SamplePayment } from './ownerAnalytics'

type ReadResult<T> = { data: T[] | null; count: number | null; error: { message: string } | null }
type Collection<T> = { rows: T[]; available: true } | { rows: []; available: false }
export type OwnerAnalyticsDetails = {
  items: Collection<SampleItem>
  payments: Collection<SamplePayment>
  categories: Collection<{ id: string; name: string }>
}

const complete = <T,>(result: ReadResult<T>): Collection<T> =>
  !result.error && result.data !== null && result.count === result.data.length
    ? { rows: result.data, available: true }
    : { rows: [], available: false }

export async function readOwnerAnalyticsDetails(restaurantId: string, orderIds: string[], signal: AbortSignal): Promise<OwnerAnalyticsDetails> {
  // The overview's existing snapshot defines the entire scope. No customer or payment-provider identifiers are requested.
  if (orderIds.length === 0) return { items: { rows: [], available: true }, payments: { rows: [], available: true }, categories: { rows: [], available: true } }
  const ids = [...new Set(orderIds)]
  const [items, payments, categories] = await Promise.all([
    supabase.from('order_items').select('order_id,menu_item_id,item_name,quantity,line_total', { count: 'exact' }).eq('restaurant_id', restaurantId).in('order_id', ids).abortSignal(signal),
    supabase.from('payments').select('order_id,method,status', { count: 'exact' }).eq('restaurant_id', restaurantId).in('order_id', ids).abortSignal(signal),
    supabase.from('menu_categories').select('id,name', { count: 'exact' }).eq('restaurant_id', restaurantId).abortSignal(signal),
  ])
  return { items: complete(items), payments: complete(payments), categories: complete(categories) }
}
