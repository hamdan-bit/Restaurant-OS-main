"""UI-015: confirm the browser loads our bundled faces, not just CSS fallback names."""
def assert_brand_fonts(page, label):
    result = page.evaluate("""async () => {
      const [body, title] = await Promise.all([
        document.fonts.load('600 16px Manrope', 'FairPrice'),
        document.fonts.load('650 30px Fraunces', 'FairPrice')
      ]);
      await document.fonts.ready;
      const faces = (list, name) => list.some(face => face.status === 'loaded' && face.family.includes(name));
      const h = document.querySelector('h1');
      const requests = performance.getEntriesByType('resource').map(r => r.name);
      return {
        body: faces(body, 'Manrope'),
        title: faces(title, 'Fraunces'),
        bodyFamily: getComputedStyle(document.body).fontFamily,
        titleFamily: h ? getComputedStyle(h).fontFamily : '',
        localBody: requests.some(n => n.includes('/fonts/manrope-variable.ttf')),
        localTitle: requests.some(n => n.includes('/fonts/fraunces-variable.ttf')),
        remote: requests.filter(n => n.includes('fonts.googleapis.com') || n.includes('fonts.gstatic.com'))
      };
    }""")
    assert result['body'] and result['title'], (label,result)
    assert 'Manrope' in result['bodyFamily'] and 'Fraunces' in result['titleFamily'], (label,result)
    assert result['localBody'] and result['localTitle'] and not result['remote'], (label,result)
    print('PASS UI-015 local Manrope + Fraunces loaded:', label, flush=True)
