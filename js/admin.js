(function () {
  var app = flarum.reg.get('core', 'admin/app');
  app.initializers.add('leungking-group-buy-admin', function () {
    var S = function (key, type, label, help) {
      return { setting: 'leungking-group-buy.' + key, type: type, label: label, help: help };
    };
    app.registry.for('leungking-group-buy')
      .registerSetting(S('enabled', 'bool', '开启商家团购', '关闭后商家徽章、明码标价与邻居评价都不再显示，数据保留。'))
      .registerSetting(S('tag_slug', 'text', '商家团购板块 slug', '该板块的帖子才显示团购卡片。默认 merchants。'))
      .registerSetting(S('merchant_group', 'text', '商家用户组名', '该组成员发帖显示商家徽章，并可填写明码标价。管理员始终可填写。'))
      .registerSetting(S('resident_group', 'text', '认证住户组名', '该组成员与持有有效房屋认证的住户可写邻居评价。'))
      .registerSetting(S('require_certified_review', 'bool', '仅认证住户可评价', '开启后未认证用户只能看评价，不能写，防止刷评。商家始终不能评价自己的团购。'))
      .registerSetting(S('price_required', 'bool', '团购价必填', '开启后商家保存明码标价时必须填写团购价。'))
      .registerSetting(S('signup_enabled', 'bool', '开启参团报名', '开启后邻居可在帖内报名参团，成团状态（进行中/已成团/已截止）按成团人数与截止日期自动显示。关闭后报名入口与状态都不再显示，报名记录保留。'))
      .registerSetting(S('require_certified_signup', 'bool', '仅认证住户可参团', '开启后未认证用户只能看参团人数，不能报名，防止刷人数。商家始终不能报名自己的团购。'));
  });
})();
module.exports = {};
