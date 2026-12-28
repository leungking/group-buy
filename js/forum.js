(function () {
  function payload() {
    try { return JSON.parse(document.getElementById('flarum-json-payload').textContent) || {}; }
    catch (e) { return {}; }
  }
  function csrf() { return (payload().session || {}).csrfToken || ''; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function discussionId() {
    var m = window.location.pathname.match(/^\/d\/(\d+)(?:[-/]|$)/);
    return m ? parseInt(m[1], 10) : null;
  }
  function starsText(n) {
    var out = '';
    for (var i = 1; i <= 5; i++) out += i <= n ? '★' : '☆';
    return out;
  }

  var CSS = ''
    + '.gb-card{border:1px solid var(--control-bg,#e3e8ea);border-left:4px solid #b45309;'
    + 'border-radius:8px;padding:10px 14px;margin:0 0 14px;background:var(--body-bg,#fff);color:var(--text-color,#222)}'
    + '.gb-head{display:flex;flex-wrap:wrap;align-items:center;gap:8px}'
    + '.gb-badge{background:#b45309;color:#fff;border-radius:4px;padding:1px 8px;font-size:13px;font-weight:600;white-space:nowrap}'
    + '.gb-badge-warn{background:transparent;color:#b45309;border:1px solid #b45309;border-radius:4px;padding:0 7px;font-size:13px;white-space:nowrap}'
    + '.gb-note{color:var(--muted-color,#888);font-size:13px}'
    + '.gb-spacer{flex:1}'
    + '.gb-price{font-size:22px;font-weight:700;color:#b45309;white-space:nowrap}'
    + '.gb-original{color:var(--muted-color,#888);text-decoration:line-through;font-size:14px;white-space:nowrap}'
    + '.gb-fields{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:8px;font-size:14px}'
    + '.gb-fields b{font-weight:600}'
    + '.gb-rating{font-size:14px;white-space:nowrap}'
    + '.gb-stars{color:#f59e0b;letter-spacing:1px}'
    + '.gb-btn{border:1px solid var(--control-bg,#d8dee2);background:transparent;color:var(--text-color,#222);'
    + 'border-radius:6px;padding:3px 10px;font-size:13px;cursor:pointer;white-space:nowrap}'
    + '.gb-btn:hover{border-color:#b45309;color:#b45309}'
    + '.gb-btn-primary{background:#b45309;border-color:#b45309;color:#fff}'
    + '.gb-btn-primary:hover{color:#fff;opacity:.9}'
    + '.gb-reviews{margin-top:10px;border-top:1px solid var(--control-bg,#e3e8ea);padding-top:8px}'
    + '.gb-review{padding:6px 0;font-size:14px}'
    + '.gb-review .gb-time{color:var(--muted-color,#888);font-size:12px;margin-left:6px}'
    + '.gb-review .gb-del{margin-left:8px;font-size:12px;color:var(--muted-color,#888);cursor:pointer;background:none;border:none;padding:0}'
    + '.gb-form{margin-top:10px}'
    + '.gb-form-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}'
    + '.gb-input{border:1px solid var(--control-bg,#d8dee2);border-radius:6px;padding:5px 8px;font-size:14px;'
    + 'background:var(--body-bg,#fff);color:var(--text-color,#222);max-width:100%}'
    + '.gb-star-btn{background:none;border:none;font-size:22px;line-height:1;cursor:pointer;color:#d1d5db;padding:0 1px}'
    + '.gb-star-btn.gb-on{color:#f59e0b}'
    // One-line hint. The composer controls (minimize/full-screen/close)
    // sit absolute at the top inline-end (core reserves 120px for them,
    // more in full-screen where the buttons grow), so the hint box
    // itself stops 168px short of that edge instead of running under
    // the icons. On phones the controls move into the header band and
    // the title is pulled up over the composer top, so the hint keeps
    // top padding to stay clear of it.
    + '.gb-hint{border:1px solid #b45309;border-radius:8px;padding:6px 12px;margin:8px 168px 8px 8px;font-size:14px;'
    + 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;background:var(--body-bg,#fff);color:var(--text-color,#222)}'
    + '.gb-hint-text{flex:0 1 auto;min-width:0;white-space:nowrap}'
    + '.gb-hint .gb-btn{flex:0 0 auto}'
    + '.Composer.minimized .gb-hint{display:none}'
    + '@media (max-width:767px){.gb-hint{margin:8px;padding-top:40px}}'
    + '.gb-list-badge{background:#b45309;color:#fff;border-radius:4px;padding:0 6px;font-size:12px;'
    + 'font-weight:600;margin-left:6px;white-space:nowrap;vertical-align:middle}'
    + '.gb-list-meta{color:#b45309;font-size:13px;margin-left:6px;white-space:nowrap}'
    + '.gb-status{border-radius:4px;padding:1px 8px;font-size:13px;font-weight:600;white-space:nowrap;color:#fff;background:#15803d}'
    + '.gb-status-formed{background:#1d4ed8}'
    + '.gb-status-closed{background:#6b7280}'
    + '.gb-signup{margin-top:10px;border-top:1px solid var(--control-bg,#e3e8ea);padding-top:8px}'
    + '.gb-progress{height:8px;border-radius:999px;background:var(--control-bg,#e3e8ea);margin-top:6px;overflow:hidden}'
    + '.gb-progress-bar{height:100%;background:#15803d;border-radius:999px}'
    + '.gb-progress-bar-formed{background:#1d4ed8}'
    + '.gb-signup-names{margin-top:6px;font-size:14px;line-height:1.7}'
    + '.gb-list-status{border-radius:4px;padding:0 6px;font-size:12px;font-weight:600;margin-left:6px;'
    + 'white-space:nowrap;vertical-align:middle;color:#fff;background:#15803d}'
    + '.gb-list-status-formed{background:#1d4ed8}'
    + '.gb-list-status-closed{background:#6b7280}';
  function injectCss() {
    if (document.getElementById('gb-css')) return;
    var style = document.createElement('style');
    style.id = 'gb-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  function api(method, path, body) {
    var opts = { method: method, headers: {}, credentials: 'same-origin' };
    if (method !== 'GET') {
      opts.headers['Content-Type'] = 'application/json';
      opts.headers['X-CSRF-Token'] = csrf();
      opts.body = JSON.stringify(body || {});
    }
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) {
          var msg = (j.errors && j.errors[0] && j.errors[0].detail) || ('请求失败（' + r.status + '）');
          throw new Error(msg);
        }
        return j.data || {};
      });
    });
  }

  // ---- discussion page card ----
  var currentId = null;
  var loadingId = null;
  var data = null;
  var editingOffer = false;
  var myStars = 0;

  function anchor() {
    return document.querySelector('.DiscussionPage-stream .PostStream')
      || document.querySelector('.PostStream')
      || document.querySelector('.DiscussionPage-stream');
  }
  function removeCard() {
    var el = document.getElementById('gb-root');
    if (el) el.remove();
  }

  function offerFormHtml() {
    var o = data.offer || {};
    function field(label, id, value, attrs) {
      return '<label class="gb-note">' + label + ' <input class="gb-input" id="' + id + '" value="'
        + esc(value == null ? '' : value) + '" ' + (attrs || '') + '></label>';
    }
    return '<div class="gb-form" id="gb-offer-form">'
      + '<div class="gb-note">明码标价：邻居在帖子顶部直接看到，价格透明才有人跟团。</div>'
      + '<div class="gb-form-row">'
      + field('团购价 ¥', 'gb-f-price', o.price, 'inputmode="decimal" placeholder="如 29.9" size="8"')
      + field('单位', 'gb-f-unit', o.unit, 'placeholder="如 /斤、/箱" size="8" maxlength="20"')
      + field('原价 ¥', 'gb-f-original', o.original_price, 'inputmode="decimal" size="8"')
      + field('成团人数', 'gb-f-min', o.min_people, 'inputmode="numeric" size="6"')
      + field('截止日期', 'gb-f-deadline', o.deadline, 'type="date"')
      + field('取货地点', 'gb-f-pickup', o.pickup, 'placeholder="如 小区门口" size="14" maxlength="100"')
      + '</div><div class="gb-form-row">'
      + '<button type="button" class="gb-btn gb-btn-primary" id="gb-offer-save">保存明码标价</button>'
      + (data.offer ? '<button type="button" class="gb-btn" id="gb-offer-cancel">取消</button>' : '')
      + '</div></div>';
  }

  function signupHtml() {
    if (!data.signup_enabled) return '';
    var min = data.offer && data.offer.min_people;
    var joined = data.joined_people || 0;
    var html = '<div class="gb-signup"><b>参团报名</b> <span>已参团 <b>' + joined + ' 人</b>';
    if (min) html += ' / 成团需 ' + min + ' 人';
    if (data.joined_quantity && data.joined_quantity !== joined) {
      html += '（共 ' + data.joined_quantity + ' 份）';
    }
    html += '</span>';
    if (data.status === 'open' && min && joined < min) {
      html += ' <span class="gb-note">还差 ' + (min - joined) + ' 人成团</span>';
    }
    if (min) {
      var pct = Math.min(100, Math.round(joined * 100 / min));
      html += '<div class="gb-progress"><div class="gb-progress-bar'
        + (data.status === 'formed' ? ' gb-progress-bar-formed' : '')
        + '" style="width:' + pct + '%"></div></div>';
    }
    if (data.signups && data.signups.length) {
      html += '<div class="gb-signup-names">参团邻居：' + data.signups.map(function (s) {
        return esc(s.label) + (s.quantity > 1 ? ' ×' + s.quantity : '');
      }).join('、') + '</div>';
    }
    if (data.can_signup) {
      html += '<div class="gb-form-row"><label class="gb-note">份数 '
        + '<input class="gb-input" id="gb-signup-qty" type="number" min="1" max="99" size="4" value="'
        + esc(data.my_quantity || 1) + '"></label>'
        + '<button type="button" class="gb-btn gb-btn-primary" id="gb-signup-save">'
        + (data.my_quantity ? '更新份数' : '我要参团') + '</button>'
        + (data.my_quantity
          ? '<button type="button" class="gb-btn" id="gb-signup-cancel">取消参团</button>' : '')
        + '</div>';
    } else if (data.signup_block_reason) {
      html += '<div class="gb-note" style="margin-top:6px">' + esc(data.signup_block_reason) + '</div>';
    }
    html += '</div>';
    return html;
  }

  function reviewFormHtml() {
    if (!data.can_review) {
      return data.review_block_reason
        ? '<div class="gb-note" style="margin-top:8px">' + esc(data.review_block_reason) + '</div>' : '';
    }
    var mine = data.my_review || {};
    var html = '<div class="gb-form" id="gb-review-form"><div class="gb-form-row">'
      + '<span>' + (data.my_review ? '我的评价' : '邻居评价') + '</span><span id="gb-star-picker">';
    for (var i = 1; i <= 5; i++) {
      html += '<button type="button" class="gb-star-btn' + (i <= myStars ? ' gb-on' : '')
        + '" data-stars="' + i + '" aria-label="' + i + '星">★</button>';
    }
    html += '</span></div><div class="gb-form-row">'
      + '<input class="gb-input" id="gb-review-comment" maxlength="500" size="36" '
      + 'placeholder="说说品质、份量、取货方不方便" value="' + esc(mine.comment || '') + '">'
      + '<button type="button" class="gb-btn gb-btn-primary" id="gb-review-save">'
      + (data.my_review ? '更新评价' : '发表评价') + '</button></div></div>';
    return html;
  }

  function render() {
    var id = discussionId();
    if (!id || !data || data.discussion_id !== id || data.enabled === false || !data.is_group_buy) {
      removeCard();
      return;
    }
    var host = anchor();
    if (!host) return;

    var html = '<div class="gb-card"><div class="gb-head">';
    if (data.author_is_merchant) html += '<span class="gb-badge">商家</span>'
      + (data.author_shop_name ? '<span><b>' + esc(data.author_shop_name) + '</b>'
        + (data.author_category ? ' <span class="gb-note">' + esc(data.author_category) + '</span>' : '') + '</span>' : '');
    else html += '<span class="gb-badge-warn">未认证商家</span>';
    if (data.author_label) html += '<span>' + esc(data.author_label) + '</span>';
    if (data.signup_enabled && data.status_label) {
      html += '<span class="gb-status gb-status-' + esc(data.status) + '">' + esc(data.status_label) + '</span>';
    }
    if (data.offer && data.offer.price) {
      html += '<span class="gb-price">¥' + esc(data.offer.price) + esc(data.offer.unit || '') + '</span>';
      if (data.offer.original_price) {
        html += '<span class="gb-original">原价 ¥' + esc(data.offer.original_price) + '</span>';
      }
    } else if (!data.can_edit_offer) {
      html += '<span class="gb-note">商家尚未填写明码标价</span>';
    }
    if (data.rating_count > 0) {
      html += '<span class="gb-rating"><span class="gb-stars">' + starsText(Math.round(data.rating_avg))
        + '</span> ' + esc(data.rating_avg) + ' 分（' + data.rating_count + ' 位邻居评价）</span>';
    }
    html += '<span class="gb-spacer"></span>';
    if (data.can_edit_offer && data.offer && !editingOffer) {
      html += '<button type="button" class="gb-btn" id="gb-offer-edit">修改明码标价</button>';
    }
    html += '</div>';

    if (data.offer && (data.offer.min_people || data.offer.deadline || data.offer.pickup)) {
      html += '<div class="gb-fields">';
      if (data.offer.min_people) html += '<span>成团人数 <b>' + data.offer.min_people + ' 人</b></span>';
      if (data.offer.deadline) html += '<span>截止 <b>' + esc(data.offer.deadline) + '</b></span>';
      if (data.offer.pickup) html += '<span>取货 <b>' + esc(data.offer.pickup) + '</b></span>';
      html += '</div>';
    }

    if (data.can_edit_offer && (editingOffer || !data.offer)) html += offerFormHtml();

    html += signupHtml();

    html += '<div class="gb-reviews"><b>邻居评价</b>';
    if (data.reviews && data.reviews.length) {
      html += data.reviews.map(function (r) {
        return '<div class="gb-review"><span class="gb-stars">' + starsText(r.stars) + '</span> '
          + esc(r.label)
          + (r.comment ? '：' + esc(r.comment) : '')
          + (r.created_at ? '<span class="gb-time">' + esc(r.created_at) + '</span>' : '')
          + (r.can_delete ? '<button type="button" class="gb-del" data-review-id="' + r.id + '">删除</button>' : '')
          + '</div>';
      }).join('');
    } else {
      html += '<div class="gb-note" style="margin-top:4px">暂无评价，买过的邻居来说一句。</div>';
    }
    html += reviewFormHtml();
    html += '</div></div>';

    var root = document.getElementById('gb-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'gb-root';
      host.parentNode.insertBefore(root, host);
    } else if (host.parentNode && (root.parentNode !== host.parentNode
        || (root.compareDocumentPosition(host) & Node.DOCUMENT_POSITION_PRECEDING))) {
      // Only move when not already before host. Several plugin cards
      // share this anchor; each insisting on being immediately before
      // it makes them re-insert each other via MutationObserver in a
      // tight loop that freezes the page.
      host.parentNode.insertBefore(root, host);
    }
    if (root.dataset.html !== html) {
      root.innerHTML = html;
      root.dataset.html = html;
      bindCard(id);
    }
  }

  function fieldValue(id) {
    var el = document.getElementById(id);
    return el ? el.value.trim() : '';
  }

  function bindCard(id) {
    var edit = document.getElementById('gb-offer-edit');
    if (edit) edit.addEventListener('click', function () { editingOffer = true; render(); });
    var cancel = document.getElementById('gb-offer-cancel');
    if (cancel) cancel.addEventListener('click', function () { editingOffer = false; render(); });
    var save = document.getElementById('gb-offer-save');
    if (save) save.addEventListener('click', function () {
      api('POST', '/api/hooey/group-buy/' + id + '/offer', {
        price: fieldValue('gb-f-price'),
        unit: fieldValue('gb-f-unit'),
        original_price: fieldValue('gb-f-original'),
        min_people: fieldValue('gb-f-min'),
        deadline: fieldValue('gb-f-deadline'),
        pickup: fieldValue('gb-f-pickup')
      }).then(function (d) { data = d; editingOffer = false; render(); })
        .catch(function (e) { window.alert(e.message); });
    });

    var signupSave = document.getElementById('gb-signup-save');
    if (signupSave) signupSave.addEventListener('click', function () {
      var qty = parseInt(fieldValue('gb-signup-qty'), 10);
      if (!qty || qty < 1 || qty > 99) { window.alert('份数不正确（1 到 99）。'); return; }
      api('POST', '/api/hooey/group-buy/' + id + '/signup', { quantity: qty })
        .then(function (d) { data = d; render(); })
        .catch(function (e) { window.alert(e.message); });
    });
    var signupCancel = document.getElementById('gb-signup-cancel');
    if (signupCancel) signupCancel.addEventListener('click', function () {
      if (!window.confirm('取消参团？')) return;
      api('POST', '/api/hooey/group-buy/' + id + '/signup/cancel', {})
        .then(function (d) { data = d; render(); })
        .catch(function (e) { window.alert(e.message); });
    });

    var picker = document.getElementById('gb-star-picker');
    if (picker) {
      picker.querySelectorAll('.gb-star-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          myStars = parseInt(btn.dataset.stars, 10);
          picker.querySelectorAll('.gb-star-btn').forEach(function (b) {
            b.classList.toggle('gb-on', parseInt(b.dataset.stars, 10) <= myStars);
          });
        });
      });
    }
    var reviewSave = document.getElementById('gb-review-save');
    if (reviewSave) reviewSave.addEventListener('click', function () {
      if (!myStars) { window.alert('请先点星星打分。'); return; }
      api('POST', '/api/hooey/group-buy/' + id + '/review', {
        stars: myStars,
        comment: fieldValue('gb-review-comment')
      }).then(function (d) { data = d; render(); })
        .catch(function (e) { window.alert(e.message); });
    });
    document.querySelectorAll('#gb-root .gb-del').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!window.confirm('删除这条评价？')) return;
        api('POST', '/api/hooey/group-buy/' + id + '/review/delete', {
          review_id: parseInt(btn.dataset.reviewId, 10)
        }).then(function (d) { data = d; render(); })
          .catch(function (e) { window.alert(e.message); });
      });
    });
  }

  function load(id) {
    if (loadingId === id) return;
    loadingId = id;
    api('GET', '/api/hooey/group-buy/' + id).then(function (d) {
      if (discussionId() !== id) return;
      data = d;
      currentId = id;
      editingOffer = false;
      myStars = (d.my_review && d.my_review.stars) || 0;
      render();
    }).catch(function () {
      if (discussionId() === id) removeCard();
    }).then(function () {
      if (loadingId === id) loadingId = null;
    });
  }

  // ---- discussion list badges ----
  var listLoading = false;
  function decorateList() {
    if (listLoading) return;
    var items = [];
    document.querySelectorAll('.DiscussionListItem[data-id]').forEach(function (el) {
      if (!el.dataset.gbDone) items.push(el);
    });
    if (!items.length) return;
    listLoading = true;
    var ids = items.map(function (el) { return el.dataset.id; }).join(',');
    api('GET', '/api/hooey/group-buy-list?ids=' + encodeURIComponent(ids)).then(function (d) {
      var map = d.items || {};
      items.forEach(function (el) {
        el.dataset.gbDone = '1';
        var info = map[el.dataset.id];
        if (!info) return;
        var title = el.querySelector('.DiscussionListItem-title');
        if (!title) return;
        var extra = '';
        if (info.author_is_merchant) extra += '<span class="gb-list-badge">商家</span>';
        if (info.price) extra += '<span class="gb-list-meta">¥' + esc(info.price) + esc(info.unit || '') + '</span>';
        if (info.signup_enabled && info.status_label) {
          extra += '<span class="gb-list-status gb-list-status-' + esc(info.status) + '">'
            + esc(info.status_label) + '</span>';
          if (info.joined_people > 0 || info.min_people) {
            extra += '<span class="gb-list-meta">已参团 ' + (info.joined_people || 0)
              + (info.min_people ? '/' + info.min_people : '') + ' 人</span>';
          }
        }
        if (info.rating_count > 0) {
          extra += '<span class="gb-list-meta">★' + esc(info.rating_avg) + '（' + info.rating_count + '）</span>';
        }
        if (extra) title.insertAdjacentHTML('beforeend', extra);
      });
    }).catch(function () {
      items.forEach(function (el) { el.dataset.gbDone = '1'; });
    }).then(function () { listLoading = false; });
  }

  // ---- composer hint + clear-price template ----
  var config = null;
  var configLoading = false;
  var configRefetched = false;
  function loadConfig() {
    if (config || configLoading) return;
    configLoading = true;
    api('GET', '/api/hooey/group-buy-config').then(function (d) { config = d; })
      .catch(function () { config = { enabled: false }; })
      .then(function () {
        configLoading = false;
        maybeRedirectIncomplete();
        if (window.m && window.m.redraw) window.m.redraw();
        tick();
      });
  }
  // Merchant invite code, profile not completed: send the user to
  // 补齐商家信息 once per browser session (no loop — the board banner
  // and the user menu keep prompting after that).
  function maybeRedirectIncomplete() {
    if (!config || !config.profile_incomplete || !config.user_id) return;
    var key = 'merchant-profile-incomplete-' + config.user_id;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, '1');
    } catch (e) { /* private mode: still redirect once below */ }
    if (window.location.pathname !== '/merchant-cert') {
      window.location.href = '/merchant-cert';
    }
  }
  var TEMPLATE = '【明码标价】\n团购价：¥ / \n原价：¥\n成团人数：\n截止日期：\n取货地点：\n商家身份与联系方式：\n';
  function composerHint() {
    if (!config) { loadConfig(); return; }
    document.querySelectorAll('.Composer').forEach(function (composer) {
      var existing = composer.querySelector('.gb-hint');
      var onTagPage = window.location.pathname === '/t/' + config.tag_slug
        || window.location.pathname.indexOf('/t/' + config.tag_slug + '/') === 0;
      var tagSelected = false;
      var anyTagSelected = false;
      composer.querySelectorAll('.TagLabel').forEach(function (el) {
        anyTagSelected = true;
        if (el.textContent.trim() === '商家团购') tagSelected = true;
      });
      var show = config.enabled !== false && (tagSelected || (!anyTagSelected && onTagPage));
      if (!show) {
        if (existing) existing.remove();
        return;
      }
      var hintState = config.profile_incomplete ? 'incomplete' : 'price';
      if (existing && existing.dataset.gbState === hintState) return;
      if (existing) existing.remove();

      var hint = document.createElement('div');
      hint.className = 'gb-hint';
      hint.dataset.gbState = hintState;
      if (config.profile_incomplete) {
        hint.innerHTML = '<span class="gb-hint-text"><b>补齐商家信息后可在商家团购发帖</b></span>'
          + '<a class="gb-btn" href="/merchant-cert">补齐商家信息</a>';
        composer.insertBefore(hint, composer.firstChild);
        return;
      }
      hint.innerHTML = '<span class="gb-hint-text"><b>商家团购请明码标价</b></span>'
        + '<button type="button" class="gb-btn gb-template">插入模板</button>';
      composer.insertBefore(hint, composer.firstChild);
      hint.querySelector('.gb-template').addEventListener('click', function () {
        var textarea = composer.querySelector('textarea');
        if (!textarea) return;
        if (textarea.value.indexOf('【明码标价】') === -1) {
          textarea.value = TEMPLATE + textarea.value;
          textarea.dispatchEvent(new Event('input', { bubbles: true }));
        }
        textarea.focus();
      });
    });
  }

  function tick() {
    // Registered/logged in without a page reload: refetch config so
    // a 待补齐 merchant is redirected to 补齐商家信息 right away.
    if (config && !config.user_id && !configLoading && !configRefetched
        && document.querySelector('.SessionDropdown')) {
      // Once per page load only: if the refetched config still has
      // no user_id, refetching on every DOM mutation is a tight
      // loop that makes the page unresponsive.
      configRefetched = true;
      config = null;
      loadConfig();
    }
    var id = discussionId();
    if (!id) {
      if (currentId !== null) { currentId = null; data = null; removeCard(); }
    } else if (id !== currentId) {
      data = null;
      removeCard();
      load(id);
    } else {
      render();
    }
    decorateList();
    composerHint();
    merchantCertBanner();
  }


  // ---- merchant certification (/merchant-cert) ----
  // Any logged-in account may apply; merchants do not need to be
  // certified residents. Approval joins the merchant group (badge +
  // clear-price editing). Admins review on the same page; the full
  // directory / history / per-merchant posts live in the admin
  // extension page.
  var MC_STATUS = { pending: '待审核', incomplete: '待补齐', approved: '已通过', rejected: '已驳回', revoked: '已撤销' };
  var MC_CSS = '.mc-wrap{max-width:760px;margin:0 auto;padding:16px}'
    + '.mc-card{border:1px solid var(--control-bg,#e3e8ea);border-radius:10px;padding:16px;margin:0 0 14px;background:var(--body-bg,#fff);color:var(--text-color,#222)}'
    + '.mc-card h2{margin:0 0 8px;font-size:20px}.mc-card h3{margin:0 0 8px}'
    + '.mc-note{color:var(--muted-color,#888);font-size:13px}'
    + '.mc-badge{display:inline-block;background:#b45309;color:#fff;border-radius:4px;padding:1px 8px;font-size:13px;font-weight:600}'
    + '.mc-btn{border:1px solid var(--control-bg,#d8dee2);background:transparent;color:var(--text-color,#222);border-radius:6px;padding:5px 14px;font-size:14px;cursor:pointer;white-space:nowrap}'
    + '.mc-btn:hover{border-color:#b45309;color:#b45309}'
    + '.mc-btn-primary{background:#b45309;border-color:#b45309;color:#fff;font-weight:600}'
    + '.mc-btn-primary:hover{color:#fff;opacity:.9}'
    + '.mc-input{width:100%;box-sizing:border-box;border:1px solid var(--control-bg,#d8dee2);border-radius:6px;padding:7px 9px;background:var(--body-bg,#fff);color:var(--text-color,#222);font-size:14px;margin:4px 0 10px}'
    + '.mc-label{font-size:14px;font-weight:600}'
    + '.mc-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 0;border-top:1px solid var(--control-bg,#eee)}'
    + '.mc-row:first-of-type{border-top:none}.mc-spacer{flex:1}'
    + '.mc-msg{margin-top:8px;font-size:14px}';

  function mcApi(method, path, body) {
    var opts = { method: method, headers: { 'X-CSRF-Token': csrf() }, credentials: 'same-origin' };
    if (body && !(body instanceof FormData)) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    } else if (body) {
      opts.body = body;
    }
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        return { ok: r.ok, status: r.status, j: j };
      });
    });
  }
  function mcError(j) {
    var detail = j && j.errors && j.errors[0] && j.errors[0].detail;
    return detail === 'shop_name_required' ? '请填写商家名称。'
      : detail === 'category_required' ? '请填写经营类别。'
      : detail === 'contact_required' ? '请填写联系方式。'
      : detail === 'already_pending' ? '申请已在审核中。'
      : detail === 'material_too_large' ? '材料图片太大了，请压缩后重试。'
      : detail === 'material_type_invalid' ? '材料只支持 JPG/PNG/WebP 图片。'
      : detail === 'material_upload_failed' ? '材料上传失败，请重试。'
      : detail === 'login_required' ? '请先登录。'
      : '提交失败，请重试。';
  }

  function mcFormHtml(appRow, submitLabel, withMaterial) {
    var a = appRow || {};
    return '<label class="mc-label">商家名称（必填）</label>'
      + '<input class="mc-input" id="mc-shop" maxlength="50" placeholder="如 鲜果店" value="' + esc(a.shop_name || '') + '">'
      + '<label class="mc-label">经营类别（必填）</label>'
      + '<input class="mc-input" id="mc-category" maxlength="30" placeholder="如 水果、餐饮、家政、装修" value="' + esc(a.category || '') + '">'
      + '<label class="mc-label">联系方式（必填，仅管理员可见）</label>'
      + '<input class="mc-input" id="mc-contact" maxlength="100" placeholder="电话或微信" value="' + esc(a.contact || '') + '">'
      + '<label class="mc-label">简介（选填）</label>'
      + '<input class="mc-input" id="mc-intro" maxlength="500" placeholder="一句话介绍" value="' + esc(a.intro || '') + '">'
      + (withMaterial
        ? '<label class="mc-label">证明材料（选填）：营业执照或门店照片，遮住证件号码。仅管理员审核时可见，审核后自动删除。</label>'
          + '<p><input type="file" id="mc-material" accept="image/jpeg,image/png,image/webp"></p>'
        : '')
      + '<p><button class="mc-btn mc-btn-primary" id="mc-apply">' + submitLabel + '</button></p>'
      + '<div class="mc-msg" id="mc-msg"></div>';
  }

  function renderMerchantCertPage(root) {
    if (!document.getElementById('mc-style')) {
      var st = document.createElement('style');
      st.id = 'mc-style';
      st.textContent = MC_CSS;
      document.head.appendChild(st);
    }
    root.innerHTML = '<div class="mc-wrap"><div class="mc-card">加载中…</div></div>';
    mcApi('GET', '/api/hooey/merchant-cert/me').then(function (res) {
      var wrap = root.querySelector('.mc-wrap');
      if (!res.ok) {
        wrap.innerHTML = '<div class="mc-card"><h2>商家认证</h2><p>请先登录。</p></div>';
        return;
      }
      var d = res.j;
      var appRow = d.application;
      var html = d.profile_incomplete
        ? '<div class="mc-card"><h2>补齐商家信息</h2>'
        : '<div class="mc-card"><h2>商家认证</h2>'
          + '<p class="mc-note">认证商家在商家团购板块发帖显示商家徽章，可填写明码标价。商家不需要是认证住户，登录账号即可申请。</p>';
      if (d.profile_incomplete) {
        html += '<p><span class="mc-badge">待补齐</span></p>'
          + mcFormHtml(appRow, '保存', false);
      } else if (d.enabled === false && !d.is_admin) {
        html += '<p>商家认证暂未开启。</p>';
      } else if (appRow && appRow.status === 'pending') {
        html += '<p><span class="mc-badge">待审核</span> <b>' + esc(appRow.shop_name) + '</b>'
          + ' 申请已提交，等待管理员审核，结果会站内通知你。</p>'
          + (appRow.has_material ? '<p class="mc-note">已上传证明材料，审核后自动删除。</p>' : '');
      } else if (d.is_merchant) {
        html += '<p><span class="mc-badge">已认证商家</span> '
          + (appRow && appRow.shop_name ? '<b>' + esc(appRow.shop_name) + '</b> ' : '')
          + '去 <a href="/t/' + esc(d.tag_slug || 'merchants') + '">商家团购</a> 发帖，明码标价。</p>'
          + '<h3 style="margin-top:14px">商家资料</h3>'
          + mcFormHtml(appRow, '保存商家资料', false);
      } else {
        if (appRow && (appRow.status === 'rejected' || appRow.status === 'revoked')) {
          html += '<p><span class="mc-badge">' + MC_STATUS[appRow.status] + '</span>'
            + (appRow.review_note ? ' 理由：' + esc(appRow.review_note) : '') + '</p>';
        }
        html += mcFormHtml(appRow, appRow ? '重新申请' : '提交申请', true);
      }
      html += '</div>';
      if (d.is_admin) {
        html += '<div class="mc-card"><h3>商家认证审核</h3><div id="mc-admin-list">加载中…</div>'
          + '<p class="mc-note">认证商家名录、审核记录与每位商家的团购帖在后台「lk 商家团购」插件页查看。</p></div>';
      }
      wrap.innerHTML = html;

      var applyBtn = root.querySelector('#mc-apply');
      if (applyBtn) {
        applyBtn.onclick = function () {
          var fd = new FormData();
          fd.append('shop_name', root.querySelector('#mc-shop').value.trim());
          fd.append('category', root.querySelector('#mc-category').value.trim());
          fd.append('contact', root.querySelector('#mc-contact').value.trim());
          fd.append('intro', root.querySelector('#mc-intro').value.trim());
          var fileInput = root.querySelector('#mc-material');
          if (fileInput && fileInput.files && fileInput.files[0]) {
            fd.append('material', fileInput.files[0]);
          }
          applyBtn.disabled = true;
          mcApi('POST', '/api/hooey/merchant-cert/apply', fd).then(function (r) {
            if (r.ok && r.j && r.j.completed) {
              if (config) config.profile_incomplete = false;
              window.location.href = '/t/' + (d.tag_slug || 'merchants');
              return;
            }
            if (r.ok) { renderMerchantCertPage(root); return; }
            applyBtn.disabled = false;
            root.querySelector('#mc-msg').textContent = mcError(r.j);
          });
        };
      }
      if (d.is_admin) mcLoadAdmin(root);
    });
  }

  function mcLoadAdmin(root) {
    var box = root.querySelector('#mc-admin-list');
    if (!box) return;
    mcApi('GET', '/api/hooey/merchant-cert/admin/list').then(function (res) {
      if (!res.ok) { box.textContent = '加载失败。'; return; }
      var list = res.j.applications || [];
      if (!list.length) { box.innerHTML = '<p class="mc-note">暂无申请。</p>'; return; }
      box.innerHTML = list.map(function (a) {
        var actions = '';
        if (a.status === 'pending') {
          actions = '<button class="mc-btn mc-btn-primary" data-act="approve" data-id="' + a.id + '">通过</button>'
            + '<button class="mc-btn" data-act="reject" data-id="' + a.id + '">驳回</button>';
        } else if (a.status === 'approved') {
          actions = '<button class="mc-btn" data-act="revoke" data-id="' + a.id + '">撤销</button>';
        }
        return '<div class="mc-row"><strong>' + esc(a.shop_name || a.display_name) + '</strong>'
          + '<span class="mc-badge">' + (MC_STATUS[a.status] || a.status) + '</span>'
          + '<span class="mc-note">' + esc(a.display_name) + ' · ' + esc(a.category)
          + ' · ' + esc(a.contact) + '</span>'
          + '<span class="mc-spacer"></span>' + actions
          + (a.intro ? '<div style="flex-basis:100%" class="mc-note">' + esc(a.intro) + '</div>' : '')
          + (a.has_material
            ? '<div style="flex-basis:100%" class="mc-note">证明材料：<a href="/api/hooey/merchant-cert/admin/' + a.id + '/material" target="_blank" rel="noopener">查看材料</a>'
              + (a.material_original_name ? '（' + esc(a.material_original_name) + '）' : '')
              + '，审核后自动删除</div>'
            : (a.material_deleted_at
              ? '<div style="flex-basis:100%" class="mc-note">证明材料已删除</div>' : ''))
          + (a.review_note ? '<div style="flex-basis:100%" class="mc-note">审核备注：' + esc(a.review_note) + '</div>' : '')
          + '</div>';
      }).join('');
      box.querySelectorAll('button[data-act]').forEach(function (btn) {
        btn.onclick = function () {
          var act = btn.getAttribute('data-act');
          var id = btn.getAttribute('data-id');
          var note = '';
          if (act === 'reject') {
            note = window.prompt('驳回理由（必填，会通知申请人）', '') || '';
            if (!note.trim()) return;
          } else if (act === 'revoke') {
            note = window.prompt('撤销理由（选填，会通知对方）', '') || '';
          }
          btn.disabled = true;
          mcApi('POST', '/api/hooey/merchant-cert/admin/' + id + '/' + act, { note: note }).then(function (r) {
            if (r.ok) { renderMerchantCertPage(root); return; }
            btn.disabled = false;
            window.alert('操作失败，请重试。');
          });
        };
      });
    });
  }

  // Completion prompt on the merchant board for incomplete profiles only.
  function merchantCertBanner() {
    var onTagPage = config && (window.location.pathname === '/t/' + config.tag_slug
      || window.location.pathname.indexOf('/t/' + config.tag_slug + '/') === 0);
    var existing = document.getElementById('mc-tag-banner');
    if (!onTagPage || !config.profile_incomplete) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;
    var host = document.querySelector('.IndexPage-toolbar, .DiscussionList');
    if (!host || !host.parentNode) return;
    var banner = document.createElement('div');
    banner.id = 'mc-tag-banner';
    banner.style.cssText = 'padding:12px;font-size:14px;border:1px solid var(--control-bg,#e3e8ea);'
      + 'border-left:4px solid #b45309;border-radius:8px;margin:0 0 14px';
    banner.innerHTML = '补齐商家信息后可在商家团购发帖。 <a href="/merchant-cert">补齐商家信息 →</a>';
    host.parentNode.insertBefore(banner, host);
  }

  try {
    var mcReg = window.flarum && window.flarum.reg;
    var mcAppMod = mcReg && mcReg.get('core', 'forum/app');
    var mcCompMod = mcReg && mcReg.get('core', 'common/Component');
    var mcApp = mcAppMod && (mcAppMod.default || mcAppMod);
    var McBase = mcCompMod && (mcCompMod.default || mcCompMod);
    if (mcApp && mcApp.initializers && McBase) {
      mcApp.initializers.add('leungking-group-buy-merchant-cert', function () {
        class MerchantCertPage extends McBase {
          view() {
            return window.m('div', {
              oncreate: function (vnode) { renderMerchantCertPage(vnode.dom); },
            });
          }
        }
        mcApp.routes['hooey.merchant-cert'] = { path: '/merchant-cert', component: MerchantCertPage };

        // User menu: own-plugin 我的 entries together
        // （我的房屋 90 / 我的维修单 89 / 我的选举 88 / 我的单身认证 87 / 我的商家认证 86).
        try {
          var sdMod = mcReg.get('core', 'forum/components/SessionDropdown');
          var lbMod = mcReg.get('core', 'common/components/LinkButton');
          var extMod = mcReg.get('core', 'common/extend');
          var SessionDropdown = sdMod && (sdMod.default || sdMod);
          var LinkButton = lbMod && (lbMod.default || lbMod);
          var extend = extMod && extMod.extend;
          if (SessionDropdown && LinkButton && extend) {
            extend(SessionDropdown.prototype, 'items', function (items) {
              items.add(
                'my-merchant-cert',
                window.m(LinkButton, { icon: 'fas fa-store', href: '/merchant-cert' },
                  config && config.profile_incomplete ? '补齐商家信息' : '我的商家认证'),
                86
              );
            });
          }
        } catch (e) { /* never break boot */ }

        // In-site notification; API field is content(), not data().
        try {
          var notifMod = mcReg.get('core', 'forum/components/Notification');
          var Notification = notifMod && (notifMod.default || notifMod);
          if (Notification && mcApp.notificationComponents) {
            class MerchantCertNotification extends Notification {
              view(vnode) {
                var v = Notification.prototype.view ? Notification.prototype.view.call(this, vnode) : null;
                if (v && v.attrs) {
                  v.attrs.avatar = window.m('span.Avatar.SystemNotificationAvatar', {
                    title: '系统通知', 'aria-label': '系统通知',
                    style: 'background:linear-gradient(135deg,#0e7c86,#0a5c66);color:#fff;',
                  }, window.m('i.fas.fa-bell', { 'aria-hidden': 'true' }));
                }
                return v;
              }
              icon() { return 'fas fa-store'; }
              href() { return '/merchant-cert'; }
              content() {
                var data = this.attrs.notification.content() || {};
                return data.status === 'pending' ? '商家认证申请待审核'
                  : data.status === 'approved' ? '商家认证已通过，可以在商家团购发帖了'
                  : data.status === 'rejected' ? '商家认证申请被驳回'
                  : data.status === 'revoked' ? '商家认证已被撤销'
                  : '商家认证状态更新';
              }
              excerpt() {
                var data = this.attrs.notification.content() || {};
                if (data.status === 'pending') {
                  return (data.shop_name ? data.shop_name + ' · ' : '')
                    + (data.applicant_name ? '申请人：' + data.applicant_name : '');
                }
                return data.note || '';
              }
            }
            mcApp.notificationComponents.merchantCert = MerchantCertNotification;
            var gridMod = mcReg.get('core', 'forum/components/NotificationGrid');
            var NotificationGrid = gridMod && (gridMod.default || gridMod);
            var extMod2 = mcReg.get('core', 'common/extend');
            var extend2 = extMod2 && extMod2.extend;
            if (NotificationGrid && extend2) {
              extend2(NotificationGrid.prototype, 'notificationTypes', function (items) {
                items.add('merchantCert', {
                  name: 'merchantCert',
                  icon: 'fas fa-store',
                  label: mcApp.translator.trans('leungking-group-buy.forum.settings.notify_merchant_cert_label'),
                });
              });
            }
          }
        } catch (e) { /* never break boot */ }
      });
    }
  } catch (e) { /* never break boot */ }

  function init() {
    injectCss();
    loadConfig();
    tick();
    new MutationObserver(tick).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
module.exports = {};
