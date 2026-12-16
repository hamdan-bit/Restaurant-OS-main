import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Alert, Box, Button, Card, Chip, FormControlLabel, MenuItem as SelectItem, Stack, Switch, TextField, Typography, useMediaQuery } from '@mui/material'
import { DataGrid, GridRowModes, GridRowEditStopReasons, type GridColDef, type GridRowModesModel } from '@mui/x-data-grid'
import { Form, Formik, useFormikContext, type FormikValues } from 'formik'
import * as yup from 'yup'
import { ImageOff, LayoutGrid, List, Plus, QrCode, Armchair } from 'lucide-react'
import { Link } from 'react-router-dom'
import QRCode from 'qrcode'
import { ActionButton } from '../components/ActionButton'
import { DetailDrawer, ConfirmDialog } from '../components/WorkspaceOverlays'
import { AvailabilityField, InputField, OptionField } from '../components/FormFields'
import { DIETARY_TAG_OPTIONS, createQrCode, revokeQrCode, saveMenuCategory, saveMenuItem, saveRestaurantTable, saveSeat, type MenuModifierGroup, type OwnerWorkspaceData } from '../../lib/data-services'
import { pricePrecision, validCataloguePrice, validTableCapacity, qrPayload } from '../data/inventoryValidation'
import './OwnerInventory.css'

type Item=OwnerWorkspaceData['menuItems'][number]
type Category=OwnerWorkspaceData['categories'][number]
type DiningTable=OwnerWorkspaceData['tables'][number]
type Seat=OwnerWorkspaceData['seats'][number]
type Qr=OwnerWorkspaceData['qrCodes'][number]
type Props={data:OwnerWorkspaceData;onSaved:(message?:string)=>void}
const message=(error:unknown)=>error instanceof Error?error.message:'Unable to save. Try again.'
const nameSchema=yup.string().trim().required('Enter a name.')
const priceSchema=(currency:string)=>yup.string().required('Enter a price.').test('price','Enter a non-negative price with at most '+pricePrecision(currency)+' decimal places.',v=>validCataloguePrice(v,currency))
const boolSchema=yup.boolean().strict().required('Select a status.')
const format=(v:number,currency:string)=>{try{return new Intl.NumberFormat(undefined,{style:'currency',currency,maximumFractionDigits:pricePrecision(currency)}).format(v)}catch{return currency+' '+v}}
const options=(rows:Category[]|DiningTable[])=>rows.map(r=>({value:r.id,label:r.name}))

