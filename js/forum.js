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
    if (data.author_is_merchant) html += '<span class="gb-badge">商家</span>';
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
    } else if (root.nextSibling !== host && host.parentNode) {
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
  function loadConfig() {
    if (config || configLoading) return;
    configLoading = true;
    api('GET', '/api/hooey/group-buy-config').then(function (d) { config = d; })
      .catch(function () { config = { enabled: false }; })
      .then(function () { configLoading = false; tick(); });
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
      if (existing) return;

      var hint = document.createElement('div');
      hint.className = 'gb-hint';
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
  }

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
