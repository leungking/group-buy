<?php

use Illuminate\Database\Capsule\Manager as DB;
use Illuminate\Database\Schema\Blueprint;

/**
 * Merchant certification applications + review history.
 *
 * One row per user (unique user_id): re-applying after a rejection
 * or revocation updates the same row back to pending. Approval adds
 * the user to the merchant group (created here if missing), which is
 * what drives the 商家 badge and clear-price editing. Merchants do
 * NOT need to be certified residents — any logged-in account may
 * apply; the two certifications are independent. Every
 * apply/approve/reject/revoke/profile event is appended to the
 * history table for the admin records page.
 */
return [
    'up' => function () {
        $schema = DB::schema();
        if (! $schema->hasTable('hooey_merchant_certs')) {
            $schema->create('hooey_merchant_certs', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('user_id')->unique();
                $table->string('shop_name', 50);
                $table->string('category', 30);
                $table->string('contact', 100);
                $table->string('intro', 500)->nullable();
                $table->string('status', 20)->default('pending'); // pending|approved|rejected|revoked
                $table->string('review_note', 500)->nullable();
                $table->unsignedInteger('reviewed_by')->nullable();
                $table->dateTime('reviewed_at')->nullable();
                $table->string('material_file')->nullable();
                $table->string('material_original_name')->nullable();
                $table->string('material_mime', 50)->nullable();
                $table->unsignedInteger('material_size')->nullable();
                $table->dateTime('material_uploaded_at')->nullable();
                $table->dateTime('material_deleted_at')->nullable();
                $table->dateTime('created_at')->nullable();
                $table->dateTime('updated_at')->nullable();
            });
        }
        if (! $schema->hasTable('hooey_merchant_cert_history')) {
            $schema->create('hooey_merchant_cert_history', function (Blueprint $table) {
                $table->increments('id');
                $table->unsignedInteger('cert_id')->nullable();
                $table->unsignedInteger('user_id');
                // apply|approved|rejected|revoked|profile
                $table->string('action', 20);
                $table->string('status', 20);
                $table->string('shop_name', 50)->nullable();
                $table->unsignedInteger('reviewed_by')->nullable();
                $table->string('review_note', 500)->nullable();
                // uploaded|deleted|none
                $table->string('material_status', 20)->default('none');
                $table->string('material_original_name')->nullable();
                $table->unsignedInteger('material_size')->nullable();
                $table->dateTime('created_at')->nullable();
                $table->index('user_id');
                $table->index('status');
            });
        }

        $db = DB::connection();
        $group = $db->table('groups')->where('name_singular', '商家')->first();
        if (! $group) {
            $db->table('groups')->insert([
                'name_singular' => '商家',
                'name_plural' => '商家',
                'color' => '#B45309',
                'icon' => 'fas fa-store',
                'is_hidden' => 0,
            ]);
        }
    },
    'down' => function () {
        // Keep the tables: certification and review history must
        // survive a rollback. Group membership is left untouched.
    },
];
