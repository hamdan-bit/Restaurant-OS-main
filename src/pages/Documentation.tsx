import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, NavLink, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, ChefHat, ChevronDown, CircleHelp, Info, Menu, Search, ShieldCheck, ShoppingBag, Store, X } from 'lucide-react'
import { docs, docsGroups, docPath, type DocArticle, type DocSection } from '../documentation/content'
import './Documentation.css'

const startingPoints = [
  { title: 'Get started', text: 'Register a restaurant and access your account.', slug: 'register-restaurant', icon: BookOpen },
  { title: 'Restaurant owners', text: 'Publish your menu, configure tables and invite managers.', slug: 'menu-and-categories', icon: Store },
  { title: 'Restaurant managers', text: 'Process orders and coordinate daily service.', slug: 'manage-orders', icon: ChefHat },
  { title: 'Customers', text: 'Find a menu, place an order and track it.', slug: 'place-order', icon: ShoppingBag },
  { title: 'Platform administrators', text: 'Review restaurant applications and platform records.', slug: 'review-restaurants', icon: ShieldCheck },
  { title: 'Troubleshooting', text: 'Resolve common account, order and payment issues.', slug: 'troubleshooting', icon: CircleHelp },
]

function Inline({ value }: { value: string }) {
  // Fixed, version-controlled content: no arbitrary HTML or external Markdown.
  return <>{value.split('**').map((part, index) => index % 2 ? <strong key={index}>{part}</strong> : part)}</>
}

function Section({ section }: { section: DocSection }) {
  return <section className="docs-section" aria-labelledby={section.id}>
    <h2 id={section.id} tabIndex={-1}>{section.title}</h2>
    {section.paragraphs?.map((line, index) => <p key={index}><Inline value={line} /></p>)}
    {section.steps && <ol>{section.steps.map((step, index) => <li key={index}><Inline value={step} /></li>)}</ol>}
    {section.bullets && <ul>{section.bullets.map((line, index) => <li key={index}><Inline value={line} /></li>)}</ul>}
    {section.note && <aside className="docs-callout" data-kind={section.note.label.toLowerCase()} aria-label={section.note.label}>
      <Info size={19} aria-hidden="true" /><div><strong>{section.note.label}:</strong> <Inline value={section.note.text} /></div>
    </aside>}
  </section>
}

function findArticles(query: string) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (!terms.length) return []
  return docs.map(article => {
    const title = article.title.toLowerCase()
    const headings = article.sections.map(section => section.title).join(' ').toLowerCase()
    const body = (article.summary + ' ' + article.group + ' ' + article.keywords + ' ' + JSON.stringify(article.sections)).toLowerCase().replaceAll('**', '')
    if (!terms.every(term => title.includes(term) || headings.includes(term) || body.includes(term))) return { article, score: 0 }
    const score = terms.reduce((total, term) => total + (title.includes(term) ? 8 : headings.includes(term) ? 4 : 1), 0)
    return { article, score }
  }).filter(result => result.score > 0).sort((a, b) => b.score - a.score).map(result => result.article)
}

function Contents({ article, label }: { article: DocArticle; label: string }) {
  const location = useLocation()
  return <nav className="docs-contents" aria-label={label}>
    {article.sections.map(section => <Link key={section.id} to={{ pathname: location.pathname, hash: '#' + section.id }} aria-current={location.hash === '#' + section.id ? 'location' : undefined}>{section.title}</Link>)}
  </nav>
}

