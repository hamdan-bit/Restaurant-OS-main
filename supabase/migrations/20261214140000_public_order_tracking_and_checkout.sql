create or replace function public.get_public_order_status(
  requested_order_id uuid,
  requested_order_reference text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  order_record public.orders%rowtype;
  restaurant_currency text;
  latest_payment public.payments%rowtype;
  order_items_json jsonb;
begin
  if requested_order_id is null or nullif(trim(requested_order_reference), '') is null then
    raise exception 'Order ID and order reference are required';
  end if;

  select o.*
  into order_record
  from public.orders o
  where o.id = requested_order_id
    and upper(trim(o.order_reference)) = upper(trim(requested_order_reference));

  if not found then
    raise exception 'Order not found';
  end if;

  select r.currency
  into restaurant_currency
  from public.restaurants r
  where r.id = order_record.restaurant_id;

  select p.*
  into latest_payment
  from public.payments p
  where p.order_id = order_record.id
  order by p.created_at desc
  limit 1;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'itemName', oi.item_name,
        'quantity', oi.quantity,
        'unitPrice', oi.unit_price,
        'lineTotal', oi.line_total
      )
      order by oi.created_at asc
    ),
    '[]'::jsonb
  )
  into order_items_json
  from public.order_items oi
  where oi.order_id = order_record.id;

  return jsonb_build_object(
    'orderId', order_record.id,
    'orderReference', order_record.order_reference,
    'orderType', order_record.order_type,
    'status', order_record.status,
    'total', order_record.total,
    'currency', coalesce(restaurant_currency, 'UGX'),
    'customerName', order_record.customer_name,
    'notes', order_record.notes,
    'createdAt', order_record.created_at,
    'acceptedAt', order_record.accepted_at,
    'completedAt', order_record.completed_at,
    'updatedAt', order_record.updated_at,
    'paymentStatus', latest_payment.status,
    'paymentMethod', latest_payment.method,
    'items', order_items_json
  );
end;
$$;

revoke all on function public.get_public_order_status(uuid, text) from public;
grant execute on function public.get_public_order_status(uuid, text) to anon, authenticated;
