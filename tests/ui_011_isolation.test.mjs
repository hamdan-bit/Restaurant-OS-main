import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import test from 'node:test'
test('UI-011 synthetic calendar is absent from production assets', () => {
  const walk = path => readdirSync(path,{withFileTypes:true}).flatMap(entry => entry.isDirectory() ? walk(join(path,entry.name)) : [join(path,entry.name)])
  const files = walk('dist')
  assert.ok(files.length)
  for (const file of files) {
    assert.ok(!/scheduling|fullcalendar/i.test(file),file)
    if (/\.(js|html|json|css)$/.test(file)) assert.doesNotMatch(readFileSync(file,'utf8'),/UI011-FIXTURE-ONLY|demo-shift-1|demo-res-1|FullCalendar v6\.1\.19/)
  }
})
