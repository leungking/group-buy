/**
 * Node regression for js/admin.js (no jsdom needed: mithril and the
 * core admin modules are stubbed, the page content is inspected as
 * a vnode tree).
 * Run: node tests/admin.test.js
 */
const fs = require('fs');
const code = fs.readFileSync(__dirname + '/../js/admin.js', 'utf8');

let failures = 0;
function check(name, cond) { console.log((cond ? 'ok   ' : 'FAIL ') + name); if (!cond) failures++; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

const post = {
  id: 60, title: '橙子团购', slug: 'cheng-zi', created_at: '2026-12-28 01:00:00',
  price: '29.9', unit: '/箱', min_people: 20, deadline: '2026-12-31',
  status_label: '进行中', joined_people: 2, joined_quantity: 3,
  rating_avg: 4.5, rating_count: 2
};
const data = {
  merchants: [{
    user_id: 2, display_name: '小王', cert_id: 1, shop_name: '鲜果店', category: '水果',
    contact: '13800000000', intro: '新鲜水果', status: 'approved', in_group: true,
    joined_at: '2026-12-28 01:00:00', reviewed_at: '2026-12-28 00:59:00',
    reviewer_name: '管理员甲', post_count: 1, posts: [post]
  }, {
    user_id: 5, display_name: '老李', cert_id: null, shop_name: null, category: null,
    contact: null, intro: null, status: 'group_only', in_group: true,
    joined_at: '2026-12-27 10:00:00', reviewed_at: null,
    reviewer_name: null, post_count: 0, posts: []
  }, {
    user_id: 6, display_name: '新商家', cert_id: 7, shop_name: '', category: '',
    contact: '', intro: null, status: 'incomplete', in_group: false,
    joined_at: null, reviewed_at: null,
    reviewer_name: null, post_count: 0, posts: []
  }],
  other_authors: [{
    user_id: 9, display_name: '路人甲', cert_id: null, shop_name: null,
    status: null, post_count: 1,
    posts: [{ ...post, id: 61, title: '未认证的帖', price: null, rating_count: 0 }]
  }],
  applications: [{
    id: 2, user_id: 3, display_name: '李四', shop_name: '李四家政', category: '家政',
    contact: 'wx-lisi', intro: '保洁', status: 'pending', has_material: true,
    updated_at: '2026-12-28 02:00:00'
  }],
  records: [
    {
      id: 3, cert_id: 2, user_id: 3, display_name: '李四', shop_name: '李四家政',
      action: 'apply', status: 'pending', reviewer_name: null, review_note: null,
      material_status: 'uploaded', material_original_name: 'license.png',
      material_size: 2048, created_at: '2026-12-28 02:00:00'
    },
    {
      id: 2, cert_id: 1, user_id: 2, display_name: '小王', shop_name: '鲜果店',
      action: 'approved', status: 'approved', reviewer_name: '管理员甲', review_note: null,
      material_status: 'deleted', material_original_name: 'shop.png',
      material_size: 2048, created_at: '2026-12-28 00:59:00'
    },
    {
      id: 1, cert_id: 4, user_id: 4, display_name: '王五', shop_name: '王五小店',
      action: 'rejected', status: 'rejected', reviewer_name: '管理员甲', review_note: '联系方式不通',
      material_status: 'none', material_original_name: null,
      material_size: null, created_at: '2026-12-27 23:00:00'
    }
  ],
  counts: { all: 3, pending: 1, approved: 1, rejected: 1, revoked: 0 },
  filter: 'all'
};

(async () => {
  const calls = [];
  const registryCalls = [];
  const chain = {
    registerSetting(s) { registryCalls.push(['setting', s.setting]); return chain; },
    registerPage(p) { registryCalls.push(['page', p]); return chain; }
  };
  class ExtensionPage {
    oninit() {}
    settingsForm() { return { tag: 'SETTINGS-FORM' }; }
  }
  const app = {
    initializers: { add: (n, fn) => { app._init = fn; } },
    registry: { for: () => chain },
    request: (opts) => { calls.push(opts); return Promise.resolve(data); }
  };
  global.flarum = {
    reg: {
      get: (ns, name) => name === 'admin/app' ? app : ExtensionPage
    }
  };
  global.m = (tag, attrs, children) => ({ tag, attrs, children });
  global.m.redraw = () => {};
  global.window = { prompt: () => '理由', alert: () => {} };
  eval(code.replace('module.exports = {};', ''));
  app._init();

  check('settings registered incl cert switch', registryCalls.filter(c => c[0] === 'setting').length === 10
    && registryCalls.some(c => c[1] === 'leungking-group-buy.cert_enabled'));
  const Page = (registryCalls.find(c => c[0] === 'page') || [])[1];
  check('custom admin page registered', !!Page);

  const page = new Page();
  page.oninit({});
  await sleep(20);
  check('records endpoint loaded', calls[0].url === '/api/hooey/merchant-cert/admin/records?status=all');

  let text = JSON.stringify(page.content());
  check('records tab default with pending application', text.includes('待审核申请（1）')
    && text.includes('李四家政') && text.includes('wx-lisi') && text.includes('通过') && text.includes('驳回'));
  check('pending material view link', text.includes('/api/hooey/merchant-cert/admin/2/material'));
  check('filter buttons with counts', text.includes('全部（3）') && text.includes('待审核（1）') && text.includes('已撤销（0）'));
  check('history rows', text.includes('提交申请') && text.includes('审核通过') && text.includes('管理员甲')
    && text.includes('联系方式不通') && text.includes('已上传，待审核') && text.includes('已删除'));

  page.approve(2);
  await sleep(20);
  check('approve POST sent', calls.some(c => c.method === 'POST'
    && c.url === '/api/hooey/merchant-cert/admin/2/approve'));
  page.reject(2);
  await sleep(20);
  check('reject POST with note', calls.some(c => c.method === 'POST'
    && c.url === '/api/hooey/merchant-cert/admin/2/reject' && c.body.note === '理由'));

  page.setFilter('rejected');
  await sleep(20);
  check('status filter reloads', calls[calls.length - 1].url.endsWith('status=rejected'));

  page.tab = 'directory';
  text = JSON.stringify(page.content());
  check('directory pane', text.includes('认证商家名录（3）') && text.includes('鲜果店')
    && text.includes('13800000000') && text.includes('已认证（管理员开通）') && text.includes('待补齐') && text.includes('撤销'));

  page.revokeUser(5);
  await sleep(20);
  check('revoke-user POST sent', calls.some(c => c.method === 'POST'
    && c.url === '/api/hooey/merchant-cert/admin/revoke-user' && c.body.user_id === 5));

  page.tab = 'posts';
  text = JSON.stringify(page.content());
  check('posts pane per merchant', text.includes('每位商家的团购帖') && text.includes('鲜果店')
    && text.includes('橙子团购') && text.includes('¥29.9/箱') && text.includes('进行中')
    && text.includes('已参团 2/20 人') && text.includes('★4.5（2）'));
  check('uncertified authors posts listed', text.includes('未认证商家在商家团购的帖子')
    && text.includes('未认证的帖'));

  page.tab = 'settings';
  text = JSON.stringify(page.content());
  check('settings tab renders settings form', text.includes('SETTINGS-FORM'));

  console.log(failures ? failures + ' FAILURES' : 'all ok');
  process.exit(failures ? 1 : 0);
})();
