import { lazy, Suspense, useState } from 'react'
import { Alert, Stack } from '@mui/material'
import { useLocation } from 'react-router-dom'
import AppShell from '../components/AppShell'
import { WorkspaceLoadingState } from './StatePage'
import { useWorkspaceRead } from '../internal/hooks/useWorkspaceRead'
import { ReadStatus, SaveNotice } from '../internal/components/ReadStatus'
import { getPlatformConsole } from '../lib/data-services'

const scenes = {
  overview: lazy(()=>import('../internal/scenes/PlatformOperations').then(m=>({default:m.Overview}))),
  registrations: lazy(()=>import('../internal/scenes/PlatformOperations').then(m=>({default:m.Registrations}))),
  tenants: lazy(()=>import('../internal/scenes/PlatformOperations').then(m=>({default:m.Tenants}))),
  plans: lazy(()=>import('../internal/scenes/PlatformRevenue').then(m=>({default:m.Plans}))),
  subscriptions: lazy(()=>import('../internal/scenes/PlatformRevenue').then(m=>({default:m.Subscriptions}))),
  billing: lazy(()=>import('../internal/scenes/PlatformRevenue').then(m=>({default:m.Billing}))),
  users: lazy(()=>import('../internal/scenes/PlatformAccessHealth').then(m=>({default:m.PlatformUsers}))),
  support: lazy(()=>import('../internal/scenes/PlatformAccessHealth').then(m=>({default:m.Support}))),
  health: lazy(()=>import('../internal/scenes/PlatformAccessHealth').then(m=>({default:m.SystemHealth}))),
  audit: lazy(()=>import('../internal/scenes/PlatformAccessHealth').then(m=>({default:m.Audit}))),
}
type View=keyof typeof scenes
function resolveView(pathname:string):View {
  const view=pathname.split('/')[2]??''
  return Object.prototype.hasOwnProperty.call(scenes,view)?view as View:'overview'
}
export default function PlatformConsole(){
  const {pathname,search}=useLocation()
  const [notice,setNotice]=useState<string|null>(null)
  const state=useWorkspaceRead(getPlatformConsole)
  const {data,loading,refresh}=state
  const view=resolveView(pathname)
  const Scene=scenes[view]
  async function saved(){setNotice('Platform changes saved.');await refresh()}
  return <AppShell role="platform">
    <Stack className="platform-page" gap={1.5} sx={{minWidth:0,maxWidth:'100%'}}>
      {loading&&!data?<WorkspaceLoadingState message="Loading platform console."/>:<>
        <ReadStatus state={state}/>
        <SaveNotice message={notice} clear={setNotice}/>
        {!data?<Alert severity="error">Platform console unavailable</Alert>:<Suspense fallback={<WorkspaceLoadingState message="Loading platform section."/>}>
          <Scene key={view+search} data={data} refreshing={state.refreshing} stale={state.offline||Boolean(state.error)} onRefresh={()=>void refresh()} onSaved={saved}/>
        </Suspense>}
      </>}
    </Stack>
  </AppShell>
}
