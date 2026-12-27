(function () {
  // Plain-JS admin page (no build step, same as js/forum.js): core
  // modules come from flarum.reg, mithril is the global `m`.
  // Tabs: certified-merchant directory / application & review
  // records (with approve/reject/revoke) / each merchant's group-buy
  // posts / settings (the registered settings form, unchanged).
  var app = flarum.reg.get('core', 'admin/app');
  var ExtensionPage = flarum.reg.get('core', 'admin/components/ExtensionPage');

  var STATUS = {
    pending: '待审核',
    approved: '已通过',
    rejected: '已驳回',
    revoked: '已撤销',
    incomplete: '待补齐',
    group_only: '已认证（管理员开通）'
  };
  var ACTION = {
    apply: '提交申请',
    approved: '审核通过',
    rejected: '审核驳回',
    revoked: '撤销认证',
    profile: '更新商家资料',
    completed: '补齐商家信息'
  };
  var MATERIAL = {
    uploaded: '已上传，待审核',
    deleted: '已删除',
    none: '无'
  };
  var FILTERS = [
    ['all', '全部'],
    ['pending', '待审核'],
    ['approved', '已通过'],
    ['rejected', '已驳回'],
    ['revoked', '已撤销']
  ];

  function fmtTime(v) {
    if (!v) return '—';
    return String(v).replace('T', ' ').slice(0, 16);
  }
  function fmtSize(v) {
    if (!v) return '';
    return v >= 1048576
      ? '（' + (v / 1048576).toFixed(1) + ' MB）'
      : '（' + Math.max(1, Math.round(v / 1024)) + ' KB）';
  }
  function postLine(p) {
    var bits = [];
    if (p.price) bits.push('¥' + p.price + (p.unit || ''));
    bits.push(p.status_label);
    bits.push('已参团 ' + p.joined_people + (p.min_people ? '/' + p.min_people : '') + ' 人');
    if (p.rating_count > 0) bits.push('★' + p.rating_avg + '（' + p.rating_count + '）');
    if (p.deadline) bits.push('截止 ' + p.deadline);
    return bits.join(' · ');
  }

  class GroupBuyAdminPage extends ExtensionPage {
    constructor() {
      super();
      this.tab = 'records';
      this.filter = 'all';
      this.loaded = false;
      this.error = '';
      this.merchants = [];
      this.otherAuthors = [];
      this.applications = [];
      this.records = [];
      this.counts = {};
    }

    oninit(vnode) {
      super.oninit(vnode);
      this.load();
    }

    load() {
      var self = this;
      app.request({
        method: 'GET',
        url: '/api/hooey/merchant-cert/admin/records?status=' + encodeURIComponent(this.filter)
      }).then(
        function (res) {
          self.merchants = (res && res.merchants) || [];
          self.otherAuthors = (res && res.other_authors) || [];
          self.applications = (res && res.applications) || [];
          self.records = (res && res.records) || [];
          self.counts = (res && res.counts) || {};
          self.loaded = true;
          self.error = '';
          m.redraw();
        },
        function (e) {
          self.error = (e && e.response && e.response.errors && e.response.errors[0]
            && e.response.errors[0].detail) || '加载失败，请刷新重试。';
          self.loaded = true;
          m.redraw();
        }
      );
    }

    setFilter(f) {
      this.filter = f;
      this.load();
    }

    act(url, body) {
      var self = this;
      app.request({ method: 'POST', url: url, body: body || {} }).then(
        function () { self.load(); },
        function () { window.alert('操作失败，请重试。'); }
      );
    }

    approve(id) { this.act('/api/hooey/merchant-cert/admin/' + id + '/approve', {}); }
    reject(id) {
      var note = window.prompt('驳回理由（必填，会通知申请人）', '') || '';
      if (!note.trim()) return;
      this.act('/api/hooey/merchant-cert/admin/' + id + '/reject', { note: note });
    }
    revoke(id) {
      var note = window.prompt('撤销理由（选填，会通知对方）', '') || '';
      this.act('/api/hooey/merchant-cert/admin/' + id + '/revoke', { note: note });
    }
    revokeUser(userId) {
      var note = window.prompt('撤销理由（选填，会通知对方）', '') || '';
      this.act('/api/hooey/merchant-cert/admin/revoke-user', { user_id: userId, note: note });
    }

    table(headers, rows, emptyText) {
      if (!rows.length) return m('p', emptyText);
      var cell = { padding: '6px 10px 6px 0', verticalAlign: 'top' };
      return m('div', { style: { overflowX: 'auto' } }, [
        m('table', { style: { borderCollapse: 'collapse', width: '100%' } }, [
          m('thead', m('tr', headers.map(function (h) {
            return m('th', { style: Object.assign({}, cell, { textAlign: 'left', borderBottom: '1px solid #ddd', whiteSpace: 'nowrap' }) }, h);
          }))),
          m('tbody', rows.map(function (row) {
            return m('tr', row.map(function (c) {
              return m('td', { style: Object.assign({}, cell, { borderBottom: '1px solid #eee' }) }, c);
            }));
          }))
        ])
      ]);
    }

    directoryPane() {
      var self = this;
      return m('div', [
        m('h3', '认证商家名录（' + this.merchants.length + '）'),
        this.table(
          ['商家', '账号', '类别', '联系方式', '状态', '通过/加入时间', '审核人', '团购帖', '操作'],
          this.merchants.map(function (u) {
            return [
              u.shop_name || '—',
              u.display_name,
              u.category || '—',
              u.contact || '—',
              STATUS[u.status] || u.status || '—',
              fmtTime(u.reviewed_at || u.joined_at),
              u.reviewer_name || '—',
              String(u.post_count),
              u.cert_id
                ? m('button.Button', { type: 'button', onclick: function () { self.revoke(u.cert_id); } }, '撤销')
                : m('button.Button', { type: 'button', onclick: function () { self.revokeUser(u.user_id); } }, '撤销')
            ];
          }),
          '暂无认证商家。商家在前台「我的商家认证」申请，审核通过后出现在这里。'
        )
      ]);
    }

    recordsPane() {
      var self = this;
      var pending = this.applications.filter(function (a) { return a.status === 'pending'; });
      return m('div', [
        m('h3', '待审核申请（' + pending.length + '）'),
        this.table(
          ['商家', '申请人', '类别', '联系方式', '简介', '材料', '申请时间', '操作'],
          pending.map(function (a) {
            return [
              a.shop_name,
              a.display_name,
              a.category,
              a.contact,
              a.intro || '—',
              a.has_material
                ? m('a', {
                    href: '/api/hooey/merchant-cert/admin/' + a.id + '/material',
                    target: '_blank', rel: 'noopener'
                  }, '查看材料')
                : '无',
              fmtTime(a.updated_at),
              [
                m('button.Button.Button--primary', {
                  type: 'button', style: { marginRight: '6px' },
                  onclick: function () { self.approve(a.id); }
                }, '通过'),
                m('button.Button', {
                  type: 'button',
                  onclick: function () { self.reject(a.id); }
                }, '驳回')
              ]
            ];
          }),
          '暂无待审核申请。'
        ),
        m('h3', { style: { marginTop: '20px' } }, '申请审核记录'),
        m('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '10px 0' } },
          FILTERS.map(function (f) {
            var n = self.counts[f[0]];
            return m('button.Button' + (self.filter === f[0] ? '.Button--primary' : ''), {
              type: 'button',
              onclick: function () { self.setFilter(f[0]); }
            }, f[1] + (n == null ? '' : '（' + n + '）'));
          })),
        this.table(
          ['商家', '申请人', '记录', '状态', '时间', '审核人', '理由', '材料状态'],
          this.records.map(function (r) {
            var material = (MATERIAL[r.material_status] || r.material_status || '无')
              + (r.material_original_name ? '：' + r.material_original_name : '')
              + fmtSize(r.material_size);
            return [
              r.shop_name || '—',
              r.display_name,
              ACTION[r.action] || r.action,
              STATUS[r.status] || r.status,
              fmtTime(r.created_at),
              r.reviewer_name || '—',
              r.review_note || '—',
              r.material_status === 'uploaded' && r.cert_id
                ? [material + ' ', m('a', {
                    href: '/api/hooey/merchant-cert/admin/' + r.cert_id + '/material',
                    target: '_blank', rel: 'noopener'
                  }, '查看材料')]
                : material
            ];
          }),
          '暂无记录。'
        )
      ]);
    }

    postsPane() {
      function merchantBlock(u, label) {
        return m('div', { style: { marginBottom: '18px' } }, [
          m('h4', (u.shop_name || u.display_name)
            + '（账号 ' + u.display_name + (label ? ' · ' + label : '')
            + ' · ' + u.post_count + ' 帖）'),
          u.posts.length
            ? m('ul', u.posts.map(function (p) {
                return m('li', [
                  m('a', { href: '/d/' + p.id + (p.slug ? '-' + p.slug : ''), target: '_blank', rel: 'noopener' }, p.title),
                  ' ',
                  m('span', { style: { color: '#888' } }, fmtTime(p.created_at) + ' · ' + postLine(p))
                ]);
              }))
            : m('p', '暂无团购帖。')
        ]);
      }
      var blocks = [m('h3', '每位商家的团购帖')];
      if (!this.merchants.length && !this.otherAuthors.length) {
        blocks.push(m('p', '商家团购板块暂无帖子。'));
      }
      this.merchants.forEach(function (u) { blocks.push(merchantBlock(u, '')); });
      if (this.otherAuthors.length) {
        blocks.push(m('h3', { style: { marginTop: '20px' } }, '未认证商家在商家团购的帖子'));
        this.otherAuthors.forEach(function (u) {
          blocks.push(merchantBlock(u, u.status ? (STATUS[u.status] || u.status) : '未认证'));
        });
      }
      return m('div', blocks);
    }

    content() {
      var self = this;
      var tabs = [
        ['directory', '认证商家名录'],
        ['records', '申请审核记录'],
        ['posts', '商家团购帖'],
        ['settings', '设置']
      ];
      return m('div.container', [
        m('h2', 'lk 商家团购'),
        m('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '12px 0' } },
          tabs.map(function (t) {
            return m('button.Button' + (self.tab === t[0] ? '.Button--primary' : ''), {
              type: 'button',
              onclick: function () { self.tab = t[0]; }
            }, t[1]);
          })),
        this.error ? m('div.Alert.Alert--error', this.error) : null,
        !this.loaded && this.tab !== 'settings' ? m('p', '加载中…') : null,
        this.loaded && this.tab === 'directory' ? this.directoryPane() : null,
        this.loaded && this.tab === 'records' ? this.recordsPane() : null,
        this.loaded && this.tab === 'posts' ? this.postsPane() : null,
        this.tab === 'settings'
          ? m('div.ExtensionPage-settings', this.settingsForm(null))
          : null
      ]);
    }
  }

  app.initializers.add('leungking-group-buy-admin', function () {
    var S = function (key, type, label, help) {
      return { setting: 'leungking-group-buy.' + key, type: type, label: label, help: help };
    };
    app.registry.for('leungking-group-buy')
      .registerSetting(S('enabled', 'bool', '开启商家团购', '关闭后商家徽章、明码标价与邻居评价都不再显示，数据保留。'))
      .registerSetting(S('cert_enabled', 'bool', '开启商家认证申请', '登录用户在前台「我的商家认证」申请，商家不需要是认证住户。审核通过自动加入商家用户组；商家码注册后待补齐商家信息，补齐自动完整、不再审核。关闭后不能提交新申请，名录与记录保留。'))
      .registerSetting(S('material_max_mb', 'number', '证明材料图片大小上限（MB）', '证明材料选填。默认 5，范围 1-20。仅 JPG/PNG/WebP，仅管理员可见，审核后自动删除文件。'))
      .registerSetting(S('tag_slug', 'text', '商家团购板块 slug', '该板块的帖子才显示团购卡片。默认 merchants。'))
      .registerSetting(S('merchant_group', 'text', '商家用户组名', '该组成员发帖显示商家徽章，并可填写明码标价。商家认证审核通过或商家码补齐信息后自动加入；待补齐商家不在组内。管理员始终可填写。'))
      .registerSetting(S('resident_group', 'text', '认证住户组名', '该组成员与持有有效房屋认证的住户可写邻居评价。'))
      .registerSetting(S('require_certified_review', 'bool', '仅认证住户可评价', '开启后未认证用户只能看评价，不能写，防止刷评。商家始终不能评价自己的团购。'))
      .registerSetting(S('price_required', 'bool', '团购价必填', '开启后商家保存明码标价时必须填写团购价。'))
      .registerSetting(S('signup_enabled', 'bool', '开启参团报名', '开启后邻居可在帖内报名参团，成团状态（进行中/已成团/已截止）按成团人数与截止日期自动显示。关闭后报名入口与状态都不再显示，报名记录保留。'))
      .registerSetting(S('require_certified_signup', 'bool', '仅认证住户可参团', '开启后未认证用户只能看参团人数，不能报名，防止刷人数。商家始终不能报名自己的团购。'))
      .registerPage(GroupBuyAdminPage);
  });
})();
module.exports = {};
