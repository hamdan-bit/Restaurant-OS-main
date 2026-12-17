import { useState, type ReactNode } from 'react'
import { Box, Button, Card, Divider, Stack, Typography } from '@mui/material'
import type { GridColDef } from '@mui/x-data-grid'
import { Download, Printer, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import RecordGrid from '../components/RecordGrid'
import { ActionButton } from '../components/ActionButton'
import { ChoiceFilter, PageHeader, SearchFilter, StatusChip } from '../components/WorkspaceKit'
import { csvCell, moneyText } from '../data/financeSnapshot'
import type { PlatformConsoleData } from '../../lib/data-services'

export type SceneProps={data:PlatformConsoleData;refreshing:boolean;stale:boolean;onRefresh:()=>void;onSaved:()=>Promise<void>}
export function titleCase(value:string) {return value.replaceAll('_',' ').toLowerCase().replace(/^\w/,letter=>letter.toUpperCase())}
export function dateText(value:string|null|undefined,withTime=false) {
  if(!value)return 'Not supplied'
  const date=new Date(value);return Number.isFinite(date.getTime())?new Intl.DateTimeFormat('en-UG',{dateStyle:'medium',...(withTime?{timeStyle:'short' as const}:{})}).format(date):'Not supplied'
}
export function currencyText(value:number|null,currency='UGX') {return currency==='Currency unavailable'?'Unavailable (currency missing)':moneyText(value,currency)}
export function Badge({status}:{status:string}) {
  const s=status.toUpperCase()
  const color=['APPROVED','ACTIVE','PAID','CONFIRMED','TRIAL','CONNECTED'].includes(s)?'success':['REJECTED','SUSPENDED','OVERDUE','FAILED','CLOSED','ERROR'].includes(s)?'error':['PENDING','PENDING_SETUP','PENDING_APPROVAL','PENDING_VERIFICATION','MORE_INFORMATION_REQUIRED','OPEN','PAST_DUE','GRACE_PERIOD'].includes(s)?'warning':'default'
  return <StatusChip color={color} label={titleCase(status)}/>
}
export function PlatformHeader({title,description,refreshing,onRefresh,actions}:{title:string;description?:string;refreshing?:boolean;onRefresh?:()=>void;actions?:ReactNode}){
  return <PageHeader title={title} subtitle={description} actions={<Stack direction="row" gap={1} flexWrap="wrap">{actions}{onRefresh&&<ActionButton variant="outlined" loading={refreshing} startIcon={<RefreshCw size={16}/>} onClick={onRefresh}>Refresh</ActionButton>}</Stack>}/>
}
export function Panel({title,children,to}:{title:string;children:ReactNode;to?:string}) {
  return <Card component="section" sx={{p:{xs:2,md:2.5},minWidth:0}}><Stack gap={1.5}><Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}><Typography component="h2" variant="h2">{title}</Typography>{to&&<Button component={Link} to={to} size="small">View all</Button>}</Stack>{children}</Stack></Card>
}
export function Metrics({entries}:{entries:Array<{label:string;value:ReactNode;note?:string}>}){
  return <Box sx={{display:'grid',gap:1.5,gridTemplateColumns:{xs:'minmax(0,1fr)',sm:'repeat(2,minmax(0,1fr))', xl:'repeat(4,minmax(0,1fr))'}}}>{entries.map(e=><Card key={e.label} data-platform-stat={e.label} sx={{p:2,minWidth:0}}><Typography variant="body2" color="text.secondary">{e.label}</Typography><Typography component="div" sx={{fontSize:{xs:22,md:26},fontWeight:750,fontVariantNumeric:'tabular-nums',my:.5,overflowWrap:'anywhere'}}>{e.value}</Typography>{e.note&&<Typography variant="body2" color="text.secondary">{e.note}</Typography>}</Card>)}</Box>
}
export function Fields({fields}:{fields:Array<[string,ReactNode]>}) {
  return <Stack component="dl" gap={1.25} divider={<Divider/>} sx={{m:0,minWidth:0}}>{fields.map(([label,value])=><Box key={label} sx={{display:'grid',gridTemplateColumns:{xs:'minmax(0,1fr)',sm:'minmax(0,1fr) minmax(0,1.3fr)'},gap:.5,minWidth:0}}><Typography component="dt" color="text.secondary" variant="body2">{label}</Typography><Typography component="dd" variant="body2" sx={{m:0,fontWeight:650,overflowWrap:'anywhere',minWidth:0}}>{value}</Typography></Box>)}</Stack>
}
export function CardRecord({title,status,fields,action}:{title:string;status?:string;fields:Array<[string,ReactNode]>;action?:ReactNode}){
  return <Stack gap={1.5}><Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={1} flexWrap="wrap"><Typography component="h3" fontWeight={750} sx={{overflowWrap:'anywhere',minWidth:0}}>{title}</Typography>{status&&<Badge status={status}/>}</Stack><Fields fields={fields}/>{action}</Stack>
}
export function PlainText({value}:{value:string}){return <Typography component="span" variant="body2" title={value} sx={{width:'100%',minWidth:0,whiteSpace:'normal',overflowWrap:'anywhere',lineHeight:1.3}}>{value}</Typography>}

