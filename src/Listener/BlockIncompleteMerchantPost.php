<?php

namespace Hooey\GroupBuy\Listener;

use Flarum\Discussion\Event\Saving as DiscussionSaving;
use Flarum\Foundation\ValidationException;
use Flarum\Settings\SettingsRepositoryInterface;
use Hooey\GroupBuy\MerchantProfile;
use Illuminate\Database\Capsule\Manager as DB;
use Illuminate\Support\Arr;

/**
 * Backend guard: a 待补齐 merchant (merchant invite code, shop
 * profile not yet completed) cannot start a discussion in the
 * merchant tag, nor move one into it, until the profile is
 * completed on /merchant-cert. Admins are exempt. Other boards
 * and replies are untouched.
 */
class BlockIncompleteMerchantPost
{
    public function __construct(private SettingsRepositoryInterface $settings)
    {
    }

    public function discussionSaving(DiscussionSaving $event): void
    {
        if ((string) $this->settings->get('leungking-group-buy.enabled', '1') === '0') {
            return;
        }
        $actor = $event->actor;
        if ($actor->isAdmin() || $actor->isGuest()) {
            return;
        }
        if (! MerchantProfile::isIncomplete((int) $actor->id)) {
            return;
        }
        $tagIds = collect(Arr::get($event->data, 'relationships.tags.data', []))
            ->pluck('id')->map(fn ($id) => (int) $id)->all();
        if (! $tagIds) {
            return;
        }
        $slug = trim((string) $this->settings->get('leungking-group-buy.tag_slug', 'merchants'));
        $isMerchantTag = DB::table('tags')->whereIn('id', $tagIds)
            ->where('slug', $slug === '' ? 'merchants' : $slug)->exists();
        if ($isMerchantTag) {
            throw new ValidationException([
                'tags' => '补齐商家信息后可在商家团购发帖。',
            ]);
        }
    }
}
