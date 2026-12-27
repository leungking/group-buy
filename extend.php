<?php

use Flarum\Extend;
use Hooey\GroupBuy\Controller\GroupBuyController;
use Hooey\GroupBuy\Controller\MerchantCertController;
use Hooey\GroupBuy\Listener\BlockIncompleteMerchantPost;
use Hooey\GroupBuy\Notification\MerchantCertBlueprint;

return [
    (new Extend\Frontend('forum'))
        ->js(__DIR__.'/js/forum.js')
        ->route('/merchant-cert', 'hooey.merchant-cert'),

    (new Extend\Frontend('admin'))
        ->js(__DIR__.'/js/admin.js'),

    (new Extend\Locales(__DIR__.'/locale')),

    (new Extend\Settings())
        ->default('leungking-group-buy.enabled', '1')
        ->default('leungking-group-buy.tag_slug', 'merchants')
        ->default('leungking-group-buy.merchant_group', '商家')
        ->default('leungking-group-buy.resident_group', '认证住户')
        ->default('leungking-group-buy.require_certified_review', '1')
        ->default('leungking-group-buy.price_required', '1')
        ->default('leungking-group-buy.signup_enabled', '1')
        ->default('leungking-group-buy.require_certified_signup', '0')
        ->default('leungking-group-buy.cert_enabled', '1')
        ->default('leungking-group-buy.material_max_mb', '5'),

    (new Extend\User())
        ->registerPreference('notify_merchantCert_alert', 'boolval', true),

    (new Extend\Event())
        ->listen(\Flarum\Discussion\Event\Saving::class, [BlockIncompleteMerchantPost::class, 'discussionSaving']),

    (new Extend\Notification())
        ->type(MerchantCertBlueprint::class, ['alert']),

    (new Extend\Routes('api'))
        ->get('/hooey/group-buy-config', 'hooey.group-buy.config', GroupBuyController::class)
        ->get('/hooey/group-buy-list', 'hooey.group-buy.list', GroupBuyController::class)
        ->get('/hooey/group-buy/{id}', 'hooey.group-buy.show', GroupBuyController::class)
        ->post('/hooey/group-buy/{id}/offer', 'hooey.group-buy.offer', GroupBuyController::class)
        ->post('/hooey/group-buy/{id}/signup', 'hooey.group-buy.signup', GroupBuyController::class)
        ->post('/hooey/group-buy/{id}/signup/cancel', 'hooey.group-buy.signup.cancel', GroupBuyController::class)
        ->post('/hooey/group-buy/{id}/review', 'hooey.group-buy.review', GroupBuyController::class)
        ->post('/hooey/group-buy/{id}/review/delete', 'hooey.group-buy.review.delete', GroupBuyController::class)
        ->get('/hooey/merchant-cert/me', 'hooey.merchant-cert.me', MerchantCertController::class)
        ->post('/hooey/merchant-cert/apply', 'hooey.merchant-cert.apply', MerchantCertController::class)
        ->get('/hooey/merchant-cert/admin/list', 'hooey.merchant-cert.admin.list', MerchantCertController::class)
        ->get('/hooey/merchant-cert/admin/records', 'hooey.merchant-cert.admin.records', MerchantCertController::class)
        ->get('/hooey/merchant-cert/admin/{id:\d+}/material', 'hooey.merchant-cert.admin.material', MerchantCertController::class)
        ->post('/hooey/merchant-cert/admin/{id}/approve', 'hooey.merchant-cert.admin.approve', MerchantCertController::class)
        ->post('/hooey/merchant-cert/admin/{id}/reject', 'hooey.merchant-cert.admin.reject', MerchantCertController::class)
        ->post('/hooey/merchant-cert/admin/{id}/revoke', 'hooey.merchant-cert.admin.revoke', MerchantCertController::class)
        ->post('/hooey/merchant-cert/admin/revoke-user', 'hooey.merchant-cert.admin.revoke-user', MerchantCertController::class),
];