export type RowBase={id:string}
export function SearchGrid<T extends RowBase>({title,rows,columns,searchLabel,searchText,filter,filterLabel='Status',status,renderCard,loading=false,onVisible}:{title:string;rows:T[];columns:GridColDef<T>[];searchLabel:string;searchText:(row:T)=>string;filter?:Array<{value:string;label:string}>;filterLabel?:string;status?:(row:T,value:string)=>boolean;renderCard:(row:T)=>ReactNode;loading?:boolean;onVisible?:(rows:T[])=>ReactNode}){
  const [query,setQuery]=useState('')
  const [choice,setChoice]=useState('ALL')
  const visible=rows.filter(r=>searchText(r).toLowerCase().includes(query.trim().toLowerCase())&&(choice==='ALL'||!status||status(r,choice)))
  return <Stack gap={1.5} sx={{minWidth:0}}>{onVisible?.(visible)}<RecordGrid<T> title={title} rows={visible} columns={columns} hasRecords={rows.length>0} loading={loading} clear={()=>{setQuery('');setChoice('ALL')}} filters={<><SearchFilter label={searchLabel} value={query} onChange={setQuery}/>{filter&&<ChoiceFilter label={filterLabel} value={choice} onChange={setChoice} options={[{value:'ALL',label:'All'},...filter]}/>}</>} renderCard={renderCard}/></Stack>
}
export function statusOptions(values:string[]){return [...new Set(values)].sort().map(value=>({value,label:titleCase(value)}))}
export function Empty({children}:{children:ReactNode}){return <Typography role="status" color="text.secondary" sx={{p:2,textAlign:'center'}}>{children}</Typography>}
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
) {
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((row) => row.map(csvCell).join(',')),
  ]
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

function escapeHtml(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value)
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function exportPrintablePdf(
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
) {
  const popup = window.open('', '_blank', 'width=960,height=720')
  if (!popup) return
  const headCells = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')
  const bodyRows = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('')
  popup.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)} — FairPrice Platform</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #17231f; margin: 32px; }
    h1 { margin: 0 0 4px; font-size: 20px; }
    p { margin: 0 0 18px; color: #566860; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #d5e0d8; padding: 8px 10px; text-align: left; }
    th { background: #f4f8f4; font-weight: 700; text-transform: uppercase; font-size: 10px; }
    @media print { body { margin: 16px; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(subtitle)} · Exported ${escapeHtml(new Date().toLocaleString())}</p>
  <table>
    <thead><tr>${headCells}</tr></thead>
    <tbody>${bodyRows || `<tr><td colspan="${headers.length}">No records to export.</td></tr>`}</tbody>
  </table>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`)
  popup.document.close()
}


export function ExportActions({filename,title,subtitle,headers,rows}:{filename:string;title:string;subtitle:string;headers:string[];rows:Array<Array<string|number|null|undefined>>}){
  return <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center"><Button variant="outlined" startIcon={<Download size={16}/>} onClick={()=>downloadCsv(filename,headers,rows)}>Export CSV</Button><Button variant="outlined" startIcon={<Printer size={16}/>} onClick={()=>exportPrintablePdf(title,subtitle,headers,rows)}>Export PDF</Button><Typography variant="body2" color="text.secondary">{rows.length} record{rows.length===1?'':'s'} included</Typography></Stack>
}
