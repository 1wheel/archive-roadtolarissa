var crisp = ['canon-age', 'reruns', 'acquisitions', 'who-gets-credit', 'label-diffs', 'style-historyflow', 'style-fry', 'curators', 'show-overlap', 'elsewhere', 'now', 'makers', 'mediums']
var homage = ['style-isotype', 'style-dubois', 'style-lombardi', 'style-windmap', 'style-stripes', 'style-dear-data', 'style-feltron', 'style-minard']

window.views = window.views || {}

fetch('data/base.json').then(r => r.json()).then(data => {
  draw(d3.select('.views.crisp'), crisp, data)
  draw(d3.select('.views.homage'), homage, data)
})

function draw(parent, slugs, data){
  slugs.forEach(slug => {
    var fn = window.views[slug]
    if (!fn) return console.warn('skipping view, module missing:', slug)
    var sec = parent.append('section').attr('class', 'view view-' + slug).attr('id', slug)
    try {
      fn(sec, data)
    } catch (e){
      console.warn('skipping view, it threw:', slug, e)
      sec.remove()
    }
  })
}
