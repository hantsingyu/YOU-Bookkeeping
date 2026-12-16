(function () {
  var box = document.getElementById('calgrid')
  if (!box) return
  var start = parseInt(box.getAttribute('data-start') || '16', 10)
  var end = parseInt(box.getAttribute('data-end') || '16', 10)
  var sel = parseInt(box.getAttribute('data-sel') || '16', 10)
  var dots = (box.getAttribute('data-dots') || '').split(',').map(Number)
  var html = ['日','一','二','三','四','五','六'].map(function (w) {
    return '<span class="c-head">' + w + '</span>'
  }).join('')
  // 11月29(日)、30(一) 占位
  html += '<span class="c-mute">29</span><span class="c-mute">30</span>'
  for (var d = 1; d <= 31; d++) {
    var cls = 'c-day'
    if (d >= start && d <= end) cls += ' c-inrange'
    if (d === sel) cls += ' c-sel'
    html += '<span class="' + cls + '">' + d +
      (dots.indexOf(d) >= 0 ? '<i class="c-dot"></i>' : '') + '</span>'
  }
  html += '<span class="c-mute">1月</span><span class="c-mute">2</span>'
  box.innerHTML = html
})()