function FocusedForm<T extends FormikValues>({title,initial,schema,save,close,children,dirtyExtra=false}:{
  title:string;initial:T;schema:yup.AnyObjectSchema;save:(v:T)=>Promise<void>;close:()=>void;children:ReactNode;dirtyExtra?:boolean
}) {
  const [discard,setDiscard]=useState(false),pending=useRef(false)
  return <Formik initialValues={initial} validationSchema={schema} onSubmit={async(values,helpers)=>{
    if(pending.current)return
    pending.current=true;helpers.setStatus(undefined)
    try{await save(values);close()}catch(e){helpers.setStatus(message(e))}finally{pending.current=false}
  }}>{({dirty,isSubmitting,status})=>{
    const cancel=()=>dirty||dirtyExtra?setDiscard(true):close()
    return <DetailDrawer title={title} open busy={isSubmitting} onClose={cancel}><Form noValidate aria-busy={isSubmitting}>
      <Stack component="fieldset" disabled={isSubmitting} gap={2} sx={{m:0,p:0,border:0,minWidth:0}}>
        {children}{status&&<Alert severity="error">{status}</Alert>}
        <Stack direction="row" gap={1} flexWrap="wrap"><ActionButton type="submit" loading={isSubmitting} disabled={isSubmitting}>Save changes</ActionButton><ActionButton variant="outlined" disabled={isSubmitting} onClick={cancel}>Cancel</ActionButton></Stack>
      </Stack></Form><ConfirmDialog open={discard} title="Discard changes?" message="Your edits have not been saved." confirmLabel="Discard changes" onConfirm={close} onCancel={()=>setDiscard(false)}/></DetailDrawer>
  }}</Formik>
}
function Thumbnail({item}:{item:Item}){
  const [failed,setFailed]=useState<string|null>(null)
  return <Box className="inventory-thumb" sx={{bgcolor:'background.default',color:'text.secondary'}}>{item.image_url&&failed!==item.image_url?<img src={item.image_url} alt="" loading="lazy" onError={()=>setFailed(item.image_url)}/>:<ImageOff size={22} aria-label="No menu image"/>}</Box>
}
function Empty({children}:{children:ReactNode}){return <Card sx={{p:4,textAlign:'center',color:'text.secondary'}}><Typography role="status">{children}</Typography></Card>}
function Status({active,yes='Active',no='Inactive'}:{active:boolean;yes?:string;no?:string}){return <Chip size="small" label={active?yes:no} color={active?'success':'default'} variant="outlined"/>}
type ItemValues={name:string;category:string;price:string;description:string;available:boolean;published:boolean;dietary:string[];groups:MenuModifierGroup[];happyPrice:string;happyStart:string;happyEnd:string}
function ItemFields({data,currency,imageFile,setImageFile,item}:{data:OwnerWorkspaceData;currency:string;imageFile:File|undefined;setImageFile:(f:File|undefined)=>void;item?:Item}){
  const {values,setFieldValue}=useFormikContext<ItemValues>()
  const setGroups=(groups:MenuModifierGroup[])=>void setFieldValue('groups',groups)
  const update=(id:string,patch:Partial<MenuModifierGroup>)=>setGroups(values.groups.map(g=>g.id===id?{...g,...patch}:g))
  return <>
    <InputField name="name" label="Item name" required/><OptionField name="category" label="Category" options={options(data.categories)} required searchable/><InputField name="price" label="Price" kind="money" currency={currency} required/>
    <TextField fullWidth multiline minRows={2} label="Description" value={values.description} onChange={e=>void setFieldValue('description',e.target.value)}/>
    <Stack direction="row" flexWrap="wrap" gap={1}><AvailabilityField name="available" label="Available to order"/><AvailabilityField name="published" label="Published"/></Stack>
    <Stack gap={.75}><Typography fontWeight={650}>Menu image</Typography>{item&&<Thumbnail item={item}/>}<input aria-label="Menu image" accept="image/*" type="file" onChange={e=>setImageFile(e.target.files?.[0])}/><Typography variant="caption" color="text.secondary">{imageFile?.name??'Select a file only to replace the existing image.'}</Typography></Stack>
    <Typography variant="h3" sx={{fontSize:16}}>Happy hour</Typography><InputField name="happyPrice" label="Happy-hour price" kind="money" currency={currency}/>
    <Stack direction="row" flexWrap="wrap" gap={1}><TextField type="time" label="Start time" value={values.happyStart} onChange={e=>void setFieldValue('happyStart',e.target.value)} slotProps={{inputLabel:{shrink:true}}}/><TextField type="time" label="End time" value={values.happyEnd} onChange={e=>void setFieldValue('happyEnd',e.target.value)} slotProps={{inputLabel:{shrink:true}}}/></Stack>
    <Typography variant="h3" sx={{fontSize:16}}>Dietary badges</Typography><Stack direction="row" flexWrap="wrap" gap={1}>{DIETARY_TAG_OPTIONS.map(tag=><Chip key={tag.id} label={tag.label} clickable aria-pressed={values.dietary.includes(tag.id)} variant={values.dietary.includes(tag.id)?'filled':'outlined'} color={values.dietary.includes(tag.id)?'primary':'default'} onClick={()=>void setFieldValue('dietary',values.dietary.includes(tag.id)?values.dietary.filter(t=>t!==tag.id):[...values.dietary,tag.id])}/>)}</Stack>
    <Stack direction="row" justifyContent="space-between" alignItems="center"><Typography variant="h3" sx={{fontSize:16}}>Modifiers &amp; add-ons</Typography><Button variant="outlined" onClick={()=>setGroups([...values.groups,{id:crypto.randomUUID(),name:'',required:false,maxSelect:1,options:[{id:crypto.randomUUID(),name:'',priceDelta:0}]}])}>Add group</Button></Stack>
    {values.groups.map((g,i)=><Card key={g.id} sx={{p:1.5}}><Stack gap={1.5}>
      <TextField label={'Group '+(i+1)+' name'} value={g.name} onChange={e=>update(g.id,{name:e.target.value})}/>
      <TextField select label="Choice limit" value={g.maxSelect===1?'single':'multi'} onChange={e=>update(g.id,{maxSelect:e.target.value==='single'?1:5})}><SelectItem value="single">Single choice</SelectItem><SelectItem value="multi">Multi-select</SelectItem></TextField>
      <FormControlLabel label="Required" control={<Switch checked={g.required} onChange={(_,checked)=>update(g.id,{required:checked})}/>}/>
      {g.options.map((o,j)=><Stack key={o.id} gap={1}><TextField label={'Option '+(j+1)+' name'} value={o.name} onChange={e=>update(g.id,{options:g.options.map(x=>x.id===o.id?{...x,name:e.target.value}:x)})}/><TextField type="number" label={'Option '+(j+1)+' price delta'} value={o.priceDelta} slotProps={{htmlInput:{min:0,step:.01}}} onChange={e=>update(g.id,{options:g.options.map(x=>x.id===o.id?{...x,priceDelta:Number(e.target.value)}:x)})}/><Button color="error" onClick={()=>update(g.id,{options:g.options.filter(x=>x.id!==o.id)})}>Remove option {j+1}</Button></Stack>)}
      <Stack direction="row" flexWrap="wrap" gap={1}><Button onClick={()=>update(g.id,{options:[...g.options,{id:crypto.randomUUID(),name:'',priceDelta:0}]})}>Add option</Button><Button color="error" onClick={()=>setGroups(values.groups.filter(x=>x.id!==g.id))}>Remove group</Button></Stack>
    </Stack></Card>)}
  </>
}
function ItemEditor({data,onSaved,currency,item,close}:Props&{currency:string;item?:Item;close:()=>void}){
  const [imageFile,setImageFile]=useState<File>(); const imageSaveFailed=useRef(false)
  const initial:ItemValues={name:item?.name??'',category:item?.category_id??data.categories[0]?.id??'',price:item?String(item.price):'',description:item?.description??'',available:item?.is_available??true,published:item?.is_published??false,dietary:item?.dietary_tags??[],groups:Array.isArray(item?.modifier_groups)?item.modifier_groups as unknown as MenuModifierGroup[]:[],happyPrice:item?.happy_hour_price==null?'':String(item.happy_hour_price),happyStart:item?.happy_hour_start?.slice(0,5)??'',happyEnd:item?.happy_hour_end?.slice(0,5)??''}
  const schema=yup.object({name:nameSchema,category:yup.string().oneOf(data.categories.map(c=>c.id),'Select a current category.').required('Select a category.'),price:priceSchema(currency),available:boolSchema,published:boolSchema,happyPrice:yup.string().test('happy-price','Enter a valid happy-hour price.',v=>!v?.trim()||validCataloguePrice(v,currency))})
  return <FocusedForm title={item?'Edit menu item':'Create menu item'} initial={initial} schema={schema} close={close} dirtyExtra={!!imageFile} save={async v=>{
    if(imageSaveFailed.current)throw Error('Close and refresh inventory before retrying an image save.')
    if(imageFile&&!imageFile.type.startsWith('image/'))throw Error('Select an image file.')
    const groups=v.groups.map(g=>({...g,name:g.name.trim(),options:g.options.map(o=>({...o,name:o.name.trim(),priceDelta:Number(o.priceDelta)||0})).filter(o=>o.name)})).filter(g=>g.name&&g.options.length)
    if(groups.some(g=>g.options.some(o=>!Number.isFinite(o.priceDelta)||o.priceDelta<0)))throw Error('Modifier price additions must be non-negative finite numbers.')
    try{await saveMenuItem(data.restaurant.id,{category_id:v.category,name:v.name.trim(),description:v.description.trim()||null,image_url:item?.image_url??null,price:Number(v.price),is_available:v.available,is_published:v.published,dietary_tags:v.dietary,modifier_groups:groups,happy_hour_price:v.happyPrice.trim()?Number(v.happyPrice):null,happy_hour_start:v.happyStart||null,happy_hour_end:v.happyEnd||null},item?.id,imageFile)}
    catch(e){if(imageFile){imageSaveFailed.current=true;throw Error(message(e)+' The catalogue save may have succeeded before image upload failed. Close and refresh inventory before retrying.')}throw e}
    onSaved('Menu item saved.')
  }}><ItemFields data={data} currency={currency} imageFile={imageFile} setImageFile={setImageFile} item={item}/></FocusedForm>
}
function CategoryEditor({data,onSaved,category,close}:Props&{category?:Category;close:()=>void}){
  return <FocusedForm title={category?'Edit category':'Create category'} initial={{name:category?.name??'',description:category?.description??''}} schema={yup.object({name:nameSchema})} close={close} save={async v=>{await saveMenuCategory(data.restaurant.id,{name:v.name.trim(),description:v.description.trim()||null,sort_order:category?.sort_order??data.categories.length,is_published:category?.is_published??true},category?.id);onSaved('Category saved.')}}><InputField name="name" label="Category name" required/><InputField name="description" label="Description"/></FocusedForm>
}

