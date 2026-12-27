<?php

namespace Hooey\GroupBuy\Controller;

use Carbon\Carbon;
use Flarum\Foundation\Paths;
use Flarum\Http\RequestUtil;
use Flarum\Notification\NotificationSyncer;
use Flarum\Settings\SettingsRepositoryInterface;
use Flarum\User\User;
use Hooey\GroupBuy\MerchantProfile;
use Hooey\GroupBuy\Notification\MerchantCertBlueprint;
use Illuminate\Database\Capsule\Manager as DB;
use Illuminate\Support\Arr;
use Laminas\Diactoros\Response;
use Laminas\Diactoros\Response\JsonResponse;
use Laminas\Diactoros\Stream;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Psr\Http\Server\RequestHandlerInterface;

/**
 * Merchant certification workflow.
 *
 * GET  /api/hooey/merchant-cert/me                  my status + profile
 * POST /api/hooey/merchant-cert/apply               multipart:
 *        shop_name, category, contact, intro?, material? (image)
 * GET  /api/hooey/merchant-cert/admin/list          admin: applications
 * GET  /api/hooey/merchant-cert/admin/records       admin: merchant
 *        directory + review history + each merchant's group-buy
 *        posts (?status= filters the history)
 * GET  /api/hooey/merchant-cert/admin/{id}/material admin: view material
 * POST /api/hooey/merchant-cert/admin/{id}/approve  admin -> merchant group
 * POST /api/hooey/merchant-cert/admin/{id}/reject   admin {note}
 * POST /api/hooey/merchant-cert/admin/{id}/revoke   admin {note}
 * POST /api/hooey/merchant-cert/admin/revoke-user   admin {user_id, note}
 *        for directory merchants who joined the group without an
 *        application row
 *
 * Merchants do NOT need to be certified residents: any logged-in
 * account may apply, independent of the residence certification.
 * Approval adds the user to the configured merchant group (badge +
 * clear-price editing); rejection/revocation removes it. On apply,
 * every admin (and the applicant, as a receipt) gets an in-site
 * notification; on every decision the applicant is notified and the
 * pending notifications are withdrawn. Re-apply after rejection or
 * revocation. Already-approved merchants (including group members
 * added by hand) use the same endpoint to update their shop profile
 * without a new review.
 *
 * Merchant invite codes: registration marks the account 待补齐
 * (status='incomplete', not in the merchant group — no badge, no
 * merchant-board posting, no clear-price fields; the frontend sends
 * the user here after login). The code itself is the certification,
 * so submitting the profile completes it automatically: status
 * 'approved' + merchant group, no manual review, no admin
 * notification. The admin directory lists 待补齐 merchants until then.
 *
 * Material images (营业执照/门店照片 etc.) are optional, stored
 * outside the public web root (storage/merchant-cert-materials,
 * random names), visible to admins only through the authenticated
 * endpoint above, and deleted on approve/reject/revoke; only review
 * metadata is kept on the application row. Shop contact details are
 * only ever returned to the owner and to admins — the public card
 * shows shop name and category only.
 */
