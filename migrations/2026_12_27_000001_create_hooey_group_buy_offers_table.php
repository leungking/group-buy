<?php

use Flarum\Database\Migration;
use Illuminate\Database\Schema\Blueprint;

return Migration::createTable('hooey_group_buy_offers', function (Blueprint $table) {
    $table->increments('id');
    $table->integer('discussion_id')->unsigned();
    $table->integer('merchant_id')->unsigned();
    $table->decimal('price', 10, 2)->nullable();
    $table->string('unit', 20)->nullable();
    $table->decimal('original_price', 10, 2)->nullable();
    $table->integer('min_people')->unsigned()->nullable();
    $table->date('deadline')->nullable();
    $table->string('pickup', 100)->nullable();
    $table->timestamps();
    $table->unique('discussion_id', 'hooey_group_buy_offer_discussion_unique');
    $table->foreign('discussion_id')->references('id')->on('discussions')->onDelete('cascade');
    $table->foreign('merchant_id')->references('id')->on('users')->onDelete('cascade');
});
