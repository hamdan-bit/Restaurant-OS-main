import React from 'react'
import { createRoot } from 'react-dom/client'
import WorkspaceTheme from '../../../src/internal/theme/WorkspaceTheme'
import RegionalChoropleth from '../../../src/internal/components/RegionalChoropleth'
import { AnalyticsPanel } from '../../../src/internal/components/OwnerAnalyticsCharts'
import '../../../src/pages/OwnerOverview.css'

// Abstract synthetic shapes only. They do not represent Uganda or any real customer location.
const polygon = (id: string, x: number, y: number) => ({ type: 'Feature', id, properties: { name: 'Fixture ' + id }, geometry: { type: 'Polygon', coordinates: [[[x,y],[x,y+22],[x+24,y+22],[x+24,y],[x,y]]] } })
const features = [polygon('A',-32,-12),polygon('B',-5,-12),polygon('C',22,-12)]
const regions = [{id:'A',name:'Fixture A',value:8},{id:'B',name:'Fixture B',value:4},{id:'C',name:'Fixture C',value:12}]
createRoot(document.getElementById('root')!).render(<React.StrictMode><WorkspaceTheme>{() => <div className="ui005-owner" style={{maxWidth:900,margin:'auto',padding:16}}><AnalyticsPanel title="Synthetic regional distribution" description="Fixture only: abstract non-geographic shapes and synthetic counts; not production data."><RegionalChoropleth features={features} regions={regions} /></AnalyticsPanel></div>}</WorkspaceTheme></React.StrictMode>)
