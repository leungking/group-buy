const fs = require('fs');
const { JSDOM } = require('jsdom');
const code = fs.readFileSync(__dirname + '/../js/forum.js', 'utf8');

let failures = 0;
function check(name, cond) {
  console.log((cond ? 'ok   ' : 'FAIL ') + name);
  if (!cond) failures++;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function scenario(payloadData, opts) {
  opts = opts || {};
  const calls = [];
  const dom = new JSDOM(`<!doctype html><html><head></head><body>
    <script id="flarum-json-payload" type="application/json">{"session":{"csrfToken":"tok"}}</script>
    ${opts.body || '<div class="DiscussionPage-stream"><div class="PostStream"><article>post</article></div></div>'}
    </body></html>`, { url: opts.url || 'https://example.test/d/60-slug', runScripts: 'outside-only', pretendToBeVisual: true });
  dom.window.fetch = (path, o) => {
    const method = (o && o.method) || 'GET';
    calls.push({ path, method, body: o && o.body ? JSON.parse(o.body) : null });
    let data = payloadData;
    if (path.includes('group-buy-config')) data = { enabled: true, tag_slug: 'merchants', merchant_group: '商家' };
    if (path.includes('group-buy-list')) data = opts.listData || { items: {} };
    if (method === 'POST' && opts.postData) data = opts.postData;
    return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ data }) });
  };
  dom.window.confirm = () => true;
  dom.window.alert = msg => { calls.push({ alert: msg }); };
  dom.window.eval(code.replace('module.exports = {};', ''));
  await sleep(150);
  return { dom, calls, html: () => (dom.window.document.getElementById('gb-root') || {}).innerHTML || '' };
}

const base = { enabled: true, discussion_id: 60, is_group_buy: true, logged_in: false,
  is_author: false, author_label: '鲜果店小王', author_is_merchant: true,
  can_edit_offer: false, price_required: true,
  offer: { price: '29.9', unit: '/箱', original_price: '45', min_people: 20, deadline: '2026-12-31', pickup: '小区门口' },
  rating_avg: 4.5, rating_count: 2,
  reviews: [
    { id: 1, label: '张三', stars: 5, comment: '很新鲜', created_at: '2026-12-27 20:00', can_delete: false },
    { id: 2, label: '李四', stars: 4, comment: '取货方便', created_at: '2026-12-27 21:00', can_delete: false }
  ],
  my_review: null, can_review: false, review_block_reason: '登录后可评价' };

