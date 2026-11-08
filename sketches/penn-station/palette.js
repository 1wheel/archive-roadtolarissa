// One palette and one type stack for both the schematic and the 3D view.
// Orange = NJ Transit, green = LIRR, brown = West End Concourse and Moynihan,
// gray-beige = the shared 8th Ave and Exit Concourses.
window.PENN_PALETTE = {
  font: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  ink: '#222',
  njt: '#d8651f', njtTint: '#f7e0cd', njtMid: '#e8955f', njtLight: '#f2c4a3',
  shared: '#eba77a',                       // tracks 13-16, used by all three railroads
  lirr: '#5d7f3e', lirrTint: '#e0e8d5', lirrLight: '#bccdaa',
  west: '#8a6d3b', westTint: '#ede3cd', westMid: '#c9b48a',
  neutral: '#8f8470', neutralTint: '#ddd4c1', neutralMid: '#bdb4a1',
  platform: '#d6d1c5',
  r123: '#ee352e', ace: '#0039a6', seven: '#b933ad',
  highline: '#5b7a4a'
}

// One fetch per data file for every figure on the page. Callers that change the
// data must copy it first (explore.js does).
;(function(){
  var cache = {}, base = (document.currentScript && document.currentScript.src || '').replace(/palette\.js.*$/, '')
  window.pennJSON = function(name){
    if (!cache[name]) cache[name] = fetch(base + 'data/' + name).then(function(r){ if (!r.ok) throw new Error(name + ' ' + r.status); return r.json() })
    return cache[name]
  }
})()