class MerchantCertController implements RequestHandlerInterface
{
    private const MATERIAL_MIMES = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];

    public function __construct(
        private SettingsRepositoryInterface $settings,
        private NotificationSyncer $notifications,
        private Paths $paths,
    ) {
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

    private function error(string $detail, int $status): JsonResponse
    {
        return new JsonResponse(['errors' => [['detail' => $detail]]], $status);
    }

    private function merchantGroupId(): ?int
    {
        $name = trim($this->get('merchant_group', '商家')) ?: '商家';
        $row = DB::connection()->table('groups')
            ->where('name_singular', $name)->orWhere('name_plural', $name)->first();

        return $row ? (int) $row->id : null;
    }

    private function inMerchantGroup(int $userId): bool
    {
        $groupId = $this->merchantGroupId();
        if (! $groupId) {
            return false;
        }

        return DB::connection()->table('group_user')
            ->where('user_id', $userId)->where('group_id', $groupId)->exists();
    }

    private function setMerchantGroup(int $userId, bool $member): void
    {
        $groupId = $this->merchantGroupId();
        if (! $groupId) {
            return;
        }
        $db = DB::connection();
        if ($member) {
            $exists = $db->table('group_user')
                ->where('user_id', $userId)->where('group_id', $groupId)->exists();
            if (! $exists) {
                $db->table('group_user')->insert([
                    'user_id' => $userId,
                    'group_id' => $groupId,
                    'created_at' => Carbon::now(),
                ]);
            }
        } else {
            $db->table('group_user')
                ->where('user_id', $userId)->where('group_id', $groupId)->delete();
        }
    }

    private function rowFor(int $userId)
    {
        if (! DB::schema()->hasTable('hooey_merchant_certs')) {
            return null;
        }

        return DB::connection()->table('hooey_merchant_certs')->where('user_id', $userId)->first();
    }

    private function logHistory($row, string $action, ?int $reviewerId, ?string $note): void
    {
        try {
            if (! DB::schema()->hasTable('hooey_merchant_cert_history')) {
                return;
            }
            DB::connection()->table('hooey_merchant_cert_history')->insert([
                'cert_id' => $row ? (int) $row->id : null,
                'user_id' => (int) $row->user_id,
                'action' => $action,
                'status' => $row->status,
                'shop_name' => $row->shop_name ?? null,
                'reviewed_by' => $reviewerId,
                'review_note' => $note,
                'material_status' => ! empty($row->material_file ?? null)
                    ? 'uploaded'
                    : (! empty($row->material_deleted_at ?? null) ? 'deleted' : 'none'),
                'material_original_name' => $row->material_original_name ?? null,
                'material_size' => $row->material_size ?? null,
                'created_at' => Carbon::now(),
            ]);
        } catch (\Throwable $e) {
            // History must never block the workflow itself.
        }
    }

    private function displayName(?int $userId): ?string
    {
        if (! $userId) {
            return null;
        }
        $user = User::find($userId);

        return $user ? $user->display_name : ('#'.$userId);
    }

    private function materialMaxBytes(): int
    {
        $mb = (int) $this->get('material_max_mb', '5');
        $mb = max(1, min(20, $mb ?: 5));

        return $mb * 1024 * 1024;
    }

    private function present($row): ?array
    {
        if (! $row) {
            return null;
        }

        return [
            'id' => (int) $row->id,
            'user_id' => (int) $row->user_id,
            'shop_name' => $row->shop_name,
            'category' => $row->category,
            'contact' => $row->contact,
            'intro' => $row->intro,
            'status' => $row->status,
            'review_note' => $row->review_note,
            'reviewed_by' => isset($row->reviewed_by) && $row->reviewed_by ? (int) $row->reviewed_by : null,
            'reviewed_at' => $row->reviewed_at,
            'created_at' => $row->created_at,
            'updated_at' => $row->updated_at,
            'has_material' => ! empty($row->material_file ?? null),
            'material_status' => ! empty($row->material_file ?? null)
                ? 'uploaded'
                : (! empty($row->material_deleted_at ?? null) ? 'deleted' : 'none'),
            'material_original_name' => $row->material_original_name ?? null,
            'material_mime' => $row->material_mime ?? null,
            'material_size' => isset($row->material_size) ? (int) $row->material_size : null,
            'material_uploaded_at' => $row->material_uploaded_at ?? null,
            'material_deleted_at' => $row->material_deleted_at ?? null,
        ];
    }

    /**
     * Fresh notification each event: core sync() only un-deletes an
     * existing record for the same type/subject/from-user, keeping
     * its old read_at — hard-delete matching rows first.
     */
    private function notifyFresh(MerchantCertBlueprint $blueprint, array $recipients): void
    {
        try {
            DB::connection()->table('notifications')
                ->where('type', MerchantCertBlueprint::getType())
                ->where('subject_id', $blueprint->user->id)
                ->where('from_user_id', $blueprint->fromUser?->id)
                ->delete();
            $this->notifications->sync($blueprint, $recipients);
        } catch (\Throwable $e) {
            // A notification failure must never block the workflow.
        }
    }

    private function notifyPending(User $applicant, ?string $shopName): void
    {
        $adminIds = DB::connection()->table('group_user')
            ->where('group_id', 1)->pluck('user_id')->all();
        $recipients = User::whereIn('id', array_unique([...$adminIds, $applicant->id]))->get()->all();
        $this->notifyFresh(
            new MerchantCertBlueprint($applicant, 'pending', null, $applicant, $shopName),
            $recipients
        );
    }

    private function withdrawPending(User $applicant): void
    {
        try {
            DB::connection()->table('notifications')
                ->where('type', MerchantCertBlueprint::getType())
                ->where('subject_id', $applicant->id)
                ->where('from_user_id', $applicant->id)
                ->delete();
        } catch (\Throwable $e) {
        }
    }

    private function notifyDecision(User $applicant, string $status, ?string $note, User $from, ?string $shopName): void
    {
        $this->withdrawPending($applicant);
        $this->notifyFresh(
            new MerchantCertBlueprint($applicant, $status, $note, $from, $shopName),
            [$applicant]
        );
    }

    private function materialDir(): string
    {
        return $this->paths->storage.'/merchant-cert-materials';
    }

    private function deleteMaterialFile($row): void
    {
        if (! $row || empty($row->material_file ?? null)) {
            return;
        }
        $path = $this->materialDir().'/'.basename((string) $row->material_file);
        if (is_file($path)) {
            @unlink($path);
        }
        DB::connection()->table('hooey_merchant_certs')->where('id', $row->id)->update([
            'material_file' => null,
            'material_deleted_at' => Carbon::now(),
        ]);
    }

    /** Validate + store an optional material image. */
    private function storeMaterial($file): array|string
    {
        if ($file->getError() !== UPLOAD_ERR_OK) {
            return 'material_upload_failed';
        }
        $size = (int) $file->getSize();
        if ($size <= 0 || $size > $this->materialMaxBytes()) {
            return 'material_too_large';
        }
        $tmp = $file->getStream()->getMetadata('uri');
        $info = is_string($tmp) ? @getimagesize($tmp) : false;
        $mime = $info['mime'] ?? null;
        if (! $mime || ! isset(self::MATERIAL_MIMES[$mime])) {
            return 'material_type_invalid';
        }
        $dir = $this->materialDir();
        if (! is_dir($dir)) {
            @mkdir($dir, 0700, true);
        }
        $name = bin2hex(random_bytes(16)).'.'.self::MATERIAL_MIMES[$mime];
        try {
            $file->moveTo($dir.'/'.$name);
        } catch (\Throwable $e) {
            return 'material_upload_failed';
        }
        @chmod($dir.'/'.$name, 0600);
        $original = mb_substr((string) ($file->getClientFilename() ?? ''), 0, 200);

        return [$name, $original !== '' ? $original : null, $mime, $size];
    }

    private function text($value, int $max): string
    {
        return mb_substr(trim((string) ($value ?? '')), 0, $max);
    }

    public function handle(ServerRequestInterface $request): ResponseInterface
    {
        $actor = RequestUtil::getActor($request);
        $path = $request->getUri()->getPath();
        $body = (array) $request->getParsedBody();
        $db = DB::connection();

        if (! $this->on('enabled')) {
            return $this->error('disabled', 403);
        }
        if ($actor->isGuest()) {
            return $this->error('login_required', 403);
        }

        // ---- my status ----
        if (str_ends_with($path, '/me')) {
            $incomplete = MerchantProfile::isIncomplete((int) $actor->id);

            return new JsonResponse([
                'enabled' => $this->on('cert_enabled'),
                'is_admin' => $actor->isAdmin(),
                'profile_incomplete' => $incomplete,
                'is_merchant' => ! $incomplete
                    && ($actor->isAdmin() || $this->inMerchantGroup((int) $actor->id)),
                'material_max_mb' => intdiv($this->materialMaxBytes(), 1024 * 1024),
                'tag_slug' => trim($this->get('tag_slug', 'merchants')) ?: 'merchants',
                'application' => $this->present($this->rowFor((int) $actor->id)),
            ]);
        }

        // ---- apply / re-apply / approved profile update ----
        if (str_ends_with($path, '/apply')) {
            if (! $this->on('cert_enabled')) {
                return $this->error('disabled', 403);
            }
            $shopName = $this->text($body['shop_name'] ?? null, 50);
            $category = $this->text($body['category'] ?? null, 30);
            $contact = $this->text($body['contact'] ?? null, 100);
            $intro = $this->text($body['intro'] ?? null, 500);
            if ($shopName === '') {
                return $this->error('shop_name_required', 422);
            }
            if ($category === '') {
                return $this->error('category_required', 422);
            }
            if (mb_strlen($contact) < 3) {
                return $this->error('contact_required', 422);
            }

            $row = $this->rowFor((int) $actor->id);
            $now = Carbon::now();
            $profile = [
                'shop_name' => $shopName,
                'category' => $category,
                'contact' => $contact,
                'intro' => $intro !== '' ? $intro : null,
                'updated_at' => $now,
            ];

            if ($row && $row->status === 'incomplete') {
                // Merchant invite code = already certified: completing
                // the profile is automatic, no manual review.
                $db->table('hooey_merchant_certs')->where('id', $row->id)->update(
                    $profile + ['status' => 'approved', 'review_note' => null]
                );
                $this->setMerchantGroup((int) $actor->id, true);
                $this->logHistory($this->rowFor((int) $actor->id), 'completed', null, null);

                return new JsonResponse([
                    'completed' => true,
                    'profile_incomplete' => false,
                    'application' => $this->present($this->rowFor((int) $actor->id)),
                ]);
            }

            $isApproved = ($row && $row->status === 'approved')
                || $this->inMerchantGroup((int) $actor->id);
            if ($row && $row->status === 'pending' && ! $isApproved) {
                return $this->error('already_pending', 409);
            }

            if ($isApproved) {
                // Profile update only: stays approved, no new review.
                $fields = $profile + ['status' => 'approved'];
                if ($row) {
                    $db->table('hooey_merchant_certs')->where('id', $row->id)->update($fields);
                } else {
                    $db->table('hooey_merchant_certs')->insert([
                        'user_id' => $actor->id,
                        'created_at' => $now,
                        ...$fields,
                    ]);
                }
                $this->logHistory($this->rowFor((int) $actor->id), 'profile', null, null);

                return new JsonResponse(['application' => $this->present($this->rowFor((int) $actor->id))]);
            }

            // Optional material: validate before the row changes.
            $material = null;
            $files = $request->getUploadedFiles();
            $file = $files['material'] ?? null;
            if ($file && $file->getError() !== UPLOAD_ERR_NO_FILE) {
                $material = $this->storeMaterial($file);
                if (is_string($material)) {
                    return $this->error($material, 422);
                }
            }

            $fields = $profile + [
                'status' => 'pending',
                'review_note' => null,
                'reviewed_by' => null,
                'reviewed_at' => null,
                'material_file' => $material[0] ?? null,
                'material_original_name' => $material[1] ?? null,
                'material_mime' => $material[2] ?? null,
                'material_size' => $material[3] ?? null,
                'material_uploaded_at' => $material ? $now : null,
                'material_deleted_at' => null,
            ];
            if ($row) {
                if (! empty($row->material_file ?? null)) {
                    $old = $this->materialDir().'/'.basename((string) $row->material_file);
                    if (is_file($old)) {
                        @unlink($old);
                    }
                }
                $db->table('hooey_merchant_certs')->where('id', $row->id)->update($fields);
            } else {
                $db->table('hooey_merchant_certs')->insert([
                    'user_id' => $actor->id,
                    'created_at' => $now,
                    ...$fields,
                ]);
            }
            $this->notifyPending($actor, $shopName);
            $this->logHistory($this->rowFor((int) $actor->id), 'apply', null, null);

            return new JsonResponse(['application' => $this->present($this->rowFor((int) $actor->id))]);
        }

        // ---- admin only below ----
        if (! $actor->isAdmin()) {
            return $this->error('admin_required', 403);
        }

        if (str_ends_with($path, '/admin/list')) {
            return new JsonResponse(['applications' => $this->applications()]);
        }

        if (str_ends_with($path, '/admin/records')) {
            return new JsonResponse($this->records($request));
        }

        if (str_ends_with($path, '/admin/revoke-user')) {
            $userId = (int) Arr::get($body, 'user_id', 0);
            $user = $userId ? User::find($userId) : null;
            if (! $user) {
                return $this->error('user_not_found', 404);
            }
            $note = trim((string) Arr::get($body, 'note', ''));
            $now = Carbon::now();
            $row = $this->rowFor($userId);
            if ($row) {
                $db->table('hooey_merchant_certs')->where('id', $row->id)->update([
                    'status' => 'revoked',
                    'review_note' => $note !== '' ? $note : null,
                    'reviewed_by' => $actor->id,
                    'reviewed_at' => $now,
                    'updated_at' => $now,
                ]);
            } else {
                $db->table('hooey_merchant_certs')->insert([
                    'user_id' => $userId,
                    'shop_name' => mb_substr($user->display_name, 0, 50),
                    'category' => '',
                    'contact' => '',
                    'status' => 'revoked',
                    'review_note' => $note !== '' ? $note : null,
                    'reviewed_by' => $actor->id,
                    'reviewed_at' => $now,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
            $this->setMerchantGroup($userId, false);
            $fresh = $this->rowFor($userId);
            $this->deleteMaterialFile($fresh);
            $this->logHistory($this->rowFor($userId), 'revoked', (int) $actor->id, $note !== '' ? $note : null);
            $this->notifyDecision($user, 'revoked', $note !== '' ? $note : null, $actor, $fresh->shop_name ?? null);

            return new JsonResponse(['application' => $this->present($this->rowFor($userId))]);
        }

        $id = (int) Arr::get($request->getAttribute('routeParameters'), 'id');
        $row = DB::schema()->hasTable('hooey_merchant_certs')
            ? $db->table('hooey_merchant_certs')->where('id', $id)->first()
            : null;
        if (! $row) {
            return $this->error('not_found', 404);
        }

        if (str_ends_with($path, '/material')) {
            if (empty($row->material_file ?? null)) {
                return $this->error('material_not_found', 404);
            }
            $filePath = $this->materialDir().'/'.basename((string) $row->material_file);
            if (! is_file($filePath)) {
                return $this->error('material_not_found', 404);
            }
            $stream = new Stream($filePath, 'r');

            return new Response($stream, 200, [
                'Content-Type' => $row->material_mime ?: 'application/octet-stream',
                'Content-Length' => (string) filesize($filePath),
                'Content-Disposition' => 'inline; filename="material.'.(self::MATERIAL_MIMES[$row->material_mime] ?? 'bin').'"',
                'X-Content-Type-Options' => 'nosniff',
                'Cache-Control' => 'private, no-store',
            ]);
        }

        $applicant = User::find($row->user_id);
        if (! $applicant) {
            return $this->error('user_not_found', 404);
        }
        $note = trim((string) Arr::get($body, 'note', ''));
        $now = Carbon::now();

        if (str_ends_with($path, '/approve')) {
            $db->table('hooey_merchant_certs')->where('id', $id)->update([
                'status' => 'approved',
                'review_note' => $note !== '' ? $note : null,
                'reviewed_by' => $actor->id,
                'reviewed_at' => $now,
                'updated_at' => $now,
            ]);
            $this->setMerchantGroup((int) $applicant->id, true);
            $this->deleteMaterialFile($row);
            $this->logHistory($db->table('hooey_merchant_certs')->where('id', $id)->first(), 'approved', (int) $actor->id, $note !== '' ? $note : null);
            $this->notifyDecision($applicant, 'approved', $note !== '' ? $note : null, $actor, $row->shop_name);
        } elseif (str_ends_with($path, '/reject')) {
            if ($note === '') {
                return $this->error('note_required', 422);
            }
            $db->table('hooey_merchant_certs')->where('id', $id)->update([
                'status' => 'rejected',
                'review_note' => $note,
                'reviewed_by' => $actor->id,
                'reviewed_at' => $now,
                'updated_at' => $now,
            ]);
            $this->setMerchantGroup((int) $applicant->id, false);
            $this->deleteMaterialFile($row);
            $this->logHistory($db->table('hooey_merchant_certs')->where('id', $id)->first(), 'rejected', (int) $actor->id, $note);
            $this->notifyDecision($applicant, 'rejected', $note, $actor, $row->shop_name);
        } elseif (str_ends_with($path, '/revoke')) {
            $db->table('hooey_merchant_certs')->where('id', $id)->update([
                'status' => 'revoked',
                'review_note' => $note !== '' ? $note : null,
                'reviewed_by' => $actor->id,
                'reviewed_at' => $now,
                'updated_at' => $now,
            ]);
            $this->setMerchantGroup((int) $applicant->id, false);
            $this->deleteMaterialFile($row);
            $this->logHistory($db->table('hooey_merchant_certs')->where('id', $id)->first(), 'revoked', (int) $actor->id, $note !== '' ? $note : null);
            $this->notifyDecision($applicant, 'revoked', $note !== '' ? $note : null, $actor, $row->shop_name);
        } else {
            return $this->error('unknown_action', 404);
        }

        return new JsonResponse([
            'application' => $this->present($db->table('hooey_merchant_certs')->where('id', $id)->first()),
        ]);
    }

    /** All current applications, pending first (admin). */
    private function applications(): array
    {
        if (! DB::schema()->hasTable('hooey_merchant_certs')) {
            return [];
        }
        $rows = DB::connection()->table('hooey_merchant_certs')
            ->orderByRaw("CASE status WHEN 'pending' THEN 0 WHEN 'incomplete' THEN 1 WHEN 'approved' THEN 2 ELSE 3 END")
            ->orderByDesc('updated_at')
            ->get();
        $out = [];
        foreach ($rows as $row) {
            $item = $this->present($row);
            $item['display_name'] = $this->displayName((int) $row->user_id);
            $item['reviewer_name'] = $this->displayName($item['reviewed_by']);
            $item['is_merchant'] = $this->inMerchantGroup((int) $row->user_id);
            $out[] = $item;
        }

        return $out;
    }

    /**
     * Admin records: certified-merchant directory (merchant-group
     * members plus approved applications), review history, and each
     * merchant's group-buy posts. Authors in the merchant tag who are
     * not certified merchants are listed separately so their posts
     * are visible too.
     */
    private function records(ServerRequestInterface $request): array
    {
        $db = DB::connection();
        $params = $request->getQueryParams();
        $filter = (string) ($params['status'] ?? 'all');
        if (! in_array($filter, ['all', 'pending', 'approved', 'rejected', 'revoked'], true)) {
            $filter = 'all';
        }

        $certsByUser = [];
        if (DB::schema()->hasTable('hooey_merchant_certs')) {
            foreach ($db->table('hooey_merchant_certs')->get() as $row) {
                $certsByUser[(int) $row->user_id] = $row;
            }
        }

        $joinedAt = [];
        $groupId = $this->merchantGroupId();
        if ($groupId) {
            foreach ($db->table('group_user')->where('group_id', $groupId)->get() as $member) {
                $joinedAt[(int) $member->user_id] = $member->created_at ?? null;
            }
        }

        $postsByUser = $this->merchantTagPosts();

        $merchantIds = array_unique(array_merge(
            array_keys($joinedAt),
            array_keys(array_filter(
                $certsByUser,
                fn ($r) => in_array($r->status, ['approved', 'incomplete'], true)
            ))
        ));
        $merchants = [];
        foreach ($merchantIds as $userId) {
            $row = $certsByUser[$userId] ?? null;
            $posts = $postsByUser[$userId] ?? [];
            $merchants[] = [
                'user_id' => $userId,
                'display_name' => $this->displayName($userId),
                'cert_id' => $row ? (int) $row->id : null,
                'shop_name' => $row->shop_name ?? null,
                'category' => $row->category ?? null,
                'contact' => $row->contact ?? null,
                'intro' => $row->intro ?? null,
                // group_only: in the merchant group without an
                // approved application (added by hand).
                'status' => $row ? $row->status : 'group_only',
                'in_group' => isset($joinedAt[$userId]),
                'joined_at' => $joinedAt[$userId] ?? null,
                'reviewed_at' => $row->reviewed_at ?? null,
                'reviewer_name' => $this->displayName(
                    isset($row->reviewed_by) && $row->reviewed_by ? (int) $row->reviewed_by : null
                ),
                'post_count' => count($posts),
                'posts' => $posts,
            ];
        }
        usort($merchants, fn ($a, $b) => strcmp((string) ($a['shop_name'] ?? $a['display_name']), (string) ($b['shop_name'] ?? $b['display_name'])));

        $otherAuthors = [];
        foreach ($postsByUser as $userId => $posts) {
            if (in_array($userId, $merchantIds, true)) {
                continue;
            }
            $row = $certsByUser[$userId] ?? null;
            $otherAuthors[] = [
                'user_id' => $userId,
                'display_name' => $this->displayName($userId),
                'cert_id' => $row ? (int) $row->id : null,
                'shop_name' => $row->shop_name ?? null,
                'status' => $row ? $row->status : null,
                'post_count' => count($posts),
                'posts' => $posts,
            ];
        }

        $records = [];
        $counts = ['all' => 0, 'pending' => 0, 'approved' => 0, 'rejected' => 0, 'revoked' => 0];
        if (DB::schema()->hasTable('hooey_merchant_cert_history')) {
            foreach ($db->table('hooey_merchant_cert_history')
                ->selectRaw('status, COUNT(*) as c')->groupBy('status')->get() as $c) {
                if (isset($counts[$c->status])) {
                    $counts[$c->status] = (int) $c->c;
                    $counts['all'] += (int) $c->c;
                }
            }
            $query = $db->table('hooey_merchant_cert_history')->orderByDesc('id')->limit(500);
            if ($filter !== 'all') {
                $query->where('status', $filter);
            }
            foreach ($query->get() as $h) {
                $records[] = [
                    'id' => (int) $h->id,
                    'cert_id' => $h->cert_id ? (int) $h->cert_id : null,
                    'user_id' => (int) $h->user_id,
                    'display_name' => $this->displayName((int) $h->user_id),
                    'shop_name' => $h->shop_name,
                    'action' => $h->action,
                    'status' => $h->status,
                    'reviewer_name' => $this->displayName($h->reviewed_by ? (int) $h->reviewed_by : null),
                    'review_note' => $h->review_note,
                    'material_status' => $h->material_status,
                    'material_original_name' => $h->material_original_name,
                    'material_size' => $h->material_size ? (int) $h->material_size : null,
                    'created_at' => $h->created_at,
                ];
            }
        }

        return [
            'merchants' => $merchants,
            'other_authors' => $otherAuthors,
            'applications' => $this->applications(),
            'records' => $records,
            'counts' => $counts,
            'filter' => $filter,
        ];
    }

    /** Group-buy posts grouped by author, newest first. */
    private function merchantTagPosts(): array
    {
        $db = DB::connection();
        $tagSlug = trim($this->get('tag_slug', 'merchants')) ?: 'merchants';
        $discussions = $db->table('discussions')
            ->join('discussion_tag', 'discussion_tag.discussion_id', '=', 'discussions.id')
            ->join('tags', 'tags.id', '=', 'discussion_tag.tag_id')
            ->where('tags.slug', $tagSlug)
            ->whereNull('discussions.hidden_at')
            ->orderByDesc('discussions.created_at')
            ->limit(500)
            ->get(['discussions.id', 'discussions.title', 'discussions.slug', 'discussions.user_id', 'discussions.created_at']);
        if ($discussions->isEmpty()) {
            return [];
        }
        $ids = $discussions->map(fn ($d) => (int) $d->id)->all();

        $offers = DB::schema()->hasTable('hooey_group_buy_offers')
            ? $db->table('hooey_group_buy_offers')->whereIn('discussion_id', $ids)->get()->keyBy('discussion_id')
            : collect();
        $ratings = DB::schema()->hasTable('hooey_group_buy_reviews')
            ? $db->table('hooey_group_buy_reviews')->whereIn('discussion_id', $ids)
                ->groupBy('discussion_id')
                ->selectRaw('discussion_id, AVG(stars) as avg_stars, COUNT(*) as total')
                ->get()->keyBy('discussion_id')
            : collect();
        $joined = DB::schema()->hasTable('hooey_group_buy_signups')
            ? $db->table('hooey_group_buy_signups')->whereIn('discussion_id', $ids)
                ->groupBy('discussion_id')
                ->selectRaw('discussion_id, COUNT(*) as people, SUM(quantity) as quantity')
                ->get()->keyBy('discussion_id')
            : collect();

        $today = Carbon::now('Asia/Shanghai')->toDateString();
        $byUser = [];
        foreach ($discussions as $d) {
            $offer = $offers->get($d->id);
            $rating = $ratings->get($d->id);
            $join = $joined->get($d->id);
            $joinedPeople = $join ? (int) $join->people : 0;
            $minPeople = $offer && $offer->min_people !== null ? (int) $offer->min_people : null;
            $deadline = $offer && $offer->deadline ? substr((string) $offer->deadline, 0, 10) : null;
            $statusLabel = '进行中';
            if ($minPeople !== null && $minPeople > 0 && $joinedPeople >= $minPeople) {
                $statusLabel = '已成团';
            } elseif ($deadline !== null && $today > $deadline) {
                $statusLabel = '已截止';
            }
            $byUser[(int) $d->user_id][] = [
                'id' => (int) $d->id,
                'title' => $d->title,
                'slug' => $d->slug,
                'created_at' => $d->created_at,
                'price' => $offer && $offer->price !== null
                    ? rtrim(rtrim(number_format((float) $offer->price, 2, '.', ''), '0'), '.')
                    : null,
                'unit' => $offer->unit ?? null,
                'min_people' => $minPeople,
                'deadline' => $deadline,
                'status_label' => $statusLabel,
                'joined_people' => $joinedPeople,
                'joined_quantity' => $join ? (int) $join->quantity : 0,
                'rating_avg' => $rating ? round((float) $rating->avg_stars, 1) : null,
                'rating_count' => $rating ? (int) $rating->total : 0,
            ];
        }

        return $byUser;
    }
}
