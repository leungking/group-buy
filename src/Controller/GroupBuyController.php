<?php

namespace Hooey\GroupBuy\Controller;

use Carbon\Carbon;
use Flarum\Discussion\Discussion;
use Flarum\Http\RequestUtil;
use Flarum\Settings\SettingsRepositoryInterface;
use Flarum\User\User;
use Hooey\GroupBuy\MerchantProfile;
use Illuminate\Database\Capsule\Manager as DB;
use Illuminate\Support\Arr;
use Laminas\Diactoros\Response\JsonResponse;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Psr\Http\Server\RequestHandlerInterface;

/**
 * Merchant group-buy zone.
 *
 * GET  /api/hooey/group-buy-config            public config for the JS hint
 * GET  /api/hooey/group-buy-list?ids=1,2,3    badge/price/rating for lists
 * GET  /api/hooey/group-buy/{id}              card payload for one discussion
 * POST /api/hooey/group-buy/{id}/offer        save clear-price fields
 * POST /api/hooey/group-buy/{id}/signup       join / update my quantity
 * POST /api/hooey/group-buy/{id}/signup/cancel leave the group buy
 * POST /api/hooey/group-buy/{id}/review       create/update my star review
 * POST /api/hooey/group-buy/{id}/review/delete {review_id}
 *
 * Rules:
 * - Only discussions carrying the configured merchant tag (default
 *   slug "merchants") are group-buy posts. Anything else is inert.
 * - The merchant badge is shown only while the author belongs to the
 *   configured merchant group (default 商家) and is not 待补齐
 *   (merchant invite code with an incomplete shop profile — such
 *   accounts are kept out of the group until they complete it, and
 *   cannot post in the tag or save clear-price fields). Other
 *   authors in the tag are labelled 未认证商家.
 * - Only the author, while a merchant-group member, or an admin may
 *   save the clear-price fields （团购价/单位/原价/成团人数/截止/取货）.
 * - Neighbour reviews are 1-5 stars plus an optional comment, one
 *   per user per discussion (posting again edits it). The author can
 *   never review their own post. When require_certified_review is
 *   on (default), only certified residents may review: an active
 *   residence membership (when the residences tables are present)
 *   or membership of the configured resident group.
 * - Reviewer labels follow the site display-name rule: guests see
 *   the nickname only, logged-in viewers see "房号 · 昵称". Room
 *   numbers are never sent to guests.
 * - A review can be deleted by its author or an admin only.
 * - Signup (参团报名, signup_enabled, default on): one row per user
 *   per discussion with a quantity （份数， 1-99). The author can
 *   never join their own group buy; require_certified_signup can
 *   restrict joining to certified residents. Joining needs a saved
 *   offer first, and closes after the deadline date (Beijing time,
 *   the deadline day itself still counts). Cancelling is likewise
 *   frozen after the deadline so the final count cannot change.
 * - Forming status is automatic: 已成团 once joined people reach
 *   min_people (stays formed after the deadline), 已截止 when the
 *   deadline has passed without reaching it, otherwise 进行中.
 *   Signup labels follow the same guest/logged-in display rule as
 *   reviews; room numbers are never sent to guests.
 */
class GroupBuyController implements RequestHandlerInterface
{
    public function __construct(private SettingsRepositoryInterface $settings)
    {
    }

    private function get(string $key, string $default = ''): string
    {
        $value = $this->settings->get('leungking-group-buy.'.$key, $default);

        return $value === null ? $default : (string) $value;
    }

    private function on(string $key): bool
    {
        return $this->get($key, '1') !== '0';
    }

