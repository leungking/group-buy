<?php

use Flarum\Database\Migration;
use Illuminate\Database\Schema\Blueprint;

return Migration::createTable('hooey_group_buy_reviews', function (Blueprint $table) {
    $table->increments('id');
    $table->integer('discussion_id')->unsigned();
    $table->integer('user_id')->unsigned();
    $table->tinyInteger('stars')->unsigned();
    $table->string('comment', 500)->nullable();
    $table->timestamps();
    $table->unique(['discussion_id', 'user_id'], 'hooey_group_buy_review_unique');
    $table->index('user_id', 'hooey_group_buy_review_user_index');
    $table->foreign('discussion_id')->references('id')->on('discussions')->onDelete('cascade');
    $table->foreign('user_id')->references('id')->on('users')->onDelete('cascade');
});
