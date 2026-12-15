import { ResponsiveChoropleth } from '@nivo/geo'
import type { ComponentProps } from 'react'
import { Box, useTheme } from '@mui/material'
import { AnalyticsTable } from './OwnerAnalyticsCharts'

type Props = {
  // Only approved boundary geometries and region-level counts may be provided. No customer-level coordinates.
  features: ComponentProps<typeof ResponsiveChoropleth>['features']
  regions: { id: string; name: string; value: number }[]
}

export default function RegionalChoropleth({ features, regions }: Props) {
  const theme = useTheme()
  return <>
    <Box className="owner-chart" sx={{ height: 270 }} aria-hidden="true"><ResponsiveChoropleth features={features} data={regions.map(r => ({ id: r.id, value: r.value }))} match="id" label="properties.name" value="value" domain={[0, Math.max(1, ...regions.map(r => r.value))]} colors="YlOrRd" unknownColor={theme.palette.divider} borderWidth={1.5} borderColor={theme.palette.background.paper} projectionType="mercator" projectionScale={165} projectionTranslation={[.5,.5]} margin={{ top: 10, right: 10, bottom: 10, left: 10 }} theme={{ text: { fill: theme.palette.text.primary }, tooltip: { container: { background: theme.palette.background.paper, color: theme.palette.text.primary } } }} /></Box>
    <AnalyticsTable label="Regional customer aggregate" columns={['Region', 'Count']} rows={regions.map(r => [r.name, r.value])} />
  </>
}
