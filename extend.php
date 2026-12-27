<?php

use Flarum\Extend;
use Hooey\GroupBuy\Controller\GroupBuyController;

return [
    (new Extend\Frontend('forum'))
        ->js(__DIR__.'/js/forum.js'),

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
        ->default('leungking-group-buy.require_certified_signup', '0'),

    (new Extend\Routes('api'))
        ->get('/hooey/group-buy-config', 'hooey.group-buy.config', GroupBuyController::class)
        ->get('/hooey/group-buy-list', 'hooey.group-buy.list', GroupBuyController::class)
        ->get('/hooey/group-buy/{id}', 'hooey.group-buy.show', GroupBuyController::class)
        ->post('/hooey/group-buy/{id}/offer', 'hooey.group-buy.offer', GroupBuyController::class)
        ->post('/hooey/group-buy/{id}/signup', 'hooey.group-buy.signup', GroupBuyController::class)
        ->post('/hooey/group-buy/{id}/signup/cancel', 'hooey.group-buy.signup.cancel', GroupBuyController::class)
        ->post('/hooey/group-buy/{id}/review', 'hooey.group-buy.review', GroupBuyController::class)
        ->post('/hooey/group-buy/{id}/review/delete', 'hooey.group-buy.review.delete', GroupBuyController::class),
];