export function MenuManager({data,currency,onSaved}:Props&{currency:string}){
  const [search,setSearch]=useState(''),[category,setCategory]=useState('all'),[availability,setAvailability]=useState('all'),[view,setView]=useState<'grid'|'cards'>('grid')
  const compact=useMediaQuery('(max-width: 1100px)',{noSsr:true})
  const [editor,setEditor]=useState<{type:'item';item?:Item}|{type:'category';category?:Category}|null>(null)
  const [modes,setModes]=useState<GridRowModesModel>({}),[error,setError]=useState<string|null>(null),[busy,setBusy]=useState(false)
  const pending=useRef(false)
  const editing=Object.values(modes).some(v=>v.mode===GridRowModes.Edit)
  const rows=useMemo(()=>data.menuItems.filter(i=>(category==='all'||i.category_id===category)&&(availability==='all'||i.is_available===(availability==='available'))&&[i.name,i.description,data.categories.find(c=>c.id===i.category_id)?.name].some(s=>s?.toLowerCase().includes(search.trim().toLowerCase()))),[data.menuItems,data.categories,search,category,availability])
  const changeMode=(id:string,mode:GridRowModes,ignoreModifications=false)=>setModes(old=>({...old,[id]:mode===GridRowModes.Edit?{mode:GridRowModes.Edit}:{mode:GridRowModes.View,ignoreModifications}}))
  const processRowUpdate=async(next:Item,old:Item)=>{
    if(pending.current)throw Error('A menu update is already in progress.')
    const name=next.name.trim()
    if(!name||!data.categories.some(c=>c.id===next.category_id)||!validCataloguePrice(next.price,currency)||typeof next.is_available!=='boolean')throw Error('Enter a name, current category, valid price and availability.')
    if(next.id!==old.id||!data.menuItems.some(i=>i.id===old.id))throw Error('The menu item is no longer in this catalogue.')
    pending.current=true;setBusy(true);setError(null)
    try{const persisted=await saveMenuItem(data.restaurant.id,{name,category_id:next.category_id,price:Number(next.price),is_available:next.is_available},old.id);onSaved('Menu item saved.');return persisted}finally{pending.current=false;setBusy(false)}
  }
  const columns:GridColDef<Item>[]=[
    {field:'image_url',headerName:'Image',width:76,sortable:false,filterable:false,renderCell:p=><Thumbnail item={p.row}/>},
    {field:'name',headerName:'Menu item',minWidth:155,flex:1,editable:true},
    {field:'category_id',headerName:'Category',minWidth:130,flex:.65,type:'singleSelect',valueOptions:options(data.categories),editable:true},
    {field:'price',headerName:'Price',type:'number',minWidth:112,editable:true,valueFormatter:v=>format(Number(v),currency)},
    {field:'is_available',headerName:'Availability',type:'boolean',width:126,editable:true,renderCell:p=><Status active={p.row.is_available} yes="Available" no="Unavailable"/>},
    {field:'is_published',headerName:'Published',width:112,renderCell:p=><Status active={p.row.is_published} yes="Published" no="Draft"/>},
    {field:'actions',headerName:'Actions',width:206,sortable:false,filterable:false,renderCell:p=>modes[p.id]?.mode===GridRowModes.Edit?<Stack direction="row" gap={.5}><Button size="small" disabled={busy} onClick={()=>changeMode(p.row.id,GridRowModes.View)}>Save</Button><Button size="small" disabled={busy} onClick={()=>{setError(null);changeMode(p.row.id,GridRowModes.View,true)}}>Cancel</Button></Stack>:<Stack direction="row" gap={.5}><Button size="small" disabled={busy||editing} onClick={()=>{setError(null);changeMode(p.row.id,GridRowModes.Edit)}}>Quick edit</Button><Button size="small" disabled={busy||editing} onClick={()=>setEditor({type:'item',item:p.row})}>Details</Button></Stack>}
  ]
  const lock=busy||editing
  return <div className="ui006-inventory">
    <Stack direction="row" justifyContent="space-between" gap={1.5} flexWrap="wrap" alignItems="center"><Typography variant="h2" sx={{fontSize:21}}>Catalogue <Typography component="span" color="text.secondary" variant="body2">({data.menuItems.length} loaded)</Typography></Typography><Stack direction="row" gap={1} flexWrap="wrap"><Button variant="outlined" startIcon={<Plus size={17}/>} disabled={lock} onClick={()=>setEditor({type:'category'})}>Add category</Button><ActionButton startIcon={<Plus size={17}/>} disabled={lock||!data.categories.length} onClick={()=>setEditor({type:'item'})}>Add menu item</ActionButton></Stack></Stack>
    {!data.categories.length&&<Alert severity="info">Create a category before adding a menu item.</Alert>}
    <Card sx={{p:{xs:1.5,md:2}}}><Stack direction="row" flexWrap="wrap" gap={1.5} alignItems="center">
      <TextField label="Search menu" type="search" size="small" value={search} disabled={lock} onChange={e=>setSearch(e.target.value)} sx={{flex:'1 1 200px'}}/>
      <TextField select label="Category filter" size="small" value={category} disabled={lock} onChange={e=>setCategory(e.target.value)} sx={{flex:'1 1 145px'}}><SelectItem value="all">All categories</SelectItem>{data.categories.map(c=><SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</TextField>
      <TextField select label="Availability filter" size="small" value={availability} disabled={lock} onChange={e=>setAvailability(e.target.value)} sx={{flex:'1 1 145px'}}><SelectItem value="all">All availability</SelectItem><SelectItem value="available">Available</SelectItem><SelectItem value="unavailable">Unavailable</SelectItem></TextField>
      <Button disabled={lock} onClick={()=>{setSearch('');setCategory('all');setAvailability('all')}}>Clear filters</Button>{!compact&&<Button variant="outlined" disabled={lock} startIcon={view==='grid'?<LayoutGrid size={16}/>:<List size={16}/>} onClick={()=>setView(view==='grid'?'cards':'grid')}>{view==='grid'?'Thumbnail view':'Grid view'}</Button>}
    </Stack></Card>
    {error&&<Alert severity="error" role="alert">{error}</Alert>}
    {!rows.length?<Empty>{data.menuItems.length?'No matching menu items.':'No menu items yet.'}</Empty>:(compact||view==='cards')&&!editing?<div className="inventory-card-grid">{rows.map(i=><Card key={i.id} sx={{p:2}}><Stack gap={1.5}><Thumbnail item={i}/><Typography component="h3" fontWeight={700} sx={{overflowWrap:'anywhere'}}>{i.name}</Typography><Typography color="text.secondary" variant="body2">{data.categories.find(c=>c.id===i.category_id)?.name??'Uncategorised'}</Typography><Typography fontWeight={700}>{format(i.price,currency)}</Typography><Stack direction="row" flexWrap="wrap" gap={.7}><Status active={i.is_available} yes="Available" no="Unavailable"/><Status active={i.is_published} yes="Published" no="Draft"/></Stack><Button variant="outlined" disabled={lock} onClick={()=>setEditor({type:'item',item:i})}>Edit {i.name}</Button></Stack></Card>)}</div>:<Box sx={{minWidth:0,width:'100%',height:Math.min(640,Math.max(250,rows.length*66+112))}}><DataGrid aria-label="Menu inventory" rows={rows} columns={columns} rowHeight={66} editMode="row" rowModesModel={modes} onRowModesModelChange={setModes} onRowEditStart={(params,event)=>{if(busy||(editing&&modes[params.id]?.mode!==GridRowModes.Edit))event.defaultMuiPrevented=true}} onRowEditStop={(params,event)=>{if(params.reason===GridRowEditStopReasons.rowFocusOut)event.defaultMuiPrevented=true}} processRowUpdate={processRowUpdate} onProcessRowUpdateError={e=>setError(message(e))} isCellEditable={()=>!busy} disableRowSelectionOnClick pageSizeOptions={[10,25,50]} initialState={{pagination:{paginationModel:{pageSize:10,page:0}}}} sx={{backgroundColor:'background.paper','& .MuiDataGrid-cell':{display:'flex',alignItems:'center'},'& .MuiDataGrid-cell:focus-within':{outlineColor:'primary.main'}}}/></Box>}
    <Typography variant="h2" sx={{fontSize:21}}>Categories</Typography>
    {data.categories.length?<div className="inventory-card-grid">{data.categories.map(c=><Card key={c.id} sx={{p:2}}><Stack spacing={1}><Typography fontWeight={700} sx={{overflowWrap:'anywhere'}}>{c.name}</Typography><Typography variant="body2" color="text.secondary">{data.menuItems.filter(i=>i.category_id===c.id).length} loaded items</Typography>{c.description&&<Typography variant="body2" sx={{overflowWrap:'anywhere'}}>{c.description}</Typography>}<Status active={c.is_published} yes="Published" no="Draft"/><Button variant="outlined" disabled={lock} onClick={()=>setEditor({type:'category',category:c})}>Edit category</Button></Stack></Card>)}</div>:<Empty>No categories yet.</Empty>}
    {editor?.type==='item'&&<ItemEditor data={data} onSaved={onSaved} currency={currency} item={editor.item} close={()=>setEditor(null)}/>}
    {editor?.type==='category'&&<CategoryEditor data={data} onSaved={onSaved} category={editor.category} close={()=>setEditor(null)}/>}
  </div>
}

export function TableManager({data,onSaved}:Props){
  const [editor,setEditor]=useState<{type:'table';row?:DiningTable}|{type:'seat';row?:Seat;parent?:string}|null>(null)
  const close=()=>setEditor(null)
  return <div className="ui006-inventory">
    <Stack direction="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" gap={1}><Typography variant="h2" sx={{fontSize:21}}>Dining layout</Typography><Stack direction="row" flexWrap="wrap" gap={1}><Button component={Link} to="/owner/qr-codes" variant="outlined" startIcon={<QrCode size={17}/>}>QR codes</Button><ActionButton startIcon={<Plus size={17}/>} onClick={()=>setEditor({type:'table'})}>Add table</ActionButton><Button variant="outlined" disabled={!data.tables.length} onClick={()=>setEditor({type:'seat'})}>Add seat</Button></Stack></Stack>
    <Typography color="text.secondary" variant="body2">Activation flags describe configured availability, not live occupancy or reservations.</Typography>
    {!data.tables.length?<Empty>No tables yet. Add a table before creating seats.</Empty>:<div className="inventory-card-grid">{data.tables.map(t=><Card key={t.id} sx={{p:2}}><Stack gap={1.5}><Stack direction="row" alignItems="center" gap={1}><Armchair size={22}/><Typography variant="h3" sx={{fontSize:17,overflowWrap:'anywhere'}}>{t.name}</Typography></Stack><Status active={t.is_active}/><Typography variant="body2">Configured capacity: {t.capacity}</Typography><Typography variant="body2" fontWeight={650}>Seats</Typography>{data.seats.filter(s=>s.table_id===t.id).map(s=><Stack key={s.id} direction="row" flexWrap="wrap" alignItems="center" gap={1}><Typography sx={{flex:1,minWidth:0,overflowWrap:'anywhere'}}>{s.name}</Typography><Status active={s.is_active}/><Button size="small" onClick={()=>setEditor({type:'seat',row:s})}>Edit seat</Button></Stack>)}{!data.seats.some(s=>s.table_id===t.id)&&<Typography color="text.secondary" variant="body2">No seats configured.</Typography>}<Stack direction="row" gap={1} flexWrap="wrap"><Button variant="outlined" onClick={()=>setEditor({type:'table',row:t})}>Edit table</Button><Button onClick={()=>setEditor({type:'seat',parent:t.id})}>Add seat</Button></Stack></Stack></Card>)}</div>}
    {editor?.type==='table'&&<FocusedForm title={editor.row?'Edit table':'Create table'} initial={{name:editor.row?.name??'',capacity:String(editor.row?.capacity??4),active:editor.row?.is_active??true}} schema={yup.object({name:nameSchema,capacity:yup.string().test('capacity','Enter a positive whole-number capacity.',validTableCapacity).required(),active:boolSchema})} close={close} save={async v=>{await saveRestaurantTable(data.restaurant.id,{name:v.name.trim(),capacity:Number(v.capacity),is_active:v.active},editor.row?.id);onSaved('Table saved.')}}><InputField name="name" label="Table name" required/><InputField name="capacity" label="Capacity" required/><AvailabilityField name="active" label="Active table"/></FocusedForm>}
    {editor?.type==='seat'&&<FocusedForm title={editor.row?'Edit seat':'Create seat'} initial={{name:editor.row?.name??'',table:editor.row?.table_id??editor.parent??data.tables[0]?.id??'',active:editor.row?.is_active??true}} schema={yup.object({name:nameSchema,table:yup.string().oneOf(data.tables.map(t=>t.id),'Select a current table.').required(),active:boolSchema})} close={close} save={async v=>{await saveSeat(data.restaurant.id,{table_id:v.table,name:v.name.trim(),is_active:v.active},editor.row?.id);onSaved('Seat saved.')}}><OptionField name="table" label="Table" options={options(data.tables)} required/><InputField name="name" label="Seat name" required/><AvailabilityField name="active" label="Active seat"/></FocusedForm>}
  </div>
}

export function QrManager({data,onSaved}:Props){
  const [open,setOpen]=useState(false),[tokens,setTokens]=useState<Record<string,string>>({}),[revoke,setRevoke]=useState<Qr|null>(null)
  const [busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null),pending=useRef(false)
  const table=(id:string|null)=>data.tables.find(t=>t.id===id)?.name??'Unknown table'
  const seat=(id:string|null)=>id?data.seats.find(s=>s.id===id)?.name??'Unknown seat':'All seats'
  const download=async(qr:Qr)=>{
    try{const token=tokens[qr.id];if(!token||!qr.is_active)throw Error('This code cannot be downloaded.');const png=await QRCode.toDataURL(qrPayload(window.location.origin,data.restaurant.public_slug,token,qr.table_id,qr.seat_id),{width:720,margin:2});const link=document.createElement('a');link.href=png;link.download='qr-'+(qr.table_id??'table')+'.png';link.click()}catch(e){setError(message(e))}
  }
  const confirmRevoke=async()=>{
    if(!revoke||pending.current)return
    pending.current=true;setBusy(true);setError(null)
    try{await revokeQrCode(revoke.id);setTokens(old=>{const next={...old};delete next[revoke.id];return next});setRevoke(null);onSaved('QR code revoked.')}catch(e){setError(message(e));setRevoke(null)}finally{pending.current=false;setBusy(false)}
  }
  return <div className="ui006-inventory"><Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} flexWrap="wrap"><Typography variant="h2" sx={{fontSize:21}}>QR inventory</Typography><Stack direction="row" gap={1} flexWrap="wrap"><Button component={Link} to="/owner/tables" variant="outlined">Tables &amp; seats</Button><ActionButton disabled={!data.tables.length||busy} startIcon={<QrCode size={17}/>} onClick={()=>setOpen(true)}>Generate QR code</ActionButton></Stack></Stack>
    <Alert severity="info">QR tokens authorize dine-in context. Download new codes in this session; older tokens cannot be recovered.</Alert>
    {error&&<Alert severity="error">{error}</Alert>}
    {!data.qrCodes.length?<Empty>No QR codes yet.</Empty>:<div className="inventory-card-grid">{data.qrCodes.map(qr=><Card key={qr.id} sx={{p:2}}><Stack gap={1.5}><Stack direction="row" alignItems="center" gap={1}><QrCode size={24}/><Typography variant="h3" sx={{fontSize:17,overflowWrap:'anywhere'}}>{table(qr.table_id)}</Typography></Stack><Typography color="text.secondary">{seat(qr.seat_id)}</Typography><Status active={qr.is_active} yes="Active" no="Revoked"/><Typography variant="caption">Created {new Date(qr.created_at).toLocaleDateString()}</Typography><Stack direction="row" gap={1} flexWrap="wrap">{qr.is_active&&tokens[qr.id]&&<Button variant="outlined" disabled={busy} onClick={()=>void download(qr)}>Download PNG</Button>}{qr.is_active&&<Button color="error" variant="outlined" disabled={busy} onClick={()=>setRevoke(qr)}>Revoke</Button>}</Stack></Stack></Card>)}</div>}
    {open&&<FocusedForm title="Generate dine-in QR code" initial={{table:data.tables[0]?.id??'',seat:''}} schema={yup.object({table:yup.string().oneOf(data.tables.map(t=>t.id),'Select a current table.').required(),seat:yup.string()})} close={()=>setOpen(false)} save={async v=>{if(v.seat&&!data.seats.some(s=>s.id===v.seat&&s.table_id===v.table))throw Error('Select a seat assigned to the chosen table.');const result=await createQrCode(data.restaurant.id,v.table,v.seat||null);setTokens(old=>({...old,[result.qrCode.id]:result.token}));onSaved('QR code created.')}}><QrFields data={data}/></FocusedForm>}
    <ConfirmDialog open={!!revoke} title="Revoke QR code?" message="This printed code will no longer authorize dine-in ordering." confirmLabel="Revoke QR code" onConfirm={()=>void confirmRevoke()} onCancel={()=>{if(!busy)setRevoke(null)}}/>
  </div>
}
function QrFields({data}:{data:OwnerWorkspaceData}){
  const {values,setFieldValue}=useFormikContext<{table:string;seat:string}>()
  return <><TextField select label="Table" value={values.table} onChange={e=>{void setFieldValue('table',e.target.value);void setFieldValue('seat','')}}>{data.tables.map(t=><SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</TextField><TextField select label="Seat (optional)" slotProps={{select:{displayEmpty:true},inputLabel:{shrink:true}}} value={values.seat} onChange={e=>void setFieldValue('seat',e.target.value)}><SelectItem value="">All seats at this table</SelectItem>{data.seats.filter(s=>s.table_id===values.table).map(s=><SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</TextField><Typography variant="body2" color="text.secondary">Use one code for the table or one for a specific seat.</Typography></>
}