    public function handle(ServerRequestInterface $request): ResponseInterface
    {
        $actor = RequestUtil::getActor($request);
        $path = $request->getUri()->getPath();

        if (! $this->on('enabled')) {
            return new JsonResponse(['data' => ['enabled' => false]]);
        }

        if (str_ends_with($path, '/group-buy-config')) {
            return new JsonResponse(['data' => [
                'enabled' => true,
                'tag_slug' => $this->tagSlug(),
                'merchant_group' => $this->get('merchant_group', '商家'),
                'user_id' => $actor->isGuest() ? null : (int) $actor->id,
                'profile_incomplete' => ! $actor->isGuest()
                    && MerchantProfile::isIncomplete((int) $actor->id),
            ]]);
        }

        if (str_ends_with($path, '/group-buy-list')) {
            return $this->listPayload($actor, $request);
        }

        $id = (int) Arr::get($request->getAttribute('routeParameters'), 'id');
        $discussion = Discussion::query()->whereVisibleTo($actor)->find($id);
        if (! $discussion) {
            return new JsonResponse(['errors' => [['detail' => '帖子不存在或不可见。']]], 404);
        }

        if (str_ends_with($path, '/offer')) {
            return $this->saveOffer($actor, $discussion, $request);
        }
        if (str_ends_with($path, '/signup/cancel')) {
            return $this->cancelSignup($actor, $discussion);
        }
        if (str_ends_with($path, '/signup')) {
            return $this->saveSignup($actor, $discussion, $request);
        }
        if (str_ends_with($path, '/review/delete')) {
            return $this->deleteReview($actor, $discussion, $request);
        }
        if (str_ends_with($path, '/review')) {
            return $this->saveReview($actor, $discussion, $request);
        }

        return new JsonResponse(['data' => $this->payload($actor, $discussion)]);
    }

    private function tagSlug(): string
    {
        $slug = trim($this->get('tag_slug', 'merchants'));

        return $slug === '' ? 'merchants' : $slug;
    }

    private function isGroupBuy(Discussion $discussion): bool
    {
        return DB::table('discussion_tag')
            ->join('tags', 'tags.id', '=', 'discussion_tag.tag_id')
            ->where('discussion_tag.discussion_id', (int) $discussion->id)
            ->where('tags.slug', $this->tagSlug())
            ->exists();
    }

    /** @param int[] $userIds @return int[] subset belonging to the named group */
    private function groupMemberIds(string $groupName, array $userIds): array
    {
        $groupName = trim($groupName);
        if ($groupName === '' || $userIds === []) {
            return [];
        }

        return DB::table('group_user')
            ->join('groups', 'groups.id', '=', 'group_user.group_id')
            ->whereIn('group_user.user_id', $userIds)
            ->where(function ($q) use ($groupName) {
                $q->where('groups.name_singular', $groupName)
                    ->orWhere('groups.name_plural', $groupName);
            })
            ->distinct()
            ->pluck('group_user.user_id')
            ->map(fn ($v) => (int) $v)
            ->all();
    }

    private function isMerchant(int $userId): bool
    {
        return ! MerchantProfile::isIncomplete($userId)
            && $this->groupMemberIds($this->get('merchant_group', '商家'), [$userId]) !== [];
    }

    /** Certified resident: active residence membership or resident group. */
    private function isCertified(User $actor): bool
    {
        if ($actor->isGuest()) {
            return false;
        }
        if (DB::schema()->hasTable('hooey_residence_memberships')) {
            $active = DB::table('hooey_residence_memberships')
                ->where('user_id', (int) $actor->id)
                ->where('status', 'active')
                ->where(function ($q) {
                    $q->whereNull('expires_at')->orWhere('expires_at', '>', Carbon::now());
                })
                ->exists();
            if ($active) {
                return true;
            }
        }

        return $this->groupMemberIds($this->get('resident_group', '认证住户'), [(int) $actor->id]) !== [];
    }

    private function canEditOffer(User $actor, Discussion $discussion): bool
    {
        if ($actor->isGuest()) {
            return false;
        }
        if ($actor->isAdmin()) {
            return true;
        }

        return (int) $actor->id === (int) $discussion->user_id
            && $this->isMerchant((int) $actor->id);
    }

    /** Null when the actor may review, otherwise the reason shown in the UI. */
    private function reviewBlockReason(User $actor, Discussion $discussion): ?string
    {
        if ($actor->isGuest()) {
            return '登录后可评价';
        }
        if ((int) $actor->id === (int) $discussion->user_id) {
            return '商家不能评价自己的团购';
        }
        if ($this->on('require_certified_review') && ! $this->isCertified($actor)) {
            return '认证住户可评价';
        }

        return null;
    }

    /** Deadline day itself still counts; closed from the next day (Beijing). */
    private function deadlinePassed(?array $offer): bool
    {
        if (! $offer || empty($offer['deadline'])) {
            return false;
        }

        return Carbon::now('Asia/Shanghai')->toDateString() > $offer['deadline'];
    }

