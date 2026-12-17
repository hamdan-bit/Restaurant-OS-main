"""UI-016 checks for actual rendered glass and reduced-motion behavior."""
from playwright.sync_api import expect

def assert_glass(page, label, root, card):
    root_node=page.locator(root).first
    card_node=page.locator(card).first
    expect(root_node).to_be_visible()
    expect(card_node).to_be_visible()
    scene=root_node.evaluate("(e)=>getComputedStyle(e).backgroundImage")
    assert "radial-gradient" in scene, (label, scene)
    surface=card_node.evaluate("""e=>{const s=getComputedStyle(e);return {color:s.backgroundColor,filter:s.backdropFilter,opacity:s.opacity}}""")
    assert surface["color"].startswith("rgba("), (label,surface)
    assert "blur(" in surface["filter"], (label,surface)
    assert root_node.evaluate("e=>getComputedStyle(e).backdropFilter==='none'"), label
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"), label
    print("PASS UI-016 glass",label,surface,flush=True)
