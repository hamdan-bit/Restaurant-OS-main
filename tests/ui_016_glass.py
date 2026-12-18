"""UI-016/019: glass on chrome, matte content, stable geometry and readable colors."""
from playwright.sync_api import expect

def assert_glass(page, label, root, card):
    root_node=page.locator(root).first
    card_node=page.locator(card).first
    expect(root_node).to_be_visible()
    expect(card_node).to_be_visible()
    scene=root_node.evaluate("(e)=>getComputedStyle(e).backgroundImage")
    assert "linear-gradient" in scene and "radial-gradient" not in scene, (label, scene)
    surface=card_node.evaluate("""e=>{const s=getComputedStyle(e);return {color:s.backgroundColor,filter:s.backdropFilter,opacity:s.opacity}}""")
    assert surface["color"].startswith("rgb("), (label,surface)
    assert surface["filter"]=="none" and surface["opacity"]=="1", (label,surface)
    if root=='.fp-workspace':
        chrome=root_node.locator('.shell-topbar').first
        blur=chrome.evaluate("e=>getComputedStyle(e,'::before').backdropFilter")
    else:
        chrome=root_node.locator('.landing-header' if root=='.landing-page' else '.public-header').first
        blur=chrome.evaluate("e=>getComputedStyle(e).backdropFilter")
    assert "blur(" in blur, (label,blur)
    assert root_node.evaluate("e=>getComputedStyle(e).backdropFilter==='none'"), label
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), label
    print("PASS UI-019 selective glass",label,surface,flush=True)