(async () => {
  // Guest: badge, price, rating, reviews; no forms
  let s = await scenario(base);
  check('guest sees merchant badge', s.html().includes('gb-badge">商家'));
  check('guest sees price+unit+original', s.html().includes('¥29.9/箱') && s.html().includes('原价 ¥45'));
  check('guest sees fields', s.html().includes('成团人数') && s.html().includes('2026-12-31') && s.html().includes('小区门口'));
  check('guest sees rating summary', s.html().includes('4.5 分（2 位邻居评价）'));
  check('guest sees reviews', s.html().includes('很新鲜') && s.html().includes('取货方便'));
  check('guest no review form, login hint', !s.html().includes('gb-review-save') && s.html().includes('登录后可评价'));
  check('guest no offer form', !s.html().includes('gb-offer-save'));

  // Uncertified author: warning label instead of badge
  s = await scenario({ ...base, author_is_merchant: false, offer: null });
  check('uncertified author labelled', s.html().includes('未认证商家') && !s.html().includes('gb-badge">商家'));
  check('no offer note shown', s.html().includes('商家尚未填写明码标价'));

  // Merchant author without offer: form open; save posts fields
  const merchant = { ...base, logged_in: true, is_author: true, can_edit_offer: true,
    offer: null, rating_avg: null, rating_count: 0, reviews: [],
    can_review: false, review_block_reason: '商家不能评价自己的团购' };
  s = await scenario(merchant, { postData: base });
  check('merchant sees offer form', s.html().includes('gb-offer-save') && s.html().includes('明码标价'));
  check('merchant self-review blocked', !s.html().includes('gb-review-save') && s.html().includes('商家不能评价自己的团购'));
  const doc = s.dom.window.document;
  doc.getElementById('gb-f-price').value = '29.9';
  doc.getElementById('gb-f-unit').value = '/箱';
  doc.getElementById('gb-f-min').value = '20';
  doc.getElementById('gb-offer-save').click();
  await sleep(80);
  const offerCall = s.calls.find(c => c.method === 'POST' && c.path.endsWith('/offer'));
  check('offer POST with fields', !!offerCall && offerCall.body.price === '29.9' && offerCall.body.unit === '/箱' && offerCall.body.min_people === '20');
  check('after save price shown', s.html().includes('¥29.9/箱'));

  // Certified neighbour: star picker + review submit
  const neighbour = { ...base, logged_in: true, can_review: true, review_block_reason: null };
  s = await scenario(neighbour, { postData: { ...neighbour, my_review: { stars: 5, comment: '好吃' } } });
  check('neighbour sees review form', s.html().includes('gb-review-save') && s.html().includes('邻居评价'));
  const doc2 = s.dom.window.document;
  doc2.querySelector('.gb-star-btn[data-stars="5"]').click();
  doc2.getElementById('gb-review-comment').value = '好吃';
  doc2.getElementById('gb-review-save').click();
  await sleep(80);
  const reviewCall = s.calls.find(c => c.method === 'POST' && c.path.endsWith('/review'));
  check('review POST stars+comment', !!reviewCall && reviewCall.body.stars === 5 && reviewCall.body.comment === '好吃');

  // Uncertified neighbour: blocked reason, no form
  s = await scenario({ ...base, logged_in: true, can_review: false, review_block_reason: '认证住户可评价' });
  check('uncertified review blocked', !s.html().includes('gb-review-save') && s.html().includes('认证住户可评价'));

  // Own review deletable
  s = await scenario({ ...base, logged_in: true, can_review: true, review_block_reason: null,
    my_review: { stars: 5, comment: '很新鲜' },
    reviews: [{ id: 9, label: '我', stars: 5, comment: '很新鲜', created_at: '2026-12-27 20:00', can_delete: true }] },
    { postData: base });
  check('own review shows delete + update', s.html().includes('data-review-id="9"') && s.html().includes('更新评价'));
  s.dom.window.document.querySelector('.gb-del').click();
  await sleep(80);
  check('delete POST sent', s.calls.some(c => c.method === 'POST' && c.path.endsWith('/review/delete') && c.body.review_id === 9));

  // Non-group-buy discussion: nothing
  s = await scenario({ ...base, is_group_buy: false });
  check('non-group-buy renders nothing', s.html() === '');

  // Disabled: nothing
  s = await scenario({ enabled: false });
  check('disabled renders nothing', s.html() === '');

  // List badges
  s = await scenario(base, {
    url: 'https://example.test/t/merchants',
    body: '<ul><li class="DiscussionListItem" data-id="60"><a class="DiscussionListItem-title">橙子团购</a></li>'
      + '<li class="DiscussionListItem" data-id="61"><a class="DiscussionListItem-title">普通帖</a></li></ul>',
    listData: { items: { 60: { author_is_merchant: true, price: '29.9', unit: '/箱', rating_avg: 4.5, rating_count: 2 } } }
  });
  const listHtml = s.dom.window.document.body.innerHTML;
  check('list merchant badge+price+rating', listHtml.includes('gb-list-badge') && listHtml.includes('¥29.9/箱') && listHtml.includes('★4.5（2）'));

  // Composer hint + template on merchant tag page
  s = await scenario(base, {
    url: 'https://example.test/t/merchants',
    body: '<div class="Composer"><div class="ComposerBody"><textarea></textarea></div></div>'
  });
  await sleep(100);
  const hint = s.dom.window.document.querySelector('.gb-hint');
  check('composer hint shown on merchants page', !!hint && hint.textContent.includes('明码标价'));
  if (hint) {
    s.dom.window.document.querySelector('.gb-template').click();
    const ta = s.dom.window.document.querySelector('.Composer textarea');
    check('template inserted', ta.value.includes('【明码标价】') && ta.value.includes('团购价'));
    check('hint reserves composer controls space', s.dom.window.document.getElementById('gb-css').textContent.includes('padding:8px 88px 8px 12px'));
    // SPA/tag switch to another board removes the stale hint
    const label = s.dom.window.document.createElement('span');
    label.className = 'TagLabel';
    label.textContent = '单身姻缘';
    s.dom.window.document.querySelector('.Composer').appendChild(label);
    await sleep(100);
    check('hint removed after switching tag', !s.dom.window.document.querySelector('.gb-hint'));
  }

  // Composer on another board: no hint
  s = await scenario(base, {
    url: 'https://example.test/t/dating',
    body: '<div class="Composer"><span class="TagLabel">单身姻缘</span><div class="ComposerBody"><textarea></textarea></div></div>'
  });
  await sleep(100);
  check('no composer hint on dating board', !s.dom.window.document.querySelector('.gb-hint'));

  console.log(failures ? failures + ' FAILURES' : 'ALL PASS');
  process.exit(failures ? 1 : 0);
})();
