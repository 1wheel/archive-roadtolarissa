// In 1989 some New York records cut names to 8 letters (Christopher -> Christop).
// https://www.nancy.cc/2007/11/08/baby-name-data-glitch-1989/
// These rows are nearly all cut-off names
var cutOff = {
  'Christop M': 'Christopher', 'Alexande M': 'Alexander', 'Alexandr F': 'Alexandra or Alexandria'
}
// real names whose 1989 peak is cut-off names
var cutOff1989 = {
  'Elizabet F': 'Elizabeth', 'Catherin F': 'Catherine', 'Katherin F': 'Katherine', 'Stephani F': 'Stephanie',
  'Gabriell F': 'Gabrielle or Gabriella', 'Christin F': 'Christine or Christina', 'Salvator M': 'Salvatore',
  'Elisabet F': 'Elisabeth', 'Charlott F': 'Charlotte'
}
// entries for babies with no name on the record
var noName = ['Unknown', 'Unnamed', 'Notnamed', 'Baby', 'Babyboy', 'Babygirl', 'Infant', 'Male', 'Female', 'Boy', 'Girl']

var names = []
var state = {recent: true, cur: null, locked: null}

function show(d){
  if (!d) return
  state.cur = d
  drawPanel(d)
  drawScatter.hover()
}

drawScatter() // axes first, dots when the data arrives

Promise.all([
  fetch('names.json').then(r => r.json()),
  fetch('causes.json').then(r => r.json()).catch(() => []) // only the cause links
]).then(([rows, causes]) => {
  names = rows
    .map(([name, sex, total, peakYear, peakBirths, firstYear, counts]) =>
      {
      peakYear = firstYear + counts.lastIndexOf(peakBirths) // latest year of a tie
      return {name, sex, total, peakYear, peakBirths, firstYear, counts, share: peakBirths/total, recent: +(peakYear > 2015), lower: name.toLowerCase()}
    })
  var byKey = {}, causeOf = {}
  names.forEach(d => byKey[d.key = d.name + ' ' + d.sex] = d)
  causes.forEach(d => causeOf[d.name + ' ' + d.sex] = d)
  names.forEach(d => {
    d.cut = d.key in cutOff
    d.note = d.cut ? cutOff[d.key] + ', cut off' :
      cutOff1989[d.key] ? 'partly ' + cutOff1989[d.key] + ', cut off' :
      noName.includes(d.name) ? 'probably no name given' :
      d.recent ? 'not settled' : ''
    d.cause = !d.note && causeOf[d.key]
    // say which sex when it's the less common one for the name
    var other = byKey[d.name + (d.sex == 'F' ? ' M' : ' F')]
    d.label = d.name + (other && other.total > d.total ? ' ' + d.sex : '')
    d.after = ' ' + d.peakYear + (d.cut ? ', cut off' : '')
  })

  state.cur = byKey['Kizzy F']
  drawScatter()
  show(state.cur)
  if (document.activeElement == input.node()) drawResults() // typed while loading
}).catch(e => {
  if (!names.length) d3.select('.panel').text('couldn’t load names')
  throw e
})

var chart = d3.select('.chart').node(), size = chart.offsetWidth + ' ' + chart.offsetHeight
d3.select(window).on('resize', () => {
  if (size == chart.offsetWidth + ' ' + chart.offsetHeight) return // phone toolbars
  size = chart.offsetWidth + ' ' + chart.offsetHeight
  drawScatter()
  show(state.cur)
})

d3.select('button.recent').on('click', function(){
  state.recent = !state.recent
  d3.select(this).classed('on', state.recent).attr('aria-pressed', state.recent)
  drawScatter.update()
})

d3.select(window)
  .on('keydown.freeze', () => { if (d3.event.key == 'Shift') d3.select('.hint').classed('frozen', true) })
  .on('keyup.freeze', () => { if (d3.event.key == 'Shift') d3.select('.hint').classed('frozen', false) })
  .on('blur.freeze', () => d3.select('.hint').classed('frozen', false))
  .on('keydown.unlock', () => { if (d3.event.key == 'Escape' && state.locked){ state.locked = null; drawScatter.hover() } })

// search
var input = d3.select('.search input'), results = d3.select('.results'), matches = [], cur = 0

function drawResults(){
  // SSA drops accents, spaces and punctuation: José is Jose, Mary Ann is Maryann
  var typed = input.node().value.trim(), q = typed.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase()
  results.node().hidden = !typed || !names.length
  // exact matches first, bigger peak year on top (Jaime girls, Brittany girls), then the most common (names is sorted by total)
  matches = !q ? [] : names.filter(d => d.lower == q).sort((a, b) => b.peakBirths - a.peakBirths).concat(names.filter(d => d.lower != q && d.lower.startsWith(q))).slice(0, 8)
  cur = Math.min(cur, Math.max(0, matches.length - 1))
  results.html('')
  if (typed && !matches.length) return results.append('div.none').text('under 300 births')
  results.appendMany('div', matches)
    .classed('cur', (d, i) => i == cur)
    .text(d => d.name + (d.sex == 'F' ? ' girls' : ' boys'))
    .on('mousedown', d => { d3.event.preventDefault(); pick(d) })
    .append('span').text(d => d3.format('.1f')(d.share*100) + '%')
}
function pick(d){
  // bring the dot back if it's hidden
  if (d.recent && !state.recent) d3.select('button.recent').node().click()
  state.locked = d
  show(d)
  input.node().value = ''
  input.node().blur()
}
input
  .on('input', () => { cur = 0; drawResults() })
  .on('focus', drawResults)
  .on('blur', () => results.node().hidden = true)
  .on('keydown', () => {
    var k = d3.event.key
    if (k == 'ArrowDown' || k == 'ArrowUp'){
      d3.event.preventDefault()
      cur = (cur + (k == 'ArrowDown' ? 1 : -1) + matches.length) % (matches.length || 1)
      drawResults()
    }
    if (k == 'Enter' && matches[cur]) pick(matches[cur])
    if (k == 'Escape') input.node().blur()
  })
