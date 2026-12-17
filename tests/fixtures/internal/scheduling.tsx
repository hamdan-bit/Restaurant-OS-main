import React, { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import listPlugin from '@fullcalendar/list'
import { Alert, Box, Button, Card, Chip, CssBaseline, MenuItem, Stack, TextField, Typography } from '@mui/material'
import fixture from './scheduling.json'
type Event = (typeof fixture)[number]
const UTC = new Intl.DateTimeFormat('en-GB', {timeZone:'UTC', dateStyle:'medium', timeStyle:'short'})
const day = new Intl.DateTimeFormat('en-GB', {timeZone:'UTC', dateStyle:'medium'})
const startDay = '2026-12-17'
const views = [{name:'Month',value:'dayGridMonth'},{name:'Week',value:'timeGridWeek'},{name:'Day',value:'timeGridDay'},{name:'Agenda',value:'listWeek'}]
const overlaps = new Set(fixture.filter((a:Event) => a.kind === 'shift' && fixture.some((b:Event) => b.id !== a.id && b.kind === 'shift' && b.staffId === a.staffId && Date.parse(a.start) < Date.parse(b.end) && Date.parse(b.start) < Date.parse(a.end))).map(a=>a.id))
function SchedulingFixture() {
  const calendar=useRef<FullCalendar|null>(null)
  const [view,setView]=useState(window.innerWidth<700 ? 'listWeek':'dayGridMonth')
  const [kind,setKind]=useState('all')
  const [range,setRange]=useState<{start:Date;end:Date}|null>(null)
  const visible=fixture.filter(e=>kind==='all'||e.kind===kind)
  const agenda=visible.filter(e=>!range||(Date.parse(e.start)<+range.end&&+range.start<Date.parse(e.end))).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))
  const events=visible.map(e=>({...e,backgroundColor:e.kind==='shift'?'#256a61':'#8b571d',borderColor:e.kind==='shift'?'#256a61':'#8b571d',title:(overlaps.has(e.id)?'Overlap · ':'')+e.title}))
  function select(value:string){setView(value);calendar.current?.getApi().changeView(value)}
  return <Box sx={{bgcolor:'#ecf1ef',minHeight:'100vh',p:{xs:1.5,md:4},color:'#182e26'}}>
    <CssBaseline/>
    <Stack spacing={2} maxWidth={1320} mx="auto">
      <Typography variant="h4" component="h1" fontWeight={700}>Reservations & shift schedule</Typography>
      <Alert severity="info">UI011-FIXTURE-ONLY · Synthetic development preview. No live records or writes. All times UTC (Kampala UTC+03:00).</Alert>
      <Card sx={{p:{xs:1.5,md:2},minWidth:0}}>
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" mb={2}>
          <Button variant="outlined" onClick={()=>calendar.current?.getApi().prev()}>Previous</Button><Button variant="outlined" onClick={()=>calendar.current?.getApi().next()}>Next</Button><Button onClick={()=>calendar.current?.getApi().gotoDate(startDay)}>Fixture date</Button>
          <TextField select label="Calendar view" size="small" value={view} onChange={e=>select(e.target.value)} sx={{minWidth:132}}>{views.map(v=><MenuItem key={v.value} value={v.value}>{v.name}</MenuItem>)}</TextField>
          <TextField select label="Event type" size="small" value={kind} onChange={e=>setKind(e.target.value)} sx={{minWidth:145}}><MenuItem value="all">All events</MenuItem><MenuItem value="reservation">Reservations</MenuItem><MenuItem value="shift">Shifts</MenuItem></TextField>
        </Stack>
        <Box sx={{overflowX:'auto','& .fc-toolbar-title':{fontSize:{xs:'1rem',sm:'1.4rem'}},'& .fc':{minWidth:view==='timeGridWeek'||view==='dayGridMonth'?580:0}}}>
          <FullCalendar ref={calendar} plugins={[dayGridPlugin,timeGridPlugin,listPlugin]} initialView={view} initialDate={startDay} timeZone="UTC" headerToolbar={{left:'title',center:'',right:''}} events={events} editable={false} selectable={false} eventStartEditable={false} eventDurationEditable={false} height="auto" datesSet={info=>setRange({start:info.start,end:info.end})} />
        </Box>
      </Card>
      <Card sx={{p:2}}><Typography component="h2" variant="h6" mb={1}>Accessible agenda · UTC</Typography>
        {!agenda.length && <Typography role="status">No events in this view.</Typography>}
        <Stack component="ul" spacing={1} sx={{p:0,m:0,listStyle:'none'}}>{agenda.map(e=><Stack component="li" key={e.id} sx={{p:1.5,border:1,borderColor:'divider',borderRadius:1}} gap={0.5}>
          <Typography fontWeight={650}>{e.title}</Typography><Typography variant="body2">{e.allDay ? day.format(new Date(e.start))+' · All day' : UTC.format(new Date(e.start))+' – '+UTC.format(new Date(e.end))} UTC</Typography>
          <Stack direction="row" gap={1} flexWrap="wrap"><Chip label={e.kind} size="small"/>{overlaps.has(e.id)&&<Chip color="warning" label="Overlapping shift" size="small"/>}</Stack>
        </Stack>)}</Stack>
      </Card>
    </Stack>
  </Box>
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><SchedulingFixture/></React.StrictMode>)
