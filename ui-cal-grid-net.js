(function () {
  var box = document.getElementById('calgrid')
  if (!box) return
  var start = parseInt(box.getAttribute('data-start') || '10', 10)
  var end = parseInt(box.getAttribute('data-end') || '16', 10)
  var sel = parseInt(box.getAttribute('data-sel') || '16', 10)
  // 每日净额：收入-支出；无流水日视为 0
  var nets = {};
  (box.getAttribute('data-nets') || '').split(',').forEach(function (kv) {
    var p = kv.split(':')
    if (p.length === 2) nets[parseInt(p[0], 10)] = parseFloat(p[1])
  })
  function fmt(v) {
    if (v === 0) return '0.00'
    return (v > 0 ? '+' : '-') + Math.abs(v).toFixed(2)
  }
  var html = ['日','一','二','三','四','五','六'].map(function (w) {
    return '<span class="c-head">' + w + '</span>'
  }).join('')
  html += '<span class="c-mute">29</span><span class="c-mute">30</span>'
  for (var d = 1; d <= 31; d++) {
    var v = nets[d] || 0
    var cls = 'c-day' + (d >= start && d <= end ? ' c-inrange' : '') + (d === sel ? ' c-sel' : '')
    var vc = v > 0 ? 'pos' : (v < 0 ? 'neg' : 'zero')
    html += '<span class="' + cls + '"><b>' + d + '</b><i class="c-val ' + vc + '">' + fmt(v) + '</i></span>'
  }
  html += '<span class="c-mute">1月</span><span class="c-mute">2</span>'
  box.innerHTML = html
})()
