(function () {
  var box = document.getElementById('tabbar')
  if (!box) return
  var active = box.getAttribute('data-active') || 'home'
  var ICON = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-6h5v6"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    report: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20V11M12 20V4M19 20V8"/><path d="M3 20h18"/></svg>',
    mine: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6"/></svg>'
  }
  var items = [
    { k: 'home', t: '首页' },
    { k: 'calendar', t: '日历' },
    { add: true },
    { k: 'report', t: '报表' },
    { k: 'mine', t: '我的' }
  ]
  var html = ''
  items.forEach(function (it) {
    if (it.add) {
      html += '<div class="tb-add"><div class="plus">+</div></div>'
      return
    }
    html += '<div class="tb' + (active === it.k ? ' on' : '') + '"><span class="tbico">' + ICON[it.k] + '</span><span class="tbtxt">' + it.t + '</span></div>'
  })
  box.innerHTML = html
})()