export default function Documentation() {
  const { topic } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const article = docs.find(item => item.slug === (topic || 'overview'))
  const [query, setQuery] = useState('')
  const [topicsOpen, setTopicsOpen] = useState(false)
  const results = useMemo(() => findArticles(query), [query])
  const searching = Boolean(query.trim())

  function closeMenus() { setQuery(''); setTopicsOpen(false) }
  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (results[0]) { navigate(docPath(results[0].slug)); closeMenus() }
  }

  useEffect(() => {
    document.title = (article?.title ?? 'Guide not found') + ' | FairPrice'
    return () => { document.title = 'FairPrice Restaurant OS' }
  }, [article?.title])

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      let id = location.hash.slice(1)
      try { id = decodeURIComponent(id) } catch { id = '' }
      const destination = id ? document.getElementById(id) : null
      if (destination) {
        destination.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })
        destination.focus({ preventScroll: true })
      } else {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
        document.getElementById('docs-title')?.focus({ preventScroll: true })
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [location.pathname, location.hash, location.key])

  const related = article?.related?.map(slug => docs.find(item => item.slug === slug)).filter((item): item is DocArticle => Boolean(item)) ?? []
  const overview = article?.slug === 'overview'
  return <div className="docs-page">
    <a className="docs-skip" href="#docs-main">Skip to documentation</a>
    <header className="docs-header">
      <div className="docs-header-inner">
        <Link to="/docs" aria-label="FairPrice documentation home" className="docs-brand" onClick={closeMenus}>
          <span className="docs-brand-mark" aria-hidden="true">F</span><span><strong>FairPrice</strong><small>Documentation</small></span>
        </Link>
        <form className="docs-search" role="search" aria-label="Search documentation" onSubmit={submitSearch} onKeyDown={event => { if (event.key === 'Escape') { setQuery(''); event.preventDefault() } }}>
          <div className="docs-search-field"><Search size={20} aria-hidden="true" />
            <input type="search" aria-label="Search guides" placeholder="Search guides" value={query} onChange={event => setQuery(event.target.value)} autoComplete="off" />
            {searching && <button type="button" className="docs-icon-button" onClick={() => setQuery('')} aria-label="Clear documentation search"><X size={18} /></button>}
          </div>
          {searching && <div className="docs-search-results">
            <p role="status" aria-live="polite">{results.length ? results.length + (results.length === 1 ? ' guide found' : ' guides found') : 'No matching guides'}</p>
            {results.length ? <ul>{results.map(item => <li key={item.slug}><Link to={docPath(item.slug)} onClick={closeMenus}><span><strong>{item.title}</strong><small>{item.group}</small></span><ArrowRight size={17} aria-hidden="true" /></Link></li>)}</ul> : <p>Try menu, QR code, payment or account.</p>}
          </div>}
        </form>
        <div className="docs-header-actions"><Link className="docs-home-link" to="/"><ArrowLeft size={16} aria-hidden="true" /> <span>Home</span></Link><Link to="/login" className="docs-sign-in">Sign in</Link></div>
      </div>
    </header>
    <div className="docs-layout">
      <button type="button" className="docs-topic-toggle" aria-controls="docs-sidebar" aria-expanded={topicsOpen} onClick={() => setTopicsOpen(open => !open)}><Menu size={20} aria-hidden="true" /> Browse guides <ChevronDown size={18} aria-hidden="true" /></button>
      <aside id="docs-sidebar" className="docs-sidebar" data-open={topicsOpen}>
        <nav aria-label="Documentation topics">{docsGroups.map(group => <div className="docs-nav-group" key={group}>
          <p>{group}</p>
          {docs.filter(item => item.group === group).map(item => <NavLink key={item.slug} to={docPath(item.slug)} end onClick={closeMenus}>{item.slug === 'overview' ? 'Overview' : item.title}</NavLink>)}
        </div>)}</nav>
      </aside>
      <main id="docs-main" className="docs-main" tabIndex={-1}>
        <article className="docs-article" key={article?.slug ?? 'not-found'}>
          <nav className="docs-breadcrumb" aria-label="Breadcrumb">
            <Link to="/docs" onClick={closeMenus}>Documentation</Link>
            {article && !overview && <><span aria-hidden="true">/</span><span>{article.group}</span></>}
          </nav>
          <h1 id="docs-title" tabIndex={-1}>{article?.title ?? 'Guide not found'}</h1>
          <p className="docs-intro">{article?.summary ?? 'This documentation page does not exist. Browse the available guides or search for a topic.'}</p>
          {!article ? <Link to="/docs" className="docs-action" onClick={closeMenus}>Browse documentation <ArrowRight size={18} aria-hidden="true" /></Link> : <>
            {overview && <nav className="docs-guide-grid" aria-label="Guides by audience">
              {startingPoints.map(({ title, text, slug, icon: Icon }) => <Link className="docs-guide-card" to={docPath(slug)} key={slug} onClick={closeMenus}>
                <span className="docs-guide-icon"><Icon size={22} aria-hidden="true" /></span><span><strong>{title}</strong><small>{text}</small></span><ArrowRight size={17} aria-hidden="true" />
              </Link>)}
            </nav>}
            <details className="docs-mobile-contents"><summary>On this page</summary><Contents article={article} label="On this page" /></details>
            {article.sections.map(section => <Section key={section.id} section={section} />)}
            {overview && <div className="docs-start-actions"><Link className="docs-action" to="/signup">Register your restaurant <ArrowRight size={18} aria-hidden="true" /></Link><Link to="/login">Sign in to your workspace</Link></div>}
            {related.length > 0 && <section className="docs-related" aria-labelledby="docs-related-title"><h2 id="docs-related-title">Related guides</h2><ul>{related.map(item => <li key={item.slug}><Link to={docPath(item.slug)} onClick={closeMenus}>{item.title}<ArrowRight size={15} aria-hidden="true" /></Link></li>)}</ul></section>}
          </>}
        </article>
        <footer className="docs-footer">FairPrice Restaurant OS <Link to="/">Return to home</Link></footer>
      </main>
      {article && <aside className="docs-right"><p>On this page</p><Contents article={article} label="On this page" /></aside>}
    </div>
  </div>
}
