# group-buy

Flarum extension: merchant group-buy zone （商家团购）.

- Merchant certification: any logged-in account applies at
  `/merchant-cert` （商家名称/经营类别/联系方式/简介， optional
  营业执照或门店照片 material, admin-only and deleted after
  review). Merchants do NOT need to be certified residents — the
  two certifications are independent. Admins are notified in-site
  and approve/reject (reason required)/revoke on that page or in
  the admin extension page; approval joins the merchant group,
  rejection/revocation leaves it, applicants are notified and may
  re-apply. Approved merchants update their shop profile on the
  same page without a new review. Shop contact is only returned
  to the owner and admins; the public card shows shop name and
  category. The admin page has tabs: 认证商家名录 (directory,
  including group members added by hand), 申请审核记录 (pending
  applications with actions + full history), 商家团购帖 (each
  merchant's posts with price/status/joined/rating, plus
  uncertified authors' posts), 设置.
- Merchant invite codes (residences extension): registration marks
  the account 待补齐 (`status='incomplete'`, kept out of the merchant
  group — no badge, merchant-board posting is refused server-side,
  no clear-price fields) and the frontend sends the user to
  `/merchant-cert` 补齐商家信息 after login/registration (once per
  browser session; board banner, composer hint and user menu keep
  prompting). The code itself is the certification, so submitting
  商家名称/经营类别/联系方式 (简介 optional) completes it
  automatically — approved + merchant group, no manual review. The
  admin directory shows 待补齐 until then, then the full profile.
- Discussions in the configured merchant tag (default slug
  `merchants`) get a group-buy card at the top of the discussion.
- Authors in the configured merchant group (default 商家） carry a
  商家 badge on the card and in discussion lists; other authors in
  the tag are labelled 未认证商家 so neighbours can tell them apart.
- Clear-price fields （明码标价）: 团购价 / 单位 / 原价 / 成团人数 /
  截止日期 / 取货地点. Only the merchant author or an admin can save
  them. Price and rating also show in discussion lists.
- The composer shows a 明码标价 hint with a one-tap template when
  posting in the merchant tag.
- Signup （参团报名）: neighbours join in the discussion with a
  quantity （份数） and can update or cancel before the deadline.
  The card and discussion lists show joined people against
  成团人数 with a progress bar, and the forming status is
  automatic: 进行中 (open), 已成团 (joined people reached
  成团人数； stays formed after the deadline), 已截止 (deadline
  passed without reaching it). Joining needs a saved clear-price
  offer; the author can never join their own group buy. Signup
  labels follow the same guest/logged-in display rule as reviews.
- Neighbour reviews: 1-5 stars plus an optional comment, one per
  user per discussion (posting again edits it), with the average
  shown on the card and in lists. The author can never review their
  own post. By default only certified residents （认证住户： active
  residence membership or the resident group) may review, to stop
  brush reviews. A review can be deleted by its author or an admin.
- Reviewer labels follow the site display-name rule: guests see
  nicknames only, logged-in viewers see 房号 · 昵称. Room numbers
  are never sent to guests.

## 后台配置

后台 → 扩展 → lk 商家团购：认证商家名录、申请审核记录、商家团购帖、
设置（总开关、商家认证申请开关、证明材料大小上限、商家团购板块 slug、
商家用户组名、认证住户组名、是否仅认证住户可评价、团购价是否必填、
是否开启参团报名、是否仅认证住户可参团）。

商家入驻：商家登录后在「我的商家认证」提交申请，管理员审核通过自动
加入商家用户组（管理员也可直接把账号加入商家组，名录里显示为管理员
开通）；商家在商家团购板块发帖后，在帖子顶部填写明码标价。