    /** @return array{status: string, status_label: string} */
    private function groupStatus(?array $offer, int $joinedPeople): array
    {
        $min = $offer['min_people'] ?? null;
        if ($min !== null && $min > 0 && $joinedPeople >= $min) {
            return ['status' => 'formed', 'status_label' => '已成团'];
        }
        if ($this->deadlinePassed($offer)) {
            return ['status' => 'closed', 'status_label' => '已截止'];
        }

        return ['status' => 'open', 'status_label' => '进行中'];
    }

    /** Null when the actor may sign up, otherwise the reason shown in the UI. */
    private function signupBlockReason(User $actor, Discussion $discussion, ?array $offer): ?string
    {
        if ($actor->isGuest()) {
            return '登录后可参团';
        }
        if ((int) $actor->id === (int) $discussion->user_id) {
            return '商家不能报名自己的团购';
        }
        if (! $offer) {
            return '商家填写明码标价后可参团';
        }
        if ($this->deadlinePassed($offer)) {
            return '已截止，不能再报名';
        }
        if ($this->on('require_certified_signup') && ! $this->isCertified($actor)) {
            return '认证住户可参团';
        }

        return null;
    }

    private function saveSignup(User $actor, Discussion $discussion, ServerRequestInterface $request): ResponseInterface
    {
        if (! $this->on('signup_enabled')) {
            return new JsonResponse(['errors' => [['detail' => '参团报名未开启。']]], 422);
        }
        if (! $this->isGroupBuy($discussion)) {
            return new JsonResponse(['errors' => [['detail' => '该帖不在商家团购板块。']]], 422);
        }
        $offer = $this->offerArray(
            DB::table('hooey_group_buy_offers')->where('discussion_id', (int) $discussion->id)->first()
        );
        $reason = $this->signupBlockReason($actor, $discussion, $offer);
        if ($reason !== null) {
            return new JsonResponse(['errors' => [['detail' => $reason.'。']]], 403);
        }

        $body = $request->getParsedBody();
        $body = is_array($body) ? $body : [];
        $quantity = filter_var($body['quantity'] ?? 1, FILTER_VALIDATE_INT);
        if ($quantity === false || $quantity < 1 || $quantity > 99) {
            return new JsonResponse(['errors' => [['detail' => '份数不正确（1 到 99）。']]], 422);
        }

        $now = Carbon::now('UTC')->toDateTimeString();
        $exists = DB::table('hooey_group_buy_signups')
            ->where('discussion_id', (int) $discussion->id)
            ->where('user_id', (int) $actor->id)->exists();
        if ($exists) {
            DB::table('hooey_group_buy_signups')
                ->where('discussion_id', (int) $discussion->id)
                ->where('user_id', (int) $actor->id)
                ->update(['quantity' => $quantity, 'updated_at' => $now]);
        } else {
            DB::table('hooey_group_buy_signups')->insert([
                'discussion_id' => (int) $discussion->id,
                'user_id' => (int) $actor->id,
                'quantity' => $quantity,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        return new JsonResponse(['data' => $this->payload($actor, $discussion)]);
    }

    private function cancelSignup(User $actor, Discussion $discussion): ResponseInterface
    {
        if (! $this->on('signup_enabled')) {
            return new JsonResponse(['errors' => [['detail' => '参团报名未开启。']]], 422);
        }
        if ($actor->isGuest()) {
            return new JsonResponse(['errors' => [['detail' => '请先登录。']]], 403);
        }
        if (! $this->isGroupBuy($discussion)) {
            return new JsonResponse(['errors' => [['detail' => '该帖不在商家团购板块。']]], 422);
        }
        $offer = $this->offerArray(
            DB::table('hooey_group_buy_offers')->where('discussion_id', (int) $discussion->id)->first()
        );
        if ($this->deadlinePassed($offer)) {
            return new JsonResponse(['errors' => [['detail' => '已截止，不能取消报名。']]], 403);
        }
        DB::table('hooey_group_buy_signups')
            ->where('discussion_id', (int) $discussion->id)
            ->where('user_id', (int) $actor->id)
            ->delete();

        return new JsonResponse(['data' => $this->payload($actor, $discussion)]);
    }

    private function saveOffer(User $actor, Discussion $discussion, ServerRequestInterface $request): ResponseInterface
    {
        if (! $this->isGroupBuy($discussion)) {
            return new JsonResponse(['errors' => [['detail' => '该帖不在商家团购板块。']]], 422);
        }
        if (! $this->canEditOffer($actor, $discussion)) {
            $detail = ! $actor->isGuest() && MerchantProfile::isIncomplete((int) $actor->id)
                ? '补齐商家信息后可填写明码标价。'
                : '只有发帖的认证商家或管理员可以填写明码标价。';

            return new JsonResponse(['errors' => [['detail' => $detail]]], 403);
        }

        $body = $request->getParsedBody();
        $body = is_array($body) ? $body : [];

        $price = $this->money($body['price'] ?? null);
        if ($this->on('price_required') && $price === null) {
            return new JsonResponse(['errors' => [['detail' => '请填写团购价（明码标价）。']]], 422);
        }
        if (($body['price'] ?? '') !== '' && ($body['price'] ?? null) !== null && $price === null) {
            return new JsonResponse(['errors' => [['detail' => '团购价格式不正确。']]], 422);
        }
        $original = $this->money($body['original_price'] ?? null);
        if (($body['original_price'] ?? '') !== '' && ($body['original_price'] ?? null) !== null && $original === null) {
            return new JsonResponse(['errors' => [['detail' => '原价格式不正确。']]], 422);
        }

        $unit = $this->text($body['unit'] ?? null, 20);
        $pickup = $this->text($body['pickup'] ?? null, 100);

        $minPeople = null;
        if (isset($body['min_people']) && $body['min_people'] !== '' && $body['min_people'] !== null) {
            $minPeople = filter_var($body['min_people'], FILTER_VALIDATE_INT);
            if ($minPeople === false || $minPeople < 1 || $minPeople > 100000) {
                return new JsonResponse(['errors' => [['detail' => '成团人数不正确。']]], 422);
            }
        }

        $deadline = null;
        if (isset($body['deadline']) && trim((string) $body['deadline']) !== '') {
            $deadline = trim((string) $body['deadline']);
            $parsed = Carbon::createFromFormat('Y-m-d', $deadline);
            if (! $parsed || $parsed->format('Y-m-d') !== $deadline) {
                return new JsonResponse(['errors' => [['detail' => '截止日期不正确。']]], 422);
            }
        }

        $now = Carbon::now('UTC')->toDateTimeString();
        $values = [
            'merchant_id' => (int) $discussion->user_id,
            'price' => $price,
            'unit' => $unit,
            'original_price' => $original,
            'min_people' => $minPeople,
            'deadline' => $deadline,
            'pickup' => $pickup,
            'updated_at' => $now,
        ];
        $exists = DB::table('hooey_group_buy_offers')
            ->where('discussion_id', (int) $discussion->id)->exists();
        if ($exists) {
            DB::table('hooey_group_buy_offers')
                ->where('discussion_id', (int) $discussion->id)->update($values);
        } else {
            DB::table('hooey_group_buy_offers')->insert($values + [
                'discussion_id' => (int) $discussion->id,
                'created_at' => $now,
            ]);
        }

        return new JsonResponse(['data' => $this->payload($actor, $discussion)]);
    }

    private function saveReview(User $actor, Discussion $discussion, ServerRequestInterface $request): ResponseInterface
    {
        if (! $this->isGroupBuy($discussion)) {
            return new JsonResponse(['errors' => [['detail' => '该帖不在商家团购板块。']]], 422);
        }
        $reason = $this->reviewBlockReason($actor, $discussion);
        if ($reason !== null) {
            return new JsonResponse(['errors' => [['detail' => $reason.'。']]], 403);
        }

        $body = $request->getParsedBody();
        $body = is_array($body) ? $body : [];
        $stars = filter_var($body['stars'] ?? null, FILTER_VALIDATE_INT);
        if ($stars === false || $stars < 1 || $stars > 5) {
            return new JsonResponse(['errors' => [['detail' => '请选择 1 到 5 星。']]], 422);
        }
        $comment = $this->text($body['comment'] ?? null, 500);

        $now = Carbon::now('UTC')->toDateTimeString();
        $values = ['stars' => $stars, 'comment' => $comment, 'updated_at' => $now];
        $exists = DB::table('hooey_group_buy_reviews')
            ->where('discussion_id', (int) $discussion->id)
            ->where('user_id', (int) $actor->id)->exists();
        if ($exists) {
            DB::table('hooey_group_buy_reviews')
                ->where('discussion_id', (int) $discussion->id)
                ->where('user_id', (int) $actor->id)->update($values);
        } else {
            DB::table('hooey_group_buy_reviews')->insert($values + [
                'discussion_id' => (int) $discussion->id,
                'user_id' => (int) $actor->id,
                'created_at' => $now,
            ]);
        }

        return new JsonResponse(['data' => $this->payload($actor, $discussion)]);
    }

    private function deleteReview(User $actor, Discussion $discussion, ServerRequestInterface $request): ResponseInterface
    {
        if ($actor->isGuest()) {
            return new JsonResponse(['errors' => [['detail' => '请先登录。']]], 403);
        }
        $body = $request->getParsedBody();
        $body = is_array($body) ? $body : [];
        $reviewId = (int) ($body['review_id'] ?? 0);
        $review = DB::table('hooey_group_buy_reviews')
            ->where('id', $reviewId)
            ->where('discussion_id', (int) $discussion->id)
            ->first();
        if (! $review) {
            return new JsonResponse(['errors' => [['detail' => '评价不存在。']]], 404);
        }
        if (! $actor->isAdmin() && (int) $review->user_id !== (int) $actor->id) {
            return new JsonResponse(['errors' => [['detail' => '只能删除自己的评价。']]], 403);
        }
        DB::table('hooey_group_buy_reviews')->where('id', $reviewId)->delete();

        return new JsonResponse(['data' => $this->payload($actor, $discussion)]);
    }

    private function money($value): ?string
    {
        if ($value === null || trim((string) $value) === '') {
            return null;
        }
        $number = filter_var(trim((string) $value), FILTER_VALIDATE_FLOAT);
        if ($number === false || $number <= 0 || $number > 999999) {
            return null;
        }

        return number_format($number, 2, '.', '');
    }

    private function text($value, int $max): ?string
    {
        if ($value === null) {
            return null;
        }
        $text = trim((string) $value);
        if ($text === '') {
            return null;
        }

        return mb_substr($text, 0, $max);
    }

    /**
     * Display labels following the site rule: guests nickname only;
     * logged-in viewers "房号 · 昵称" for certified residents.
     *
     * @param  int[]  $userIds
     * @return array<int, string>
     */
    private function labels(User $actor, array $userIds): array
    {
        if ($userIds === []) {
            return [];
        }
        $names = [];
        foreach (DB::table('users')->whereIn('id', $userIds)->get(['id', 'username', 'nickname']) as $row) {
            $nickname = trim((string) ($row->nickname ?? ''));
            if ($nickname === '') {
                $nickname = preg_match('/^user_[0-9a-f]{8}$/', (string) $row->username)
                    ? '新邻居'
                    : (string) $row->username;
            }
            $names[(int) $row->id] = $nickname;
        }

        if ($actor->isGuest()
            || ! DB::schema()->hasTable('hooey_residence_memberships')
            || ! DB::schema()->hasTable('hooey_residences')) {
            return $names;
        }

        $rooms = [];
        $rows = DB::table('hooey_residence_memberships')
            ->join('hooey_residences', 'hooey_residences.id', '=', 'hooey_residence_memberships.residence_id')
            ->whereIn('hooey_residence_memberships.user_id', $userIds)
            ->where('hooey_residence_memberships.status', 'active')
            ->where(function ($q) {
                $q->whereNull('hooey_residence_memberships.expires_at')
                    ->orWhere('hooey_residence_memberships.expires_at', '>', Carbon::now());
            })
            ->orderBy('hooey_residence_memberships.id')
            ->get([
                'hooey_residence_memberships.user_id',
                'hooey_residences.building',
                'hooey_residences.unit',
                'hooey_residences.room_no',
            ]);
        foreach ($rows as $row) {
            $uid = (int) $row->user_id;
            if (! isset($rooms[$uid])) {
                $rooms[$uid] = $row->building.$row->unit.$row->room_no;
            }
        }
        foreach ($names as $uid => $nickname) {
            if (isset($rooms[$uid])) {
                $names[$uid] = $rooms[$uid].' · '.$nickname;
            }
        }

        return $names;
    }

    private function offerArray($offer): ?array
    {
        if (! $offer) {
            return null;
        }

        return [
            'price' => $offer->price === null ? null : $this->trimMoney((string) $offer->price),
            'unit' => $offer->unit,
            'original_price' => $offer->original_price === null ? null : $this->trimMoney((string) $offer->original_price),
            'min_people' => $offer->min_people === null ? null : (int) $offer->min_people,
            'deadline' => $offer->deadline ? substr((string) $offer->deadline, 0, 10) : null,
            'pickup' => $offer->pickup,
        ];
    }

    private function trimMoney(string $value): string
    {
        return rtrim(rtrim(number_format((float) $value, 2, '.', ''), '0'), '.');
    }

    private function payload(User $actor, Discussion $discussion): array
    {
        $discussionId = (int) $discussion->id;
        $base = [
            'enabled' => true,
            'discussion_id' => $discussionId,
            'is_group_buy' => $this->isGroupBuy($discussion),
            'logged_in' => ! $actor->isGuest(),
            'is_author' => ! $actor->isGuest() && (int) $actor->id === (int) $discussion->user_id,
            'author_label' => null,
            'author_is_merchant' => false,
            'author_shop_name' => null,
            'author_category' => null,
            'can_edit_offer' => false,
            'price_required' => $this->on('price_required'),
            'offer' => null,
            'rating_avg' => null,
            'rating_count' => 0,
            'reviews' => [],
            'my_review' => null,
            'can_review' => false,
            'review_block_reason' => null,
            'signup_enabled' => $this->on('signup_enabled'),
            'status' => null,
            'status_label' => null,
            'joined_people' => 0,
            'joined_quantity' => 0,
            'signups' => [],
            'my_quantity' => null,
            'can_signup' => false,
            'signup_block_reason' => null,
        ];
        if (! $base['is_group_buy']) {
            return $base;
        }

        $authorId = (int) $discussion->user_id;
        $base['author_label'] = $this->labels($actor, [$authorId])[$authorId] ?? null;
        $base['author_is_merchant'] = $this->isMerchant($authorId);
        if ($base['author_is_merchant'] && DB::schema()->hasTable('hooey_merchant_certs')) {
            $cert = DB::table('hooey_merchant_certs')
                ->where('user_id', $authorId)->where('status', 'approved')->first();
            if ($cert) {
                $base['author_shop_name'] = $cert->shop_name;
                $base['author_category'] = $cert->category;
            }
        }
        $base['can_edit_offer'] = $this->canEditOffer($actor, $discussion);
        $base['offer'] = $this->offerArray(
            DB::table('hooey_group_buy_offers')->where('discussion_id', $discussionId)->first()
        );

        $reviewRows = DB::table('hooey_group_buy_reviews')
            ->where('discussion_id', $discussionId)
            ->orderByDesc('updated_at')
            ->orderByDesc('id')
            ->get();
        $base['rating_count'] = $reviewRows->count();
        if ($base['rating_count'] > 0) {
            $base['rating_avg'] = round($reviewRows->avg('stars'), 1);
        }
        $reviewerLabels = $this->labels($actor, $reviewRows->map(fn ($r) => (int) $r->user_id)->all());
        $base['reviews'] = $reviewRows->map(fn ($r) => [
            'id' => (int) $r->id,
            'label' => $reviewerLabels[(int) $r->user_id] ?? '',
            'stars' => (int) $r->stars,
            'comment' => $r->comment,
            'created_at' => $this->formatTime($r->created_at),
            'can_delete' => ! $actor->isGuest()
                && ($actor->isAdmin() || (int) $r->user_id === (int) $actor->id),
        ])->all();

        if (! $actor->isGuest()) {
            $mine = $reviewRows->firstWhere('user_id', (int) $actor->id);
            if ($mine) {
                $base['my_review'] = ['stars' => (int) $mine->stars, 'comment' => $mine->comment];
            }
        }
        $reason = $this->reviewBlockReason($actor, $discussion);
        $base['can_review'] = $reason === null;
        $base['review_block_reason'] = $reason;

        if ($base['signup_enabled']) {
            $signupRows = DB::table('hooey_group_buy_signups')
                ->where('discussion_id', $discussionId)
                ->orderBy('created_at')
                ->orderBy('id')
                ->get();
            $base['joined_people'] = $signupRows->count();
            $base['joined_quantity'] = (int) $signupRows->sum('quantity');
            $status = $this->groupStatus($base['offer'], $base['joined_people']);
            $base['status'] = $status['status'];
            $base['status_label'] = $status['status_label'];
            $signupLabels = $this->labels($actor, $signupRows->map(fn ($r) => (int) $r->user_id)->all());
            $base['signups'] = $signupRows->map(fn ($r) => [
                'label' => $signupLabels[(int) $r->user_id] ?? '',
                'quantity' => (int) $r->quantity,
                'created_at' => $this->formatTime($r->created_at),
            ])->all();
            if (! $actor->isGuest()) {
                $mine = $signupRows->firstWhere('user_id', (int) $actor->id);
                if ($mine) {
                    $base['my_quantity'] = (int) $mine->quantity;
                }
            }
            $signupReason = $this->signupBlockReason($actor, $discussion, $base['offer']);
            $base['can_signup'] = $signupReason === null;
            $base['signup_block_reason'] = $signupReason;
        }

        return $base;
    }

    /** Badge/price/rating summaries for discussion lists. */
    private function listPayload(User $actor, ServerRequestInterface $request): ResponseInterface
    {
        $params = $request->getQueryParams();
        $ids = array_values(array_unique(array_filter(array_map(
            'intval',
            explode(',', (string) ($params['ids'] ?? ''))
        ))));
        $ids = array_slice($ids, 0, 50);
        if ($ids === []) {
            return new JsonResponse(['data' => ['items' => new \stdClass()]]);
        }

        $discussions = Discussion::query()->whereVisibleTo($actor)->whereIn('id', $ids)->get();
        $visibleIds = $discussions->map(fn ($d) => (int) $d->id)->all();

        $groupBuyIds = DB::table('discussion_tag')
            ->join('tags', 'tags.id', '=', 'discussion_tag.tag_id')
            ->whereIn('discussion_tag.discussion_id', $visibleIds === [] ? [0] : $visibleIds)
            ->where('tags.slug', $this->tagSlug())
            ->pluck('discussion_tag.discussion_id')
            ->map(fn ($v) => (int) $v)
            ->all();

        $authorByDiscussion = [];
        foreach ($discussions as $d) {
            if (in_array((int) $d->id, $groupBuyIds, true)) {
                $authorByDiscussion[(int) $d->id] = (int) $d->user_id;
            }
        }
        $merchantIds = array_values(array_diff(
            $this->groupMemberIds(
                $this->get('merchant_group', '商家'),
                array_values(array_unique(array_values($authorByDiscussion)))
            ),
            MerchantProfile::incompleteIds(array_values($authorByDiscussion))
        ));

        $offers = DB::table('hooey_group_buy_offers')
            ->whereIn('discussion_id', $groupBuyIds === [] ? [0] : $groupBuyIds)
            ->get()
            ->keyBy('discussion_id');
        $ratings = DB::table('hooey_group_buy_reviews')
            ->whereIn('discussion_id', $groupBuyIds === [] ? [0] : $groupBuyIds)
            ->groupBy('discussion_id')
            ->selectRaw('discussion_id, AVG(stars) as avg_stars, COUNT(*) as total')
            ->get()
            ->keyBy('discussion_id');

        $signupEnabled = $this->on('signup_enabled');
        $joined = $signupEnabled
            ? DB::table('hooey_group_buy_signups')
                ->whereIn('discussion_id', $groupBuyIds === [] ? [0] : $groupBuyIds)
                ->groupBy('discussion_id')
                ->selectRaw('discussion_id, COUNT(*) as people, SUM(quantity) as quantity')
                ->get()
                ->keyBy('discussion_id')
            : collect();

        $items = [];
        foreach ($authorByDiscussion as $discussionId => $authorId) {
            $offer = $this->offerArray($offers->get($discussionId));
            $rating = $ratings->get($discussionId);
            $join = $joined->get($discussionId);
            $joinedPeople = $join ? (int) $join->people : 0;
            $status = $signupEnabled ? $this->groupStatus($offer, $joinedPeople) : null;
            $items[$discussionId] = [
                'author_is_merchant' => in_array($authorId, $merchantIds, true),
                'price' => $offer['price'] ?? null,
                'unit' => $offer['unit'] ?? null,
                'rating_avg' => $rating ? round((float) $rating->avg_stars, 1) : null,
                'rating_count' => $rating ? (int) $rating->total : 0,
                'signup_enabled' => $signupEnabled,
                'status' => $status['status'] ?? null,
                'status_label' => $status['status_label'] ?? null,
                'joined_people' => $joinedPeople,
                'min_people' => $offer['min_people'] ?? null,
            ];
        }

        return new JsonResponse(['data' => ['items' => $items === [] ? new \stdClass() : $items]]);
    }

    /** Stored times are UTC; display in Beijing time. */
    private function formatTime($value): ?string
    {
        if (! $value) {
            return null;
        }

        return Carbon::parse((string) $value, 'UTC')
            ->setTimezone('Asia/Shanghai')
            ->format('Y-m-d H:i');
    }
}
