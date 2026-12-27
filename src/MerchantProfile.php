<?php

namespace Hooey\GroupBuy;

use Illuminate\Database\Capsule\Manager as DB;

/**
 * 待补齐 merchant state.
 *
 * A merchant invite code is itself the certification, but the shop
 * profile (商家名称/经营类别/联系方式） must be completed first:
 * registration creates a hooey_merchant_certs row with
 * status='incomplete' and the account stays OUT of the merchant
 * group, so there is no merchant badge, no merchant-board posting
 * and no clear-price editing. Submitting the profile flips the row
 * to 'approved' and joins the group automatically — no second
 * manual review. Merchants added to the group by hand (no row, or
 * an approved row) are complete and unaffected.
 */
class MerchantProfile
{
    public static function isIncomplete(int $userId): bool
    {
        if ($userId <= 0 || ! DB::schema()->hasTable('hooey_merchant_certs')) {
            return false;
        }

        return DB::connection()->table('hooey_merchant_certs')
            ->where('user_id', $userId)->where('status', 'incomplete')->exists();
    }

    /** @param int[] $userIds @return int[] subset still 待补齐 */
    public static function incompleteIds(array $userIds): array
    {
        $userIds = array_values(array_unique(array_map('intval', $userIds)));
        if ($userIds === [] || ! DB::schema()->hasTable('hooey_merchant_certs')) {
            return [];
        }

        return DB::connection()->table('hooey_merchant_certs')
            ->whereIn('user_id', $userIds)->where('status', 'incomplete')
            ->pluck('user_id')->map(fn ($v) => (int) $v)->all();
    }
}
