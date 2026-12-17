import type { ReactNode } from 'react'
import { Box, Card, Typography, useTheme } from '@mui/material'
import type { Theme } from '@mui/material/styles'
import { ResponsiveLine } from '@nivo/line'
import { ResponsiveBar } from '@nivo/bar'
import { ResponsivePie } from '@nivo/pie'
import type { DayRange, NamedValue } from '../data/ownerAnalytics'

export function formatMoney(value: number, currency: string) {
  try { return new Intl.NumberFormat('en-UG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value) }
  catch { return `${currency} ${new Intl.NumberFormat('en-UG', { maximumFractionDigits: 2 }).format(value)}` }
}

function chartTheme(theme: Theme) {
  return {
    text: { fontFamily: theme.typography.fontFamily, fontSize: 11, fill: theme.palette.text.primary },
    axis: { ticks: { text: { fill: theme.palette.text.secondary, fontSize: 11 }, line: { stroke: theme.palette.divider } }, legend: { text: { fill: theme.palette.text.secondary, fontSize: 11 } } },
    grid: { line: { stroke: theme.palette.divider, strokeDasharray: '3 4' } },
    tooltip: { container: { color: theme.palette.text.primary, background: theme.palette.background.paper, border: `1px solid ${theme.palette.divider}`, borderRadius: 8, fontSize: 12 } },
  }
}
const compact = (n: number) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
const shortDay = (day: string) => day.slice(5)
const truncate = (label: string) => label.length > 15 ? label.slice(0, 14) + '…' : label

export function AnalyticsPanel({ title, description, children, wide = false }: { title: string; description?: string; children: ReactNode; wide?: boolean }) {
  return <Card component="section" className={`owner-analytics-panel${wide ? ' owner-analytics-wide' : ''}`} sx={{ p: { xs: 2, md: 2.5 }, minWidth: 0, bgcolor: 'background.paper' }}>
    <Typography component="h2" variant="h2" sx={{ fontSize: { xs: 19, md: 21 }, mb: .5 }}>{title}</Typography>
    {description && <Typography color="text.secondary" variant="body2" sx={{ mb: 1.5, lineHeight: 1.5 }}>{description}</Typography>}
    {children}
  </Card>
}

export function AnalyticsEmpty({ children }: { children: ReactNode }) {
  return <Box role="status" sx={{ minHeight: 110, display: 'grid', placeItems: 'center', textAlign: 'center', color: 'text.secondary', bgcolor: 'background.default', border: '1px dashed', borderColor: 'divider', borderRadius: 2, p: 2 }}>{children}</Box>
}

export function AnalyticsTable({ columns, rows, label }: { columns: string[]; rows: Array<Array<string | number>>; label: string }) {
  return <details className="owner-chart-table"><summary>View data table</summary><div className="owner-chart-table-scroll" tabIndex={0} role="region" aria-label={label + ' data table'}><table><caption className="owner-sr-only">{label}</caption><thead><tr>{columns.map(c => <th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index}>{row.map((cell, i) => i === 0 ? <th key={i} scope="row">{cell}</th> : <td key={i}>{cell}</td>)}</tr>)}</tbody></table></div></details>
}

export function RevenueLine({ days, range, currency }: { days: Array<{ day: string; gross: number; orders: number; missing: number }>; range: DayRange; currency: string }) {
  const theme = useTheme()
  const map = new Map(days.map((day) => [day.day, day]))
  const data: Array<{ x: string; y: number | null }> = []
  for (let time = Date.parse(range.start + 'T00:00:00Z'); time <= Date.parse(range.end + 'T00:00:00Z'); time += 86_400_000) {
    const day = new Date(time).toISOString().slice(0, 10), row = map.get(day)
    data.push({ x: day, y: row && !row.missing ? row.gross : null })
  }
  if (!days.length || !data.some((row) => row.y !== null)) return <AnalyticsEmpty>No complete order values in this selected sample.</AnalyticsEmpty>
  const tickValues = data.filter((_, i) => i % Math.max(1, Math.ceil(data.length / 5)) === 0 || i === data.length - 1).map(d => d.x)
  return <>
    <Box className="owner-chart owner-line-chart" aria-hidden="true">
      <ResponsiveLine data={[{ id: 'Gross order value', data }]} margin={{ top: 18, right: 20, bottom: 48, left: 62 }} xScale={{ type: 'point' }} yScale={{ type: 'linear', min: 0, max: 'auto', stacked: false }} axisBottom={{ tickValues, format: shortDay, tickSize: 0, tickPadding: 8, legend: 'Business date', legendOffset: 36 }} axisLeft={{ tickValues: 4, format: (v) => compact(Number(v)), tickSize: 0, tickPadding: 6, legend: currency, legendOffset: -52 }} theme={chartTheme(theme)} colors={[theme.palette.primary.main]} lineWidth={3} pointSize={7} pointBorderWidth={2} pointBorderColor={theme.palette.background.paper} animate={false} useMesh enableGridX={false} yFormat={(v) => formatMoney(Number(v), currency)} />
    </Box>
    <AnalyticsTable label="Daily gross order value" columns={['Business date', 'Orders', 'Gross order value']} rows={days.map(d => [d.day, d.orders, d.missing ? 'Unavailable (incomplete value)' : formatMoney(d.gross, currency)])} />
  </>
}

export function CategoryBars({ rows, currency }: { rows: NamedValue[]; currency: string }) {
  const theme = useTheme()
  if (!rows.length) return <AnalyticsEmpty>No qualifying menu line records in this sample.</AnalyticsEmpty>
  const top = rows.slice(0, 7)
  const displayed = rows.length > 7 ? [...top, { label: 'Other categories', value: rows.slice(7).reduce((s, r) => s + r.value, 0) }] : top
  return <>
    <Box className="owner-chart owner-bar-chart" aria-hidden="true" sx={{ height: Math.max(220, displayed.length * 34 + 65) }}>
      <ResponsiveBar data={displayed} keys={['value']} indexBy="label" layout="horizontal" margin={{ top: 8, right: 18, bottom: 44, left: 112 }} padding={.35} valueScale={{ type: 'linear' }} indexScale={{ type: 'band', round: true }} axisTop={null} axisRight={null} axisLeft={{ format: truncate, tickSize: 0, tickPadding: 7 }} axisBottom={{ tickValues: 3, format: v => compact(Number(v)), legend: currency, legendOffset: 34, legendPosition: 'middle', tickSize: 0 }} colors={[theme.palette.primary.main]} borderRadius={4} enableLabel={false} enableGridY={false} enableGridX theme={chartTheme(theme)} animate={false} valueFormat={(v) => formatMoney(Number(v), currency)} />
    </Box>
    <AnalyticsTable label="Menu line value by current category" columns={['Category', 'Line value']} rows={rows.map(r => [r.label, formatMoney(r.value, currency)])} />
  </>
}

export function PaymentDonut({ rows }: { rows: NamedValue[] }) {
  const theme = useTheme()
  if (!rows.length) return <AnalyticsEmpty>No qualifying orders in this selected sample.</AnalyticsEmpty>
  const colors = [theme.palette.primary.main, theme.palette.success.main, theme.palette.info.main, theme.palette.warning.main, theme.palette.error.main, theme.palette.text.secondary, '#8976a8']
  return <>
    <Box className="owner-chart owner-donut-chart" aria-hidden="true"><ResponsivePie data={rows.map(r => ({ id: r.label, label: r.label, value: r.value }))} margin={{ top: 12, right: 15, bottom: 12, left: 15 }} colors={colors} innerRadius={.66} padAngle={1} cornerRadius={3} activeOuterRadiusOffset={5} enableArcLinkLabels={false} enableArcLabels={false} theme={chartTheme(theme)} animate={false} /></Box>
    <ul className="owner-chart-legend" aria-label="Payment method distribution">{rows.map((r, i) => <li key={r.label}><span className="owner-legend-swatch" style={{ backgroundColor: colors[i % colors.length] }} aria-hidden="true" /><span>{r.label}</span><strong>{r.value}</strong></li>)}</ul>
    <AnalyticsTable label="Orders by confirmed payment record method" columns={['Payment record method', 'Orders']} rows={rows.map(r => [r.label, r.value])} />
  </>
}
