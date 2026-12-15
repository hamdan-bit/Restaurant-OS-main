import { useState, type ReactNode } from 'react'
import {
  Box,
  Button,
  Card,
  Checkbox,
  FormControlLabel,
  LinearProgress,
  Popover,
  Stack,
  TablePagination,
  Typography,
  useMediaQuery,
} from '@mui/material'
import {
  DataGrid,
  type GridColDef,
  type GridColumnVisibilityModel,
  type GridValidRowModel,
} from '@mui/x-data-grid'
import { ChoiceFilter } from './WorkspaceKit'
import { Columns3 } from 'lucide-react'

interface Props<T extends GridValidRowModel & { id: string }> {
  mobileSort?: { label: string; compare: (a: T, b: T) => number }[]
  title: string
  rows: T[]
  columns: GridColDef<T>[]
  loading: boolean
  hasRecords: boolean
  filters: ReactNode
  clear: () => void
  renderCard: (row: T) => ReactNode
}
export default function RecordGrid<T extends GridValidRowModel & { id: string }>({
  title,
  rows,
  mobileSort,
  columns,
  loading,
  hasRecords,
  filters,
  clear,
  renderCard,
}: Props<T>) {
  const [visibility, setVisibility] = useState<GridColumnVisibilityModel>({})
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const [paging, setPaging] = useState({ page: 0, pageSize: 10 })
  const compact = useMediaQuery('(max-width: 1100px)', { noSsr: true })
  const [sort, setSort] = useState('0')
  const sorted = compact && mobileSort ? [...rows].sort(mobileSort[Number(sort)].compare) : rows
  const { pageSize } = paging
  const page = Math.max(0, Math.min(paging.page, Math.ceil(rows.length / pageSize) - 1))
  const choices = columns.filter((c) => c.hideable !== false)
  const sizes = [5, 10, 25, 50]
  return (
    <Box sx={{ minWidth: 0 }}>
      <Stack direction="row" alignItems="center" gap={1.5} flexWrap="wrap" mb={2}>
        {filters}
        {compact && mobileSort && (
          <ChoiceFilter
            label="Sort by"
            value={sort}
            onChange={(value) => {
              setSort(value)
              setPaging({ page: 0, pageSize })
            }}
            options={mobileSort.map((item, index) => ({ label: item.label, value: String(index) }))}
          />
        )}
        {!compact && (
          <Button
            variant="outlined"
            startIcon={<Columns3 size={16} />}
            onClick={(e) => setAnchor(e.currentTarget)}
            aria-expanded={!!anchor}
          >
            Columns
          </Button>
        )}
        <Popover
          open={!!anchor && !compact}
          anchorEl={anchor}
          onClose={() => setAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <Stack p={2} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider' }}>
            {choices.map((c) => (
              <FormControlLabel
                key={c.field}
                label={c.headerName}
                control={
                  <Checkbox
                    checked={visibility[c.field] !== false}
                    onChange={(_, checked) => setVisibility({ ...visibility, [c.field]: checked })}
                  />
                }
              />
            ))}
          </Stack>
        </Popover>
      </Stack>
      <Box sx={{ position: 'relative' }}>
        {loading && (
          <LinearProgress
            sx={{ position: 'absolute', inset: 'auto 0 4px' }}
            aria-label={'Loading ' + title}
          />
        )}
      </Box>
      {!rows.length ? (
        <Card sx={{ textAlign: 'center', py: 6, px: 2 }}>
          <Typography role="status" fontWeight={650}>
            {loading ? 'Loading records…' : hasRecords ? 'No matching records' : 'No records yet'}
          </Typography>
          {!loading && hasRecords && <Button onClick={clear}>Clear filters</Button>}
        </Card>
      ) : compact ? (
        <Stack spacing={1.5} aria-label={title}>
          {sorted.slice(page * pageSize, (page + 1) * pageSize).map((row) => (
            <Card key={row.id} sx={{ p: 2, overflowWrap: 'anywhere' }}>
              {renderCard(row)}
            </Card>
          ))}
          <TablePagination
            component="div"
            count={rows.length}
            page={page}
            rowsPerPage={pageSize}
            rowsPerPageOptions={sizes}
            labelRowsPerPage="Rows"
            onPageChange={(_, next) => setPaging({ page: next, pageSize })}
            onRowsPerPageChange={(e) => setPaging({ page: 0, pageSize: Number(e.target.value) })}
            sx={{
              '& .MuiToolbar-root': { flexWrap: 'wrap', p: 0 },
              '& .MuiTablePagination-actions': { ml: 0 },
              '& p': { m: 0 },
            }}
          />
        </Stack>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', maxHeight: 660, minWidth: 0 }}>
          <DataGrid
            aria-label={title}
            rows={rows}
            columns={columns}
            columnVisibilityModel={visibility}
            onColumnVisibilityModelChange={setVisibility}
            disableRowSelectionOnClick
            disableColumnFilter
            disableColumnMenu
            rowHeight={60}
            columnHeaderHeight={48}
            paginationModel={{ page, pageSize }}
            onPaginationModelChange={setPaging}
            pageSizeOptions={sizes}
            sx={(theme) => ({
              backgroundColor: 'background.paper',
              borderRadius: 1.4,
              borderColor: 'divider',
              '--DataGrid-containerBackground': theme.palette.background.paper,
              '& .MuiDataGrid-columnHeader': {
                backgroundColor: 'var(--surface-soft)',
                color: 'text.secondary',
              },
              '& .MuiDataGrid-columnHeaderTitle': { fontSize: 13, fontWeight: 650 },
              '& .MuiDataGrid-cell': { borderColor: 'divider' },
              '& .MuiTablePagination-root p': { margin: 0 },
            })}
          />
        </Box>
      )}
    </Box>
  )
}
