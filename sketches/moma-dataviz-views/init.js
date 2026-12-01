var crisp = ['s2-most-cast', 'hl-one-person', 's2-casting-sheet', 's2-storyline', 's2-field-buys-walls', 'st-shuffle', 'hl-curators', 's2-full-disclosure', 'divider', 'st-podium', 'hl-pack', 'st-wall-stack', 'st-bought-vs-hung', 'st-storage', 'grid', 'reuse', 'busiest-decade', 'busiest-decade-list', 'one-curator', 'packs', 'null-model', 'pool-exhaustion', 'concentration', 'lifetimes', 'canon-age', 'reruns', 'acquisitions', 'who-gets-credit', 'label-diffs', 'style-historyflow', 'style-fry', 'style-posavec', 'style-wefeelfine', 'curators', 'self-loop', 'cur-scatter', 'cur-scorecard', 'cur-shows-with-repeats', 'cur-intake-taken-up', 'cur-shows-with-acq', 'cur-network', 'who-reshows', 'show-overlap-matrix', 'cadence', 'loans-new-blood', 'intake-kinds', 'debuts-per-year', 'dataviz-vs-rest', 'show-overlap', 'elsewhere', 'cross-museum', 'now', 'makers', 'makers-reuse', 'mediums']
var homage = ['style-isotype', 'style-dubois', 'style-lombardi', 'style-windmap', 'style-stripes', 'style-dear-data', 'style-feltron', 'style-minard', 'style-bayer', 'style-beck', 'style-cooper', 'style-darboven', 'style-fragapane', 'style-koblin', 'style-nightingale', 'style-opte', 'style-stamen', 'style-thinkingmachine', 'style-tufte', 'style-unknownpleasures']

window.views = window.views || {}
window.views['divider'] = sel => sel.style('min-height', null).st({padding: 0, border: 0}).append('hr.hl-divider')

// each view renders only once its section comes within a screen of the viewport;
// rendering all 37 at load ran phones out of memory
fetch('data/base.json').then(r => r.json()).then(data => {
  var io = window.IntersectionObserver && new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return
    io.unobserve(e.target)
    e.target.__render()
  }), {rootMargin: '100% 0px'})
  draw(d3.select('.views.crisp'), crisp, data, io)
  draw(d3.select('.views.homage'), homage, data, io)
  if (location.hash) setTimeout(() => {
    var el = document.getElementById(location.hash.slice(1))
    if (!el) return
    el.scrollIntoView()
    // sections above swap their 900px placeholders for real heights as they render; keep the target pinned until the reader scrolls
    var secs = [].slice.call(document.querySelectorAll('section.view'))
    var ro = window.ResizeObserver && new ResizeObserver(() => el.scrollIntoView())
    if (!ro) return
    secs.slice(0, secs.indexOf(el)).forEach(s => ro.observe(s))
    var stop = () => ro.disconnect()
    ;['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(t => window.addEventListener(t, stop, {passive: true, once: true}))
    setTimeout(stop, 15000)
  })
})

function draw(parent, slugs, data, io){
  slugs.forEach(slug => {
    var fn = window.views[slug]
    if (!fn) return console.warn('skipping view, module missing:', slug)
    var sec = parent.append('section').attr('class', 'view view-' + slug).attr('id', slug).st({minHeight: '900px'})
    sec.node().__render = () => {
      try {
        fn(sec, data)
        // keep the placeholder height while views that fetch their own data load, so the next sections don't all render too
        setTimeout(() => sec.st({minHeight: null}), 2500)
      } catch (e){
        console.warn('skipping view, it threw:', slug, e)
        sec.remove()
      }
    }
    if (io) io.observe(sec.node())
    else sec.node().__render()
  })
}
