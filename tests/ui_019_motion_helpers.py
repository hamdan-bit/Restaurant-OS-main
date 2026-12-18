"""Prove mounted screens are stable even with prefers-reduced-motion disabled."""
from playwright.sync_api import expect

def monitor_surface_motion(page):
    page.add_init_script("""window.__fpPageMotion=[];
      const selector='.shell-content,.public-main,.public-state,.landing-copy,.landing-hero-visual,.landing-feature-card,.landing-steps>li,.landing-page h2,.fp-workspace .shell-content .MuiCard-root,.fp-glass-metric,.menu-card,.docs-article,.login-brand,.login-heading,.login-form,.login-field,.login-footer,.signup-card,.signup-step-panel,.signup-step-label,.signup-progress-caption,[data-scroll-reveal]';
      const animate=Element.prototype.animate;
      Element.prototype.animate=function(...args){
        if(this.matches(selector))window.__fpPageMotion.push({type:'waapi', target:this.className});
        return animate.apply(this,args);
      };
      document.addEventListener('animationstart',event=>{
        if(/^(login-enter|signup-card-enter|signup-step-forward|signup-step-backward|signup-label-in|fp-enter-016|fp-rise-016|docs-enter|platform-page-enter)$/.test(event.animationName))
          window.__fpPageMotion.push({type:'css', name:event.animationName});
      },true);
    """)

def assert_stable(page, selector):
    target=page.locator(selector).first
    expect(target).to_be_visible()
    style=target.evaluate("e=>{const s=getComputedStyle(e);return {animation:s.animationName,opacity:s.opacity}}")
    assert style['animation']=='none' and style['opacity']=='1',(selector,style)
    # Allow intersection observer callbacks and CSS animationstart events to fire.
    page.wait_for_timeout(360)
    assert not page.evaluate("window.__fpPageMotion"),(selector,page.evaluate("window.__fpPageMotion"))
    expect(page.locator('[data-fp-motion-state]')).to_have_count(0)
